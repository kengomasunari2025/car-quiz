import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import {
  button, chooseFormat, chooseOnly, choices, explanation, next, open, overlaps, play, playMany, quit, read, review, start,
  statsRow, status, TERMS,
} from './helpers'

const KEY = 'car-quiz:v1'
const FIELDS: [string, number][] = [
  ['ECUの基礎', 18], ['走行・安全', 6], ['ADAS・自動運転', 18], ['画面・ナビ', 7], ['EV・充電', 10],
  ['車載通信・つながる車', 22], ['診断・更新', 8], ['ソフト開発', 15], ['業界用語・品質', 24],
]
const names = (list: { term: { name: string } }[]) => list.map((shown) => shown.term.name)
const sorted = (list: string[]) => [...list].sort()

// どの項目でも、画面の中でエラーが起きたら不合格にする
let errors: string[] = []
test.beforeEach(({ page }) => {
  errors = []
  page.on('pageerror', (error) => errors.push(error.message))
})
test.afterEach(() => expect(errors).toEqual([]))

test('ST-01 最初の表示', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('checkbox')).toHaveCount(9)
  for (const [name, count] of FIELDS) {
    await expect(page.getByRole('checkbox', { name: `${name}（${count}語）` })).toBeChecked()
  }
  await expect(page.getByRole('radio')).toHaveCount(3)
  await expect(page.getByRole('radio', { name: 'ミックス' })).toBeChecked()
  await expect(page.getByText('128語から、終わるまでランダムに出題します。')).toBeVisible()
  await expect(button(page, '間違えた問題を復習（0語）')).toBeDisabled()
  await expect(page.getByText('まだ回答がありません。')).toBeVisible()
  expect(TERMS).toHaveLength(128)
})

test('ST-02 説明を読んで用語を選ぶ形式', async ({ page }) => {
  await open(page)
  await chooseFormat(page, '説明を読んで用語を選ぶ')
  await start(page)
  await expect(page.getByRole('heading', { name: '次の説明にあてはまる用語はどれ？' })).toBeVisible()
  const list = await playMany(page, 30)
  expect(list.every((shown) => shown.format === 'term')).toBe(true)
})

test('ST-03 用語を見て説明を選ぶ形式', async ({ page }) => {
  await open(page)
  await chooseFormat(page, '用語を見て説明を選ぶ')
  await start(page)
  const list = await playMany(page, 30)
  expect(list.every((shown) => shown.format === 'clue')).toBe(true)
})

test('ST-04 ミックス', async ({ page }) => {
  await open(page)
  await start(page)
  const list = await playMany(page, 40)
  expect(new Set(list.map((shown) => shown.format)).size).toBe(2)
})

async function expectExplained(page: Page, format: string) {
  await open(page)
  await chooseFormat(page, format)
  await start(page)
}
for (const [id, title, right] of [
  ['ST-05', '正解したときの表示', true],
  ['ST-06', '間違えたときの表示', false],
] as const) {
  test(`${id} ${title}`, async ({ page }) => {
    for (const format of ['説明を読んで用語を選ぶ', '用語を見て説明を選ぶ']) {
      await expectExplained(page, format)
      const { term, options, correct } = await play(page, right)
      await expect(explanation(page).getByRole('heading')).toHaveText(right ? '○ 正解です' : `× 正解は「${term.name}」です`)
      await expect(explanation(page)).toContainText(term.note)
      await expect(choices(page).nth(correct)).toContainText('○ 正解')
      await expect(page.getByText('× あなたの回答')).toHaveCount(right ? 0 : 1)
      if (!right) await expect(choices(page).nth((correct + 1) % 3)).toContainText('× あなたの回答')
      for (const [i, option] of options.entries()) {
        await expect(choices(page).nth(i)).toContainText(option.name)
        await expect(choices(page).nth(i)).toContainText(option.clue)
        await expect(choices(page).nth(i)).toBeDisabled()
      }
    }
  })
}

