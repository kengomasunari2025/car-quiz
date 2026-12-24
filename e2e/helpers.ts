import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

export interface Term {
  name: string
  clue: string
  note: string
  group: string
  broader: string
  field: string
}

/** C言語の用語表（quiz_data.c）を、画面とは別の方法で直接読む */
function readTerms(): Term[] {
  const source = readFileSync(new URL('../c/src/quiz_data.c', import.meta.url), 'utf8')
  const row = /\{"(.*?)", "(.*?)",\s+"(.*?)",\s+"(.*?)",\s+"(.*?)", QZ_FIELD_(\w+), QZ_GROUP_(\w+)\}/g
  return [...source.matchAll(row)].map(([, name = '', , clue = '', note = '', broader = '', field = '', group = '']) => ({
    name, clue, note, broader, field, group,
  }))
}
export const TERMS = readTerms()
const byName = new Map(TERMS.map((term) => [term.name, term]))
const byClue = new Map(TERMS.map((term) => [term.clue, term]))
export const termOf = (text: string): Term => {
  const term = byName.get(text) ?? byClue.get(text)
  if (!term) throw new Error(`用語表にない: ${text}`)
  return term
}

/** 上位の用語をたどって、意味が重なるかを調べる */
export function overlaps(a: Term, b: Term): boolean {
  const chain = (term: Term): string[] => [term.name, ...(term.broader ? chain(termOf(term.broader)) : [])]
  return chain(a).includes(b.name) || chain(b).includes(a.name)
}

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })
export const choices = (page: Page) => page.getByRole('region', { name: '問題' }).locator('ol button')
export const explanation = (page: Page) => page.getByRole('region', { name: '解説' })
export const status = (page: Page) => page.locator('.status p')

export async function open(page: Page) {
  await page.goto('/')
  await expect(button(page, 'クイズを始める')).toBeVisible()
}

export async function chooseOnly(page: Page, ...fields: string[]) {
  await button(page, 'すべて外す').click()
  for (const field of fields) await page.getByRole('checkbox', { name: field }).check()
}

export const chooseFormat = (page: Page, name: string) => page.getByRole('radio', { name }).check()
export const start = (page: Page) => button(page, 'クイズを始める').click()
export const review = (page: Page) => button(page, /^間違えた問題を復習/).click()
export const quit = (page: Page) => button(page, '終わる').click()
export const next = (page: Page) => button(page, '次の問題へ').click()

export interface Shown {
  format: 'term' | 'clue'
  term: Term
  options: Term[]
  correct: number
}

/** 表示中の問題を読み取り、正解を用語表から求める */
export async function read(page: Page): Promise<Shown> {
  await expect(page.locator('.hint')).toHaveCount(1)
  const [heading, prompt, texts] = await page.getByRole('region', { name: '問題' }).evaluate((section) => [
    section.querySelector('h2')!.textContent!,
    section.querySelector('.prompt')?.textContent ?? null,
    Array.from(section.querySelectorAll('ol button'), (item) => item.lastElementChild!.firstChild!.textContent!),
  ] as const)
  const format = prompt === null ? 'clue' : 'term'
  const term = termOf(prompt ?? heading.replace(/^「(.*)」の説明として正しいものはどれ？$/, '$1'))
  const options = texts.map(termOf)
  const correct = options.indexOf(term)
  expect(options).toHaveLength(3)
  expect(correct, `${term.name} が選択肢にある`).toBeGreaterThanOrEqual(0)
  return { format, term, options, correct }
}

/** 1問回答する */
export async function play(page: Page, right = true): Promise<Shown> {
  const shown = await read(page)
  await choices(page).nth(right ? shown.correct : (shown.correct + 1) % 3).click()
  await expect(explanation(page)).toBeVisible()
  return shown
}

/** count問に回答し、最後の解説を表示したままにする。rightは何問目（0から）を正解するか */
export async function playMany(page: Page, count: number, right: (i: number) => boolean = () => true) {
  const list: Shown[] = []
  for (let i = 0; i < count; i++) {
    if (i > 0) await next(page)
    list.push(await play(page, right(i)))
  }
  return list
}

/** 成績表の1行：[回答, 正解, 正答率] */
export const statsRow = (page: Page, name: string) =>
  page.getByRole('row', { name: new RegExp(`^${name}`) }).locator('td').allTextContents()
