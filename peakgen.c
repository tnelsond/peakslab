#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <ctype.h>
#include <time.h>
#include <errno.h>

#include <dirent.h>
#include <sys/stat.h>

#ifndef DEBUG
    #define printf(...) ((void)0)
#endif

#include "utils/stringzilla/stringzilla.h"
#include "peak.h"
#include "utils/misa77/peakenc.h"

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#else
#define EMSCRIPTEN_KEEPALIVE ;
#endif

typedef struct {
    uint32_t len, max;
    uint32_t *items;
} VecU32;

typedef struct {
    uint32_t len, max;
    char *data;
} VecChar;

int longest = 0;
int compress = 1;
int nosort = 0;
VecChar desc = {0, 0, NULL};
VecChar sfiles = {0, 0, NULL};
VecU32 sfiledx = {0, 0, NULL};
VecChar stext = {0, 0, NULL};
VecU32 sdx = {0, 0, NULL};

typedef struct {
	uint32_t stroff;
	uint32_t tagstart;
	uint32_t taglen;
	uint32_t idx2start;
	uint32_t idx2len;
	uint32_t idx3start;
	uint32_t idx3len;
	uint32_t sfileoff;
} Peakline;

typedef struct {
	uint32_t len, max;
	Peakline *line;
} VecPeakline;

static int bytes_req(uint32_t val){
	if(val > 0xFFFFFF)
		return 4;
	else if(val > 0xFFFF)
		return 3;
	else if(val > 0xFF)
		return 2;
	return 1;
}

int endswith(char *haystack, char *needle){
	char *he = haystack;
	char *ne = needle;
	while(*he)
		he++;
	while(*ne)
		ne++;
	while(he > haystack && ne > needle && *he == *ne){
		--he;
		--ne;
	}
	return *ne == *he;
}

static void vec_u32_push(VecU32 *v, uint32_t val) {
    if (v->len >= v->max) {
        v->max = v->max ? v->max * 2 : 1024;
        v->items = realloc(v->items, v->max * sizeof(uint32_t));
        if (!v->items) exit(1);
    }
    v->items[v->len++] = val;
}

static void vec_char_push(VecChar *v, char c) {
    if (v->len >= v->max) {
        v->max = v->max ? v->max * 2 : 256;
        v->data = realloc(v->data, v->max);
        if (!v->data) exit(1);
    }
    v->data[v->len++] = c;
}

static void vec_peakline_expand(VecPeakline *v){
    if (v->len >= v->max) {
        v->max = v->max ? v->max * 2 : 256;
        v->line = realloc(v->line, v->max * sizeof(Peakline));
        if (!v->line) exit(1);
    }
		v->len++;
}

static uint32_t get_tagid(VecU32 *tagidx, VecChar *tag){
    for (uint32_t i = 3; i < tagidx->len-1; i++) {
        if (strcmp(&tag->data[tagidx->items[i]], &tag->data[tagidx->items[tagidx->len-1]]) == 0){
						tag->len = tagidx->items[tagidx->len-1];
						tagidx->len--;
            return i;
				}
    }
		return tagidx->len - 1;
}

// gen 1:10 - gen 1:2
static int ps_cmp(const void *a, const void *b){
	uint8_t *sa = (uint8_t*)a;
	uint8_t *sb = (uint8_t*)b;
	int i = 0;
	while(sa[i] && sb[i] && sa[i] == sb[i]){
		i++;	
	}
	int j = i;
	while(isdigit(sa[j]) && isdigit(sb[j])){
		++j;
	}
	if(isdigit(sa[j]) && !isdigit(sb[j])){
		return 1;
	}
	if(!isdigit(sa[j]) && isdigit(sb[j])){
		return -1;
	}
	return sa[i] - sb[i];
}

static int ps_cmpe(const void *a, const void *b){
	uint8_t *sa = (uint8_t*)a;
	uint8_t *sb = (uint8_t*)b;
	while(*sa && *sb && *sa == *sb){
		if(*sa == '\t' || *sb == '\t')
			break;
		sa++; sb++;	
	}
	if((!*sb || *sb == '\t') && (*sa == '\t' || !*sa)){ // For exact search
		return 0;
	}
	return *sa - *sb;
}

uint32_t gsize = 0;
VecChar textflat2 = {0, 0, NULL};
VecChar textflat3 = {0, 0, NULL};
char *pcmp = NULL;

static int idx_cmp(const void *pa, const void *pb){
	uint32_t a = *(uint32_t*)pa;
	uint32_t b = *(uint32_t*)pb;
	return ps_cmp(pcmp+a, pcmp+b); // Was textflat3.data but I made it use a pointer instead.
}

