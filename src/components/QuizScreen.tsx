import { useEffect, useRef } from 'react'
import { FORMAT, type Question, type Result, type Session, type Term } from '../lib/quiz'

interface Props {
  terms: Term[]
  session: Session
  /** 復習中なら、残りの語数 */
  reviewCount: number | null
  question: Question
  result: Result | null
  onAnswer: (choice: number) => void
  onNext: () => void
  onQuit: () => void
}

export function QuizScreen({ terms, session, reviewCount, question, result, onAnswer, onNext, onQuit }: Props) {
  const questionHeading = useRef<HTMLHeadingElement>(null)
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const choices = question.choices.map((i) => terms[i]!)
  const byTerm = question.format === FORMAT.term

  // 問題が変わったら問題文へ、回答したら結果へフォーカスを移す
  useEffect(() => questionHeading.current?.focus(), [question])
  useEffect(() => {
    if (result) resultHeading.current?.focus()
  }, [result])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      const choice = ['1', '2', '3'].indexOf(event.key)
      if (!result && choice >= 0) onAnswer(choice)
      // ボタンの上でのEnterは、ブラウザがそのボタンを押す
      if (result && event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) onNext()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <>
      <div className="status">
        <p>
          <span>
            正解 {session.right} / {session.asked}問
          </span>
          <span>連続 {session.streak}問</span>
          {reviewCount !== null && <span>復習 残り{reviewCount}語</span>}
        </p>
        <button type="button" onClick={onQuit}>
          終わる
        </button>
      </div>

      <section aria-label="問題">
        <h2 tabIndex={-1} ref={questionHeading}>
          {byTerm ? '次の説明にあてはまる用語はどれ？' : `「${question.prompt}」の説明として正しいものはどれ？`}
        </h2>
        {byTerm && <p className="prompt">{question.prompt}</p>}

        <ol className="choices">
          {choices.map((term, i) => {
            const mark = !result ? '' : i === result.correct ? 'right' : i === result.chosen ? 'wrong' : 'other'
            return (
              <li key={i}>
                <button type="button" className={mark} disabled={result !== null} onClick={() => onAnswer(i)}>
                  <span className="number">{i + 1}</span>
                  <span>
                    {byTerm ? term.name : term.clue}
                    {mark === 'right' && <strong className="mark">○ 正解</strong>}
                    {mark === 'wrong' && <strong className="mark">× あなたの回答</strong>}
                    {result && <small>{byTerm ? term.clue : `${term.name} の説明`}</small>}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </section>

      {result ? (
        <Explanation term={choices[result.correct]!} isRight={result.chosen === result.correct} heading={resultHeading} onNext={onNext} />
      ) : (
        <p className="hint">キーボードの 1～3 でも回答できます。</p>
      )}
    </>
  )
}

interface ExplanationProps {
  term: Term
  isRight: boolean
  heading: React.RefObject<HTMLHeadingElement | null>
  onNext: () => void
}

function Explanation({ term, isRight, heading, onNext }: ExplanationProps) {
  return (
    <section aria-label="解説" className={`explanation ${isRight ? 'right' : 'wrong'}`}>
      <h2 tabIndex={-1} ref={heading}>
        {isRight ? '○ 正解です' : `× 正解は「${term.name}」です`}
      </h2>
      <p>
        <strong>{term.name}</strong>
        {term.full && <span className="full">{term.full}</span>}
      </p>
      <p>{term.note}</p>
      <button type="button" className="primary" onClick={onNext}>
        次の問題へ
      </button>
      <span className="hint">Enterキーでも進めます。</span>
    </section>
  )
}
