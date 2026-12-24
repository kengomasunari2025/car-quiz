import { expect, test } from '@playwright/test'
import {
  button, chooseFormat, chooseOnly, choices, explanation, next, open, play, playMany, quit, read, review, start, statsRow,
  status, TERMS, type Shown,
} from './helpers'

test('UAT-01 初めて使う', async ({ page }) => {
  await open(page)
  await start(page)
  for (let i = 0; i < 10; i++) {
    if (i > 0) await next(page)
    const { term } = await play(page, i % 4 !== 0)
    await expect(explanation(page)).toContainText(term.name)
    await expect(explanation(page)).toContainText(term.note)
  }
  await quit(page)
  await expect(page.getByText('今回の結果：10問中7問正解（正答率70%）')).toBeVisible()
})

test('UAT-02 くり返し解く', async ({ page }) => {
  await open(page)
  await chooseOnly(page, '走行・安全')
  await start(page)
  const kinds = new Map<string, Set<string>>()
  for (const { term, format, options } of await playMany(page, 60)) {
    const seen = kinds.get(term.name) ?? new Set()
    kinds.set(term.name, seen.add([format, ...options.map((option) => option.name)].join()))
  }
  expect(kinds.size).toBe(6)
  for (const [name, seen] of kinds) expect(seen.size, name).toBeGreaterThanOrEqual(5)
})

/** 用語によって、正解するかどうかを決めて1問回答する */
async function playBy(page: Parameters<typeof read>[0], isRight: (shown: Shown) => boolean) {
  const shown = await read(page)
  const right = isRight(shown)
  await choices(page).nth(right ? shown.correct : (shown.correct + 1) % 3).click()
  await expect(explanation(page)).toBeVisible()
  return { ...shown, right }
}

test('UAT-03 苦手な分野を見つける', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  await start(page)
  for (let i = 0; i < 128; i++) {
    if (i > 0) await next(page)
    await playBy(page, ({ term }) => term.field !== 'EV')
  }
  await quit(page)
  const rates = await page.locator('tbody tr').evaluateAll((rows) => rows.map((row) => [row.children[0]!.textContent, row.children[3]!.textContent]))
  expect(rates.filter(([, rate]) => rate !== '100%')).toEqual([['EV・充電', '0%']])

  await chooseOnly(page, 'EV・充電')
  await start(page)
  for (const { term } of await playMany(page, 10)) expect(term.field).toBe('EV')
  await quit(page)
  expect(await statsRow(page, 'EV・充電')).toEqual(['20', '10', '50%'])
})

test('UAT-04 間違えた問題を復習する', async ({ page }) => {
  await open(page)
  await chooseOnly(page, '画面・ナビ')
  await start(page)
  await playMany(page, 7, () => false)
  await quit(page)
  await review(page)
  let left = 7
  for (let i = 0; left > 0; i++) {
    if (i > 0) await next(page)
    const right = i % 3 !== 0
    await play(page, right)
    if (right) left--
    await expect(status(page)).toContainText(`復習 残り${left}語`)
  }
  await next(page)
  await expect(page.getByRole('heading', { name: '復習が終わりました' })).toBeVisible()
})

test('UAT-05 翌日に続きをする', async ({ browser, baseURL }) => {
  const today = await browser.newContext({ baseURL })
  const page = await today.newPage()
  await open(page)
  await chooseFormat(page, '説明を読んで用語を選ぶ')
  await chooseOnly(page, 'ソフト開発')
  await start(page)
  const missed = (await playMany(page, 5, (i) => i > 1)).slice(0, 2).map((shown) => shown.term.name)
  const storageState = await today.storageState()
  await today.close() // 「終わる」を押さずに閉じる

  const tomorrow = await browser.newContext({ baseURL, storageState })
  const again = await tomorrow.newPage()
  await open(again)
  await expect(again.getByRole('radio', { name: '説明を読んで用語を選ぶ' })).toBeChecked()
  await expect(again.getByRole('checkbox', { checked: true })).toHaveCount(1)
  expect(await statsRow(again, 'ソフト開発')).toEqual(['5', '3', '60%'])
  await review(again)
  expect((await playMany(again, 2)).map((shown) => shown.term.name).sort()).toEqual(missed.sort())
  await tomorrow.close()
})

test('UAT-06 似た略語を区別する', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  const seen = { ABS: new Set<string>(), OTA: new Set<string>() }
  for (const format of ['説明を読んで用語を選ぶ', '用語を見て説明を選ぶ']) {
    await chooseFormat(page, format)
    for (const [field, name, count] of [['走行・安全', 'ABS', 36], ['診断・更新', 'OTA', 48]] as const) {
      await chooseOnly(page, field)
      await start(page)
      for (const { term, options } of await playMany(page, count)) {
        if (term.name === name) for (const option of options) if (option !== term) seen[name].add(option.name)
      }
      await quit(page)
    }
  }
  const safety = TERMS.filter((term) => term.group === 'SAFETY').map((term) => term.name)
  expect(seen.ABS.size).toBeGreaterThanOrEqual(3)
  expect([...seen.ABS].filter((name) => !safety.includes(name))).toEqual([])
  expect(seen.OTA.size).toBeGreaterThanOrEqual(3)
  expect([...seen.OTA].filter((name) => !['OBD', 'DTC', 'UDS', 'キャリブレーション'].includes(name))).toEqual([])
})

test('UAT-07 スマートフォンで使う', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 700 }, hasTouch: true })
  const page = await context.newPage()
  const check = async () => {
    const { over, small } = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      small: Array.from(document.querySelectorAll('button'), (item) => item.getBoundingClientRect().height).filter((height) => height < 44),
    }))
    expect(over).toBeLessThanOrEqual(0)
    expect(small).toEqual([])
  }
  await open(page)
  await check()
  await button(page, 'クイズを始める').tap()
  for (let i = 0; i < 5; i++) {
    const { correct } = await read(page)
    await check()
    await choices(page).nth(correct).tap()
    await expect(explanation(page).getByRole('heading')).toBeInViewport()
    await check()
    await button(page, '次の問題へ').tap()
    await expect(page.getByRole('region', { name: '問題' }).getByRole('heading')).toBeInViewport()
  }
  await context.close()
})

test('UAT-08 電波の届かない場所で使う', async ({ page }) => {
  await open(page)
  let requests = 0
  await page.route('**/*', (route) => {
    requests++
    return route.abort()
  })
  await start(page)
  await playMany(page, 10, (i) => i < 8)
  await quit(page)
  await expect(page.getByText('今回の結果：10問中8問正解（正答率80%）')).toBeVisible()
  expect(requests).toBe(0)
  await page.unroute('**/*')
  await open(page)
  expect(await statsRow(page, '合計')).toEqual(['10', '8', '80%'])
})

test('UAT-09 全用語を覚え切る', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  await start(page)
  await playMany(page, 128, (i) => i % 8 !== 0)
  await quit(page)
  for (const row of await page.locator('tbody tr').all()) expect(Number(await row.locator('td').first().textContent())).toBeGreaterThan(0)
  await expect(button(page, '間違えた問題を復習（16語）')).toBeEnabled()
  await review(page)
  await playMany(page, 16)
  await next(page)
  await button(page, '最初の画面へ').click()
  await expect(button(page, '間違えた問題を復習（0語）')).toBeDisabled()
  expect(await statsRow(page, '合計')).toEqual(['144', '128', '89%'])
})
