/* 出題、採点、成績の計算（詳細設計書 4章） */
#include "quiz.h"

/* このファイルの中だけで使う変数。malloc を使わず、大きさを決めて用意する */
static uint32_t g_random = 1;
static QzRecord g_records[QZ_TERM_MAX];
static QzSession g_session;

static uint32_t g_mode;
static uint32_t g_fields;
static uint32_t g_format;

static uint32_t g_deck[QZ_TERM_MAX]; /* シャッフルした用語番号の山 */
static uint32_t g_deck_count;
static uint32_t g_deck_pos;
static uint32_t g_last = QZ_TERM_MAX; /* 直前に出した用語。なければ QZ_TERM_MAX */

static QzQuestion g_question;
static QzResult g_result;
static uint32_t g_has_question;
static uint32_t g_answered;
static uint32_t g_correct; /* 正解の位置。回答されるまで外に出さない */

/* ---- 乱数（4.1） ---- */

static uint32_t next_random(void) {
    g_random ^= g_random << 13;
    g_random ^= g_random >> 17;
    g_random ^= g_random << 5;
    return g_random;
}

/* 0以上n未満の数を、同じ確率で返す */
static uint32_t random_below(uint32_t n) {
    /* xorshift32 は 1～0xFFFFFFFF を返す。1を引き、割り切れない端の値は引き直す */
    const uint32_t limit = UINT32_MAX - UINT32_MAX % n;
    uint32_t value;
    do {
        value = next_random() - 1u;
    } while (value >= limit);
    return value % n;
}

static void swap(uint32_t *a, uint32_t *b) {
    uint32_t keep = *a;
    *a = *b;
    *b = keep;
}

/* ---- 用語どうしの関係（4.3） ---- */

static uint32_t same_text(const char *a, const char *b) {
    while (*a != '\0' && *a == *b) {
        a++;
        b++;
    }
    return *a == *b;
}

/* 用語名から番号を探す。なければ QZ_TERM_MAX */
static uint32_t find_term(const char *name) {
    for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
        if (same_text(QZ_TERMS[i].name, name)) {
            return i;
        }
    }
    return QZ_TERM_MAX;
}

/* term の上位の用語をたどると target に着くか */
static uint32_t leads_to(uint32_t term, uint32_t target) {
    /* 用語表の書き間違いで輪になっても止まるよう、回数を限る */
    for (uint32_t step = 0; step < QZ_TERM_COUNT; step++) {
        if (term == target) {
            return 1;
        }
        if (QZ_TERMS[term].broader[0] == '\0') {
            return 0;
        }
        term = find_term(QZ_TERMS[term].broader);
        if (term == QZ_TERM_MAX) {
            return 0;
        }
    }
    return 0;
}

uint32_t qz_overlaps(uint32_t a, uint32_t b) {
    return leads_to(a, b) || leads_to(b, a);
}

/* ---- 用語の選択（4.2） ---- */

static uint32_t is_target(uint32_t term) {
    if (g_mode == QZ_MODE_REVIEW && g_records[term].review == 0) {
        return 0;
    }
    return (g_fields >> QZ_TERMS[term].field) & 1u;
}

/* 対象の用語を集めてシャッフルする */
static void fill_deck(void) {
    g_deck_count = 0;
    g_deck_pos = 0;
    for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
        if (is_target(i)) {
            g_deck[g_deck_count] = i;
            g_deck_count++;
        }
    }
    for (uint32_t i = g_deck_count; i > 1; i--) {
        swap(&g_deck[i - 1], &g_deck[random_below(i)]);
    }
    /* 同じ用語が続かないようにする */
    if (g_deck_count > 1 && g_deck[0] == g_last) {
        swap(&g_deck[0], &g_deck[1 + random_below(g_deck_count - 1)]);
    }
}

/* ---- 問題を作る ---- */