static int peakline_cmp(const void *pa, const void *pb){
	Peakline *a = (Peakline*)pa;
	Peakline *b = (Peakline*)pb;
	return ps_cmp(pcmp + a->stroff, pcmp + b->stroff); // Was textflat2.data
}

EMSCRIPTEN_KEEPALIVE
uint32_t peakslab_getsize(){
	return gsize;
}

int readmeta(char *s, int len, int header){
	int beg = 1;
	int skip = 0;
	while(skip < len){
		if(beg){
			if(s[skip] == '#'){
				if(!ps_cmpe(s+skip, "#no sort")){
					printf("NO SORT enabled.\n");
					nosort = 1;
				}
				else if(!ps_cmpe(s+skip, "#collapsed")){ // Its entries start as one line (Bible notes, ...)
					vec_char_push(&desc, '#');
					vec_char_push(&desc, 'c');
					vec_char_push(&desc, '\t');
					vec_char_push(&desc, '1');
					vec_char_push(&desc, '\n');
				}
				else if(!ps_cmpe(s+skip, "#no compress")){
					printf("NO COMPRESS enabled.\n");
					compress = 0;
				}
				else if(!ps_cmpe(s+skip, "#desc")){
					printf("##DESC: %s\n", s+skip);
					vec_char_push(&desc, '#');
					vec_char_push(&desc, 'd');
					vec_char_push(&desc, '\t');
					skip += 6;
					while(s[skip] && skip < len){
						vec_char_push(&desc, s[skip]);
						++skip;
					}
					if(s[skip] > len)
						break;
					vec_char_push(&desc, '\n');
					beg = 1;
					++skip;
					continue;
				}
				else if(!ps_cmpe(s+skip, "#priority")){
					printf("##PRIORITY: %s\n", s+skip);
					skip += 10;
					vec_char_push(&desc, '#');
					vec_char_push(&desc, 'p');
					vec_char_push(&desc, '\t');
					while(s[skip] && skip < len){
						vec_char_push(&desc, s[skip]);
						++skip;
					}
					if(skip > len)
						break;
					vec_char_push(&desc, '\n');
					beg = 1;
					++skip;
					continue;
				}
				// What kind of dictionary: mono (monolingual), bi (bilingual,
				// to English), rbi (English to it), phon (pronunciation) or
				// aux (audio, images, word counts, ...)
				else if(!ps_cmpe(s+skip, "#lang")){
					printf("##LANG: %s\n", s+skip);
					skip += 6;
					vec_char_push(&desc, '#');
					vec_char_push(&desc, 'l');
					vec_char_push(&desc, '\t');
					while(s[skip] && skip < len){
						vec_char_push(&desc, s[skip]);
						++skip;
					}
					if(skip > len)
						break;
					vec_char_push(&desc, '\n');
					beg = 1;
					++skip;
					continue;
				}
				// A book text, read as the Bible is ("nl1 1.2": book, chapter,
				// paragraph; a chapter one card; its books in the Books panel):
				// its collection's name ("New Life"), the same for its texts in
				// other languages
				else if(!ps_cmpe(s+skip, "#book")){
					printf("##BOOK: %s\n", s+skip);
					skip += 6;
					vec_char_push(&desc, '#');
					vec_char_push(&desc, 'k');
					vec_char_push(&desc, '\t');
					while(s[skip] && skip < len){
						vec_char_push(&desc, s[skip]);
						++skip;
					}
					if(skip > len)
						break;
					vec_char_push(&desc, '\n');
					beg = 1;
					++skip;
					continue;
				}else if(s[skip+1] == '#'){
					//printf("%s\n", s + skip);
					/* Get our slab substitution lines */
					vec_u32_push(&sdx, stext.len);
					while(s[skip] == '#'){
						++skip;
					}
					int firsttab = 0;
					while(s[skip] && skip < len){
						if(s[skip] == '\t' && !firsttab){
							firsttab = 1;
							vec_char_push(&stext, '\0');
						}else{
							vec_char_push(&stext, s[skip]);
						}
						++skip;
					}
					if(skip > len)
						break;
					vec_char_push(&stext, '\0');
					beg = 1;
					++skip;
					continue;
				}
			}else{
				if(header){
					break;
				}
				++skip;
			}
			beg = 0;
		}else{
			if(!s[skip]){
				beg = 1;
			}
		}
		++skip;
	}
	return skip;
}

