/* tnefar.c - the tnefar audio decoder: fcq feature bitstream -> learned postfilter -> FARGAN speech.
 *
 * A .tnefar file is an fcq bitstream (zclaude/ in the opus2 tree): quantized FARGAN feature frames
 * for one speaker's codebook. Decoding is two steps:
 *   1. tnefar_open: the whole bitstream to features (cheap: range decoding + a small int8 conv
 *      postfilter), then FARGAN is primed.
 *   2. tnefar_run: FARGAN synthesis, a few 10 ms frames at a time (the expensive part), so the
 *      caller can play the first piece while the rest is still being made.
 *
 * Built in: only FARGAN's weights (int8 matrices, opus' weights_blob.bin). The speaker's voice comes
 * with their recordings (the slab's tnefar.voice): [u32 codebook bytes][codebook .fcq][postfilter .nnf],
 * or a general voice: [u32 bytes][the general codebook][neural decoder .ndn] (any speaker, any language),
 * both int8, trained together (README.md). The caller passes it to tnefar_open.
 *
 * The codec's loaders read files (fopen); here those are the voice in memory (fmemopen), so the
 * codec sources are used unchanged (the Makefile compiles them with -Dfopen=tnefar_fopen). */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include "fcq/fcq.h"
#include "opus/fargan.h"
#include "opus/lpcnet.h"

#define CHUNK_MAX 64            /* frames per tnefar_run call, at most */
#define FRAME 160               /* samples per 10 ms frame at 16 kHz */

static const unsigned char fargan_blob[] __attribute__((aligned(64))) = {
#embed "fargan.bin"
};

/* Voices loaded (by where the caller keeps them: it passes the same one each time). A stream holds its
 * voice (users) so another voice loading can't free a filter it's still using (a paused chapter). */
typedef struct { const uint8_t *v; int len, users; Codebook *cb; nnf_t *pf; nd_t *nd; } voice_t;
#define NVOICE 4
static voice_t voices[NVOICE];
static const uint8_t *part; static size_t part_len;   /* what tnefar_fopen opens */

FILE *tnefar_fopen(const char *path, const char *mode) {
  (void)path; (void)mode;
  return part_len ? fmemopen((void *)part, part_len, "rb") : NULL;
}
/* the codec's debugging switches (FCQ_* environment variables) are all off */
char *tnefar_getenv(const char *name) { (void)name; return NULL; }

static voice_t *load_voice(const uint8_t *v, int len) {
  voice_t *free_slot = NULL;
  for (int i = 0; i < NVOICE; i++) {
    if (voices[i].cb && voices[i].v == v && voices[i].len == len) return &voices[i];
    if (!voices[i].users && (!free_slot || !voices[i].cb)) free_slot = &voices[i];
  }
  if (!free_slot || !v || len < 4) return NULL;
  voice_t *o = free_slot;
  if (o->cb) codebook_free(o->cb);
  if (o->pf) nnf_free(o->pf);
  if (o->nd) nd_free(o->nd);
  memset(o, 0, sizeof *o);
  uint32_t n = v[0] | v[1] << 8 | v[2] << 16 | (uint32_t)v[3] << 24;
  if (n > (uint32_t)len - 4) return NULL;
  part = v + 4; part_len = n; o->cb = codebook_load("codebook");
  part = v + 4 + n; part_len = len - 4 - n;   /* (none: no postfilter) */
  if (part_len >= 4 && !memcmp(part, "NDN1", 4)) o->nd = nd_load("decoder"); else if (part_len) o->pf = nnf_load("postfilter");
  part_len = 0;
  if (!o->cb || (len - 4 - n > 0 && !o->pf && !o->nd)) {
    if (o->cb) codebook_free(o->cb);
    if (o->pf) nnf_free(o->pf);
    if (o->nd) nd_free(o->nd);
    memset(o, 0, sizeof *o); return NULL;
  }
  o->v = v; o->len = len;
  return o;
}

