/* 単体テスト。確認に失敗すると、場所を表示して終了コード1で終わる */
#include <stdio.h>
#include <string.h>

#include "quiz.h"

static unsigned g_checks;
static unsigned g_failures;

#define CHECK(condition, name)                                                     \
    do {                                                                           \
        g_checks++;                                                                \
        if (!(condition)) {                                                        \
            g_failures++;                                                          \
            if (g_failures <= 20) {                                                \
                printf("NG %s:%d %s [%s]\n", __FILE__, __LINE__, #condition, name); \
            }                                                                      \
        }                                                                          \
    } while (0)

/* UTF-8の文字数 */
static unsigned length(const char *text) {
    unsigned count = 0;
    for (; *text; text++) {
        count += ((unsigned char)*text & 0xC0u) != 0x80u;
    }
    return count;
}

/* 正解の位置。問題文と選択肢から求める */
static uint32_t find_correct(void) {
    const QzQuestion *q = qz_question();
    for (uint32_t i = 0; i < QZ_CHOICES; i++) {
        const QzTerm *term = &QZ_TERMS[q->choices[i]];
        if (strcmp(q->prompt, q->format == QZ_FORMAT_TERM ? term->clue : term->name) == 0) {
            return i;
        }
    }
    return QZ_CHOICES;
}

static void test_data(void) {
    unsigned long long patterns = 0;

    CHECK(QZ_TERM_COUNT <= QZ_TERM_MAX, "語数");
    for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
        const QzTerm *t = &QZ_TERMS[i];
        uint32_t pool = 0;
        uint32_t broader_found = t->broader[0] == '\0';

        CHECK(t->name[0] && t->clue[0] && t->note[0], t->name);
        CHECK(length(t->clue) <= 60, t->name);
        CHECK(strstr(t->clue, t->name) == NULL, t->name); /* 答えがもれていない */
        CHECK(t->field < QZ_FIELD_COUNT, t->name);
        for (uint32_t j = 0; j < QZ_TERM_COUNT; j++) {
            broader_found |= strcmp(t->broader, QZ_TERMS[j].name) == 0;
            if (i != j) {
                CHECK(strcmp(t->name, QZ_TERMS[j].name) != 0, t->name);
                CHECK(strcmp(t->clue, QZ_TERMS[j].clue) != 0, t->name);
                pool += t->group == QZ_TERMS[j].group && !qz_overlaps(i, j);
            }
        }
        CHECK(broader_found, t->name);
        CHECK(pool >= QZ_CHOICES - 1, t->name); /* 不正解を2つ選べる */
        patterns += 2ULL * (pool * (pool - 1ULL) / 2ULL); /* 2形式 × 不正解の組み合わせ */
    }
    printf("用語 %u語、問題の組み合わせ %llu通り（並び順を除く）\n", QZ_TERM_COUNT, patterns);
}

static uint32_t term_no(const char *name) {
    for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
        if (strcmp(QZ_TERMS[i].name, name) == 0) {
            return i;
        }
    }
    CHECK(0, name);
    return 0;
}

static void test_overlaps(void) {
    CHECK(qz_overlaps(term_no("AEB"), term_no("ADAS")), "1段");
    CHECK(qz_overlaps(term_no("ADAS"), term_no("AEB")), "逆向き");
    CHECK(qz_overlaps(term_no("FOTA"), term_no("リプログラミング")), "2段");
    CHECK(!qz_overlaps(term_no("FOTA"), term_no("SOTA")), "兄弟");
    CHECK(!qz_overlaps(term_no("ABS"), term_no("ESC")), "無関係");
}

