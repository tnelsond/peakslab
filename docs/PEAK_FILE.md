# Peak file

The peak format is basically a tsv file with tags (for substitutions, like a mini dictionary) and 3 indexes at the beginning. Very simple.
(The first index set must be strictly linear to make data extraction simple, thus the lines are sorted in the generator so that the index is linear)

These peak files are then compressed with misa77 (level 13, its entropy-coded format), `.peak.m77`: about zstd -19's size, decoding 2-3x faster. The Peak core has a misa77 decoder built in (utils/misa77/peakdec.cpp).

## Peak Header
<table>
<tr><td>binarybyte: 0x0</td><td colspan="3">magicnum[3]: 0xF2,0xFC,0xF3</td><td colspan="4">magicstr[4]: 'P' 'e' 'a' 'k'</td></tr>
<tr><td colspan="2">uint16_t version: 0x2</td><td>features: FLAGS (SLAB)</td><td>btagdef_idx</td><td>btag_idx</td><td>btag1</td><td>btag2</td><td>bline_idx</td></tr>
<tr><td colspan="4">tagdef_idx_start</td><td colspan="4">tagdef_idx_len</td></tr>
<tr><td colspan="4">tagdef_start</td><td colspan="4">tagdef_len</td></tr>
<tr><td colspan="4">tag_idx_start</td><td colspan="4">tag_idx_len</td></tr>
<tr><td colspan="4">tag_start</td><td colspan="4">tag_len</td></tr>
<tr><td colspan="4">line_idx_start</td><td colspan="4">line_idx_len</td></tr>
<tr><td colspan="4">line_start</td><td colspan="4">line_len</td></tr>
<tr><td colspan="4">idx2_start</td><td colspan="4">idx2_len</td></tr>
<tr><td colspan="4">idx3_start</td><td colspan="4">idx3_len</td></tr>
</table>

- After this header the data can be organized in any order because the header has offsets to all the points. But peakgen generates data in this order:

	- tagdef_idx
	- tagdef
	- tag_idx
	- tag
	- idx2 (you can mark something to be added to this index by putting a '@' before the word. If you want to use an actuall @ in your tsv, double it to escape the index.)
	- idx3 (Same thing as idx2 but we use ^ instead.)
	- line_idx (Main indexes)
	- tsv file or binary slabs

# Slab Format
 
The slab format is just like the peak format with a tab delimited header, however that header is ended by a null character to signify the start of binary data.

# Generate

There's an <a href="https://peakslab.org/peakgen.html">online version of the PeakSlab Generator</a> because I hate when a dictionary converter stops working or has 100 dependencies and you can't compile it any more without rewriting it. It makes Peak files from a .tsv and Slab files from a folder (drop it on the page, or choose it).

[Docs on Generating Peak files](GENERATE_PEAK_FILE.md)