static FARGAN g_model;          /* FARGAN's layers (pointers into fargan_blob), shared by every stream */
static int g_ready;
static int init(void) {
  if (g_ready) return g_ready;
  fcq_init();
  FARGANState st;
  g_ready = fargan_load_model(&st, fargan_blob, sizeof fargan_blob) ? -1 : 1;
  if (g_ready > 0) g_model = st.model;
  return g_ready;
}

typedef struct tnefar {
  FARGANState fg;
  voice_t *voice;
  float *feat;                  /* N x NFEAT features: decoded, then postfiltered up to frame done */
  float *raw; uint8_t *mask;    /* (with a postfilter or neural decoder) the decoded features and their anchors */
  uint8_t *have;                /* (a neural decoder) which of its windows are in feat: kept, so a seek back into one costs nothing */
  int N, stop, skip, done, small;
  double pos, rate;             /* where in the features the next frame is, and the step: 1, or a speed */
  float out[CHUNK_MAX * FRAME];
} tnefar_t;

/* postfilter frames up to (not including) upto: a block at a time, just ahead of FARGAN */
static void filter_to(tnefar_t *d, int upto) {
  if (upto > d->N) upto = d->N;
  if (d->voice->nd && d->have) {   /* the neural decoder: the windows from done to upto, each once (a seek moves done) */
    int B = nd_block();
    while (d->done < upto) {
      int w = d->done / B, s = w * B, T = d->N - s < B ? d->N - s : B;
      if (!d->have[w]) { nd_apply_range(d->voice->nd, d->raw, d->mask, d->N, s, T, d->feat + (size_t)s * NFEAT); d->have[w] = 1; }
      d->done = s + T;
    }
    return;
  }
  while (d->done < upto) {
    int T = d->small ? 32 : 256;   /* (a small first block: the sound starts sooner) */
    if (d->voice->nd) T = nd_block() - d->done % nd_block();   /* the neural decoder: a whole window at a time */
    if (T > d->N - d->done) T = d->N - d->done;
    d->small = 0;
    if (d->voice->nd) nd_apply_range(d->voice->nd, d->raw, d->mask, d->N, d->done, T, d->feat + (size_t)d->done * NFEAT);
    else nnf_apply_range(d->voice->pf, d->raw, d->mask, d->N, d->done, T, d->feat + (size_t)d->done * NFEAT);
    d->done += T;
  }
}

/* As opus' fargan_demo: FARGAN continues from silence, primed with 5 frames from f (at the very
 * start, the first one 5 times) */
static void prime(tnefar_t *d, int f) {
  filter_to(d, f + 5);
  fargan_init(&d->fg);
  d->fg.model = g_model;
  float f5[5 * NB_FEATURES], zeros[FARGAN_CONT_SAMPLES] = {0};
  for (int i = 0; i < 5; i++) memcpy(f5 + i * NB_FEATURES, d->feat + (size_t)(f ? f + i : 0) * NFEAT, sizeof(float) * NB_FEATURES);
  fargan_cont(&d->fg, zeros, f5);
}

/* A stream for one file in the voice v (its slab's tnefar.voice, which must stay where it is while
 * it's used). <0 on error: -1 no FARGAN (or memory), -2 not the voice's file (or no voice), -3 bad file */
__attribute__((used)) intptr_t tnefar_open(const uint8_t *buf, int len, const uint8_t *v, int vlen) {
  if (init() < 0) return -1;
  voice_t *vo = load_voice(v, vlen);
  if (!vo) return -2;
  float *feat; int N; uint8_t *mask = NULL;
  int r = decode_stream_ex(vo->cb, buf, (size_t)len, &feat, &N, &mask);
  if (r) return r == -2 ? -2 : -3;
  tnefar_t *d = (tnefar_t *)calloc(1, sizeof *d);
  if (!d) { free(feat); free(mask); return -1; }
  d->voice = vo; vo->users++;
  d->N = N; d->pos = 1; d->rate = 1; d->skip = FRAME / 2; d->small = 1;
  if (vo->nd || (vo->pf && nnf_apply_range(vo->pf, feat, mask, N, 0, 0, feat) == 0)) {   /* streaming filter */
    d->raw = feat; d->mask = mask; d->feat = (float *)malloc(sizeof(float) * (size_t)N * NFEAT);
    if (vo->nd) d->have = (uint8_t *)calloc((size_t)N / nd_block() + 1, 1);
    filter_to(d, 1);
  } else {
    if (vo->pf) nnf_apply(vo->pf, feat, mask, N);   /* (an old-style filter: all of it now) */
    free(mask); d->feat = feat; d->done = N;
  }
  prime(d, 0);
  return (intptr_t)d;
}