/* 100万問を作り、すべての問題が規則どおりかを調べる */
static void test_questions(void) {
    static uint32_t seen[QZ_TERM_MAX];
    uint32_t position[QZ_CHOICES] = {0};
    uint32_t formats[3] = {0};
    uint32_t last = QZ_TERM_MAX;
    const uint32_t rounds = 1000000u / QZ_TERM_COUNT + 1;

    qz_init(20261224);
    CHECK(qz_start(QZ_MODE_NORMAL, QZ_ALL_FIELDS, QZ_FORMAT_MIX) == QZ_TERM_COUNT, "全分野");
    for (uint32_t round = 1; round <= rounds; round++) {
        for (uint32_t n = 0; n < QZ_TERM_COUNT; n++) {
            CHECK(qz_next() == 1, "終わらない");
            const QzQuestion *q = qz_question();
            const uint32_t correct = find_correct();
            CHECK(correct < QZ_CHOICES, "正解が含まれる");
            if (correct >= QZ_CHOICES) {
                return;
            }
            const uint32_t term = q->choices[correct];
            CHECK(term != last, "続けて出ない");
            last = term;
            seen[term]++;
            position[correct]++;
            formats[q->format]++;
            for (uint32_t i = 0; i < QZ_CHOICES; i++) {
                const uint32_t other = q->choices[i];
                CHECK(i == correct || !qz_overlaps(other, term), "意味が重ならない");
                CHECK(QZ_TERMS[other].group == QZ_TERMS[term].group, "同じまとまり");
                CHECK(other != q->choices[(i + 1) % QZ_CHOICES], "選択肢が重複しない");
            }
        }
        for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
            CHECK(seen[i] == round, "1周で1回ずつ");
        }
    }
    const double total = (double)rounds * QZ_TERM_COUNT;
    for (uint32_t i = 0; i < QZ_CHOICES; i++) {
        CHECK(position[i] > total * 0.33 && position[i] < total * 0.337, "正解の位置の偏り");
    }
    CHECK(formats[0] == 0, "形式");
    CHECK(formats[1] > total * 0.495 && formats[1] < total * 0.505, "形式の偏り");
    printf("出題 %.0f問、正解の位置 %u / %u / %u\n", total, position[0], position[1], position[2]);
}

static void test_start(void) {
    qz_init(1);
    CHECK(qz_question() == NULL, "開始前");
    CHECK(qz_answer(0) == 0, "開始前の回答");
    CHECK(qz_start(QZ_MODE_NORMAL, 0, QZ_FORMAT_MIX) == 0, "分野なし");
    CHECK(qz_next() == 0, "分野なし");
    CHECK(qz_start(2, QZ_ALL_FIELDS, 0) == 0, "範囲外のモード");
    CHECK(qz_start(0, QZ_ALL_FIELDS, 3) == 0, "範囲外の形式");
    CHECK(qz_start(0, 0xFFFFFFFFu, 0) == QZ_TERM_COUNT, "余分なビット");

    for (uint32_t field = 0; field < QZ_FIELD_COUNT; field++) {
        for (uint32_t format = QZ_FORMAT_TERM; format <= QZ_FORMAT_CLUE; format++) {
            CHECK(qz_start(QZ_MODE_NORMAL, 1u << field, format) == qz_field_terms(field), "語数");
            for (uint32_t n = 0; n < 300; n++) {
                qz_next();
                CHECK(qz_question()->format == format, "形式の指定");
                CHECK(QZ_TERMS[qz_question()->choices[find_correct()]].field == field, "分野の指定");
            }
        }
    }
}

static void test_seed(void) {
    uint32_t first[20];
    unsigned same = 0;
    for (uint32_t seed = 0; seed < 3; seed++) { /* 種0でも動く */
        qz_init(seed + 1);
        qz_start(QZ_MODE_NORMAL, QZ_ALL_FIELDS, QZ_FORMAT_MIX);
        for (uint32_t i = 0; i < 20; i++) {
            qz_next();
            const uint32_t term = qz_question()->choices[find_correct()];
            same += seed > 0 && first[i] == term;
            first[i] = term;
        }
    }
    CHECK(same < 10, "種が違えば順番も違う");
    qz_init(0);
    CHECK(qz_start(QZ_MODE_NORMAL, QZ_ALL_FIELDS, 0) && qz_next(), "種0");
}

