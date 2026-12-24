import type { FieldStats } from '../lib/quiz'

interface Props {
  fields: FieldStats[]
  reviewCount: number
  onReset: () => void
}

const percent = (right: number, asked: number) => (asked === 0 ? '－' : `${Math.round((right / asked) * 100)}%`)

export function Stats({ fields, reviewCount, onReset }: Props) {
  const asked = fields.reduce((sum, field) => sum + field.asked, 0)
  const right = fields.reduce((sum, field) => sum + field.right, 0)

  const confirmReset = () => {
    if (window.confirm('成績と、復習する用語の記録をすべて消します。元に戻せません。よろしいですか？')) onReset()
  }

  return (
    <section aria-labelledby="stats">
      <h2 id="stats">これまでの成績</h2>
      {asked === 0 ? (
        <p>まだ回答がありません。</p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col">分野</th>
                <th scope="col">回答</th>
                <th scope="col">正解</th>
                <th scope="col">正答率</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((field) => (
                <tr key={field.name}>
                  <th scope="row">{field.name}</th>
                  <td>{field.asked}</td>
                  <td>{field.right}</td>
                  <td>{percent(field.right, field.asked)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">合計</th>
                <td>{asked}</td>
                <td>{right}</td>
                <td>{percent(right, asked)}</td>
              </tr>
            </tfoot>
          </table>
          <p>復習が必要な用語は{reviewCount}語です。</p>
          <button type="button" onClick={confirmReset}>
            成績を消す
          </button>
        </>
      )}
    </section>
  )
}
