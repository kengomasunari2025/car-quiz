import { useCallback, useEffect, useRef, useState } from 'react'
import { Home } from './components/Home'
import { QuizScreen } from './components/QuizScreen'
import { FORMAT, loadQuiz, MODE, type Mode, type Question, type Quiz, type Result, type Session } from './lib/quiz'
import { restore, save, type Settings } from './lib/storage'

type Screen =
  | { name: 'loading' }
  | { name: 'error' }
  | { name: 'home'; last: Session | null }
  | { name: 'quiz'; mode: Mode; question: Question; result: Result | null }
  | { name: 'done'; last: Session }

export function App() {
  const quiz = useRef<Quiz | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'loading' })
  const [settings, setSettings] = useState<Settings>({ format: FORMAT.mix, fields: 0 })
  const [saved, setSaved] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    loadQuiz().then(
      (loaded) => {
        if (!active) return
        quiz.current = loaded
        setSettings(restore(loaded))
        setScreen({ name: 'home', last: null })
      },
      () => active && setScreen({ name: 'error' }),
    )
    return () => {
      active = false
    }
  }, [attempt])

  const changeSettings = (next: Settings) => {
    setSettings(next)
    setSaved(save(quiz.current!, next))
  }

  const showNext = useCallback((mode: Mode) => {
    const question = quiz.current!.next()
    setScreen(question ? { name: 'quiz', mode, question, result: null } : { name: 'done', last: quiz.current!.session() })
  }, [])

  const start = (mode: Mode) => {
    const all = 2 ** quiz.current!.fields().length - 1
    if (quiz.current!.start(mode, mode === MODE.review ? all : settings.fields, settings.format) > 0) showNext(mode)
  }

  const answer = (choice: number) => {
    const result = quiz.current!.answer(choice)
    if (!result || screen.name !== 'quiz') return
    setScreen({ ...screen, result })
    setSaved(save(quiz.current!, settings))
  }

  const goHome = () => {
    const last = quiz.current!.session()
    setScreen({ name: 'home', last: last.asked > 0 ? last : null })
  }

  const reset = () => {
    quiz.current!.reset()
    setSaved(save(quiz.current!, settings))
    setScreen({ name: 'home', last: null })
  }

  return (
    <>
      <header className="site">
        <h1>車載システム用語クイズ</h1>
      </header>
      <main>
        {!saved && (
          <p className="notice" role="status">
            このブラウザでは成績を保存できません。クイズはこのまま続けられます。
          </p>
        )}
        {screen.name === 'loading' && <p role="status">読み込んでいます…</p>}
        {screen.name === 'error' && (
          <section role="alert">
            <p>問題を読み込めませんでした。通信の状態を確認して、もう一度読み込んでください。</p>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setScreen({ name: 'loading' })
                setAttempt(attempt + 1)
              }}
            >
              もう一度読み込む
            </button>
          </section>
        )}
        {screen.name === 'home' && (
          <Home
            fields={quiz.current!.fields()}
            reviewCount={quiz.current!.reviewCount()}
            last={screen.last}
            settings={settings}
            onChange={changeSettings}
            onStart={start}
            onReset={reset}
          />
        )}
        {screen.name === 'quiz' && (
          <QuizScreen
            terms={quiz.current!.terms}
            session={quiz.current!.session()}
            reviewCount={screen.mode === MODE.review ? quiz.current!.reviewCount() : null}
            question={screen.question}
            result={screen.result}
            onAnswer={answer}
            onNext={() => showNext(screen.mode)}
            onQuit={goHome}
          />
        )}
        {screen.name === 'done' && (
          <section>
            <h2 tabIndex={-1} ref={(heading) => heading?.focus()}>
              復習が終わりました
            </h2>
            <p>
              間違えた問題をすべて正解しました。今回は{screen.last.asked}問中{screen.last.right}問正解でした。
            </p>
            <button type="button" className="primary" onClick={() => setScreen({ name: 'home', last: null })}>
              最初の画面へ
            </button>
          </section>
        )}
      </main>
    </>
  )
}