test('ST-07 用語集との一致', async ({ page }) => {
  // PDFから取り出した文章は改行の位置が違うので、空白を除いて比べる
  const plain = (text: string) => text.normalize('NFKC').replace(/\s/g, '')
  const pdf = plain(readFileSync(new URL('./glossary.txt', import.meta.url), 'utf8'))
  // PDFの表や、1つの説明を分けて作った21語は、もとになった部分と照合する
  const parts: Record<string, string[]> = {
    '入力（ECUの働き）': ['①センサーやスイッチから情報を読み取る（入力）'],
    '処理（ECUの働き）': ['②その情報をもとに計算・判断する（処理）'],
    '出力（ECUの働き）': ['③アクチュエーターに指示を出して動かす（出力）'],
    自動運転レベル0: ['運転の自動化なし（警報などの補助だけの場合を含む）'],
    自動運転レベル1: ['「加速・減速」か「ハンドル操作」のどちらか一方を支援する'],
    自動運転レベル2: ['「加速・減速」と「ハンドル操作」の両方を支援する'],
    自動運転レベル3: ['決められた条件の中で、システムがすべての運転を行う。システムから求められたら、人が運転を代わる'],
    自動運転レベル4: ['決められた条件の中で、システムがすべての運転を行う。条件の中では、人が代わる必要はない'],
    自動運転レベル5: ['条件の限定なしに、システムがすべての運転を行う'],
    V2X: ['「通信」と「電気」の2つの意味がある。単にV2Xというときは、通信を指すことが多い。'],
    V2V: ['周りの車の動きを知る'],
    V2I: ['信号機などと通信し、信号や道路の情報を知る'],
    V2P: ['歩行者のスマホなどと通信し、見えない歩行者の存在を知る'],
    V2N: ['携帯回線でつながり、渋滞情報の取得やソフトの更新を行う'],
    V2G: ['送配電網に電気を送り、地域全体の電力の過不足を調整する'],
    V2H: ['自宅に電気を送り、家の電気として使う'],
    V2L: ['車から家電などに直接電気を送って使う'],
    実車での評価: ['車両への要求', '実車での評価'],
    システムテスト: ['システム設計', 'システムテスト'],
    ソフトの総合テスト: ['ソフトの要件定義', 'ソフトの総合テスト'],
    '単体テスト・結合テスト': ['ソフトの設計', '単体テスト・結合テスト'],
  }
  const missing: string[] = []
  for (const term of TERMS) {
    for (const part of parts[term.name] ?? [term.note]) {
      if (!pdf.includes(plain(part)) || !plain(term.note).includes(plain(part))) missing.push(`${term.name}: ${part}`)
    }
  }
  expect(missing).toEqual([])
  expect(Object.keys(parts)).toHaveLength(21)

  // 画面に出る内容（quiz.wasm）が、用語表と同じであること
  await open(page)
  const shown = await page.evaluate(async () => {
    const { instance } = await WebAssembly.instantiate(await (await fetch('/quiz.wasm')).arrayBuffer())
    const c = instance.exports as unknown as Record<string, (i?: number) => number> & { memory: WebAssembly.Memory }
    const text = (p: number) => {
      const bytes = new Uint8Array(c.memory.buffer)
      return new TextDecoder().decode(bytes.slice(p, bytes.indexOf(0, p)))
    }
    return Array.from({ length: c.term_count!() }, (_, i) => [c.term_name!(i), c.term_clue!(i), c.term_note!(i)].map(text))
  })
  expect(shown).toEqual(TERMS.map((term) => [term.name, term.clue, term.note]))
})

test('ST-08 正解の秘匿', async ({ page }) => {
  await open(page)
  const values = await page.evaluate(async () => {
    const { instance } = await WebAssembly.instantiate(await (await fetch('/quiz.wasm')).arrayBuffer())
    const c = instance.exports as unknown as Record<string, (...args: number[]) => number>
    c.init!(1)
    c.start!(0, 511, 0)
    c.next!()
    const before = [c.result_correct!(), c.result_chosen!()]
    c.answer!(0)
    const after = c.result_correct!()
    c.next!()
    return { before, after, again: c.result_correct!() }
  })
  expect(values.before).toEqual([-1, -1])
  expect(values.after).toBeGreaterThanOrEqual(0)
  expect(values.again).toBe(-1)
  await start(page)
  await read(page)
  await expect(explanation(page)).toHaveCount(0)
  await expect(page.locator('.right, .wrong, .mark')).toHaveCount(0)
})