EMSCRIPTEN_KEEPALIVE
char * pbinarysearch(char *q, VecU32 * idx, char * dict){
    int l = 0;
    int r = sdx.len - 1;
    while (l <= r) {
        int m = l + (r - l) / 2;
				char * guess = dict + idx->items[m];
				int cmp = ps_cmp(guess, q);
        if (cmp == 0) {
						while(*guess){
							++guess;	
						}
						++guess;
						return guess;
        }
        else if (cmp < 0) {
            l = m + 1;
        }
        else {
            r = m - 1;
        }
    }
    return NULL;
}

// A slab's file: its name, its bytes
typedef struct { const char *name; const char *data; uint32_t len; } SlabFile;
static int slabfile_cmp(const void *a, const void *b){ return strcmp(((const SlabFile*)a)->name, ((const SlabFile*)b)->name); }

// src: a .tsv's text (its lines become strings here: '\n' -> '\0'), or
// with slab, a slab's folder: each file's name, '\0', its size (4 bytes,
// little-endian), its bytes. Its first .meta is the slab's meta.
EMSCRIPTEN_KEEPALIVE
uint8_t * peakslab_gen(char *src, size_t len, int isslab, int wantcompress){
	// (Nothing from the one before: the page makes one after another)
	longest = 0;
	compress = 1;
	nosort = 0;
	desc.len = stext.len = sfiles.len = 0;
	sdx.len = sfiledx.len = 0;
	VecU32 tagdef_idx = {0, 0, NULL};
	VecChar tagdef = {0, 0, NULL};
	vec_char_push(&tagdef, '\0');
	vec_u32_push(&tagdef_idx, 0); // NOP 
	vec_u32_push(&tagdef_idx, 0); // CAPITAL_SINGLE
	vec_u32_push(&tagdef_idx, 0); // CAPITAL_RUN_START
	vec_u32_push(&tagdef_idx, 0); // CAPITAL_RUN_END

	// ZWS Stuff
	vec_u32_push(&tagdef_idx, tagdef.len); // ZWS
	vec_char_push(&tagdef, 0xe2);
	vec_char_push(&tagdef, 0x80);
	vec_char_push(&tagdef, 0x8b);
	vec_char_push(&tagdef, 0);

	vec_u32_push(&tagdef_idx, tagdef.len); // Normal Space 
	vec_char_push(&tagdef, ' ');
	vec_char_push(&tagdef, 0);

	VecU32 tag_idx = {0, 0, NULL};
	VecU32 tag = {0, 0, NULL};
	VecU32 tag2 = {0, 0, NULL};

	VecChar textflat = {len, len, src};
	VecChar meta = {0, 0, NULL};
	SlabFile *files = NULL; // (by name)
	size_t nfiles = 0;
	if (!isslab) {
		for(size_t i = 0; i < len; ++i)
			if(src[i] == '\n') src[i] = '\0';
	} else {
		textflat = (VecChar){0, 0, NULL}; // Its files' names
		files = malloc(sizeof(SlabFile) * (len / 5 + 1)); // (each at least a '\0' and its size)
		int gotmeta = 0;
		for(size_t pos = 0; pos + 5 <= len; ){
			SlabFile f = {src + pos, NULL, 0};
			pos += strlen(f.name) + 1;
			if(pos + 4 > len) break;
			f.len = (uint8_t)src[pos] | (uint8_t)src[pos+1] << 8 | (uint8_t)src[pos+2] << 16 | (uint32_t)(uint8_t)src[pos+3] << 24;
			f.data = src + pos + 4;
			pos += 4 + f.len;
			if(pos > len) { printf("%s: cut short\n", f.name); break; }
			if(endswith((char*)f.name, ".meta") && !gotmeta){
				gotmeta = 1;
				for(uint32_t i = 0; i < f.len; ++i)
					vec_char_push(&meta, f.data[i] == '\n' ? '\0' : f.data[i]);
				if(meta.len && meta.data[meta.len-1])
					vec_char_push(&meta, '\0');
				continue;
			}
			for(const char *c = f.name; ; ++c){
				vec_char_push(&textflat, *c);
				if(!*c) break;
			}
			files[nfiles++] = f;
		}
		qsort(files, nfiles, sizeof(SlabFile), slabfile_cmp);
	}

	VecPeakline peaklines = {0, 0, NULL};
	VecU32 line_idx = {0, 0, NULL};
	VecU32 idx2 = {0, 0, NULL};
	VecU32 idx3 = {0, 0, NULL};

	uint32_t taggap = 0;
	int upper = 0;
	int pupper = 0;
	int upper_idx = 0;
	int inside = 0;
	int lastperiod = -1;
	vec_peakline_expand(&peaklines);
	Peakline *p = peaklines.line;
	p->stroff = 0;
	p->sfileoff = 0;
	p->tagstart = 0;
	p->idx2start = 0;
	p->idx3start = 0;

	int skip = 0;
	if(meta.len){
		readmeta(meta.data, meta.len, 0);
	}else{
		skip = readmeta(textflat.data, textflat.len, 1);
	}

	if(nosort){
		vec_u32_push(&idx2, 0); // First second index item
	}

	printf("stext.len: %d\n", stext.len);
	if(stext.len){
		pcmp = stext.data;
		qsort(sdx.items, sdx.len, sizeof(sdx.items[0]), idx_cmp);

		sfiles.data = malloc(sizeof(char) * textflat.len);
		memcpy(sfiles.data, textflat.data, textflat.len);
		sfiles.len = sfiles.max = textflat.len;
		textflat.len = 0; // Rebuild textflat
		int beg = 1;
		int i = skip;
		while(i<sfiles.len){
			if(beg){
				vec_u32_push(&sfiledx, i);
				char *match = pbinarysearch(sfiles.data+i, &sdx, stext.data);
				if(match){
					//printf("%s, %s\n", sfiles.data+i, match);
					while(*match){
						vec_char_push(&textflat, *match);
						++match;
					}
					while(sfiles.data[i] != '\t' && sfiles.data[i] != '\n' && sfiles.data[i]){
						++i;
					}
					vec_char_push(&textflat, '\t');
				}else{
					printf("%s: NO MATCH\n", sfiles.data+i);
				}
				beg = 0;
				continue;
			}else{
				if(sfiles.data[i] == '\n' || !sfiles.data[i]){
					beg = 1;
					vec_char_push(&textflat, sfiles.data[i]);
				}else{
					beg = 0;
					vec_char_push(&textflat, sfiles.data[i]);
				}
			}
			++i;
		}
	}

	size_t cstart = skip;
	for(int a = skip; a < textflat.len; ++a){
		uint8_t c = textflat.data[a];
		if(!c || (c == '\n' && !isslab)){
			if(lastperiod >= 0){
				textflat2.data[lastperiod] = '\t'; // Separate the extension from the name
				lastperiod = -1;
			}
			int clen = a - cstart;
			if(clen > longest){
				longest = clen;
			}
			cstart = a;
			if(upper && textflat2.len - upper_idx + 1 > 1) // Capitals to the end of the line ("... KJV")
				tag.items[pupper] = CAPITAL_RUN_START;
			vec_char_push(&textflat2, '\0'); // null delimited strings
			taggap = 0;
			upper = 0;
			pupper = 0;
			upper_idx = 0;
			p->taglen = tag.len - p->tagstart;
			p->idx2len = idx2.len - p->idx2start;
			p->idx3len = idx3.len - p->idx3start;
			vec_peakline_expand(&peaklines);
			Peakline *pold = peaklines.line + peaklines.len - 2;
			p = peaklines.line + peaklines.len - 1;
			inside = 0;
			p->stroff = textflat2.len;
			p->sfileoff = stext.len ? sfiledx.items[peaklines.len-1] : (a + 1);
			p->tagstart = pold->tagstart + pold->taglen;
			p->idx2start = pold->idx2start + pold->idx2len;
			p->idx3start = pold->idx3start + pold->idx3len;
			if(nosort){
				vec_u32_push(&idx2, textflat2.len - p->stroff);
			}
			continue;
		}
		if(!inside && textflat2.len > 0 && c == ' ' && textflat2.data[textflat2.len-1] == ' '){ // Not inside a tag, or "text <a href" loses its space
			continue;
		}
		if(upper && !inside && !isupper(c)){ // A run of capitals ends, before a tag, tab or marker too ("<b>NOTE</b>")
			if(textflat2.len - upper_idx + 1 > 1){
				tag.items[pupper] = CAPITAL_RUN_START;
				vec_u32_push(&tag, taggap);
				vec_u32_push(&tag, CAPITAL_RUN_END);
				taggap = 0;
			}
			upper = 0;
		}
		if(isslab){
			if(c == '.'){
				lastperiod = textflat2.len;
			}else if(c == '%'){ // Put the percent codes in	
				if(a + 3 < textflat.len){
					int te = textflat.data[a+3];
					textflat.data[a+3] = '\0';
					c = (char) strtol(textflat.data + a + 1, NULL, 16);
					if(c){
						printf("c: %c, SUBSTITUTE!\n", (char) c);
						a += 2;
					}else{
						c = '%';
					}
					textflat.data[a+1] = te;
				}
			}else if(c == '|'){
				c = '\t';
			}
		}
		if(c == '<'){
			inside = 1;
			vec_u32_push(&tagdef_idx, tagdef.len);
			vec_char_push(&tagdef, c);
		}else if(inside){
			if(tagdef.len > 2 && (!tagdef.data[tagdef.len-2]) && (c == ' ' || c < 0)){
				tagdef_idx.len--;
				tagdef.len--;
				inside = 0;
				taggap += 2;
				vec_char_push(&textflat2, '<');
				vec_char_push(&textflat2, c);
			}else{
				vec_char_push(&tagdef, c);
			}
			
			if(c == '>' || c == '\n' || c == '\t'){
				inside = 0;
				vec_char_push(&tagdef, '\0');
				uint32_t tagid = get_tagid(&tagdef_idx, &tagdef);
				vec_u32_push(&tag, taggap);
				taggap = 0;
				vec_u32_push(&tag, tagid);
			}
		}else if(c == '\t' && textflat2.data[textflat2.len-1] == ' '){
			--textflat2.len;
			vec_char_push(&textflat2, c);
		}else if(c == '@'){
			if(idx2.len && textflat2.len == idx2.items[idx2.len-1]){ // If there's an escaped/doubled @, remove the previous idx2 and put one @ back in.
				idx2.len--;
				vec_char_push(&textflat2, c);
				++taggap;
			}else{
				vec_u32_push(&idx2, textflat2.len - p->stroff);
			}
		}else if(c == '^'){
			if(idx3.len && textflat2.len == idx3.items[idx3.len-1]){
				idx3.len--;
				vec_char_push(&textflat2, c);
				++taggap;
			}else{
				vec_u32_push(&idx3, textflat2.len - p->stroff);
			}
		}else if(isupper(c)){
			vec_char_push(&textflat2, tolower(c));
			if(!upper){
				upper = 1;
				upper_idx = textflat2.len;
				vec_u32_push(&tag, taggap);
				vec_u32_push(&tag, CAPITAL_SINGLE);
				pupper = tag.len - 1;
				taggap = 0;
			}
			++taggap;
		}else{
			vec_char_push(&textflat2, c);
			taggap++;
		}
		uint8_t *uc = (uint8_t *)textflat2.data;
		if(uc[textflat2.len-1] == 0x8b && uc[textflat2.len-2] == 0x80 && uc[textflat2.len-3] == 0xe2){
			textflat2.len -= 3;
			taggap -= 3;
			vec_u32_push(&tag, taggap);
			vec_u32_push(&tag, ZWS);
			taggap = 0;
		}
		if(taggap > 255){ // Before this was broken and was putting just out of reach tags, hopefully this fixes it.
			vec_u32_push(&tag, taggap-1);
			vec_u32_push(&tag, NOP);
			taggap = 1;
		}
	}
	peaklines.len--; //Remove empty last line

	if(!isslab){
		textflat.data = NULL;
		textflat.len = 0;
		textflat.max = 0;
	}

	if(!nosort){
		pcmp = textflat2.data;
		qsort(peaklines.line, peaklines.len, sizeof(Peakline), peakline_cmp);
	}

	printf("tag_idx.len: %d\n", tag_idx.len);

	int longtemp = 0;
	for(int x=0; x<peaklines.len; ++x){
		p = peaklines.line + x;
		vec_u32_push(&tag_idx, tag2.len/2);
		vec_u32_push(&line_idx, textflat3.len);
		for(int i = p->tagstart; i < p->tagstart + p->taglen; ++i){
	//		printf("%d: %d (%d)\n", x, i, tag.items[i]);
			vec_u32_push(&tag2, tag.items[i]);
		}
		for(int i=p->idx2start; i < p->idx2start + p->idx2len; ++i){
			idx2.items[i] += textflat3.len; // Introduce proper offset into sorted lines
		}
		for(int i=p->idx3start; i < p->idx3start + p->idx3len; ++i){
			idx3.items[i] += textflat3.len; // Introduce proper offset into sorted lines
		}
		uint8_t *str = (uint8_t*) textflat2.data + p->stroff;
		do{
			vec_char_push(&textflat3, *str);
		}
		while(*str++);
		if(isslab){
			SlabFile key = {(stext.len ? sfiles.data : textflat.data) + p->sfileoff, NULL, 0};
			SlabFile *f = bsearch(&key, files, nfiles, sizeof(SlabFile), slabfile_cmp);
			if(f){
				for(uint32_t i = 0; i < f->len; ++i)
					vec_char_push(&textflat3, f->data[i]);
				if((int)f->len > longtemp)
					longtemp = f->len;
			}
			else{
				printf("File not found!: %s\n", key.name);
			}
		}
	/*	printf("!!!%s\n", textflat3.data + temp);
		for(int i=p->idx2start; i < p->idx2start + p->idx2len; ++i){
			printf("@@@%.25s\n", textflat3.data + idx2.items[i]);
		}*/
	}
	// (a slab's result is a file's name, its tab and extension, a 0 and the file: a little more than the
	// longest name plus the largest file when they're one entry's, as in a slab of one file)
	longest += longtemp + (isslab ? 16 : 0);

	free(textflat2.data);
	textflat2.data = NULL;
	textflat2.len = 0;
	textflat2.max = 0;
	if(isslab){
		free(files);
		free(textflat.data);
		textflat.data = NULL;
		textflat.len = 0;
		textflat.max = 0;
	}

	vec_u32_push(&line_idx, textflat3.len); // Extra for bounds checking
	vec_u32_push(&tag_idx, tag2.len/2); 

	pcmp = textflat3.data;
	if(idx2.len){
		qsort(idx2.items, idx2.len, sizeof(idx2.items[0]), idx_cmp);
	}
	if(idx3.len){
		qsort(idx3.items, idx3.len, sizeof(idx3.items[0]), idx_cmp);
	}

	struct peakslab h = {0, {0xF2, 0xFC, 0xF3}, {'P', 'e', 'a', 'k'},
		0x2, (isslab ? SLAB : PEAK) | (nosort?NOSORT:0), bytes_req(tagdef.len),
		bytes_req(tag2.len), 1, bytes_req(tagdef_idx.len), textflat3.len > 0xFFFF ? 4 : 2,
		0, tagdef_idx.len,
		0, tagdef.len,
		0, tag_idx.len,
		0, tag2.len/2,
		0, line_idx.len,
		0, textflat3.len,
		0, idx2.len,
		0, idx3.len
	};

	h.tagdef_idx_start = sizeof(struct peakslab);
	h.tagdef_start = h.tagdef_idx_start + h.tagdef_idx_len * h.btagdef_idx;
	h.tag_idx_start = h.tagdef_start + h.tagdef_len * sizeof(char);
	h.tag_start = h.tag_idx_start + h.tag_idx_len * h.btag_idx;
	h.idx2_start = (h.tag_start + h.tag_len * (h.btag1 + h.btag2) + 3) & ~3u;
	h.idx3_start = (h.idx2_start + h.idx2_len * h.bline_idx + 3) & ~3u;
	h.line_idx_start = (h.idx3_start + h.idx3_len * h.bline_idx + 3) & ~3u;

	h.line_start = h.line_idx_start + h.line_idx_len * h.bline_idx;

	uint8_t *uncomp = malloc(h.line_start + textflat3.len);
	if(!uncomp){
		exit(-8);
	}
	gsize = 0;
	memcpy(uncomp + gsize, &h, sizeof(struct peakslab));
	gsize += sizeof(struct peakslab);
	printf("tagdef_idx: %d\n", gsize);
	for(int i=0; i<tagdef_idx.len; ++i){
		memcpy(uncomp + gsize, &tagdef_idx.items[i], h.btagdef_idx);
		gsize += h.btagdef_idx;
	}
	printf("tagdef: %d\n", gsize);
	memcpy(uncomp + gsize, tagdef.data, tagdef.len);
	gsize += sizeof(char) * tagdef.len;
	printf("tag_idx: %d\n", gsize);
	printf("btag_idx: %d\n", h.btag_idx);
	printf("bline_idx: %d\n", h.bline_idx);
	for(int i=0; i<tag_idx.len; ++i){
		memcpy(uncomp + gsize, &tag_idx.items[i], h.btag_idx);
		gsize += h.btag_idx; 
	}

	putchar('\n');
	printf("tag: %d\n", gsize);
	for(int i=0; i<tag2.len; ++i){
		int el = (i & 1) ? h.btag2 : h.btag1;
		memcpy(uncomp + gsize, &tag2.items[i], el);
		gsize += el;
	}
	uint32_t x0 = 0;
	printf("size: %d\n", gsize);
	while(gsize < h.idx2_start){
		memcpy(uncomp + gsize, &x0, 1);
		++gsize;
	}
	printf("size: %d\n", gsize);
	printf("idx2_start: %d\n", gsize);
	for(int i=0; i<idx2.len; ++i){
		memcpy(uncomp + gsize, &idx2.items[i], h.bline_idx);
		gsize += h.bline_idx;
	}
	printf("size: %d\n", gsize);
	while(gsize < h.idx3_start){
		memcpy(uncomp + gsize, &x0, 1);
		++gsize;
	}
	printf("size: %d\n", gsize);
	printf("idx3_start: %d\n", gsize);
	for(int i=0; i<idx3.len; ++i){
		memcpy(uncomp + gsize, &idx3.items[i], h.bline_idx);
		gsize += h.bline_idx;
	}
	printf("size: %d\n", gsize);
	while(gsize < h.line_idx_start){
		memcpy(uncomp + gsize, &x0, 1);
		++gsize;
	}
	printf("size: %d\n", gsize);
	printf("line_idx_start: %d\n", gsize);
	for(int i=0; i<line_idx.len; ++i){
		memcpy(uncomp + gsize, &line_idx.items[i], h.bline_idx);
		gsize += h.bline_idx; 
	}
	printf("text_flat_start: %d\n", gsize);

	memcpy(uncomp + gsize, textflat3.data, textflat3.len);
	gsize += textflat3.len; 
	printf("text_flat_end: %d\n", gsize);

	free(textflat3.data);
	textflat3.len = 0;
	textflat3.max = 0;
	textflat3.data = NULL;

	if(compress && wantcompress){
		printf("COMPRESSING\n");
		size_t const cBound = misa77_bound(gsize);
    uint8_t *comp = malloc(cBound);
    if (!comp){
			fprintf(stderr, "Out of memory\n");
			free(uncomp);
			return NULL;
		}

    size_t const clen = misa77_encode(uncomp, gsize, comp, cBound);
    if (!clen) {
        fprintf(stderr, "misa77 compression failed\n");
        free(comp);
				free(uncomp);
        return NULL;
    }
		printf("Compressed from %ld -> %zu bytes (%.2f%%)\n", gsize, clen, 100.0 * clen / gsize);
		gsize = clen;

		free(uncomp);
		return comp;
	}

	return uncomp;
}

