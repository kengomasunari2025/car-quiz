import { defineConfig, devices } from '@playwright/test'

// 総合テスト（st）とUAT（uat）を、公開時と同じビルド結果・同じヘッダで実施する
// macOS 14ではPlaywright 1.66のWebKitが起動しないため、必要なときだけ E2E_WEBKIT=1 で有効にする
const webkit = { name: 'webkit', use: { ...devices['Desktop Safari'] } }

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }]],
  use: { baseURL: 'http://localhost:4173', locale: 'ja-JP' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    ...(process.env.E2E_WEBKIT ? [webkit] : []),
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
  },
})
