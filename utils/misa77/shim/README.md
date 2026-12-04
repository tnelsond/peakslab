The few C++ standard headers misa77's decoder uses, for peak.wasm, which is
built with no C++ standard library (-nostdlib, utils/minilibc). Just what
peakdec.cpp needs: std::min/max, std::array, memcpy, nothrow new.
