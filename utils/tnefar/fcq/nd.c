/* nd.c - neural decoder (decoder side): corrects the unfiltered decoded features using the anchor mask. A port of
 * bsb-audio/work/nq/nd.py (class ND): conv front end at 100 Hz, two stride-2 convs to 25 Hz, a bidirectional GRU,
 * two transposed convs back to 100 Hz, dilated residual convs, a residual output (y = d + out * sd).
 * Weights: an NDN1 file from postfilter/export_nd.py (int8 with per-row scales, or float32).
 * The whole file is run in overlapping windows (ND_CORE frames kept, ND_CTX frames of context each side): the network
 * was trained on 4 s crops, so this matches training, bounds memory and lets a player run it a window at a time. */
#include "fcq.h"
#include "pf.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

#define ND_MAGIC 0x314e444e   /* "NDN1" */
#define ND_NIN 25
#define ND_CORE 1024
#define ND_CTX 128

typedef struct { int ci, co, k; float *w, *b; } nd_conv;   /* w: [k][ci][co] (taps outermost, for pf_gemm) */
struct nd {
  int C, H; float mu[NFEAT], sd[NFEAT];
  nd_conv inp, pre[2][2], down[2], up[2], post[4][2], out;
  float *wih[2], *whh[2], *bih[2], *bhh[2];   /* GRU per direction: wih [ci][3H], whh [H][3H] (transposed), biases [3H] */
};

/* reads one tensor: ndim, dims, data (int8 + per-row scale, or float32). Returns a float array in PyTorch layout. */
static float *rd_tensor(FILE *f, int quant, int nd_, const int *want) {
  int n, d[4];
  if (fread(&n, 4, 1, f) != 1 || n != nd_ || n > 4 || fread(d, 4, n, f) != (size_t)n) return NULL;
  size_t tot = 1;
  for (int i = 0; i < n; i++) { if (d[i] != want[i]) return NULL; tot *= d[i]; }
  float *a = (float *)malloc(sizeof(float) * tot);
  if (n == 1 || !quant) { if (fread(a, 4, tot, f) != tot) { free(a); return NULL; } return a; }
  size_t rows = d[0], rl = tot / rows; float *s = (float *)malloc(sizeof(float) * rows); int8_t *q = (int8_t *)malloc(tot);
  int ok = fread(s, 4, rows, f) == rows && fread(q, 1, tot, f) == tot;
  for (size_t r = 0; r < rows; r++) for (size_t j = 0; j < rl; j++) a[r * rl + j] = s[r] * q[r * rl + j];
  free(s); free(q);
  if (!ok) { free(a); return NULL; }
  return a;
}
/* Conv1d weight [co][ci][k] -> [k][ci][co]; ConvTranspose1d weight [ci][co][k] -> [k][ci][co] */
static int rd_conv(FILE *f, int quant, nd_conv *c, int ci, int co, int k, int transposed) {
  int w3[3] = { transposed ? ci : co, transposed ? co : ci, k }, b1[1] = { co };
  float *w = rd_tensor(f, quant, 3, w3); if (!w) return 0;
  c->b = rd_tensor(f, quant, 1, b1); if (!c->b) { free(w); return 0; }
  c->ci = ci; c->co = co; c->k = k; c->w = (float *)malloc(sizeof(float) * (size_t)k * ci * co);
  for (int o = 0; o < co; o++) for (int i = 0; i < ci; i++) for (int j = 0; j < k; j++)
    c->w[((size_t)j * ci + i) * co + o] = transposed ? w[((size_t)i * co + o) * k + j] : w[((size_t)o * ci + i) * k + j];
  free(w); return 1;
}
static float *transpose(float *a, int r, int c) {   /* [r][c] -> [c][r], frees a */
  float *t = (float *)malloc(sizeof(float) * (size_t)r * c);
  for (int i = 0; i < r; i++) for (int j = 0; j < c; j++) t[(size_t)j * r + i] = a[(size_t)i * c + j];
  free(a); return t;
}

