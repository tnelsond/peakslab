#!/usr/bin/env python3
"""Every word's start in an audio Bible, in one small file: what Swipe needs to begin a verse of its streamed sound before the
slab with its own timing is on the device.  wordstarts.py <folder of gen-1.times ...> <out.starts>

Gzipped: a line with each book and how many chapters it has ("gen 50 exo 40 ..."); each chapter's number of verses and of words
in each; then each word's start, in 20 ms, from the one before it (from 0 at a chapter's beginning). Numbers are varints.
The .times are as in the slabs (a verse's number of words, then each word's start and, after a 0, its end where it isn't the next's start)."""
import gzip, os, sys

CANON = 'gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sol isa jer lam eze dan hos joe amo oba jon mic nah hab zep hag zec mal mat mar luk joh act rom 1co 2co gal eph phi col 1th 2th 1ti 2ti tit phm heb jam 1pe 2pe 1jo 2jo 3jo jud rev'.split()

def read(b):
    at, verses = 0, []
    def num():
        nonlocal at
        n = s = 0
        while True:
            c = b[at]; at += 1; n |= (c & 127) << s; s += 7
            if c < 128: return n
    while at < len(b):
        v = []
        for _ in range(num()):
            v.append(num())
            if at < len(b) and not b[at]: at += 1; num()
        verses.append(v)
    return verses

def put(n, o):
    while n > 127: o.append(n & 127 | 128); n >>= 7
    o.append(n)

src, out = sys.argv[1:]
books, counts, starts = [], bytearray(), bytearray()
for b in CANON:
    c = 0
    while os.path.exists(f := f'{src}/{b}-{c + 1}.times'):
        c += 1; vs = read(open(f, 'rb').read()); put(len(vs), counts)
        for v in vs:
            put(len(v), counts)
            for s in v: put(s, starts)
    if c: books.append(f'{b} {c}')
z = gzip.compress(' '.join(books).encode() + b'\n' + counts + starts, 9, mtime=0)
open(out, 'wb').write(z)
print(len(books), 'books,', len(z), 'bytes')