test('ST-09 偏りのない出題', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page)
  await start(page)
  const list = names(await playMany(page, 256))
  const all = sorted(TERMS.map((term) => term.name))
  expect(sorted(list.slice(0, 128))).toEqual(all)
  expect(sorted(list.slice(128))).toEqual(all)
  expect(list.slice(0, 128)).not.toEqual(list.slice(128))
})

test('ST-10 続けて出ないこと', async ({ page }) => {
  await open(page)
  await chooseOnly(page, '走行・安全')
  await start(page)
  const list = names(await playMany(page, 60))
  expect(list.filter((name, i) => name === list[i - 1])).toEqual([])
})

test('ST-11 ランダム性', async ({ page }) => {
  const orders: string[][] = []
  for (let i = 0; i < 2; i++) {
    await open(page)
    await start(page)
    const list = await playMany(page, 30)
    orders.push(names(list))
    expect(new Set(list.map((shown) => shown.correct)).size).toBe(3)
  }
  expect(orders[0]).not.toEqual(orders[1])
})

test('ST-12 紛らわしい選択肢', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  await start(page)
  for (const { term, options } of await playMany(page, 128)) {
    expect(new Set(options).size, term.name).toBe(3)
    for (const option of options) {
      expect(option.group, term.name).toBe(term.group)
      if (option !== term) expect(overlaps(option, term), `${term.name} と ${option.name}`).toBe(false)
    }
  }
})

test('ST-13 分野の選択', async ({ page }) => {
  await open(page)
  await chooseOnly(page, '診断・更新')
  await expect(page.getByText('8語から、終わるまでランダムに出題します。')).toBeVisible()
  await start(page)
  const list = names(await playMany(page, 16))
  const expected = sorted(TERMS.filter((term) => term.field === 'DIAG').map((term) => term.name))
  expect(sorted(list.slice(0, 8))).toEqual(expected)
  expect(sorted(list.slice(8))).toEqual(expected)
})

test('ST-14 分野が0個', async ({ page }) => {
  await open(page)
  await button(page, 'すべて外す').click()
  await expect(button(page, 'クイズを始める')).toBeDisabled()
  await expect(page.getByText('分野を1つ以上選んでください。')).toBeVisible()
  await button(page, 'すべて選ぶ').click()
  await expect(button(page, 'クイズを始める')).toBeEnabled()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(9)
})

async function missThree(page: Page) {
  await open(page)
  await chooseOnly(page, '走行・安全')
  await start(page)
  const list = await playMany(page, 6, (i) => i >= 3)
  await quit(page)
  await expect(button(page, '間違えた問題を復習（3語）')).toBeEnabled()
  return sorted(names(list.slice(0, 3)))
}

test('ST-15 復習', async ({ page }) => {
  const missed = await missThree(page)
  await chooseOnly(page, 'EV・充電') // 分野の選択に関係なく、間違えた用語が出る
  await review(page)
  await expect(status(page)).toContainText('復習 残り3語')
  expect(sorted(names(await playMany(page, 3)))).toEqual(missed)
  await expect(status(page)).toContainText('復習 残り0語')
  await next(page)
  await expect(page.getByRole('heading', { name: '復習が終わりました' })).toBeFocused()
  await expect(page.getByText('今回は3問中3問正解でした。')).toBeVisible()
  await button(page, '最初の画面へ').click()
  await expect(button(page, '間違えた問題を復習（0語）')).toBeDisabled()
})

test('ST-16 復習での間違い', async ({ page }) => {
  await missThree(page)
  await review(page)
  const list = await playMany(page, 4, (i) => i !== 1)
  expect(list[3]!.term.name).toBe(list[1]!.term.name)
  await next(page)
  await expect(page.getByText('今回は4問中3問正解でした。')).toBeVisible()
})

