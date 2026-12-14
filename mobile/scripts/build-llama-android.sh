#!/bin/bash
# Builds the llama.cpp libraries that the notes model needs, for arm64 phones.
#
# The result goes into android/app/src/main/jniLibs/arm64-v8a/ and is packaged
# by Gradle. Run this only when you want to update llama.cpp; the built files
# are part of the repository so a normal APK build needs no NDK.
#
# Needs: Android NDK (27 or newer), CMake 3.22 or newer, and the llama.cpp
# source. Example paths are at the top.
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$HERE/android/app/src/main/jniLibs/arm64-v8a"

LLAMA_SRC="${LLAMA_SRC:-/tmp/llama.cpp}"
NDK="${NDK:-$HOME/android-sdk/ndk/27.2.12479018}"
CMAKE="${CMAKE:-cmake}"
BUILD="${BUILD:-/tmp/build-arm64}"

"$CMAKE" -S "$LLAMA_SRC" -B "$BUILD" -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" \
  -DANDROID_ABI=arm64-v8a \
  -DANDROID_PLATFORM=android-24 \
  -DGGML_NATIVE=OFF \
  -DGGML_OPENMP=OFF \
  -DGGML_LLAMAFILE=OFF \
  -DBUILD_SHARED_LIBS=ON \
  -DLLAMA_BUILD_EXAMPLES=OFF \
  -DLLAMA_BUILD_TESTS=OFF \
  -DLLAMA_BUILD_SERVER=OFF \
  -DCMAKE_BUILD_TYPE=Release

"$CMAKE" --build "$BUILD" --target llama ggml ggml-base ggml-cpu -j"$(nproc)"

TOOLCHAIN="$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin"
mkdir -p "$OUT"
cp "$BUILD/bin/libllama.so" "$BUILD/bin/libggml.so" \
   "$BUILD/bin/libggml-base.so" "$BUILD/bin/libggml-cpu.so" "$OUT/"

# The JNI bridge. Android 15 needs 16 KB page alignment.
"$TOOLCHAIN/aarch64-linux-android24-clang++" -shared -fPIC -O2 -std=c++17 \
  -I"$LLAMA_SRC/include" -I"$LLAMA_SRC/ggml/include" \
  "$HERE/android/app/src/main/cpp/ovio_llm.cpp" \
  -L"$BUILD/bin" -lllama -lggml -lggml-base -llog \
  -Wl,-z,max-page-size=16384 \
  -o "$OUT/libovio_llm.so"

for file in "$OUT"/*.so; do
  "$TOOLCHAIN/llvm-strip" --strip-unneeded "$file"
done

ls -l "$OUT"
echo "llama.cpp libraries are ready."