/* The next sound is from frame's start (a word's in a chapter; all the features are there from
 * tnefar_open, so it's only FARGAN that starts again, on the frames before it) */
__attribute__((used)) void tnefar_seek(tnefar_t *d, int frame) {
  enum { LEAD = 8 };   /* (frames of FARGAN to settle in, not heard) */
  if (frame < 0) frame = 0;
  if (frame > d->N - 1) frame = d->N - 1;
  int t = frame - LEAD > 1 ? frame - LEAD : 1;
  int f = t > 5 ? t - 5 : 0;
  if (d->raw) { d->done = f; d->small = 1; }
  prime(d, f);
  float pcm[FRAME];
  for (; t <= frame; t++) { filter_to(d, t + 1); fargan_synthesize(&d->fg, pcm, d->feat + (size_t)t * NFEAT); }
  d->pos = t; d->stop = 0; d->skip = FRAME / 2;
}

/* The speed from here: the features are read faster or slower, a 10 ms frame still made from each
 * step (between two frames, their mean by where it is), so the pitch stays as it was */
__attribute__((used)) void tnefar_speed(tnefar_t *d, float rate) { d->rate = rate; }

/* Frames in the file (100 a second): its length is tnefar_frames * 160 samples at 16 kHz */
__attribute__((used)) int tnefar_frames(tnefar_t *d) { return d->N; }

/* Synthesize up to n frames into tnefar_pcm: the number of samples made, 0 at the end */
__attribute__((used)) int tnefar_run(tnefar_t *d, int n) {
  int k = 0;
  if (n > CHUNK_MAX) n = CHUNK_MAX;
  for (int i = 0; i < n && d->stop < 2; i++) {
    int fi = d->pos < d->N ? (int)d->pos : d->N - 1;
    float a = d->pos < d->N - 1 ? (float)(d->pos - fi) : 0, mix[NFEAT];
    filter_to(d, fi + 1 + (a > 0));
    const float *f = d->feat + (size_t)fi * NFEAT;
    if (a > 0) {
      for (int j = 0; j < NFEAT; j++) mix[j] = f[j] + a * (f[j + NFEAT] - f[j]);
      f = mix;
    }
    if (d->pos < d->N) d->pos += d->rate; else d->stop++;
    float pcm[FRAME];
    fargan_synthesize(&d->fg, pcm, f);
    int end = d->stop == 2 ? d->skip + FRAME / 2 : FRAME;   /* the last frame: half (FARGAN's lookahead) */
    for (int j = d->skip; j < end; j++) d->out[k++] = pcm[j] > 1.f ? 1.f : pcm[j] < -1.f ? -1.f : pcm[j];
    d->skip = 0;
  }
  return k;
}
/* (testing: the decoded features, N x 20) */
__attribute__((used)) float *tnefar_feat(tnefar_t *d) { filter_to(d, d->N); return d->feat; }
__attribute__((used)) float *tnefar_pcm(tnefar_t *d) { return d->out; }
__attribute__((used)) void tnefar_close(tnefar_t *d) {
  if (!d) return;
  d->voice->users--;
  free(d->feat); free(d->raw); free(d->mask); free(d->have); free(d);
}

/* ---- Encoding: 16 kHz mono audio in, a .tnefar file out, in a voice (its codebook). As opus' fargan_demo -features
 * (audio to features: lpcnet_enc.c and the pitch DNN, pitchdnn.bin) then fcq encode --plans 2/1,3/1 --lam0 2 ---- */
