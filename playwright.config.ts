import { defineConfig } from '@playwright/test';

export default defineConfig({
  // E2Eテストの配置場所
  testDir: './tests/e2e',

  // E2Eテストのファイル名
  testMatch: '**/*.e2e.ts',

  // テスト結果の表示形式
  reporter: 'list',

  use: {
    // テスト対象のURL
    baseURL: 'http://127.0.0.1:4174/fun-toys/',

    // 使用するブラウザ
    browserName: 'chromium',

    // ブラウザの画面を表示せずに実行
    headless: true,

    // PCの画面サイズ
    viewport: { width: 1280, height: 900 },

    // テスト失敗時にスクリーンショットを保存
    screenshot: 'only-on-failure',

    // テスト失敗時に操作履歴を保存
    trace: 'retain-on-failure',
  },

  // テスト実行時に開発サーバーを自動起動
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174/fun-toys/',
    reuseExistingServer: false,
  },
});
