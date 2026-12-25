comma := ,
# misa77 (utils/misa77), the dictionaries' compression: peakenc.cpp in peakgen, peakdec.cpp in peak.wasm and the native tools
MISA77_SRC := $(shell find utils/misa77/src utils/misa77/include utils/misa77/shim -type f) utils/misa77/peakdec.cpp utils/misa77/peakdec.h
MISA77_FLAGS = -std=c++20 -Iutils/misa77/src -Iutils/misa77/include -fno-exceptions -fno-rtti -DNDEBUG
# A language's font (dict_src/khmer/battambang.ttf): a .woff2 of just its script's
# characters (FONT_CHARS), which the app uses on that language's pages
FONTS := $(patsubst dict_src/%.ttf,%.woff2,$(wildcard dict_src/*/*.ttf))
all : peakgen peakgen.wasm sw.js peak.wasm peak 404.html peakworker.js peakgen.html $(WB_FILES) $(SWIPE_FILES) $(FONTS) files.json

khmer/battambang.woff2: FONT_CHARS = U+1780-17FF,U+19E0-19FF,U+200B-200D,U+25CC
$(FONTS): %.woff2: dict_src/%.ttf
	pyftsubset $< --unicodes='$(or $(FONT_CHARS),*)' --layout-features='*' --no-hinting --desubroutinize --output-file=$*.sub.ttf
	woff2_compress $*.sub.ttf
	mv $*.sub.woff2 $@
	rm $*.sub.ttf
	./createmeta.sh $@
	$(MAKE) filelist

# Find .tsv files - clean paths without leading ./
# A big file split into x.tsv.1, x.tsv.2, ... (see utils/splittsv.sh) is listed
# by its first part and built as one dictionary
TSV_FILES := $(shell find dict_src -name '*.tsv' -o -name '*.tsv.1' 2>/dev/null | sort)

# Map dict_src/<lang>/... to meta/<lang>/...
META_FILES := $(patsubst dict_src/%.tsv,meta/%.meta,$(patsubst dict_src/%.tsv.1,meta/%.meta,$(TSV_FILES)))

# An aux (media) slab is a directory of files with its description in zzz.meta,
# e.g. dict_src/khmer/aux/km-audio/ -> khmer/aux/km-audio.slab
SLAB_DIRS := $(patsubst %/zzz.meta,%,$(shell find dict_src -name zzz.meta 2>/dev/null | sort))
SLAB_META_FILES := $(patsubst dict_src/%,meta/%.meta,$(SLAB_DIRS))

# The core files (404.html, peak.wasm, ...) too, so a rebuilt app reaches the service worker
# The workbench (workbench/: 👍 or 👎 for questionable Khmer sense words, on the
# engine). Its 404.html is index.html (the service worker serves a directory's
# 404.html, GitHub Pages its index.html); its list, data/review.json, is
# dictworking/synsets/verify/review.py's
WB_FILES := workbench/404.html workbench/wb.js workbench/data/review.json
WB_META := $(WB_FILES:%=meta/%.meta)
workbench/404.html: workbench/index.html
	cp $< $@
workbench/index.html: workbench/index-src.html utils/minify.mjs
	node utils/minify.mjs $< $@
workbench/wb.js: workbench/wb-src.js utils/minify.mjs
	node utils/minify.mjs $< $@
$(WB_META): meta/%.meta: %
	./createmeta.sh $<

# Swipe (swipe/: the Bible a passage a card, swipe right when read, left for another book; on the engine).
# Like the workbench, its 404.html is its index.html. Its comments server is utils/swipe-server/.
SWIPE_FILES := swipe/404.html swipe/swipe.js swipe/themes.js swipe/i18n.js
SWIPE_META := $(SWIPE_FILES:%=meta/%.meta)
swipe/404.html: swipe/index.html
	cp $< $@
# The pages and scripts are minified from their *-src.* beside them (edit those; make)
swipe/index.html: swipe/index-src.html utils/minify.mjs
	node utils/minify.mjs $< $@
swipe/%.js: swipe/%-src.js utils/minify.mjs
	node utils/minify.mjs $< $@
peakworker.js: peakworker-src.js utils/minify.mjs
	node utils/minify.mjs $< $@ --toplevel
peakgen.html: peakgen-src.html utils/minify.mjs
	node utils/minify.mjs $< $@
$(SWIPE_META): meta/%.meta: %
	./createmeta.sh $<

files-src.json: meta peakgen $(META_FILES) $(SLAB_META_FILES) $(WB_META) $(SWIPE_META) $(wildcard $(FONTS:%=meta/%.meta)) $(filter-out meta/files.json.meta,$(wildcard meta/*.meta)) abbreviations.json
	./createdictlist.sh

files.json: files-src.json
	node utils/minifyjson.mjs files-src.json > files.json

# Just the list again, from the metas as they are (no peakgen, no dictionary
# rebuilt): for an app file (404.html, peak.wasm, ...) with a new timestamp
filelist:
	./createdictlist.sh
	node utils/minifyjson.mjs files-src.json > files.json
.PHONY: filelist

# Rule: each .meta depends on its source (x.tsv, or every part x.tsv.1, x.tsv.2, ...)
# so editing a source rebuilds it. A newer peakgen alone doesn't rebuild anything,
# the recipe checks the sources itself.
.SECONDEXPANSION:
$(META_FILES): peakgen $$(wildcard $$(patsubst meta/%.meta,dict_src/%.tsv,$$@) $$(patsubst meta/%.meta,dict_src/%.tsv.[0-9]*,$$@))
	@base=$(patsubst meta/%.meta,dict_src/%.tsv,$@); \
	if [ -f "$$base" ]; then src=$$base; parts=$$base; \
	elif [ -f "$$base.1" ]; then src=$$base.1; parts=$$(ls "$$base".[0-9]*); \
	else echo "No source for $@"; exit 1; fi; \
	if [ ! -f "$@" ] || [ -n "$$(find $$parts -newer "$@")" ]; then \
		mkdir -p $(dir $@); \
		./peakgen "$$src"; \
		touch "$@"; \
		echo "✓ Generated $@"; \
	else \
		echo "Up to date: $@"; \
	fi

# Media file names can have spaces, which make can't take as prerequisites, so
# this always runs and find decides (the directory's mtime covers removed files)
$(SLAB_META_FILES): peakgen FORCE
	@src=$(patsubst meta/%.meta,dict_src/%,$@); \
	if [ ! -f "$@" ] || [ -n "$$(find "$$src" -newer "$@")" ]; then \
		mkdir -p $(dir $@); \
		./peakgen "$$src"; \
		touch "$@"; \
		echo "✓ Generated $@"; \
	else \
		echo "Up to date: $@"; \
	fi

# g2k.tsv is made: ipa.tsv in G2K's phonetics, then the words only nath2022 has
dict_src/khmer/dict/phonetics/km-g2k.tsv: dict_src/khmer/dict/phonetics/km-ipa.tsv dict_src/khmer/dict/km-nath2022.tsv utils/ipatog2k.py utils/nathtog2k.pl
	perl utils/nathtog2k.pl dict_src/khmer/dict/km-nath2022.tsv > $@.nath
	python3 utils/ipatog2k.py dict_src/khmer/dict/phonetics/km-ipa.tsv $@ $@.nath
	rm $@.nath

# The Lao pronunciation dictionaries are made from pat's and kerr's
dict_src/lao/dict/phonetics/lo-ipa.tsv dict_src/lao/dict/phonetics/lo-south.tsv &: dict_src/lao/dict/lo-pat.tsv dict_src/lao/dict/lo-kerr.tsv utils/laophonetics.py
	mkdir -p dict_src/lao/dict/phonetics
	python3 utils/laophonetics.py dict_src/lao/dict/lo-pat.tsv dict_src/lao/dict/lo-kerr.tsv dict_src/lao/dict/phonetics

# The Greek and Hebrew interlinear Bibles, their lexicons (with the grammar
# codes explained), the LSJ and the proper names are made from STEPBible's data
# (https://github.com/STEPBible/STEPBible-Data: the TAGNT, TAHOT, TBESG, TBESH,
# TEGMC, TEHMC, TFLSJ and TIPNR .txt files in dict_src/stepbible, renamed
# without spaces: TAGNT_Mat-Jhn.txt, TFLSJ_extra.txt, ...)
STEP_TSV := dict_src/ancient-greek/bible/text/grc-tagnt.tsv dict_src/ancient-greek/bible/dict/grc-tbesg.tsv dict_src/ancient-greek/bible/dict/grc-tflsj.tsv dict_src/biblical-hebrew/bible/text/hbo-tahot.tsv dict_src/biblical-hebrew/bible/dict/hbo-tbesh.tsv dict_src/english/bible/dict/en-tipnr.tsv
$(STEP_TSV) &: $(wildcard dict_src/stepbible/*.txt) utils/stepbibletotsv.py
	python3 utils/stepbibletotsv.py dict_src/stepbible dict_src

# The KJV with Strong's numbers, from eBible's eng-kjv2006 USFM (dict_src/ebible/eng-kjv2006)
dict_src/english/bible/text/en-kjvs.tsv: $(wildcard dict_src/ebible/eng-kjv2006/*.usfm) utils/usfmstrongstotsv.py
	python3 utils/usfmstrongstotsv.py $@ 'King James Version (1769) with Strong’s numbers: tap a word for its Greek or Hebrew. Public domain, from <a href="https://ebible.org/find/details.php?id=eng-kjv2006">eBible</a>' $(sort $(wildcard dict_src/ebible/eng-kjv2006/*.usfm))

# The World English Bible (its Protestant canon, WEBP) with Strong's numbers, from eBible's engwebp USFM (dict_src/ebible/eng-webp)
dict_src/english/bible/text/en-webp.tsv: $(wildcard dict_src/ebible/eng-webp/*.usfm) utils/usfmstrongstotsv.py
	python3 utils/usfmstrongstotsv.py --para $@ 'World English Bible with Strong’s numbers: tap a word for its Greek or Hebrew (the numbers are eBible’s, matched to the words by machine: some are off). Public domain, from <a href="https://ebible.org/find/details.php?id=engwebp">eBible</a>' $(sort $(wildcard dict_src/ebible/eng-webp/*.usfm))

meta:
	mkdir -p meta
# Its misa77 compressor (level 13), the portable C++ path, so peakgen.wasm's is the same
peakenc.o : utils/misa77/peakenc.cpp utils/misa77/peakenc.h $(MISA77_SRC)
	g++ -O3 $(MISA77_FLAGS) -c utils/misa77/peakenc.cpp -o $@
peakgen : peakgen.c peak.h peakenc.o
	gcc -DDEBUG -Wall -O3 -D_GNU_SOURCE peakgen.c peakenc.o -lstdc++ -lm -o peakgen
peakgen.wasm : peakgen.c peak.h utils/misa77/peakenc.cpp utils/misa77/peakenc.h $(MISA77_SRC)
	em++ -O3 $(MISA77_FLAGS) -c utils/misa77/peakenc.cpp -o peakenc.o.wasm
	emcc -Oz -flto -c peakgen.c -o peakgen.o.wasm
	# Standalone (no JS glue): peakgen.html gives it its few imports itself
	em++ peakgen.o.wasm peakenc.o.wasm -o peakgen.wasm -Oz -flto \
		-s MALLOC=emmalloc -s STANDALONE_WASM=1 -s ALLOW_MEMORY_GROWTH=1 -s FILESYSTEM=0 \
		-s EXPORTED_FUNCTIONS="['_peakslab_gen','_peakslab_getsize','_malloc','_free']" \
		--no-entry
# peak.wasm is built with plain clang + wasm-ld (no Emscripten): any clang with
# the wasm32 target works (e.g. Debian/Ubuntu: apt install clang lld).
# utils/minilibc supplies the few libc functions needed; malloc is walloc.
# wasm-opt (binaryen) is optional and shaves ~2 kB if installed. (Not -all:
# it can use features browsers don't have yet. --low-memory-unused: the
# stack is first, growing down to 0, so the lowest 1 kB is never used short
# of a stack overflow.)
# Dictionaries are misa77 (utils/misa77, level 13: its entropy format), decoded
# by utils/misa77/peakdec.cpp: C++ with no C++ library (utils/misa77/shim), at
# -O3 (2-3x zstd's speed; -Oz is half that) and outside -flto, which would
# build it at the link's -Oz.
CLANG ?= clang
WASM_OPT ?= $(shell command -v wasm-opt 2>/dev/null)
PEAK_EXPORTS = load_peak peak_init init_search continue_search get_result free_peak malloc free switchstate match_at last_match last_index next_match render_match head_at
peakdec.o.wasm : $(MISA77_SRC)
	$(CLANG)++ --target=wasm32 -O3 -nostdlib -Iutils/misa77/shim $(MISA77_FLAGS) -fno-threadsafe-statics \
	-mbulk-memory -msimd128 -DMISA77_SHIM -c utils/misa77/peakdec.cpp -o $@
peak.wasm : peak.c peak.h peakdec.o.wasm utils/walloc-master/walloc.c $(wildcard utils/minilibc/*)
	$(CLANG) --target=wasm32 -Oz -flto -nostdlib -isystem utils/minilibc \
	-mbulk-memory -msimd128 -Wno-pointer-sign \
	-DNDEBUG \
	-Wl,--no-entry -Wl,--gc-sections -Wl,--strip-all \
	$(addprefix -Wl$(comma)--export=,$(PEAK_EXPORTS)) \
	-o peak.wasm peak.c peakdec.o.wasm utils/walloc-master/walloc.c utils/minilibc/libc.c
	$(if $(WASM_OPT),$(WASM_OPT) -Oz --converge --low-memory-unused --strip-debug --strip-producers --strip-target-features peak.wasm -o peak.wasm)
	du -b peak.wasm
	./createmeta.sh peak.wasm
	$(MAKE) filelist # (its timestamp there is what makes installed copies update)
# The native tools' misa77 decoder: the same peakdec.cpp, shim and all (no libstdc++ to link)
peakdec.o : $(MISA77_SRC)
	g++ -O3 -Iutils/misa77/shim $(MISA77_FLAGS) -fno-threadsafe-statics -DMISA77_SHIM -c utils/misa77/peakdec.cpp -o $@
peak_tui : peak_cli2.c peak.h peak.c peakdec.o
	gcc -DTB_IMPL peak_cli2.c peakdec.o -lreadline -ltinfo -o peak_tui
# The terminal interface: peak.c is #included unchanged, termbox2 is header only.
peakterm : peakterm.c peak.h peak.c peakdec.o utils/termbox2/termbox2.h
	gcc -Wall -O2 -flto=auto -pthread -D_GNU_SOURCE -Wno-pointer-sign -Wno-missing-braces -Wno-unused-variable -Wno-unused-function \
	-DNDEBUG \
	-ffunction-sections -fdata-sections -Wl,--gc-sections -s \
	peakterm.c peakdec.o -o peakterm
	du -b peakterm
peak : peak_cli.c peak.h peak.c peakdec.o
	gcc -Wall -DDEBUG peak_cli.c peakdec.o -o peak
404.html : peakworker-src.js peak.html app.js style.css build.mjs
	node build.mjs --minify
	./createmeta.sh 404.html
	$(MAKE) filelist # (its timestamp there is what makes installed copies update)
	cp 404.html index.html
	$(MAKE) filelist # (its timestamp there is what makes installed copies update)
sw.js : sw-src.js
	node_modules/.bin/terser sw-src.js --compress passes=2 --mangle --toplevel -o sw.js

.PHONY: FORCE
FORCE:
