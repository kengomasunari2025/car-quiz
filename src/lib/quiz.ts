// C言語（WebAssembly）の関数を呼び出し、結果をTypeScriptの型に直す（詳細設計書 5章）

export const MODE = { normal: 0, review: 1 } as const
export type Mode = (typeof MODE)[keyof typeof MODE]

export const FORMAT = { mix: 0, term: 1, clue: 2 } as const
export type Format = (typeof FORMAT)[keyof typeof FORMAT]

export interface Term {
  name: string
  full: string
  clue: string
  note: string
  field: number
}
export interface Question {
  format: Format
  prompt: string
  /** 選択肢の用語番号 */
  choices: number[]
}
/** 選んだ位置と、正解の位置（0～2） */
export interface Result {
  chosen: number
  correct: number
}
export interface Session {
  asked: number
  right: number
  streak: number
}
export interface TermRecord {
  asked: number
  right: number
  review: boolean
}
export interface FieldStats {
  name: string
  terms: number
  asked: number
  right: number
}

type Numbers = (...args: number[]) => number
const FUNCTIONS = [
  'init', 'start', 'next', 'answer', 'restore', 'reset',
  'term_count', 'term_name', 'term_full', 'term_clue', 'term_note', 'term_field',
  'question_format', 'question_prompt', 'question_choice', 'result_chosen', 'result_correct',
  'session_asked', 'session_right', 'session_streak',
  'record_asked', 'record_right', 'record_review',
  'field_count', 'field_name', 'field_terms', 'field_asked', 'field_right', 'review_count',
] as const
type Exports = Record<(typeof FUNCTIONS)[number], Numbers> & { memory: WebAssembly.Memory }

const range = (count: number) => Array.from({ length: count }, (_, i) => i)

export type Quiz = ReturnType<typeof connect>

function connect(c: Exports) {
  const decoder = new TextDecoder()
  /** ポインタの位置から、値が0のバイトの手前までを文字として読む */
  const text = (pointer: number) => {
    const bytes = new Uint8Array(c.memory.buffer)
    return decoder.decode(bytes.subarray(pointer, bytes.indexOf(0, pointer)))
  }

  const terms: Term[] = range(c.term_count()).map((i) => ({
    name: text(c.term_name(i)),
    full: text(c.term_full(i)),
    clue: text(c.term_clue(i)),
    note: text(c.term_note(i)),
    field: c.term_field(i),
  }))

  return {
    terms,
    /** 対象の語数を返す。0なら始められない */
    start: (mode: Mode, fields: number, format: Format) => c.start(mode, fields, format),
    /** 次の問題。復習する用語がなくなったら null */
    next: (): Question | null =>
      c.next() === 0
        ? null
        : {
            format: c.question_format() as Format,
            prompt: text(c.question_prompt()),
            choices: range(3).map((i) => c.question_choice(i)),
          },
    /** 受け付けられない回答なら null */
    answer: (choice: number): Result | null =>
      c.answer(choice) === 0 ? null : { chosen: c.result_chosen(), correct: c.result_correct() },
    session: (): Session => ({ asked: c.session_asked(), right: c.session_right(), streak: c.session_streak() }),
    fields: (): FieldStats[] =>
      range(c.field_count()).map((i) => ({
        name: text(c.field_name(i)),
        terms: c.field_terms(i),
        asked: c.field_asked(i),
        right: c.field_right(i),
      })),
    reviewCount: () => c.review_count(),
    record: (term: number): TermRecord => ({
      asked: c.record_asked(term),
      right: c.record_right(term),
      review: c.record_review(term) === 1,
    }),
    restore: (term: number, record: TermRecord) =>
      c.restore(term, record.asked, record.right, record.review ? 1 : 0) === 1,
    reset: () => void c.reset(),
  }
}

export async function loadQuiz(): Promise<Quiz> {
  const response = await fetch(`${import.meta.env.BASE_URL}quiz.wasm`)
  if (!response.ok) throw new Error(`quiz.wasm: ${response.status}`)
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer())
  const c = instance.exports as unknown as Exports
  c.init(crypto.getRandomValues(new Uint32Array(1))[0]!)
  return connect(c)
}
