/* ブラウザ（TypeScript）から呼び出す関数（詳細設計書 5章） */
#include "quiz.h"

#define QZ_EXPORT(name) __attribute__((export_name(#name)))
#define NONE (-1)

/* 出題と記録 */
QZ_EXPORT(init) void api_init(uint32_t seed) { qz_init(seed); }
QZ_EXPORT(start) uint32_t api_start(uint32_t mode, uint32_t fields, uint32_t format) {
    return qz_start(mode, fields, format);
}
QZ_EXPORT(next) uint32_t api_next(void) { return qz_next(); }
QZ_EXPORT(answer) uint32_t api_answer(uint32_t choice) { return qz_answer(choice); }
QZ_EXPORT(restore) uint32_t api_restore(uint32_t term, uint32_t asked, uint32_t right, uint32_t review) {
    return qz_restore(term, asked, right, review);
}
QZ_EXPORT(reset) void api_reset(void) { qz_reset(); }

/* 用語表。範囲外の番号には空の文字列を返す */
static const QzTerm EMPTY = {"", "", "", "", "", 0, 0};
static const QzTerm *term_at(uint32_t i) { return i < QZ_TERM_COUNT ? &QZ_TERMS[i] : &EMPTY; }

QZ_EXPORT(term_count) uint32_t api_term_count(void) { return QZ_TERM_COUNT; }
QZ_EXPORT(term_name) const char *api_term_name(uint32_t i) { return term_at(i)->name; }
QZ_EXPORT(term_full) const char *api_term_full(uint32_t i) { return term_at(i)->full; }
QZ_EXPORT(term_clue) const char *api_term_clue(uint32_t i) { return term_at(i)->clue; }
QZ_EXPORT(term_note) const char *api_term_note(uint32_t i) { return term_at(i)->note; }
QZ_EXPORT(term_field) uint32_t api_term_field(uint32_t i) { return term_at(i)->field; }

/* 問題と採点結果。まだなければ NONE や空の文字列を返す */
QZ_EXPORT(question_format) int32_t api_question_format(void) {
    const QzQuestion *q = qz_question();
    return q ? (int32_t)q->format : NONE;
}
QZ_EXPORT(question_prompt) const char *api_question_prompt(void) {
    const QzQuestion *q = qz_question();
    return q ? q->prompt : "";
}
QZ_EXPORT(question_choice) int32_t api_question_choice(uint32_t i) {
    const QzQuestion *q = qz_question();
    return q && i < QZ_CHOICES ? (int32_t)q->choices[i] : NONE;
}
QZ_EXPORT(result_chosen) int32_t api_result_chosen(void) {
    const QzResult *r = qz_result();
    return r ? (int32_t)r->chosen : NONE;
}
QZ_EXPORT(result_correct) int32_t api_result_correct(void) {
    const QzResult *r = qz_result();
    return r ? (int32_t)r->correct : NONE;
}

/* 成績 */
QZ_EXPORT(session_asked) uint32_t api_session_asked(void) { return qz_session()->asked; }
QZ_EXPORT(session_right) uint32_t api_session_right(void) { return qz_session()->right; }
QZ_EXPORT(session_streak) uint32_t api_session_streak(void) { return qz_session()->streak; }

QZ_EXPORT(record_asked) uint32_t api_record_asked(uint32_t i) { return i < QZ_TERM_COUNT ? qz_record(i)->asked : 0; }
QZ_EXPORT(record_right) uint32_t api_record_right(uint32_t i) { return i < QZ_TERM_COUNT ? qz_record(i)->right : 0; }
QZ_EXPORT(record_review) uint32_t api_record_review(uint32_t i) { return i < QZ_TERM_COUNT ? qz_record(i)->review : 0; }

QZ_EXPORT(field_count) uint32_t api_field_count(void) { return QZ_FIELD_COUNT; }
QZ_EXPORT(field_name) const char *api_field_name(uint32_t f) { return f < QZ_FIELD_COUNT ? QZ_FIELD_NAMES[f] : ""; }
QZ_EXPORT(field_terms) uint32_t api_field_terms(uint32_t f) { return qz_field_terms(f); }
QZ_EXPORT(field_asked) uint32_t api_field_asked(uint32_t f) { return qz_field_asked(f); }
QZ_EXPORT(field_right) uint32_t api_field_right(uint32_t f) { return qz_field_right(f); }
QZ_EXPORT(review_count) uint32_t api_review_count(void) { return qz_review_count(); }
