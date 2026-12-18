#!/usr/bin/env python3
"""A chapter's read-along timing file, from align.py's json, as app.js readTimes reads it.

  times.py json_dir out_dir text_name      (out_dir/"gen 1 en-bsb.times", ...)

Varints: for each verse from verse 1 its number of words, then for each word its start after
the last word's start, in 20 ms units, and, when it doesn't run on to the next word, a 0 and its
length. The reader takes a 0 after a word as that end, so a word is given its end whenever what
follows it would be a 0 (a word starting in the same 20 ms, a verse with no words).
"""
import json, os, sys

GAP = 3  # (20 ms units: a pause this long or more ends the word before it)

def varint(n):
	out = bytearray()
	while True:
		b = n & 127; n >>= 7
		out.append(b | (128 if n else 0))
		if not n: return out

def encode(verses):
	n = max(map(int, verses)) if verses else 0
	vs = [[(round(a * 50), max(round(b * 50), round(a * 50))) for a, b, _ in verses.get(str(v), [])] for v in range(1, n + 1)]
	out, t = bytearray(), 0
	for i, ws in enumerate(vs):
		out += varint(len(ws))
		for j, (s, e) in enumerate(ws):
			s = max(s, t)
			out += varint(s - t)
			t = s
			if j + 1 < len(ws): nxt, zero = ws[j + 1][0], max(ws[j + 1][0], t) == t  # (its delta)
			elif i + 1 < len(vs): nxt, zero = next((w[0][0] for w in vs[i + 1:] if w), None), not vs[i + 1]  # (the next verse's count)
			else: nxt, zero = None, False
			if nxt is None or nxt - e >= GAP or zero:
				out += b'\0' + varint(max(e - s, 0))
	return bytes(out)

def decode(b):
	"""app.js readTimes, for checking: (first, starts, ends) in 10 ms frames."""
	at, t, first, starts, ends = 0, 0, [], [], []
	def num():
		nonlocal at
		n = s = 0
		while True:
			c = b[at]; at += 1; n |= (c & 127) << s; s += 7
			if c < 128: return n
	while at < len(b):
		first.append(len(starts))
		for _ in range(num()):
			t += num() * 2; starts.append(t)
			if at < len(b) and b[at] == 0:
				at += 1; ends.append(t + num() * 2)
			else: ends.append(0)
	first.append(len(starts))
	return first, starts, ends

def main():
	src, out, name = sys.argv[1:4]
	os.makedirs(out, exist_ok=True)
	for f in sorted(os.listdir(src)):
		if not f.endswith('.json'): continue
		d = json.load(open(os.path.join(src, f)))['verses']
		b = encode(d)
		first, starts, ends = decode(b)  # (what the app will read: each verse's words, and their starts)
		n = max(map(int, d))
		want = [len(d.get(str(v), [])) for v in range(1, n + 1)]
		got = [first[i + 1] - first[i] for i in range(len(first) - 1)]
		assert got == want, (f, got[:5], want[:5])
		flat = [round(a * 50) * 2 for v in range(1, n + 1) for a, _, _ in d.get(str(v), [])]
		assert all(abs(x - y) <= 2 or y < x for x, y in zip(starts, flat)), f
		open(os.path.join(out, f[:-5] + ' ' + name + '.times'), 'wb').write(b)

if __name__ == '__main__':
	main()
