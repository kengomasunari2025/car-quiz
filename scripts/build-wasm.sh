#!/bin/sh
# C言語をWebAssemblyに変換する。C言語を変更したときだけ必要。
# Zigの場所は環境変数 ZIG で指定できる（例: ZIG="python3 -m ziglang"）
set -eu
cd "$(dirname "$0")/.."
${ZIG:-zig} cc -target wasm32-freestanding -std=c11 -O2 -Wall -Wextra -Werror -Ic/include \
  -nostdlib -Wl,--no-entry -Wl,--strip-all \
  c/src/quiz_data.c c/src/quiz.c c/src/wasm_api.c -o public/quiz.wasm
ls -l public/quiz.wasm
