#!/usr/bin/env python3
"""Which animals each chapter of the Bible has, for Swipe's pets (swipe/palace-src.js, HAS): three letters a chapter
(18 bits, 6 a letter), a book's chapters together, the books in order with commas between.

Usage: chapterbeasts.py dict_src/english/bible/text/en-bsb.tsv
"""
import re, sys
KINDS = [  # (in the order of BEAST_KEYS there)
	('O', r'ox|oxen|bulls?|calf|calves|heifers?|cows?|cattle|herds?'), ('G', r'goats?|rams?|rams’'), ('D', r'deer|doe|gazelles?|ibex|antelopes?'),
	('S', r'sheep|lambs?|ewes?|flocks?|fleece'), ('B', r'birds?|eagles?|doves?|pigeons?|ravens?|sparrows?|vultures?|hawks?|ostrich(?:es)?|hens?|rooster|quail|wings'),
	('L', r'lions?|lioness|cubs?'), ('N', r'serpents?|snakes?|dragons?|vipers?|cobras?|adders?|lizards?'), ('A', r'donkeys?|mules?|colts?'),
	('H', r'horses?|horsemen|chariots?'), ('C', r'camels?'), ('F', r'fish|fishes|whales?'), ('I', r'locusts?|bees|ants?|hornets?|flies|gnats|grasshoppers?|moths?|worms?|scorpions?|spiders?')]
# (told by hand: "bears" is mostly the verb, and Leviathan goes by Rahab and the monster of the deep too)
BY_HAND = {'R': '1sa17 2sa17 2ki2 job9 job38 pro17 pro28 isa11 isa59 lam3 dan7 hos13 amo5 rev13', 'V': 'job3 job7 job9 job26 job41 psa74 psa89 psa104 isa27 isa51 eze29 eze32'}
B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
books, count = {}, {k: 0 for k, _ in KINDS}
for line in open(sys.argv[1], encoding='utf-8'):
	m = re.match(r'([0-9a-z]{3}) (\d+)\.\d+\t', line)
	if m: books.setdefault(m[1], {}).setdefault(int(m[2]), []).append(re.sub(r'<[^>]*>', '', line.split('\t')[-1]))
out = []
for b, cs in books.items():
	s = ''
	for c in range(1, max(cs) + 1):
		t, n = ' '.join(cs.get(c, [])), 0
		for i, (k, r) in enumerate(KINDS):
			if re.search(r'\b(?:%s)\b' % r, t): n |= 1 << i; count[k] += 1
		for i, (k, at) in enumerate(BY_HAND.items(), len(KINDS)):
			if f'{b}{c}' in at.split(): n |= 1 << i; count[k] = count.get(k, 0) + 1
		s += B64[n >> 12] + B64[n >> 6 & 63] + B64[n & 63]
	out.append(s)
print(','.join(out)); print(len(books), list(books)[:3], sum(len(s) // 3 for s in out), sum(1 for s in out for i in range(0, len(s), 3) if s[i:i + 3] != 'AAA'), count, file=sys.stderr)
