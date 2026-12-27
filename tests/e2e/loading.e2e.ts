import { test, expect } from '@playwright/test';

test.describe('ローディング演出', () => {
  // WHY:
  // Canvasの描画・消去処理の負荷を抑え、
  // テスト時の画面サイズを統一する。
  test.use({
    viewport: {
      width: 800,
      height: 600,
    },
  });

  test.setTimeout(120_000);

  // ==================================================
  // 初回アクセス
  // ==================================================

  test('初回アクセス時にローディング演出が表示される', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.removeItem('loadingPlayed');
    });

    await page.goto('/');

    const canvas = page.locator('.loading-canvas');

    await expect(canvas).toBeVisible();

    // ローディング中は再体験ボタンを表示しない
    await expect(page.locator('.loading_btn')).toHaveCount(0);

    // 文字描画完了後にメッセージが表示される
    await expect(page.locator('.message-to-erase')).toBeAttached({
      timeout: 30_000,
    });
  });

  // ==================================================
  // ローディング完了
  // ==================================================

  test('自動消去が完了するとローディングが終了し、体験済み状態が保存される', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.removeItem('loadingPlayed');
    });

    await page.goto('/');

    const canvas = page.locator('.loading-canvas');

    await expect(canvas).toBeVisible();

    // 背景の読み込みと文字描画が正常に完了したことを確認
    await expect(page.locator('.message-to-erase')).toBeAttached({
      timeout: 30_000,
    });

    // 自動消去が完了するまで待機する
    await expect(canvas).toHaveCount(0, {
      timeout: 90_000,
    });

    // 体験済みの状態が保存されていること
    const hasPlayed = await page.evaluate(() => {
      return localStorage.getItem('loadingPlayed');
    });

    expect(hasPlayed).toBe('true');

    // ローディング完了後に操作ボタンが表示される
    await expect(page.locator('.loading_btn')).toBeVisible();

    await expect(page.locator('.ball-play_btn')).toBeVisible();
  });

  // ==================================================
  // 再訪問
  // ==================================================

  test('体験済みの場合はローディングがスキップされる', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    await page.goto('/');

    await expect(page.locator('.loading_btn')).toBeVisible();

    await expect(page.locator('.loading-canvas')).toHaveCount(0);

    // 再読み込みしてもローディングは表示されない
    await page.reload();

    await expect(page.locator('.loading_btn')).toBeVisible();

    await expect(page.locator('.loading-canvas')).toHaveCount(0);
  });

  // ==================================================
  // トップページ以外へのアクセス
  // ==================================================

  test('未体験でもトップページ以外ではローディングが表示されない', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.removeItem('loadingPlayed');
    });

    await page.goto('./#/ball-play');

    // ボール遊び画面へ遷移したことを確認する
    await expect(page).toHaveURL(/\/fun-toys\/#\/ball-play$/);

    // ボール遊びのCanvasが表示されていること
    await expect(page.locator('.stage-canvas')).toBeVisible();

    await expect(page.locator('.loading-canvas')).toHaveCount(0);

    await expect(page.locator('.loading_btn')).toHaveCount(0);

    // ローディングを体験していないため保存されない
    const hasPlayed = await page.evaluate(() => {
      return localStorage.getItem('loadingPlayed');
    });

    expect(hasPlayed).toBeNull();
  });

  // ==================================================
  // 再体験
  // ==================================================

  test('もう一度体験するボタンでローディングを再生できる', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    await page.goto('./#/');

    const canvas = page.locator('.loading-canvas');
    const playbackButton = page.locator('.loading_btn');

    await expect(canvas).toHaveCount(0);
    await expect(playbackButton).toBeVisible();

    // ローディングを再生する
    await playbackButton.click();

    await expect(canvas).toBeVisible();
    await expect(playbackButton).toHaveCount(0);

    // 再体験時も文字描画が正常に完了する
    await expect(page.locator('.message-to-erase')).toBeAttached({
      timeout: 30_000,
    });
  });
});
