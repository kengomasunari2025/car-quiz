// 成績と設定を、ブラウザの保存領域に残す（詳細設計書 6章）
import { FORMAT, type Format, type Quiz } from './quiz'

const KEY = 'car-quiz:v1'

export interface Settings {
  format: Format
  /** 分野。0番目の分野が1、1番目が2、2番目が4…の合計 */
  fields: number
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 2 ** 32

/** 保存した成績をC言語に戻し、設定を返す。壊れている部分は読み飛ばす */
export function restore(quiz: Quiz): Settings {
  const all = 2 ** quiz.fields().length - 1
  const settings: Settings = { format: FORMAT.mix, fields: all }

  let saved: unknown
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return settings
  }
  if (!isObject(saved)) return settings

  if (isObject(saved.records)) {
    const records = new Map(Object.entries(saved.records))
    quiz.terms.forEach((term, i) => {
      const record = records.get(term.name)
      if (!Array.isArray(record) || record.length !== 3 || !record.every(isCount)) return
      const [asked, right, review] = record as [number, number, number]
      if (review <= 1) quiz.restore(i, { asked, right, review: review === 1 })
    })
  }
  if (Object.values(FORMAT).includes(saved.format as Format)) settings.format = saved.format as Format
  if (isCount(saved.fields) && saved.fields <= all) settings.fields = saved.fields
  return settings
}

/** 保存できたら true */
export function save(quiz: Quiz, settings: Settings): boolean {
  const records: Record<string, number[]> = {}
  quiz.terms.forEach((term, i) => {
    const { asked, right, review } = quiz.record(i)
    if (asked > 0 || review) records[term.name] = [asked, right, Number(review)]
  })
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...settings, records }))
    return true
  } catch {
    return false
  }
}