int createpath(const char *path) {
    char temp[1024];
    strcpy(temp, path);
    
    if (temp[strlen(temp) - 1] == '/') {
        temp[strlen(temp) - 1] = '\0';
    }
    
    for (char *pos = temp + 1; *pos; pos++) {
        if (*pos == '/') {
            *pos = '\0';
            if (mkdir(temp, 0755) == -1 && errno != EEXIST) {
                return -1;  // Error creating directory
            }
            *pos = '/';
        }
    }
    
    if (mkdir(temp, 0755) == -1 && errno != EEXIST) {
        return -1;
    }
    
    return 0;
}

int setoutpath(char *src, char *buf, int buflen, char *suba, char *subb, char *ext){
	int adjacent = 0;
	int start = 0;
	int srclen = strlen(src);
	int subalen = strlen(suba);
	char *subloc = sz_rfind(src, srclen, suba, subalen); 
	if(subloc){
		start = subloc - src;
	}else{
		adjacent = 1;
	}
	int i = 0;
	while(i<start && i < buflen){
		buf[i] = src[i];
		++i;
	}
	if(!adjacent){
		for(int j=0; subb[j] && (i < buflen); ++j){
			buf[i++] = subb[j];
		}
		start += strlen(suba);
	}
	for(int j=0; i < buflen; ++j){
		buf[i++] = src[start + j];
		if(src[start + j] == '.' || !src[start+j]){
			--i;
			break;
		}
	}
	int j = 0;
	if(ext[j] && ext[j] == '.' && i > 3){
		if(buf[i-1] == '/'){
			--i;
		}
	}
	while(i < buflen && (buf[i++] = ext[j++])){
	}
	return i;
}