nd_t *nd_load(const char *path) {
  FILE *f = fopen(path, "rb"); if (!f) return NULL;
  int hdr[3];
  if (fread(hdr, 4, 3, f) != 3 || hdr[0] != ND_MAGIC || hdr[1] < 8 || hdr[1] > 1024 || hdr[1] % 2) { fclose(f); return NULL; }
  nd_t *n = (nd_t *)calloc(1, sizeof *n); int C = n->C = hdr[1], H = n->H = C / 2, q = hdr[2], ok = 1;
  ok = fread(n->mu, 4, NFEAT, f) == NFEAT && fread(n->sd, 4, NFEAT, f) == NFEAT;
  ok = ok && rd_conv(f, q, &n->inp, ND_NIN, C, 5, 0);
  for (int r = 0; r < 2 && ok; r++) ok = rd_conv(f, q, &n->pre[r][0], C, C, 3, 0) && rd_conv(f, q, &n->pre[r][1], C, C, 1, 0);
  for (int r = 0; r < 2 && ok; r++) ok = rd_conv(f, q, &n->down[r], C, C, 4, 0);
  for (int dir = 0; dir < 2 && ok; dir++) {
    int s1[2] = { 3 * H, C }, s2[2] = { 3 * H, H }, s3[1] = { 3 * H };
    float *a = rd_tensor(f, q, 2, s1), *b = a ? rd_tensor(f, q, 2, s2) : NULL;
    n->bih[dir] = b ? rd_tensor(f, q, 1, s3) : NULL; n->bhh[dir] = n->bih[dir] ? rd_tensor(f, q, 1, s3) : NULL;
    if (!n->bhh[dir]) { free(a); free(b); ok = 0; break; }
    n->wih[dir] = transpose(a, 3 * H, C); n->whh[dir] = transpose(b, 3 * H, H);
  }
  for (int r = 0; r < 2 && ok; r++) ok = rd_conv(f, q, &n->up[r], C, C, 4, 1);
  for (int r = 0; r < 4 && ok; r++) ok = rd_conv(f, q, &n->post[r][0], C, C, 3, 0) && rd_conv(f, q, &n->post[r][1], C, C, 1, 0);
  ok = ok && rd_conv(f, q, &n->out, C, NFEAT, 3, 0);
  int extra; ok = ok && fread(&extra, 4, 1, f) == 0;   /* nothing may follow */
  fclose(f);
  if (!ok) { nd_free(n); return NULL; }
  return n;
}
static void free_conv(nd_conv *c) { free(c->w); free(c->b); }
void nd_free(nd_t *n) {
  if (!n) return;
  free_conv(&n->inp); free_conv(&n->out);
  for (int r = 0; r < 2; r++) { free_conv(&n->pre[r][0]); free_conv(&n->pre[r][1]); free_conv(&n->down[r]); free_conv(&n->up[r]); }
  for (int r = 0; r < 4; r++) { free_conv(&n->post[r][0]); free_conv(&n->post[r][1]); }
  for (int d = 0; d < 2; d++) { free(n->wih[d]); free(n->whh[d]); free(n->bih[d]); free(n->bhh[d]); }
  free(n);
}

static inline float gelu(float x) { return 0.5f * x * (1.0f + erff(x * 0.70710678f)); }
static void gelu_v(float *x, size_t n) { for (size_t i = 0; i < n; i++) x[i] = gelu(x[i]); }
static inline float sigm(float x) { return 1.0f / (1.0f + expf(-x)); }