static void test_answer_and_review(void) {
    qz_init(7);
    qz_start(QZ_MODE_NORMAL, 1u << QZ_FIELD_DRIVE, QZ_FORMAT_MIX);

    /* 最初の3問を間違え、残りの3問を正解する */
    for (uint32_t n = 0; n < 6; n++) {
        qz_next();
        const uint32_t correct = find_correct();
        const uint32_t term = qz_question()->choices[correct];
        CHECK(qz_result() == NULL, "回答前は結果を返さない");
        CHECK(qz_answer(3) == 0, "範囲外の回答");
        CHECK(qz_answer(n < 3 ? (correct + 1) % 3 : correct) == 1, "回答");
        CHECK(qz_answer(correct) == 0, "2回目の回答");
        CHECK(qz_result()->correct == correct, "正解の位置");
        CHECK(qz_result()->is_correct == (n >= 3), "正誤");
        CHECK(qz_record(term)->asked == 1 && qz_record(term)->right == (n >= 3), "記録");
        CHECK(qz_record(term)->review == (n < 3), "復習の要否");
    }
    CHECK(qz_session()->asked == 6 && qz_session()->right == 3 && qz_session()->streak == 3, "今回の成績");
    CHECK(qz_field_asked(QZ_FIELD_DRIVE) == 6 && qz_field_right(QZ_FIELD_DRIVE) == 3, "分野の成績");
    CHECK(qz_field_asked(QZ_FIELD_EV) == 0, "ほかの分野");
    CHECK(qz_review_count() == 3, "復習の語数");

    /* 復習：1問だけ間違えると、2周目にその1問だけが出る */
    CHECK(qz_start(QZ_MODE_REVIEW, QZ_ALL_FIELDS, QZ_FORMAT_MIX) == 3, "復習の開始");
    CHECK(qz_session()->asked == 0, "今回の成績は0から");
    uint32_t wrong = QZ_TERM_MAX;
    for (uint32_t n = 0; n < 3; n++) {
        CHECK(qz_next() == 1, "復習");
        const uint32_t correct = find_correct();
        CHECK(qz_record(qz_question()->choices[correct])->review == 1, "間違えた用語だけ");
        if (n == 0) {
            wrong = qz_question()->choices[correct];
        }
        qz_answer(n == 0 ? (correct + 1) % 3 : correct);
    }
    CHECK(qz_review_count() == 1, "残り1語");
    CHECK(qz_next() == 1, "2周目");
    CHECK(qz_question()->choices[find_correct()] == wrong, "間違えた1語");
    qz_answer(find_correct());
    CHECK(qz_next() == 0, "復習完了");
    CHECK(qz_question() == NULL, "完了後は問題がない");
    CHECK(qz_start(QZ_MODE_REVIEW, QZ_ALL_FIELDS, QZ_FORMAT_MIX) == 0, "復習なし");
}

static void test_restore(void) {
    qz_init(3);
    CHECK(qz_restore(0, 5, 3, 1) == 1, "正しい値");
    CHECK(qz_record(0)->asked == 5 && qz_record(0)->right == 3 && qz_record(0)->review == 1, "正しい値");
    CHECK(qz_restore(QZ_TERM_COUNT, 1, 1, 0) == 0, "範囲外の用語");
    CHECK(qz_restore(1, 2, 3, 0) == 0, "正解数が多すぎる");
    CHECK(qz_restore(1, QZ_ASKED_MAX + 1, 0, 0) == 0, "回答数が多すぎる");
    CHECK(qz_restore(1, 1, 1, 2) == 0, "復習の値");
    CHECK(qz_record(1)->asked == 0, "不正な値は入らない");
    CHECK(qz_record(QZ_TERM_COUNT) == NULL, "範囲外の記録");

    /* 上限に達しても値があふれない */
    qz_restore(term_no("ABS"), QZ_ASKED_MAX, QZ_ASKED_MAX, 0);
    qz_start(QZ_MODE_NORMAL, 1u << QZ_FIELD_DRIVE, 0);
    for (uint32_t n = 0; n < 6; n++) {
        qz_next();
        qz_answer(find_correct());
    }
    CHECK(qz_record(term_no("ABS"))->asked == QZ_ASKED_MAX, "上限");
    CHECK(qz_record(term_no("ABS"))->right == QZ_ASKED_MAX, "上限");
    qz_reset();
    CHECK(qz_record(0)->asked == 0 && qz_review_count() == 0, "消去");
}

int main(void) {
    test_data();
    test_overlaps();
    test_questions();
    test_start();
    test_seed();
    test_answer_and_review();
    test_restore();
    printf("確認 %u件、失敗 %u件\n", g_checks, g_failures);
    return g_failures == 0 ? 0 : 1;
}
