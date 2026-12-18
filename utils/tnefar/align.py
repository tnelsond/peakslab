#!/usr/bin/env python3
"""Word timings for a chapter recording: forced alignment (torchaudio) of its
Bible text's words, counted as PeakSlab's read-along counts them (app.js wordSpans: each
text node's whitespace-separated runs, a tag ends one, kept if it has a letter or digit;
the verse number, notes and footnotes aren't text).

  align.py text.tsv audio_dir out_dir [chapter ...]

audio_dir/<name>.flac is a chapter, named as openbible.com's BSB files are
(BSB_01_Gen_001.flac: book 1 = gen, chapter 1). out_dir/<book> <ch>.json gets, for each
verse, its words' [start, end, score] in seconds (score: the mean log-probability of its
letters, low where the reading and text differ).
"""
import json, math, os, re, sys, unicodedata
import numpy as np, soundfile as sf, torch, torchaudio
from num2words import num2words
from unidecode import unidecode

BOOKS = 'gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sol isa jer lam eze dan hos joe amo oba jon mic nah hab zep hag zec mal mat mar luk joh act rom 1co 2co gal eph phi col 1th 2th 1ti 2ti tit phm heb jam 1pe 2pe 1jo 2jo 3jo jud rev'.split()  # (the BSB text's codes, as the app's bookCode gives them)
WORD = re.compile(r'[^\s​]+')
KEEP = re.compile(r'[^\W_]')  # a letter or digit (\p{L}\p{N})

def tokens(html):
	"""A verse's words as the app counts them."""
	html = re.sub(r'^((?:<[^>]+>\s*)*)¶\s*', r'\1', html)  # (a paragraph's ¶, dropped by the app)
	html = html.split('<p-fn')[0]  # (a footnote, to the verse's end: not read, nor counted)
	out = []
	for piece in re.split(r'<[^>]*>', html):
		piece = re.sub(r'&[a-z]+;|&#\d+;', ' ', piece)
		out += [w for w in WORD.findall(piece) if KEEP.search(w)]
	return out

def spoken(tok):
	"""A word in the aligner's letters (a-z and '); numbers spelled out."""
	t = re.sub(r'\d[\d,]*', lambda m: ' ' + num2words(int(m[0].replace(',', ''))) + ' ', tok)
	t = unidecode(unicodedata.normalize('NFKC', t)).lower().replace('’', "'")
	return re.sub(r"[^a-z']+", '', t.replace('-', ' ').replace(' ', ''))

def read_text(path):
	verses = {}
	for line in open(path, encoding='utf-8'):
		if line.startswith('#'): continue
		f = line.rstrip('\n').split('\t')
		m = re.fullmatch(r'(\S+) (\d+)\.(\d+)', f[0])
		if m and len(f) > 2: verses.setdefault((m[1], int(m[2])), {})[int(m[3])] = tokens(f[2])
	return verses

# FA=en (default): wav2vec2 base, English letters (95M parameters, ~2.2x MMS_FA's speed;
# word starts within 100 ms of MMS's on Gen 1, Psa 23, Isa 40, Jhn 3 once '|' between words
# takes the pauses). FA=mms: MMS_FA, any language in Latin letters.
ENGLISH = os.environ.get('FA', 'en') == 'en'
bundle = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H if ENGLISH else torchaudio.pipelines.MMS_FA
SR = bundle.sample_rate
model = None

def emissions(wav):
	"""Log-probabilities, 20 ms frames, in 30 s windows with 2 s each side (wav2vec2's
	attention on a whole chapter wouldn't fit)."""
	hop, ctx, out = 30 * SR, 2 * SR, []
	with torch.inference_mode():
		for a in range(0, len(wav), hop):
			lo, hi = max(0, a - ctx), min(len(wav), a + hop + ctx)
			e, _ = model(torch.from_numpy(wav[lo:hi]).unsqueeze(0))
			e = e[0]
			f0 = round((a - lo) / 320); n = math.ceil((min(a + hop, len(wav)) - a) / 320)
			out.append(e[f0:f0 + n])
	e = torch.cat(out)
	e = torch.log_softmax(e, -1) if e.max() > 0 or e.min() > -1e-3 else e
	if ENGLISH:  # (a wildcard '*', as MMS_FA has: any letter)
		e = torch.cat([e, e[:, 1:].max(-1, keepdim=True).values], -1)
	return e