static const unsigned char pitchdnn_blob[] __attribute__((aligned(64))) = {
#embed "pitchdnn.bin"
};
typedef struct {
  LPCNetEncState *st;
  float *feat; int n, cap;      /* the features so far, n x NFEAT */
  float buf[FRAME]; int nb;     /* the samples of a frame not yet whole */
  uint8_t *out; size_t len;     /* the file, once finished */
} tenc_t;

/* An encoder: <0 on error */
__attribute__((used)) intptr_t tnefar_enc_open(void) {
  fcq_init();
  tenc_t *e = (tenc_t *)calloc(1, sizeof *e);
  if (!e || !(e->st = lpcnet_encoder_create()) || lpcnet_encoder_load_model(e->st, pitchdnn_blob, sizeof pitchdnn_blob)) {
    if (e && e->st) lpcnet_encoder_destroy(e->st);
    free(e); return -1;
  }
  return (intptr_t)e;
}
/* More audio: n samples, -1..1 (as 16-bit audio, rounded: fargan_demo reads 16-bit) */
__attribute__((used)) int tnefar_enc_push(tenc_t *e, const float *pcm, int n) {
  for (int i = 0; i < n; i++) {
    float s = pcm[i] * 32768.f;
    e->buf[e->nb++] = s > 32767.f ? 32767.f : s < -32768.f ? -32768.f : (float)lrintf(s);
    if (e->nb < FRAME) continue;
    e->nb = 0;
    if (e->n == e->cap) {
      int cap = e->cap ? e->cap * 2 : 1024;
      float *f = (float *)realloc(e->feat, sizeof(float) * (size_t)cap * NFEAT);
      if (!f) return -1;
      e->feat = f; e->cap = cap;
    }
    float all[NB_TOTAL_FEATURES];
    lpcnet_compute_single_frame_features_float(e->st, e->buf, all, 0);
    memcpy(e->feat + (size_t)e->n++ * NFEAT, all, sizeof(float) * NFEAT);
  }
  return e->n;
}
/* The file, at bps (700: the app's) in voice v (a slab's tnefar.voice: its codebook): its length, <0 on error
 * (-2: no voice, -3: too short); the bytes at tnefar_enc_out. A part of a frame at the end is left out */
__attribute__((used)) int tnefar_enc_finish(tenc_t *e, const uint8_t *v, int vlen, float bps) {
  if (!v || vlen < 4) return -2;
  uint32_t nb = v[0] | v[1] << 8 | v[2] << 16 | (uint32_t)v[3] << 24;   /* (only its codebook: not its decoder) */
  if (nb > (uint32_t)vlen - 4) return -2;
  part = v + 4; part_len = nb;
  Codebook *cb = codebook_load("codebook");
  part_len = 0;
  if (!cb) return -2;
  if (e->n < 2) { codebook_free(cb); return -3; }
  encparams_t base = {0, 0, 12, 8, 4, 1.0, 1.5f, 0, 0}, ch;
  fcq_set_plans("2/1,3/1", 2);
  float *rec = (float *)malloc(sizeof(float) * (size_t)e->n * NFEAT);
  encstats_t st;
  free(e->out); e->out = NULL;
  encode_target(cb, e->feat, e->n, bps, &base, 0, 0, &e->out, &e->len, rec, &st, &ch, 0);
  free(rec); codebook_free(cb);
  return e->out ? (int)e->len : -1;
}
__attribute__((used)) uint8_t *tnefar_enc_out(tenc_t *e) { return e->out; }
/* (testing: the features, n x 20) */
__attribute__((used)) float *tnefar_enc_feat(tenc_t *e) { return e->feat; }
__attribute__((used)) void tnefar_enc_close(tenc_t *e) {
  if (!e) return;
  lpcnet_encoder_destroy(e->st); free(e->feat); free(e->out); free(e);
}