/* "same" conv, stride 1: y (T x co) = conv(x (T x ci)), padding dil*(k-1)/2 with zeros */
static void conv_same(const nd_conv *c, int dil, const float *x, int T, float *y) {
  int p = dil * (c->k - 1) / 2;
  for (int t = 0; t < T; t++) memcpy(y + (size_t)t * c->co, c->b, sizeof(float) * c->co);
  for (int j = 0; j < c->k; j++) {
    int s = j * dil - p, t0 = s < 0 ? -s : 0, t1 = T - (s > 0 ? s : 0);
    if (t1 > t0) pf_gemm(t1 - t0, c->ci, c->co, x + (size_t)(t0 + s) * c->ci, c->ci, c->w + (size_t)j * c->ci * c->co, c->co, y + (size_t)t0 * c->co, c->co);
  }
}
/* kernel 4, stride 2, padding 1: T -> T/2 */
static void conv_down(const nd_conv *c, const float *x, int T, float *y) {
  int To = T / 2;
  for (int t = 0; t < To; t++) memcpy(y + (size_t)t * c->co, c->b, sizeof(float) * c->co);
  for (int j = 0; j < 4; j++) {   /* input frame 2t + j - 1 */
    int t0 = j == 0 ? 1 : 0, t1 = To; while (t1 > t0 && 2 * (t1 - 1) + j - 1 > T - 1) t1--;
    if (t1 > t0) pf_gemm(t1 - t0, c->ci, c->co, x + (size_t)(2 * t0 + j - 1) * c->ci, 2 * c->ci, c->w + (size_t)j * c->ci * c->co, c->co, y + (size_t)t0 * c->co, c->co);
  }
}
/* transposed, kernel 4, stride 2, padding 1: T -> 2T; input t feeds output 2t + j - 1 */
static void conv_up(const nd_conv *c, const float *x, int T, float *y) {
  int To = 2 * T;
  for (int t = 0; t < To; t++) memcpy(y + (size_t)t * c->co, c->b, sizeof(float) * c->co);
  for (int j = 0; j < 4; j++) {
    int t0 = j == 0 ? 1 : 0, t1 = T; while (t1 > t0 && 2 * (t1 - 1) + j - 1 > To - 1) t1--;
    if (t1 > t0) pf_gemm(t1 - t0, c->ci, c->co, x + (size_t)t0 * c->ci, c->ci, c->w + (size_t)j * c->ci * c->co, c->co, y + (size_t)(2 * t0 + j - 1) * c->co, 2 * c->co);
  }
}
/* h += c2(gelu(c1(gelu(h)))) */
static void res(const nd_conv *c, int dil, float *h, int T, float *t1, float *t2) {
  size_t n = (size_t)T * c[0].ci;
  for (size_t i = 0; i < n; i++) t1[i] = gelu(h[i]);
  conv_same(&c[0], dil, t1, T, t2); gelu_v(t2, n);
  conv_same(&c[1], 1, t2, T, t1);
  for (size_t i = 0; i < n; i++) h[i] += t1[i];
}
/* l (T x C) += biGRU(l): PyTorch gate order r, z, n */
static void bigru(const nd_t *n, float *l, int T) {
  int H = n->H, C = n->C;
  float *gi = (float *)malloc(sizeof(float) * (size_t)T * 3 * H), *o = (float *)calloc((size_t)T * C, sizeof(float));
  float *h = (float *)malloc(sizeof(float) * H), *gh = (float *)malloc(sizeof(float) * 3 * H);
  for (int d = 0; d < 2; d++) {
    for (int t = 0; t < T; t++) memcpy(gi + (size_t)t * 3 * H, n->bih[d], sizeof(float) * 3 * H);
    pf_gemm(T, C, 3 * H, l, C, n->wih[d], 3 * H, gi, 3 * H);
    memset(h, 0, sizeof(float) * H);
    for (int s = 0; s < T; s++) {
      int t = d ? T - 1 - s : s; const float *g = gi + (size_t)t * 3 * H;
      memcpy(gh, n->bhh[d], sizeof(float) * 3 * H);
      pf_gemm(1, H, 3 * H, h, H, n->whh[d], 3 * H, gh, 3 * H);
      for (int i = 0; i < H; i++) {
        float r = sigm(g[i] + gh[i]), z = sigm(g[H + i] + gh[H + i]), nn = tanhf(g[2 * H + i] + r * gh[2 * H + i]);
        h[i] = (1 - z) * nn + z * h[i];
      }
      memcpy(o + (size_t)t * C + d * H, h, sizeof(float) * H);
    }
  }
  for (size_t i = 0; i < (size_t)T * C; i++) l[i] += o[i];
  free(gi); free(o); free(h); free(gh);
}

/* nd.py side() for frames [s, e): anchor flag, distance to the previous / next anchor, gap length (all / 16), position in
 * the gap. The first and last frame of the whole file count as anchors for the distances. out is (e - s) x 5. */
static void side_range(const uint8_t *m, int N, int s, int e, float *out) {
  int pa = s; while (pa > 0 && !m[pa]) pa--;   /* (frame 0 counts as an anchor) */
  int na = s; while (na < N - 1 && !m[na]) na++;
  for (int t = s; t < e; t++) {
    if (m[t] || t == 0 || t == N - 1) pa = t;
    if (na < t) { na = t; while (na < N - 1 && !m[na]) na++; }
    float dp = (float)(t - pa), dn = (float)(na - t), g = (float)(na - pa);
    float *o = out + (size_t)(t - s) * 5;
    o[0] = m[t] ? 1.0f : 0.0f; o[1] = dp / 16; o[2] = dn / 16; o[3] = g / 16; o[4] = g > 0 ? dp / (g > 1 ? g : 1) : 0.0f;
  }
}

