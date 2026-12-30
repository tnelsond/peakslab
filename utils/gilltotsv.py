#!/usr/bin/env python3
"""A commentary from the Free Use Bible API (bible.helloao.org: /api/c/john-gill/complete.json) into a
peakslab Bible note .tsv (#collapsed), like swordcomtotsv.py's: a verse's note an entry, a book's introduction under its code.

Usage: gilltotsv.py <complete.json> <bible.tsv> <out.tsv> <priority> <desc>
  bible.tsv  a peakslab Bible in English: each book's name
"""
import json, os, re, sys
from html import escape
SRC, BIBLE, OUT, PRIORITY, DESC = sys.argv[1:6]
CODE = {'SNG': 'sol', 'EZK': 'eze', 'JOL': 'joe', 'NAM': 'nah', 'MRK': 'mar', 'JHN': 'joh', 'PHP': 'phi', 'JAS': 'jam', '1JN': '1jo', '2JN': '2jo', '3JN': '3jo'}
names = {}
for l in open(BIBLE, encoding='utf-8'):
	m = re.match(r'(\S+) \d+\.\d+\t@(.*?) \d+:\d+\t', l)
	if m: names.setdefault(m[1], m[2])
def html(t):
	t = escape(t, quote=False).replace('@', '@@').replace('^', '^^')
	return ''.join(f'<p>{p}</p>' for p in (re.sub(r'\s+', ' ', p).strip() for p in re.split(r'\n\s*\n', t)) if p)
n = 0
with open(OUT, 'w', encoding='utf-8') as o:
	o.write(f'#desc\t{DESC}\n#priority\t{PRIORITY}\n#lang\tmono\n#no sort\n#collapsed\n')
	for b in json.load(open(SRC, encoding='utf-8'))['books']:
		k = CODE.get(b['id'], b['id'].lower()); name = names[k]
		if b.get('introduction'): o.write(f'{k}\t@{name}\t{html(b["introduction"])}\n')
		for c in b['chapters']:
			c = c['chapter']
			if c.get('introduction'): o.write(f'{k} {c["number"]}.1\t@{name} {c["number"]}\t{html(c["introduction"])}\n')
			for x in c['content']:
				h = html('\n\n'.join(y for y in x['content'] if isinstance(y, str)))
				if h: o.write(f'{k} {c["number"]}.{x["number"]}\t@{name} {c["number"]}:{x["number"]}\t{h}\n'); n += 1
print(OUT, n, 'notes', file=sys.stderr)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fixbiblerefs
fixbiblerefs.fix_file(OUT)
