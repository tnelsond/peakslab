#!/usr/bin/env python3
"""Khmer text's words marked: a zero width space (U+200B) between each two words, in place.

Each run of Khmer (between spaces and punctuation) is cut into its likeliest words, syllable by syllable (never
inside one), each word as likely as it's common (first in the text's own marks, where it has them; then in the
text as cut, twice). The words: Headley's (km-h97) and Chuon Nath's (km-nath2022) headwords, and the Khmer the
Bible's own Strong's dictionary (km-strongs) gives each Hebrew and Greek word (its names: ម៉ូអាប់, បេថ្លេហិម).
What none has: its syllables kept together, one word. The text's own marks are dropped first and made again.

Usage: kmzwsp.py [--test] FILE.tsv...   (the text: fields after the second tab; --test: how its own marks,
where it has them, compare with these, and nothing written)
"""
import re, sys, os, math
from collections import Counter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dict_src', 'khmer')
ZW = '​'
# A syllable: a consonant or independent vowel, its subscripts and marks
SYL = re.compile(r'[ក-ឳ](?:្[ក-ឳ]|[ា-៓៝])*')
RUN = re.compile(r'(?:[ក-ឳ](?:្[ក-ឳ]|[ា-៓៝])*|' + ZW + ')+')

WORD = re.compile(r'(?:[ក-ឳ](?:្[ក-ឳ]|[ា-៓៝])*)+')

def headwords():
	words = set()
	for f in ['dict/km-h97.tsv', 'dict/km-nath2022.tsv']:
		for l in open(os.path.join(ROOT, f), encoding='utf-8'):
			if l.startswith('#'): continue
			for w in re.split(r'[\s.…!—–\-]+', l.split('\t', 1)[0]): # (… ក៏ … ដែរ: its words)
				if WORD.fullmatch(w) and not re.fullmatch(r'[ក-ឳ]', w): words.add(w) # (not a letter's entry: ក, ម)
	# The Bible's own words for each Hebrew and Greek word (its names): each that isn't another of them with a
	# word before or after it (ម៉ូអាប់, not ស្រុកម៉ូអាប់)
	bible, names = set(), set()
	for l in open(os.path.join(ROOT, 'bible/dict/km-strongs.tsv'), encoding='utf-8'):
		if l.startswith('#'): continue
		fs = l.rstrip('\n').split('\t')
		name = re.search(r'</i>\s*[A-Z]', fs[1]) # (its English: a name, Moab)
		for f in fs[1:]:
			for w in re.sub(r'<[^>]*>|@', ' ', f).split():
				if WORD.fullmatch(w): bible.add(w); name and names.add(w)
	sounds = lambda w: len([x for x in SYL.findall(w) if not re.fullmatch(r'[ក-ឳ]', x)]) # (its syllables, a final consonant not one)
	def compound(w):
		s = SYL.findall(w)
		for i in range(1, len(s)):
			a, b = ''.join(s[:i]), ''.join(s[i:])
			if a == 'ព្រះ': continue # (ព្រះ before a word: one word, honorific: ព្រះអម្ចាស់, ព្រះវិញ្ញាណ)
			if (a in bible and sounds(a) > 1 and (b in bible or b in words)) or (b in bible and sounds(b) > 1 and a in words): return True # (a name of one syllable, אֵל: not)
		return False
	global NAMES
	NAMES = {w for w in names if not compound(w)} # (one word, even if its sounds are words: ម៉ូ|អាប់)
	return words | {w for w in bible if not compound(w)}

NAMES = set()
WORDS = headwords()
MAXSYL = 8

COST = {} # a word's cost: -log of how often it's a word (train)
UNKNOWN = 0.0 # a syllable no word has

