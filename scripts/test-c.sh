#!/bin/sh
# C言語の単体テストと、ターミナル版のビルド
set -eu
cd "$(dirname "$0")/.."
CC="${CC:-cc}"
FLAGS="-std=c11 -Wall -Wextra -Werror -Wconversion -Ic/include"
mkdir -p build
"$CC" $FLAGS -g -O2 -fsanitize=address,undefined -fno-sanitize-recover=all \
  c/src/quiz_data.c c/src/quiz.c c/tests/test_main.c -o build/test_c
"$CC" $FLAGS -O2 c/src/quiz_data.c c/src/quiz.c c/src/cli_main.c -o build/quiz
./build/test_c
