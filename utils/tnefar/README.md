# tnefar

A speech codec for a dictionary's word recordings: about 1 kbps (a word is ~150 bytes, against
~4.5 kB as 16 kbps Opus), decoded in the browser by `tnefar.wasm` and played while it decodes.

A `.tnefar` file is an [fcq](../../../opus2/zclaude) bitstream: FARGAN's 20 speech features a
frame, quantized against the general codebook (one for any speaker, any language: anchor frames,
residual VQ, a range coder). The decoder turns it back into features, corrects them with a neural
decoder, and FARGAN (opus' neural vocoder) makes 16 kHz speech from them.

| part | size | where |
|---|---|---|
| FARGAN (opus' weights_blob.bin) | 876 kB | in tnefar.wasm: int8 matrices (811 kB), float biases/small layers |
| the pitch DNN (encoding only: `pitchdnn.bin`) | 77 kB | in tnefar.wasm: int8 matrices |
| the general codebook (`gen.fcq`) | 30 kB | `tnefar/aux/tnefar-codebook.slab` (`general.fcq`), every language's |
| its neural decoder (`en-general.ndn`, `fcq/nd.c`) | 777 kB | `tnefar/aux/tnefar-decoder.slab` (`general.ndn`): optional, without it they sound rough |
| code | ~190 kB (decoder ~100, encoder and audio analysis ~90) | tnefar.wasm |

Both come from ~/code/tnefar/general (its README: how they were trained, and their scores). The app
gives tnefar_open the voice `[u32 codebook bytes][codebook][decoder]`; a slab has no voice of its
own. A slab with several speakers still numbers them, `word<tab>2.tnefar` (the 🔊's colour, and
who says it), but they're all in the one voice.

It also encodes (+164 kB, +110 kB gzipped): 16 kHz audio in, a .tnefar file out, in the general
codebook (the same voice: only its codebook is read). As `fargan_demo -features` then `fcq encode
--plans 2/1,3/1 --lam0 2`: its bytes are the native encoder's for the same features; the features are
fargan_demo's except pitch and its correlation in a few frames (the pitch DNN's int8 sums: opus'
SSE path here, AVX2 natively), which code as well (Psalm 23: cepstrum error 0.2583 vs 0.2578). 45 s
of speech: 0.3 s to analyse, 0.6 s to encode (Node).

FARGAN is the slow part (int8 kernels with wasm SIMD, `opus/vec_wasm.h`), so the page runs it in
a worker a few 10 ms frames at a time and plays each piece with Web Audio as it comes (app.js,
`tnefarPlay`): sound starts after the first ~40 ms of audio is made. A recording, once decoded,
is kept to play again.

## Files
- `tnefar.c`: the decoder API (`tnefar_open` / `tnefar_seek` / `tnefar_speed` / `tnefar_run` / `tnefar_pcm` / `tnefar_close`), the
  encoder's (`tnefar_enc_open`; `tnefar_enc_push` 16 kHz samples, -1..1, as they come; `tnefar_enc_finish(e, voice, len, bps)`
  -> the file's length, its bytes at `tnefar_enc_out`; `tnefar_enc_close`) and the built-in data (`fargan.bin`, `pitchdnn.bin`). `tnefar_cli.c`: the same decoder to a .wav (`make native`).
- `fcq/`: the codec, copied unchanged from opus2/zclaude (codec.c, rc.c, rvq.c, pf.c, nnf.c).
  The encoder and decoder must be the same version: copy them again (and re-encode) when it changes.
- `opus/`: FARGAN from opus' dnn/ (BSD, `opus/COPYING`), `fargan_init.c` is the generated
  `init_fargan()` from dnn/fargan_data.c without its arrays; the audio analysis (`lpcnet_enc.c`, `freq.c`,
  `pitchdnn.c`, celt's `kiss_fft.c`, `celt_lpc.c`, `pitch.c`, `mathops.c`), `pitchdnn_data.c` likewise only
  `init_pitchdnn()`. `pitchdnn.bin`: its weights as a blob (opus' write_weights, the int8 arrays only).
- `encode.sh`, `slice.py`: making .tnefar files (below).

## Build
`make` (needs Emscripten) writes `../../tnefar.wasm`; add it to the app's files with
`./createmeta.sh tnefar.wasm && make filelist` in the top folder.

## Making recordings
Needs `fcq` (~/code/tnefar, the fast planner) and opus' `fargan_demo`. Features
(`fargan_demo -features x.pcm x.f32`, 16 kHz mono PCM), then

    python3 general.py < list      (each line: out.tnefar<TAB>features.f32)

encodes them at 900 bps with the general codebook (Khmer words: PESQ-WB ~2.5, as a speaker's own codebook
+ postfilter was; 700 bps would be ~2.3, ~25% smaller). Words cut out of longer
recordings are better cut from the whole recording's features (`slice.py`). The pipelines that cut
and encode the slabs' words (each with its speaker numbers):
- km-audio2-tnefar: dictworking/khmer/rithaudio `louder.py general` (each word levelled as the app plays it)
- km-khsv-words, km-khov-words: ~/khmeraudiobible/tnefar-work `cut_words.py [khov]`, `sync_words.sh`
- lo-audio-tnefar: the thesaurus.la words from tnefar-work/lao/feat (general.py); the Bible words
  dictworking/lao/audio `tools/cut_lo.py`, `tools/sync_slab.sh`
- mwv-davar-words: ~/mentawai/work/ot-audio `tools/cut_mwv.py`, `tools/sync_slab.sh`
- km-kheng: tnefar-work/kheng/f/loud-man (general.py); the KHSV and KHOV chapters: tnefar-work/feat,
  khov-src/chapters (general.py)
