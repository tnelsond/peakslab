#!/usr/bin/env python3
"""The Treasury of Scripture Knowledge, Enhanced (Timothy S. Morton's TSKe, its e-Sword module: SQLite, notes in
RTF) into a peakslab Bible note .tsv (#collapsed). A paragraph for each phrase of the verse, "<p><b>gave</b>
<p-a>Joh 1.14</p-a>; <p-a>Rom 5.10</p-a>–12</p>"; the last, "Reciprocal", the verses that point here, each with the
phrase of its own that does. Its copyright notice, which has to go with it, is an entry of its own.

Usage: tsketotsv.py <TSKe.cmtx> <bible.tsv> <out.tsv> <priority> <desc> <notice.txt>
"""
import re, sqlite3, sys
from html import escape
SRC, BIBLE, OUT, PRIORITY, DESC, NOTICE = sys.argv[1:7]
names = {}
for l in open(BIBLE, encoding='utf-8'):
	m = re.match(r'(\S+) \d+\.\d+\t@(.*?) \d+:\d+\t', l)
	if m: names.setdefault(m[1], m[2])
CODES = list(names)
SHORT = {'jhn': 'joh', 'mrk': 'mar', 'php': 'phi', 'jas': 'jam', 'sng': 'sol', 'son': 'sol', 'ezk': 'eze', 'jol': 'joe', 'nam': 'nah', '1jn': '1jo', '2jn': '2jo', '3jn': '3jo', 'jdg': 'jdg', 'plm': 'phm', 'rth': 'rut'}
FONT = {'1': 'cp1253', '2': 'cp1255'}
unknown = {}
def code(s):
	k = SHORT.get(s.lower(), s.lower())
	if k not in names: unknown[s] = unknown.get(s, 0) + 1; return None
	return k[:2].upper() + k[2:] if k[0].isdigit() else k.capitalize()
def text(rtf):
	"""RTF to text: \x01 a new paragraph, \x02 … \x03 bold"""
	out, stack, st = [], [], {'f': '0', 'b': False}
	i = 0
	for m in re.finditer(r"\\'([0-9a-f]{2})|\\u(-?\d+)\??|\\([a-z]+)(-?\d+)? ?|\\([^a-z])|([{}])|([^\\{}]+)", rtf):
		if m[1]: out.append(bytes([int(m[1], 16)]).decode(FONT.get(st['f'], 'cp1252'), 'replace'))
		elif m[2]: out.append(chr(int(m[2]) % 65536))
		elif m[3]:
			if m[3] in ('par', 'line'): out.append('\x01')
			elif m[3] == 'tab': out.append(' ')
			elif m[3] == 'f': st['f'] = m[4]
			elif m[3] == 'b':
				on = m[4] != '0'
				if on != st['b']: out.append('\x02' if on else '\x03'); st['b'] = on
		elif m[5]: out.append({'~': ' ', '_': '-'}.get(m[5], m[5] if m[5] in '\\{}' else ''))
		elif m[6] == '{': stack.append(dict(st))
		elif m[6]:
			was = stack.pop() if stack else {'f': '0', 'b': False}
			if st['b'] and not was['b']: out.append('\x03')
			st = was
		else: out.append(m[7].replace('\r', '').replace('\n', ''))
	return ''.join(out)
def link(m):
	b = code(m[1])
	return f'<p-a>{b} {m[2]}.{m[3]}</p-a>' + (f'–{m[4]}' if m[4] else '') if b else f'{m[1]} {m[2]}:{m[3]}'
def html(rtf):
	ps = []
	for p in text(rtf).split('\x01'):
		p = escape(re.sub(r'\s+', ' ', p).strip(), quote=False).replace('@', '@@').replace('^', '^^')
		rec = p.startswith('\x02Reciprocal:')
		p = re.sub(r'\x02([^\x03]*?):?\s*\x03', lambda m: f'<b>{m[1]}</b>' if m[1].strip() else '', p).replace('\x02', '').replace('\x03', '')
		p = re.sub(r'\b([1-3]?[A-Za-z]{2,3})_(\d+):(\d+)(?:-(\d+)(?!:))?', link, p)
		if rec: p = re.sub(r'\s*(<p-a>)', r'; \1', p).replace('</b>; ', '</b> ').replace('</p-a> - General', '</p-a>').replace('</p-a> - ', '</p-a> ')
		if re.sub(r'<[^>]*>', '', p).strip(): ps.append(f'<p>{p}</p>')
	return ps
db = sqlite3.connect(f'file:{SRC}?mode=ro', uri=True)
n = 0
with open(OUT, 'w', encoding='utf-8') as o:
	o.write(f'#desc\t{DESC}\n#priority\t{PRIORITY}\n#lang\tmono\n#no sort\n#collapsed\n')
	o.write('tske\t@The Treasury of Scripture Knowledge, Enhanced\t' + ''.join(f'<p>{escape(p)}</p>' for p in open(NOTICE, encoding='utf-8').read().split('\n') if p.strip()) + '\n')
	books = {b: t for b, t in db.execute('SELECT Book, Comments FROM Books')}
	chaps = {(b, c): t for b, c, t in db.execute('SELECT Book, Chapter, Comments FROM Chapters')}
	was = None
	for b, c, v, t in db.execute('SELECT Book, ChapterBegin, VerseBegin, Comments FROM Verses ORDER BY 1, 2, 3'):
		k, first = CODES[b - 1], was != (b, c)
		if first and (not was or was[0] != b) and books.get(b): o.write(f'{k}\t@{names[k]}\t{''.join(html(books[b]))}\n')
		if first and chaps.get((b, c)): o.write(f'{k} {c}\t@{names[k]} {c}\t{''.join(html(chaps[b, c]))}\n')
		was = (b, c)
		ps = html(t)
		if (b, c, v) == (1, 1, 1) and '>Num 1.21<' in ps[0]: ps = ps[1:] # (v1.2 begins with a list, on no word of the verse, that has nothing to do with it; the original TSK hasn't it)
		h = ''.join(ps)
		if h: o.write(f'{k} {c}.{v}\t@{names[k]} {c}:{v}\t{h}\n'); n += 1
print(OUT, n, 'verses; books not known:', unknown, file=sys.stderr)