test('ST-17 分野ごとの成績', async ({ page }) => {
  await open(page)
  await chooseOnly(page, '走行・安全')
  await start(page)
  await playMany(page, 6, (i) => i % 3 !== 0)
  await quit(page)
  expect(await statsRow(page, '走行・安全')).toEqual(['6', '4', '67%'])
  expect(await statsRow(page, 'EV・充電')).toEqual(['0', '0', '－'])
  expect(await statsRow(page, '合計')).toEqual(['6', '4', '67%'])
  await expect(page.getByText('復習が必要な用語は2語です。')).toBeVisible()
  await expect(page.getByText('今回の結果：6問中4問正解（正答率67%）')).toBeVisible()
})

test('ST-18 今回の成績', async ({ page }) => {
  await open(page)
  await start(page)
  await expect(status(page)).toContainText('正解 0 / 0問')
  await playMany(page, 2)
  await expect(status(page)).toContainText('連続 2問')
  await next(page)
  await play(page, false)
  await expect(status(page)).toContainText('連続 0問')
  await next(page)
  await play(page)
  await expect(status(page)).toContainText('正解 3 / 4問')
  await expect(status(page)).toContainText('連続 1問')
})

test('ST-19 成績の保存', async ({ page }) => {
  await missThree(page)
  await open(page)
  expect(await statsRow(page, '走行・安全')).toEqual(['6', '3', '50%'])
  await expect(button(page, '間違えた問題を復習（3語）')).toBeEnabled()
  // 続けて回答すると、前の成績に足される
  await start(page)
  await play(page)
  await quit(page)
  expect((await statsRow(page, '走行・安全')).slice(0, 2)).toEqual(['7', '4'])
})

test('ST-20 設定の保存', async ({ page }) => {
  await open(page)
  await chooseFormat(page, '用語を見て説明を選ぶ')
  await chooseOnly(page, 'EV・充電', 'ソフト開発')
  await open(page)
  await expect(page.getByRole('radio', { name: '用語を見て説明を選ぶ' })).toBeChecked()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(2)
  await expect(page.getByRole('checkbox', { name: 'EV・充電' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'ソフト開発' })).toBeChecked()
})

test('ST-21 成績を消す', async ({ page }) => {
  await missThree(page)
  page.once('dialog', (dialog) => dialog.dismiss())
  await button(page, '成績を消す').click()
  expect(await statsRow(page, '合計')).toEqual(['6', '3', '50%'])
  page.once('dialog', (dialog) => dialog.accept())
  await button(page, '成績を消す').click()
  await expect(page.getByText('まだ回答がありません。')).toBeVisible()
  await open(page)
  await expect(page.getByText('まだ回答がありません。')).toBeVisible()
  await expect(button(page, '間違えた問題を復習（0語）')).toBeDisabled()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1) // 設定は残る
})

test('ST-22 途中で終わる', async ({ page }) => {
  await open(page)
  await start(page)
  await read(page)
  await quit(page)
  await expect(page.getByText('今回の結果')).toHaveCount(0)
  await expect(page.getByText('まだ回答がありません。')).toBeVisible()
  await start(page)
  await play(page)
  await next(page)
  await read(page)
  await quit(page)
  await expect(page.getByText('今回の結果：1問中1問正解（正答率100%）')).toBeVisible()
  expect((await statsRow(page, '合計'))[0]).toBe('1')
})

test('ST-23 キーボードだけの操作', async ({ page, browserName }) => {
  await open(page)
  // MacのSafariでは、Option＋Tabでボタンにも移動する
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  const move = async (target: ReturnType<typeof button>) => {
    for (let i = 0; i < 30; i++) {
      if (await target.evaluate((element) => element === document.activeElement)) return
      await page.keyboard.press(tab)
    }
    await expect(target).toBeFocused()
  }
  await move(page.getByRole('checkbox', { name: 'EV・充電' }))
  await page.keyboard.press('Space')
  await expect(page.getByRole('checkbox', { name: 'EV・充電' })).not.toBeChecked()
  await move(button(page, 'クイズを始める'))
  await page.keyboard.press('Enter')

  await expect(page.getByRole('region', { name: '問題' }).getByRole('heading')).toBeFocused()
  const first = await read(page)
  await page.keyboard.press(`${first.correct + 1}`) // 数字キーで回答
  await expect(explanation(page).getByRole('heading')).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(page.getByRole('region', { name: '問題' }).getByRole('heading')).toBeFocused()
  const second = await read(page)
  await move(choices(page).nth(second.correct)) // ボタンに移動して回答
  await page.keyboard.press('Enter')
  await expect(status(page)).toContainText('正解 2 / 2問')
  await move(button(page, '次の問題へ'))
  await page.keyboard.press('Enter')
  await read(page)
  await expect(status(page)).toContainText('正解 2 / 2問')
})

