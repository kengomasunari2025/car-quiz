/* 車載システム用語クイズ：構造体、定数、関数の宣言（詳細設計書 2章、3章） */
#ifndef QUIZ_H
#define QUIZ_H

#include <stdint.h>

#define QZ_TERM_MAX 256u  /* 用語表に入れられる最大の語数 */
#define QZ_CHOICES 3u     /* 選択肢の数 */
#define QZ_ASKED_MAX 1000000u

/* 分野 */
enum {
    QZ_FIELD_BASIC,
    QZ_FIELD_DRIVE,
    QZ_FIELD_ADAS,
    QZ_FIELD_HMI,
    QZ_FIELD_EV,
    QZ_FIELD_NET,
    QZ_FIELD_DIAG,
    QZ_FIELD_SOFT,
    QZ_FIELD_BIZ,
    QZ_FIELD_COUNT /* 分野の数 */
};
#define QZ_ALL_FIELDS ((1u << QZ_FIELD_COUNT) - 1u)

/* まとまり：紛らわしい用語の集まり。1つに3語以上入れる */
enum {
    QZ_GROUP_PARTS,
    QZ_GROUP_STEPS,
    QZ_GROUP_EE_TYPES,
    QZ_GROUP_AREAS,
    QZ_GROUP_SAFETY,
    QZ_GROUP_AUTONOMY,
    QZ_GROUP_SENSORS,
    QZ_GROUP_LEVELS,
    QZ_GROUP_SCREEN,
    QZ_GROUP_KINDS,
    QZ_GROUP_NEW_CARS,
    QZ_GROUP_POWER,
    QZ_GROUP_BUS,
    QZ_GROUP_CONNECTED,
    QZ_GROUP_V2X_KINDS,
    QZ_GROUP_DIAG,
    QZ_GROUP_RUNTIME,
    QZ_GROUP_AUTOSAR_PARTS,
    QZ_GROUP_DEV_RULES,
    QZ_GROUP_COMPANIES,
    QZ_GROUP_MODELS,
    QZ_GROUP_PROCESS,
    QZ_GROUP_V_TESTS
};

/* モード */
enum { QZ_MODE_NORMAL, QZ_MODE_REVIEW };

/* 出題形式 */
enum {
    QZ_FORMAT_MIX,  /* 2つを混ぜる */
    QZ_FORMAT_TERM, /* 説明を読んで用語を選ぶ */
    QZ_FORMAT_CLUE  /* 用語を見て説明を選ぶ */
};

typedef struct {
    const char *name;    /* 用語 */
    const char *full;    /* 読み・正式名称 */
    const char *clue;    /* 問題用の説明 */
    const char *note;    /* 解説 */
    const char *broader; /* 意味が重なる上位の用語。なければ "" */
    uint32_t field;
    uint32_t group;
} QzTerm;

typedef struct {
    uint32_t format;
    const char *prompt;           /* 問題文に出す説明、または用語 */
    uint32_t choices[QZ_CHOICES]; /* 選択肢の用語番号 */
} QzQuestion;

typedef struct {
    uint32_t chosen;  /* 選んだ位置（0～2） */
    uint32_t correct; /* 正解の位置（0～2） */
    uint32_t is_correct;
} QzResult;

typedef struct {
    uint32_t asked;  /* 回答数 */
    uint32_t right;  /* 正解数 */
    uint32_t review; /* 復習が必要なら1 */
} QzRecord;

typedef struct {
    uint32_t asked;
    uint32_t right;
    uint32_t streak; /* 連続正解数 */
} QzSession;

/* 用語表（quiz_data.c） */
extern const char *const QZ_FIELD_NAMES[QZ_FIELD_COUNT];
extern const QzTerm QZ_TERMS[];
extern const uint32_t QZ_TERM_COUNT;

/* 準備と出題 */
void qz_init(uint32_t seed);
uint32_t qz_start(uint32_t mode, uint32_t fields, uint32_t format);
uint32_t qz_next(void);
uint32_t qz_answer(uint32_t choice);

/* 結果の参照。まだ問題や結果がなければ 0（NULL）を返す */
const QzQuestion *qz_question(void);
const QzResult *qz_result(void);
const QzSession *qz_session(void);

/* 記録 */
const QzRecord *qz_record(uint32_t term);
uint32_t qz_restore(uint32_t term, uint32_t asked, uint32_t right, uint32_t review);
void qz_reset(void);
uint32_t qz_review_count(void);
uint32_t qz_field_terms(uint32_t field);
uint32_t qz_field_asked(uint32_t field);
uint32_t qz_field_right(uint32_t field);

/* 2つの用語の意味が重なり、同じ問題に出せないなら1 */
uint32_t qz_overlaps(uint32_t a, uint32_t b);

#endif
