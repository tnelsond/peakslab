// misa77's decoder for the entropy-coded format (levels 11..13, what peakgen
// writes), callable from C: peak.c's load_peak. The portable (plain C++) path,
// for every build: peak.wasm, peakterm, peak. Built with no C++ standard
// library for peak.wasm (-Ishim: shim/'s stand-in headers).
// A file is misa77's container: "MSA7", version 4 (entropy), flags 0, then the
// stream, whose first 7 bytes are the original size (little-endian).
#include "decompressor_zoo/entropy_safe_dimpl.h"
#include "isa/lib_portable.h"

#include <cstdlib>
#include <cstring>

#ifdef MISA77_SHIM // (no C++ library: new and delete are malloc and free)
void* operator new(size_t n, const std::nothrow_t&) noexcept { return malloc(n); }
void operator delete(void* p) noexcept { free(p); }
#endif

extern "C" {
// The original size, or 0 if it isn't a misa77 file of the entropy format
uint64_t misa77_size(const uint8_t* src, uint64_t n)
{
	if (n < 14 || memcmp(src, "MSA7\4\0", 6) || (src[13] & misa77::format_mask) != misa77::format_entropy)
		return 0;
	return misa77::loadu8(src + 6) & 0x00FF'FFFF'FFFF'FFFF;
}
// Decodes into dst (misa77_size bytes): how many it wrote, 0 on failure.
// Corrupt input fails cleanly.
uint64_t misa77_decode(const uint8_t* src, uint64_t n, uint8_t* dst, uint64_t cap)
{
	if (!misa77_size(src, n))
		return 0;
	return misa77::entropy_safe_dimpl<misa77::lib_portable>(src + 6, n - 6, dst, cap);
}
}
