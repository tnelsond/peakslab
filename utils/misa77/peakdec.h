// misa77's decoder, from C (peakdec.cpp): see there
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
uint64_t misa77_size(const uint8_t* src, uint64_t n);
uint64_t misa77_decode(const uint8_t* src, uint64_t n, uint8_t* dst, uint64_t cap);
#ifdef __cplusplus
}
#endif