static void make_question(uint32_t term) {
    uint32_t pool[QZ_TERM_MAX];
    uint32_t count = 0;

    for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
        if (QZ_TERMS[i].group == QZ_TERMS[term].group && !qz_overlaps(i, term)) {
            pool[count] = i;
            count++;
        }
    }

    g_correct = random_below(QZ_CHOICES);
    uint32_t used = 0;
    for (uint32_t i = 0; i < QZ_CHOICES; i++) {
        if (i == g_correct) {
            g_question.choices[i] = term;
        } else {
            /* まだ使っていない中から1つ選び、前に寄せる */
            swap(&pool[used], &pool[used + random_below(count - used)]);
            g_question.choices[i] = pool[used];
            used++;
        }
    }

    g_question.format = g_format == QZ_FORMAT_MIX ? QZ_FORMAT_TERM + random_below(2) : g_format;
    g_question.prompt = g_question.format == QZ_FORMAT_TERM ? QZ_TERMS[term].clue : QZ_TERMS[term].name;
    g_has_question = 1;
    g_answered = 0;
}

/* ---- 公開する関数 ---- */

void qz_init(uint32_t seed) {
    g_random = seed == 0 ? 0x9E3779B9u : seed;
    g_session = (QzSession){0, 0, 0};
    g_deck_count = 0;
    g_deck_pos = 0;
    g_last = QZ_TERM_MAX;
    g_has_question = 0;
    g_answered = 0;
    qz_reset();
}

uint32_t qz_start(uint32_t mode, uint32_t fields, uint32_t format) {
    g_has_question = 0;
    g_answered = 0;
    g_deck_count = 0;
    g_deck_pos = 0;
    if (mode > QZ_MODE_REVIEW || format > QZ_FORMAT_CLUE) {
        return 0;
    }
    g_mode = mode;
    g_fields = fields & QZ_ALL_FIELDS;
    g_format = format;
    g_session = (QzSession){0, 0, 0};
    fill_deck();
    return g_deck_count;
}

uint32_t qz_next(void) {
    if (g_deck_pos >= g_deck_count) {
        fill_deck();
    }
    if (g_deck_count == 0) {
        g_has_question = 0;
        return 0;
    }
    g_last = g_deck[g_deck_pos];
    g_deck_pos++;
    make_question(g_last);
    return 1;
}

uint32_t qz_answer(uint32_t choice) {
    if (!g_has_question || g_answered || choice >= QZ_CHOICES) {
        return 0;
    }
    QzRecord *record = &g_records[g_question.choices[g_correct]];

    g_answered = 1;
    g_result = (QzResult){choice, g_correct, choice == g_correct};
    if (record->asked < QZ_ASKED_MAX) {
        record->asked++;
        record->right += g_result.is_correct;
    }
    record->review = !g_result.is_correct;

    g_session.asked++;
    if (g_result.is_correct) {
        g_session.right++;
        g_session.streak++;
    } else {
        g_session.streak = 0;
    }
    return 1;
}

const QzQuestion *qz_question(void) { return g_has_question ? &g_question : 0; }
const QzResult *qz_result(void) { return g_has_question && g_answered ? &g_result : 0; }
const QzSession *qz_session(void) { return &g_session; }

/* ---- 記録 ---- */

const QzRecord *qz_record(uint32_t term) { return term < QZ_TERM_COUNT ? &g_records[term] : 0; }

uint32_t qz_restore(uint32_t term, uint32_t asked, uint32_t right, uint32_t review) {
    if (term >= QZ_TERM_COUNT || asked > QZ_ASKED_MAX || right > asked || review > 1) {
        return 0;
    }
    g_records[term] = (QzRecord){asked, right, review};
    return 1;
}

void qz_reset(void) {
    for (uint32_t i = 0; i < QZ_TERM_MAX; i++) {
        g_records[i] = (QzRecord){0, 0, 0};
    }
}

uint32_t qz_review_count(void) {
    uint32_t count = 0;
    for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
        count += g_records[i].review;
    }
    return count;
}

uint32_t qz_field_terms(uint32_t field) {
    uint32_t count = 0;
    for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
        count += QZ_TERMS[i].field == field;
    }
    return count;
}

uint32_t qz_field_asked(uint32_t field) {
    uint32_t total = 0;
    for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
        if (QZ_TERMS[i].field == field) {
            total += g_records[i].asked;
        }
    }
    return total;
}

uint32_t qz_field_right(uint32_t field) {
    uint32_t total = 0;
    for (uint32_t i = 0; i < QZ_TERM_COUNT; i++) {
        if (QZ_TERMS[i].field == field) {
            total += g_records[i].right;
        }
    }
    return total;
}