test('ST-24 余分なキー入力', async ({ page }) => {
  await open(page)
  await start(page)
  await read(page)
  const press = (init: { key: string; ctrlKey?: true; metaKey?: true; altKey?: true; repeat?: true }) =>
    page.evaluate((value) => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...value })), init)
  await press({ key: '1', ctrlKey: true })
  await press({ key: '1', metaKey: true })
  await press({ key: '1', altKey: true })
  await press({ key: '1', repeat: true })
  await press({ key: 'Enter' })
  await press({ key: '4' })
  await expect(explanation(page)).toHaveCount(0)
  const { term } = await play(page)
  for (const key of ['1', '2', '3']) await press({ key })
  await press({ key: 'Enter', repeat: true })
  await expect(explanation(page)).toContainText(term.note)
  await expect(status(page)).toContainText('正解 1 / 1問')
})

test('ST-25 読み込みの失敗', async ({ page }) => {
  let mode: 'offline' | 'missing' | 'broken' | 'ok' = 'offline'
  await page.route('**/quiz.wasm', (route) => {
    if (mode === 'offline') return route.abort()
    if (mode === 'missing') return route.fulfill({ status: 404, body: 'not found' })
    if (mode === 'broken') return route.fulfill({ status: 200, body: '<!doctype html>' })
    return route.continue()
  })
  await page.goto('/')
  const message = page.getByText('問題を読み込めませんでした。通信の状態を確認して、もう一度読み込んでください。')
  await expect(message).toBeVisible()
  for (mode of ['missing', 'broken'] as const) {
    await Promise.all([page.waitForResponse('**/quiz.wasm'), button(page, 'もう一度読み込む').click()])
    await expect(message).toBeVisible()
  }
  mode = 'ok'
  await button(page, 'もう一度読み込む').click()
  await start(page)
  await play(page)
})

test('ST-26 壊れた保存データ', async ({ page }) => {
  await open(page)
  const put = async (value: string) => {
    await page.evaluate(([key, text]) => localStorage.setItem(key!, text!), [KEY, value])
    await open(page)
  }
  for (const value of ['{', 'null', '[]', '1', '{"records":[1]}', '{"records":null,"fields":"a","format":9}', '{"fields":-1}', '{"fields":512}']) {
    await put(value)
    await expect(page.getByText('まだ回答がありません。')).toBeVisible()
    await expect(page.getByText('128語から、終わるまでランダムに出題します。')).toBeVisible()
    await expect(page.getByRole('radio', { name: 'ミックス' })).toBeChecked()
  }
  await put(JSON.stringify({
    format: 1,
    fields: 2,
    records: {
      ABS: [3, 2, 1], ESC: [1, 2, 0], EPS: [1.5, 1, 0], SRS: ['1', 1, 0], EDR: [1, 1, 2], CAN: [-1, 0, 0],
      LIN: [4294967297, 1, 0], OBD: [1, 1], DTC: null, ない用語: [1, 1, 1], constructor: [1, 1, 1],
    },
  }))
  expect(await statsRow(page, '合計')).toEqual(['3', '2', '67%'])
  await expect(button(page, '間違えた問題を復習（1語）')).toBeEnabled()
  await start(page)
  await play(page)
})

test('ST-27 保存できないブラウザ', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
  })
  await open(page)
  await start(page)
  await play(page)
  await expect(page.getByText('このブラウザでは成績を保存できません。クイズはこのまま続けられます。')).toBeVisible()
  await next(page)
  await play(page)
  await quit(page)
  await expect(page.getByText('今回の結果：2問中2問正解（正答率100%）')).toBeVisible()
})