def cut(run):
	"""A run of Khmer syllables: its likeliest words (the commonest; what no dictionary has, its syllables together)"""
	s = SYL.findall(run)
	n = len(s)
	best = [(0.0, [])] + [None] * n # best[i]: (cost, [(word, known)]) for s[:i]
	for i in range(n):
		c0, ws = best[i]
		for j in range(i + 1, min(n, i + MAXSYL) + 1):
			w = ''.join(s[i:j])
			if w in WORDS:
				c = c0 + COST[w]
				if best[j] is None or c < best[j][0]: best[j] = (c, ws + [(w, True)])
		# not a word: one syllable, joined to the unknown before it (a lone consonant: to the word before, its last sound)
		join = ws and (not ws[-1][1] or re.fullmatch(r'[ក-ឳ]', s[i]))
		c = (c0 + UNKNOWN, ws[:-1] + [(ws[-1][0] + s[i], False)] if join else ws + [(s[i], False)])
		if best[i + 1] is None or c[0] < best[i + 1][0]: best[i + 1] = c
	return [w for w, _ in best[n][1]]

def train(texts, rounds=2):
	"""How often each word is one: first in the words the texts' own marks set apart, then in the texts as cut"""
	global UNKNOWN
	def costs(count):
		total = sum(count.values()) + .5 * len(WORDS)
		COST.update({w: -math.log((count[w] + .5) / total) for w in WORDS})
		# A dictionary's phrase (its words all common words: ជឿ|លើ) one word only where the marks make it one: else
		# no likelier than its words
		for w in sorted(WORDS - seen, key=len):
			s = SYL.findall(w)
			if len(s) < 2: continue
			best = [0.0] + [math.inf] * len(s)
			for i in range(len(s)):
				for j in range(i + 1, len(s) + 1):
					x = ''.join(s[i:j])
					if x != w and x in seen: best[j] = min(best[j], best[i] + COST[x]) # (its words common ones: ឡក|ឡាយ, rare alone, not: ឡកឡាយ)
			if best[-1] < math.inf: COST[w] = max(COST[w], best[-1] + .5)
		return -math.log(.5 / total) + 2
	count = Counter(t for x in texts if x.count(ZW) >= 5 for t in re.split(r'[^ក-៝]+', x.replace(ZW, ' ')) if t in WORDS)
	seen = {w for w, n in count.items() if n >= 3} | NAMES # (a phrase the marks keep whole now and then)
	UNKNOWN = costs(count)
	for _ in range(rounds):
		count = Counter(w for x in texts for m in RUN.finditer(x) for w in cut(m[0].replace(ZW, '')) if w in WORDS)
		UNKNOWN = costs(count)

def mark(text):
	return RUN.sub(lambda m: ZW.join(cut(m[0].replace(ZW, ''))), text)

def _split(r, ks):
	out, a = [], 0
	for k in sorted(ks): out.append(r[a:k]); a = k
	return out + [r[a:]]

if __name__ == '__main__':
	test = '--test' in sys.argv
	for path in [a for a in sys.argv[1:] if not a.startswith('--')]:
		lines = open(path, encoding='utf-8').read().split('\n')
		rows = [(i, l.split('\t')) for i, l in enumerate(lines) if not l.startswith('#') and l.count('\t') >= 2]
		train(['\t'.join(f[2:]) for _, f in rows])
		st = Counter()
		for i, f in rows:
			text = '\t'.join(f[2:])
			if not test: lines[i] = '\t'.join(f[:2] + [mark(text)]); continue
			if text.count(ZW) < 5: continue # (its own marks: only where a verse has them)
			for m in RUN.finditer(text):
				r = m[0].replace(ZW, '')
				x = {sum(map(len, m[0].split(ZW)[:k + 1])) for k in range(m[0].count(ZW))} - {0, len(r)}
				y = {sum(map(len, cut(r)[:k + 1])) for k in range(len(cut(r)) - 1)}
				st['theirs'] += len(x); st['mine'] += len(y); st['both'] += len(x & y)
				if x - y and st['shown'] < 25 and len(r) < 40:
					st['shown'] += 1
					print('  theirs', '|'.join(_split(r, x)), '  mine', '|'.join(_split(r, y)))
		if test: print(path, dict(st), 'of theirs found: %.1f%%, of mine theirs: %.1f%%' % (100 * st['both'] / max(1, st['theirs']), 100 * st['both'] / max(1, st['mine'])))
		else: open(path, 'w', encoding='utf-8').write('\n'.join(lines))
