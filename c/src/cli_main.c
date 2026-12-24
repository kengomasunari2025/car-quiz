/* ターミナルで遊べるクイズ。使い方: ./build/quiz */
#include <stdio.h>
#include <time.h>

#include "quiz.h"

int main(void) {
    char line[64];

    qz_init((uint32_t)time(NULL));
    qz_start(QZ_MODE_NORMAL, QZ_ALL_FIELDS, QZ_FORMAT_MIX);
    printf("車載システム用語クイズ（1～3で回答、qで終了）\n");

    while (qz_next()) {
        const QzQuestion *q = qz_question();
        if (q->format == QZ_FORMAT_TERM) {
            printf("\n次の説明にあてはまる用語はどれ？\n  %s\n", q->prompt);
        } else {
            printf("\n「%s」の説明として正しいものはどれ？\n", q->prompt);
        }
        for (uint32_t i = 0; i < QZ_CHOICES; i++) {
            const QzTerm *term = &QZ_TERMS[q->choices[i]];
            printf("  %u. %s\n", i + 1, q->format == QZ_FORMAT_TERM ? term->name : term->clue);
        }

        /* 1～3が入力されるまで聞き直す */
        do {
            printf("> ");
            if (fgets(line, sizeof line, stdin) == NULL || line[0] == 'q') {
                printf("\n%u問中 %u問 正解\n", qz_session()->asked, qz_session()->right);
                return 0;
            }
        } while (line[0] < '1' || line[0] > '3' || !qz_answer((uint32_t)(line[0] - '1')));

        const QzResult *r = qz_result();
        const QzTerm *answer = &QZ_TERMS[q->choices[r->correct]];
        printf("%s 正解は %u. %s\n%s\n", r->is_correct ? "○" : "×", r->correct + 1, answer->name, answer->note);
    }
    return 0;
}
