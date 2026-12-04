// misa77's level 13, from C (peakenc.cpp): see there
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
uint64_t misa77_bound(uint64_t n);
uint64_t misa77_encode(const uint8_t* src, uint64_t n, uint8_t* dst, uint64_t cap);
#ifdef __cplusplus
}
#endif
