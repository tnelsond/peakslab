// misa77's level 13 (the entropy format, best ratio) for peakgen, callable from
// C: a .peak's bytes to a misa77 file (its container: "MSA7", version 4,
// flags 0, then the stream), what peakdec.cpp reads. The portable (plain C++)
// path, so it's the same for peakgen and peakgen.wasm.
#include "compressor_zoo/entropy_optimal_cimpl.h"
#include "isa/lib_portable.h"

#include <cstring>

extern "C" {
// The most bytes misa77_encode can write for n
uint64_t misa77_bound(uint64_t n)
{
	return 6 + misa77::entropy::compressed_size_bound(n);
}
// How many bytes it wrote to dst (misa77_bound(n) of them), 0 on failure. (Out of
// memory, it stops the program: built without exceptions.)
uint64_t misa77_encode(const uint8_t* src, uint64_t n, uint8_t* dst, uint64_t cap)
{
	if (cap < 6)
		return 0;
	memcpy(dst, "MSA7\4\0", 6);
	const uint64_t len = misa77::entropy_optimal_cimpl<misa77::lib_portable>(src, n, dst + 6, cap - 6);
	return len ? 6 + len : 0;
}
}