test('ST-28 外部との通信', async ({ page, baseURL }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(`${request.method()} ${request.url()}`))
  const response = await page.goto('/')
  const csp = response!.headers()['content-security-policy']
  expect(csp).toContain("default-src 'self'")
  expect(csp).toContain("object-src 'none'")
  await start(page)
  await playMany(page, 5)
  await quit(page)
  expect(requests.length).toBeGreaterThan(0)
  expect(requests.filter((line) => !line.startsWith(`GET ${baseURL}/`) && !line.startsWith('GET data:'))).toEqual([])
  const blocked = await page.evaluate(() => fetch('https://example.com/').then(() => false, () => true))
  expect(blocked).toBe(true)
})

test('ST-29 表示の速さ', async ({ page }) => {
  await open(page)
  await start(page)
  // 「次の問題へ」を押してから、問題が画面に反映されるまで
  const times = await page.evaluate(async () => {
    const list: number[] = []
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    for (let i = 0; i < 50; i++) {
      document.querySelector<HTMLButtonElement>('.choices button')!.click()
      while (!document.querySelector('.explanation')) await frame()
      const begin = performance.now()
      document.querySelector<HTMLButtonElement>('.explanation button')!.click()
      while (document.querySelector('.explanation')) await frame()
      list.push(performance.now() - begin)
    }
    return list
  })
  const slowest = Math.max(...times)
  test.info().annotations.push({ type: '実測', description: `最も遅い場合で${Math.ceil(slowest)}ミリ秒` })
  expect(slowest).toBeLessThan(100)
})

test('ST-30 狭い画面', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 320, height: 640 })
  const fits = async () => {
    const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
    expect(scroll).toBeLessThanOrEqual(width!)
  }
  await open(page)
  await fits()
  for (const format of ['説明を読んで用語を選ぶ', '用語を見て説明を選ぶ']) {
    await chooseFormat(page, format)
    await start(page)
    for (let i = 0; i < 128; i++) {
      if (i > 0) await next(page)
      await fits()
      await play(page, i % 2 === 0)
      await fits()
    }
    await quit(page)
    await fits()
  }
})

test('ST-31 連続の出題', async ({ page }) => {
  test.setTimeout(90_000)
  await open(page)
  await start(page)
  await page.evaluate(async () => {
    const wait = async (selector: string) => {
      while (!document.querySelector(selector)) await new Promise((resolve) => setTimeout(resolve))
      return document.querySelector<HTMLButtonElement>(selector)!
    }
    for (let i = 0; i < 3000; i++) {
      if (i > 0) (await wait('.explanation button')).click()
      ;(await wait(`.choices li:nth-child(${(i % 3) + 1}) button:enabled`)).click()
    }
  })
  await expect(status(page)).toContainText('/ 3000問')
  await quit(page)
  expect((await statsRow(page, '合計'))[0]).toBe('3000')
})

test('ST-32 文字の見やすさ', async ({ page }) => {
  const low = () =>
    page.evaluate(() => {
      const parse = (color: string) => color.match(/[\d.]+/g)!.map(Number)
      const light = (rgb: number[]) => {
        const [r, g, b] = rgb.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
      }
      const result: string[] = []
      let count = 0
      for (const element of document.querySelectorAll<HTMLElement>('body *')) {
        const own = Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.textContent!.trim())
        if (!own || !element.getClientRects().length || element.closest('.actions button:disabled')) continue
        let parent: HTMLElement | null = element
        let back = [255, 255, 255]
        for (; parent; parent = parent.parentElement) {
          const color = parse(getComputedStyle(parent).backgroundColor)
          if (color[3] !== 0) {
            back = color
            break
          }
        }
        const [a, b] = [light(parse(getComputedStyle(element).color)), light(back)]
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
        count++
        if (ratio < 4.5) result.push(`${element.textContent} ${ratio.toFixed(2)}`)
      }
      return { result, enough: count > 5 }
    })
  const ok = { result: [], enough: true }
  await open(page)
  expect(await low()).toEqual(ok)
  await start(page)
  await read(page)
  expect(await low()).toEqual(ok)
  await play(page)
  expect(await low()).toEqual(ok)
  await next(page)
  await play(page, false)
  expect(await low()).toEqual(ok)
  await quit(page)
  expect(await low()).toEqual(ok)
})
