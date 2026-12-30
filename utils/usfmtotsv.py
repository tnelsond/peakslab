#!/usr/bin/env python3
"""A Bible in USFM (eBible's: a file a book) into a peakslab text .tsv, a verse a line:
"gen 1.1<TAB>@Genesis 1:1<TAB>text", "¶ " where a paragraph starts, a psalm's title before its
first verse. Footnotes, cross references and word tags are left out.

Usage: usfmtotsv.py <dir> <names.tsv> <out.tsv> <priority> <desc>
  names.tsv  a peakslab Bible in the same language, for the books' names
"""
import glob, os, re, sys
DIR, NAMES, OUT, PRIORITY, DESC = sys.argv[1:6]
CODE = {'SNG': 'sol', 'EZK': 'eze', 'JOL': 'joe', 'NAM': 'nah', 'MRK': 'mar', 'JHN': 'joh', 'PHP': 'phi', 'JAS': 'jam', '1JN': '1jo', '2JN': '2jo', '3JN': '3jo'}
names = {}
for l in open(NAMES, encoding='utf-8'):
	m = re.match(r'(\S+) \d+\.\d+\t@(.*?) \d+:\d+\t', l)
	if m: names.setdefault(m[1], m[2])
books = {}
for f in glob.glob(os.path.join(DIR, '*.usfm')):
	s = open(f, encoding='utf-8-sig').read()
	b = re.search(r'\\id (\w+)', s)[1]; b = CODE.get(b, b.lower())
	if b not in names: continue
	s = re.sub(r'\\(f|x)\b.*?\\\1\*', '', s, flags=re.S)
	s = re.sub(r'\\\+?w ([^|\\]*)(\|[^\\]*)?\\\+?w\*', r'\1', s)
	c, v, para, title, rows = 0, None, False, '', []
	for m in re.finditer(r'\\(\+?[a-z]+\d*\*?) ?([^\\]*)', s):
		t, x = m[1], re.sub(r'\s+', ' ', m[2])
		if t == 'c': c, v, title = int(x), None, ''
		elif t == 'v':
			n = re.match(r'(\d+)(?:-(\d+))?\s*(.*)', x, re.S); v = int(n[1])
			rows.append([c, v, int(n[2] or v), ('¶ ' if para else '') + (title.strip() + ' ' if title else '') + n[3]]); para, title = False, ''
		elif t == 'd':
			title += x; v = None
		elif t in ('p', 'm', 'pi1', 'nb') or re.fullmatch(r'q\d?', t):
			para = para or t in ('p', 'pi1')
			if v and x.strip(): rows[-1][3] += (' ¶ ' if t in ('p', 'pi1') else ' ') + x; para = False
		elif t in ('it', '+it', 'it*', '+it*', 'w*'):
			if v: rows[-1][3] += x
	books[b] = rows
n = 0
with open(OUT, 'w', encoding='utf-8') as o:
	o.write(f'#desc\t{DESC}\n#priority\t{PRIORITY}\n#lang\tmono\n#no sort\n')
	for b in names:
		for c, v, z, x in books.get(b, []):
			x = re.sub(r'\s+', ' ', x).strip().replace('@', '@@').replace('^', '^^')
			if x.strip('¶ '): o.write(f'{b} {c}.{v}\t@{names[b]} {c}:{v}{f"–{z}" if z > v else ""}\t{x}\n'); n += 1
print(OUT, n, 'verses,', len(books), 'books', file=sys.stderr)