/* one window: in (T x NFEAT) decoded features, si (T x 5) side features, T a multiple of 4 -> out (T x NFEAT) */
static void nd_window(const nd_t *n, const float *in, const float *si, int T, float *out) {
  int C = n->C; size_t sz = sizeof(float) * (size_t)T * (C > ND_NIN ? C : ND_NIN);
  float *x = (float *)malloc(sz), *h = (float *)malloc(sz), *t1 = (float *)malloc(sz), *t2 = (float *)malloc(sz), *l = (float *)malloc(sz);
  for (int t = 0; t < T; t++) {
    for (int i = 0; i < NFEAT; i++) x[(size_t)t * ND_NIN + i] = (in[(size_t)t * NFEAT + i] - n->mu[i]) / n->sd[i];
    memcpy(x + (size_t)t * ND_NIN + NFEAT, si + (size_t)t * 5, sizeof(float) * 5);
  }
  conv_same(&n->inp, 1, x, T, h);
  res(n->pre[0], 1, h, T, t1, t2); res(n->pre[1], 2, h, T, t1, t2);
  conv_down(&n->down[0], h, T, t1); gelu_v(t1, (size_t)T / 2 * C);
  conv_down(&n->down[1], t1, T / 2, l); gelu_v(l, (size_t)T / 4 * C);
  bigru(n, l, T / 4);
  conv_up(&n->up[0], l, T / 4, t1); gelu_v(t1, (size_t)T / 2 * C);
  conv_up(&n->up[1], t1, T / 2, t2);
  for (size_t i = 0; i < (size_t)T * C; i++) h[i] += t2[i];
  for (int r = 0; r < 4; r++) res(n->post[r], 1 << r, h, T, t1, t2);
  gelu_v(h, (size_t)T * C);
  conv_same(&n->out, 1, h, T, t1);
  for (int t = 0; t < T; t++) for (int i = 0; i < NFEAT; i++)
    out[(size_t)t * NFEAT + i] = in[(size_t)t * NFEAT + i] + t1[(size_t)t * NFEAT + i] * n->sd[i];
  free(x); free(h); free(t1); free(t2); free(l);
}

/* frames t0..t0+T-1 of the corrected features, into out (T x NFEAT), from the whole unfiltered decode in (N x NFEAT).
 * Windows start at multiples of ND_CORE, so any split of a file into ranges gives the same frames as one call. */
void nd_apply_range(const nd_t *n, const float *in, const uint8_t *coded, int N, int t0, int T, float *out) {
  if (T <= 0 || N <= 0) return;
  int W = ND_CORE + 2 * ND_CTX;
  float *bi = (float *)malloc(sizeof(float) * (size_t)W * NFEAT), *bs = (float *)malloc(sizeof(float) * (size_t)W * 5),
        *bo = (float *)malloc(sizeof(float) * (size_t)W * NFEAT);
  for (int c0 = t0 / ND_CORE * ND_CORE; c0 < t0 + T; c0 += ND_CORE) {
    int s = c0 - ND_CTX, e = c0 + ND_CORE + ND_CTX;   /* window [s, e): frames outside the file repeat the edge frame */
    if (s < 0) s = 0;
    if (e > N) e = N;
    int L = (e - s + 3) / 4 * 4;
    side_range(coded, N, s, e, bs);
    for (int t = 0; t < L; t++) {
      int j = s + t < N ? s + t : N - 1;
      memcpy(bi + (size_t)t * NFEAT, in + (size_t)j * NFEAT, sizeof(float) * NFEAT);
      if (s + t >= N) { memcpy(bs + (size_t)t * 5, bs + (size_t)(N - 1 - s) * 5, sizeof(float) * 5); bs[(size_t)t * 5] = 0; }
    }
    nd_window(n, bi, bs, L, bo);
    for (int t = c0; t < c0 + ND_CORE && t < N; t++)
      if (t >= t0 && t < t0 + T) memcpy(out + (size_t)(t - t0) * NFEAT, bo + (size_t)(t - s) * NFEAT, sizeof(float) * NFEAT);
  }
  free(bi); free(bs); free(bo);
}
int nd_block(void) { return ND_CORE; }
void nd_apply(const nd_t *n, float *feat, const uint8_t *coded, int N) {
  if (N <= 0) return;
  float *o = (float *)malloc(sizeof(float) * (size_t)N * NFEAT);
  nd_apply_range(n, feat, coded, N, 0, N, o);
  memcpy(feat, o, sizeof(float) * (size_t)N * NFEAT); free(o);
}
