// Every entry of a .peak(.m77) file, one a line: its rendered text (header<TAB>body), newlines as spaces.
// Or with -r, the .peak's bytes as they are (a .peak.m77 decompressed).
// Build (in the top directory): make peakdec.o; gcc -O2 -I. utils/peakdump.c peakdec.o -o peakdump.
// Usage: peakdump [-r] x.peak.m77 > x.tsv
#include "peak.c"
int main(int argc, char **argv){
	int raw = argc > 2 && !strcmp(argv[1], "-r");
	if(raw) ++argv, --argc;
	if(argc < 2) return 1;
	FILE *in = fopen(argv[1], "rb"); if(!in) return 2;
	fseek(in, 0, SEEK_END); long size = ftell(in); fseek(in, 0, SEEK_SET);
	uint8_t *src = malloc(size + 1); if(fread(src, 1, size, in) != (size_t)size) return 3; src[size] = 0; fclose(in);
	int compressed = p_endswith(argv[1], ".m77");
	if(load_peak(src, size, compressed)) return 4;
	if(compressed) free(src);
	if(raw) return fwrite(g_d, 1, g_d_size, stdout) != g_d_size;
	int q = 256, max = 4 << 20;
	uint8_t *buf = malloc(q * 2 + max);
	peak_init(buf, q, buf + q, q, buf + q * 2, max);
	int count = 0;
	for(int i = 0; head_at(i) >= 0; ++i){ ++count;
		int n = render_match(i, INDEX1);
		if(n <= 0) continue;
		for(int j = 0; j < n; ++j) if(g_result_loc[j] == '\n' || g_result_loc[j] == '\r') g_result_loc[j] = ' ';
		fwrite(g_result_loc, 1, n, stdout); fputc('\n', stdout);
	}
	fprintf(stderr, "%d entries\n", count);
	return 0;
}
