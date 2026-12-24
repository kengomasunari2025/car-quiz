import { useEffect, useRef } from 'react'
import { FORMAT, MODE, type FieldStats, type Mode, type Session } from '../lib/quiz'
import type { Settings } from '../lib/storage'
import { Stats } from './Stats'

const FORMATS = [
  { value: FORMAT.mix, label: 'ミックス' },
  { value: FORMAT.term, label: '説明を読んで用語を選ぶ' },
  { value: FORMAT.clue, label: '用語を見て説明を選ぶ' },
]

interface Props {
  fields: FieldStats[]
  reviewCount: number
  last: Session | null
  settings: Settings
  onChange: (settings: Settings) => void
  onStart: (mode: Mode) => void
  onReset: () => void
}

export function Home({ fields, reviewCount, last, settings, onChange, onStart, onReset }: Props) {
  const all = 2 ** fields.length - 1
  const terms = fields.reduce((sum, field, i) => sum + (settings.fields & (1 << i) ? field.terms : 0), 0)
  const result = useRef<HTMLParagraphElement>(null)

  useEffect(() => result.current?.focus(), [])

  return (
    <>
      {last && (
        <p className="last" tabIndex={-1} ref={result}>
          今回の結果：{last.asked}問中{last.right}問正解（正答率{Math.round((last.right / last.asked) * 100)}%）
        </p>
      )}

      <fieldset>
        <legend>出題形式</legend>
        {FORMATS.map(({ value, label }) => (
          <label key={value}>
            <input
              type="radio"
              name="format"
              checked={settings.format === value}
              onChange={() => onChange({ ...settings, format: value })}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>分野</legend>
        <div className="fields">
          {fields.map((field, i) => (
            <label key={field.name}>
              <input
                type="checkbox"
                checked={(settings.fields & (1 << i)) !== 0}
                onChange={() => onChange({ ...settings, fields: settings.fields ^ (1 << i) })}
              />
              {field.name}（{field.terms}語）
            </label>
          ))}
        </div>
        <p className="tools">
          <button type="button" onClick={() => onChange({ ...settings, fields: all })}>
            すべて選ぶ
          </button>
          <button type="button" onClick={() => onChange({ ...settings, fields: 0 })}>
            すべて外す
          </button>
        </p>
      </fieldset>

      <p id="scope" className="scope" role="status">
        {terms > 0 ? `${terms}語から、終わるまでランダムに出題します。` : '分野を1つ以上選んでください。'}
      </p>
      <p className="actions">
        <button type="button" className="primary" disabled={terms === 0} aria-describedby="scope" onClick={() => onStart(MODE.normal)}>
          クイズを始める
        </button>
        <button type="button" disabled={reviewCount === 0} onClick={() => onStart(MODE.review)}>
          間違えた問題を復習（{reviewCount}語）
        </button>
      </p>

      <Stats fields={fields} reviewCount={reviewCount} onReset={onReset} />
    </>
  )
}