int main(int argc, char **argv) {
	if (argc < 2) {
			fprintf(stderr, "Usage: peakgen input.tsv\n\tpeakgen dir/\n");
			return 1;
	}

	for(int carg = 1; carg < argc; ++carg){
		const char *path = argv[carg];
		struct stat st;
		uint8_t *data = NULL;
		int slab = 0;
		if (stat(path, &st) != 0) {
				perror("stat failed");
				fprintf(stderr, "Cannot access: %s\n", path);
				return 1;
		}
		if(S_ISDIR(st.st_mode)){
			// The folder's files, as peakslab_gen takes them (in the
			// folder's order): name, '\0', size (4 bytes), bytes
			DIR *dir = opendir(path);
			if (!dir) { perror("opendir failed"); return 1; }
			VecChar folder = {0, 0, NULL};
			char fpath[4096];
			for(struct dirent *entry; (entry = readdir(dir)); ){
				if(!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, ".."))
					continue;
				for(const char *c = entry->d_name; ; ++c){
					vec_char_push(&folder, *c);
					if(!*c) break;
				}
				size_t at = folder.len;
				for(int i = 0; i < 4; ++i) vec_char_push(&folder, 0);
				snprintf(fpath, sizeof(fpath), "%s/%s", path, entry->d_name);
				FILE *f = fopen(fpath, "rb");
				if(f){
					for(int c; (c = fgetc(f)) != EOF; ) vec_char_push(&folder, c);
					fclose(f);
				}
				else{
					printf("File not found!: %s\n", fpath);
				}
				uint32_t n = folder.len - at - 4;
				for(int i = 0; i < 4; ++i) folder.data[at + i] = n >> (8 * i);
			}
			closedir(dir);
			data = peakslab_gen(folder.data, folder.len, 1, compress);
			free(folder.data);
			slab = 1;
		}
		else if (S_ISREG(st.st_mode)) {
			// x.tsv.1 is the first part of a split file (for git host size
			// limits): read x.tsv.1, x.tsv.2, ... as one file until one is missing
			size_t pathlen = strlen(path);
			int split = pathlen > 2 && !strcmp(path + pathlen - 2, ".1");
			char partpath[1024];
			VecChar raw_tsv = {0, 0, NULL};
			int c = '\n';
			for(int part = 1; ; ++part){
				const char *p = path;
				if(split){
					snprintf(partpath, sizeof(partpath), "%.*s.%d", (int)(pathlen - 2), path, part);
					p = partpath;
				}
				FILE *f = fopen(p, "r");
				if (!f) {
					if(part > 1) break;
					perror("open input"); return 1;
				}
				if(split) printf("Reading %s\n", p);
				// a part that doesn't end in a newline still ends its line
				if(part > 1 && c != '\n') vec_char_push(&raw_tsv, '\n');

				int prev = '\n';
				while((c = fgetc(f)) != EOF){
					prev = c;
					vec_char_push(&raw_tsv, c);
				}
				c = prev;

				fclose(f);
				if(!split) break;
			}
			data = peakslab_gen(raw_tsv.data, raw_tsv.len, 0, compress);
			free(raw_tsv.data);
		}

		char outpath[1024];
		char *fileext = slab ?
			(compress ? ".slab.m77" : ".slab") :
			(compress ? ".peak.m77" : ".peak");
		// dict_src/english/dict/x.tsv -> english/dict/x.peak.m77
		const char *rel = path;
		if(!strncmp(rel, "./", 2)) rel += 2;
		if(!strncmp(rel, "dict_src/", 9)) rel += 9;
		int outpathlen = setoutpath((char *)rel, outpath, 1024, "/dict_src/", "/", fileext);
		printf("OUTPATH0: %s\n", outpath);

		char *temp = sz_rfind(outpath, outpathlen, "/", 1);
		if(temp){
			*temp = '\0';
			createpath(outpath);
			*temp = '/';
			++temp;
		}
		FILE *out = fopen(outpath, "wb");
		if(!out){ perror("fopen output"); return 1; }
		vec_char_push(&desc, '#');
		vec_char_push(&desc, 'f');
		vec_char_push(&desc, '\t');
		for(int i=0; outpath[i]; ++i){
			vec_char_push(&desc, outpath[i]);
		}

		size_t len = peakslab_getsize();
		fwrite(data, 1, len, out);
		free(data);
		fclose(out);

		// Write metadata file
		if(desc.len){
			printf("\nDescription: %.*s\n", desc.len, desc.data);
		}
		char metarel[1024];
		setoutpath((char *)rel, metarel, 1024, "/dict_src/", "/", ".meta");
		printf("OUTPATH1: %s\n", metarel);
		outpathlen = setoutpath(argv[0], outpath, 1024, "/peakgen", "/meta/", metarel);
		printf("OUTPATH2: %s\n", outpath);
		temp = sz_rfind(outpath, outpathlen, "/", 1);
		if(temp){
			*temp = '\0';
			createpath(outpath);
			*temp = '/';
			++temp;
		}
		out = fopen(outpath, "wb");
		if(!out){ perror("fopen meta"); return 1; }
		fwrite(desc.data, 1, desc.len, out);
		time_t t = time(NULL);
		fprintf(out, "\n#t\t%ld\n", (long) t);
		fprintf(out, "#b\t%d\n", longest);
		fclose(out);
	}

	return 0;
}
