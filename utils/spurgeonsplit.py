#!/usr/bin/env python3
"""Spurgeon's Treasury of David as swordcomtotsv.py makes it (each psalm one note,
at its first verse) into a note for each verse: its exposition, the quaint sayings
on it, the hints to preachers. What's on the whole psalm stays at verse 1; "Verses
2-4" is at the first of them, and says so.

Usage: spurgeonsplit.py <bible.tsv> <in.tsv> <out.tsv>
"""
import re, sys
BIBLE, IN, OUT = sys.argv[1:4]
last = {}
for l in open(BIBLE, encoding='utf-8'):
	m = re.match(r'psa (\d+)\.(\d+)\t', l)
	if m:
		last[int(m[1])] = max(last.get(int(m[1]), 0), int(m[2]))
SECT = [('EXPOSITION', ''), ('EXPLANATORY NOTES AND QUAINT SAYINGS', 'Explanatory Notes and Quaint Sayings'), ('HINTS TO THE VILLAGE PREACHER', 'Hints to the Village Preacher'), ('HINTS TO PREACHERS', 'Hints to the Village Preacher')]
words = lambda h: len(re.sub(r'<[^>]+>', ' ', h).split())
out, n = [], 0
for l in open(IN, encoding='utf-8'):
	k, *f = l.rstrip('\n').split('\t')
	m = re.match(r'psa (\d+)\.1$', k)
	if not m:
		out.append(l)
		continue
	head, h = f
	c, v, sect, notes, dropped = int(m[1]), 1, 0, {}, 0
	name = head.rsplit(' ', 1)[0]
	add = lambda p: notes.setdefault(v, {}).setdefault(sect, []).append(p)
	for p in re.findall(r'<h4>.*?</h4>|<p>.*?</p>', h):
		t = re.sub(r'<[^>]+>', '', p).strip()
		if p.startswith('<h4>'):
			s = next(((i, a) for i, (a, _) in enumerate(SECT) if t.startswith(a)), None)
			if s:
				sect, v = min(s[0], 2), 1 if s[0] else v
				more = t[len(s[1]):].strip(' .')
				dropped += words(p) - words(more)
				if more:
					add(f'<p>{more}</p>')
			else:
				v = 1
				add(p)
			continue
		m = re.match(r'(?:<[bi]>)*\s*(?:Verses?|Vers?)\b\.?\s*(\d+)', p[3:])
		if m and (p.startswith('<p><b>') or re.match(r'(?:Verses?|Vers?)\.? \d[\d ,and&–-]*(?:\.|—|<|\()', t)):
			v = max(1, min(int(m[1]), last[c]))
		elif re.match(r'(Whole Psalm|Title)\b', t):
			v = 1
		add(p)
	got = 0
	for v in sorted(notes):
		x = ''.join((f'<h4>{SECT[s][1]}</h4>' if s else '') + ''.join(notes[v][s]) for s in sorted(notes[v]))
		got += words(x) - sum(words(SECT[s][1]) for s in notes[v] if s)
		out.append(f'psa {c}.{v}\t{name} {c}:{v}\t{x}\n')
		n += 1
	assert got == words(h) - dropped, (c, got, words(h), dropped)
open(OUT, 'w', encoding='utf-8').writelines(out)
print(OUT, n, 'notes')
