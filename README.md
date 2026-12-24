# 車載システム用語クイズ

車載システムの用語128語を、**終わりなくランダムに出る3択問題**で覚えるWebアプリです。

- **フロントエンド**：React、TypeScript、Vite
- **バックエンド**：C言語（C11）。出題、採点、成績の計算を行う。WebAssemblyに変換し、ブラウザの中で動かす

回答や成績は外部に送信せず、使っているブラウザの中だけに保存します。

## 動かし方

[Node.js](https://nodejs.org/) 22.12以上が必要です。変換済みの `public/quiz.wasm` が入っているので、C言語のコンパイラは要りません。

```bash
npm install
```

```bash
npm run dev
```

公開用のファイルは、次のコマンドで `dist/` にできます。

```bash
npm run build
```

`dist/index.html` を直接開いても動きません。手元で確認するときは `npm run preview` を実行し、表示されたURLを開いてください。

## Netlifyで公開する

1. このフォルダの中身をGitHubのリポジトリに置く（`public/quiz.wasm` も必ず含める）
2. Netlifyで「Add new project」からそのリポジトリを選ぶ
3. ビルドの設定は `netlify.toml` から読み込まれるので、変えずに公開する

## 仕組み

```text
React：「次の問題をください」とC言語の関数を呼ぶ
   ↓
C言語：用語、形式、不正解の選択肢、並び順をランダムに決める
   ↓
React：問題を表示し、選ばれた番号をC言語に渡す
   ↓
C言語：採点して、成績と復習する用語を記録する
```

| 場所 | 内容 |
|---|---|
| `c/src/quiz_data.c` | 用語表（用語、説明、解説） |
| `c/src/quiz.c` | 出題、採点、成績の計算 |
| `c/src/wasm_api.c` | ブラウザに公開する関数 |
| `c/src/cli_main.c` | ターミナル版のクイズ |
| `src/lib/quiz.ts` | ReactからC言語を呼び出す部分 |
| `docs/` | 要件定義書からUAT結果報告書まで |

## C言語の部分を触る

Macでは標準のclangだけで、テストとターミナル版を動かせます。

```bash
npm run test:c
```

```bash
./build/quiz
```

### 用語を追加する

1. `c/src/quiz_data.c` に、ほかの行をまねて1語足す
2. `npm run test:c` で、書き方に間違いがないか確認する
3. [Zig](https://ziglang.org/)（C言語をWebAssemblyに変換できるコンパイラ）を入れて、`npm run build:wasm` を実行する

3を行わないと、画面には反映されません。用語を増やすと、語数や用語集との一致を確認している自動テスト（`e2e/`）の期待値も直す必要があります。

## 自動テスト

```bash
npx playwright install chromium firefox
```

```bash
npm run test:e2e
```