def align(wav, words):
	"""words: [str] (each non-empty), '*' allowed: [(start_frame, end_frame, score)]."""
	em = emissions(wav)
	if ENGLISH:
		lid = {c: i for i, c in enumerate(bundle.get_labels())}; lid['*'] = em.shape[1] - 1
		ids = [[lid[c] for c in w.upper() if c in lid] or [lid['*']] for w in words]
		sep = [lid['|']]  # (between words: a pause there is a pause, not the next word's first letter)
	else:
		d = bundle.get_dict()
		ids = [[d[c] for c in w if c in d] or [d['*']] for w in words]
		sep = []
	flat = torch.tensor(sum((w + sep for w in ids), [])[:-len(sep) or None], dtype=torch.int32)
	path, scores = torchaudio.functional.forced_align(em.unsqueeze(0), flat.unsqueeze(0), blank=0)
	spans = torchaudio.functional.merge_tokens(path[0], scores[0].exp())
	out, k = [], 0
	for w in ids:
		s = spans[k:k + len(w)]; k += len(w) + len(sep)
		out.append((s[0].start, s[-1].end, float(np.mean([math.log(max(x.score, 1e-9)) for x in s]))))
	return out, len(em)

def chapter(verses, flac, out):
	wav, sr = sf.read(flac, dtype='float32')
	assert sr == SR, flac
	words, where = ['*'], []  # (the reader's "Genesis chapter 1", music, ...)
	for v in sorted(verses):
		for j, t in enumerate(verses[v]):
			s = spoken(t)
			if s: where.append((v, j)); words.append(s)
	words.append('*')
	spans, frames = align(wav, words)
	spans = spans[1:-1]
	times = {v: [None] * len(verses[v]) for v in verses}
	for (v, j), (a, b, sc) in zip(where, spans):
		times[v][j] = [round(a * .02, 2), round(b * .02, 2), round(sc, 2)]
	flat = [(v, j) for v in sorted(verses) for j in range(len(verses[v]))]
	for i, (v, j) in enumerate(flat):  # (a word with no letters to align (rare): where the next starts)
		if times[v][j] is None:
			nxt = next((times[a][b] for a, b in flat[i + 1:] if times[a][b]), [frames * .02] * 2)
			times[v][j] = [nxt[0], nxt[0], -9]
	json.dump({'verses': {str(v): times[v] for v in sorted(times)}, 'seconds': round(len(wav) / SR, 2)}, open(out, 'w'))

def main():
	global model
	text, audio, outdir = sys.argv[1:4]
	only = set(sys.argv[4:])
	torch.set_num_threads(int(os.environ.get('THREADS', os.cpu_count())))
	# int8 linear layers: ~25% faster on CPU, word starts within 80 ms of float's (Genesis 1)
	model = torch.ao.quantization.quantize_dynamic(bundle.get_model(), {torch.nn.Linear}, dtype=torch.qint8)
	verses = read_text(text)
	os.makedirs(outdir, exist_ok=True)
	for f in sorted(os.listdir(audio)):
		m = re.fullmatch(r'BSB_(\d\d)_\w+_(\d{3})\.flac', f)
		if not m: continue
		key = (BOOKS[int(m[1]) - 1], int(m[2]))
		name = f'{key[0]} {key[1]}'
		out = os.path.join(outdir, name + '.json')
		if os.path.exists(out) or only and name not in only: continue
		if key not in verses: print('no text:', name, file=sys.stderr); continue
		chapter(verses[key], os.path.join(audio, f), out + '.part')
		os.replace(out + '.part', out)
		print(name, flush=True)

if __name__ == '__main__':
	main()
