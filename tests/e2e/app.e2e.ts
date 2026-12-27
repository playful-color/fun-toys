import { test, expect } from '@playwright/test';

test.describe('アプリの基本動作', () => {
  test('アプリが正常に起動して画面が表示される', async ({ page }) => {
    // 実際のアプリにアクセス
    const response = await page.goto('./');

    // HTTP通信が成功していること
    expect(response?.ok()).toBe(true);

    // Vueアプリが表示されていること
    await expect(page.locator('#app')).toBeVisible();

    // アプリ内の要素が描画されていること
    await expect(page.locator('#app > *').first()).toBeAttached();
  });
  test('ぬり絵とボール遊びの画面を相互に切り替えられる', async ({ page }) => {
    // 初回ローディング演出を省略する
    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    // ぬり絵画面にアクセス
    await page.goto('./#/');

    // ぬり絵画面のURLを確認
    await expect(page).toHaveURL(/\/fun-toys\/#\/$/);

    // ボール遊びへのリンクを取得
    const ballLink = page.getByRole('link', {
      name: 'ボールであそぶ',
      exact: true,
    });

    await expect(ballLink).toBeVisible();

    // ボール遊び画面へ遷移
    await ballLink.click();

    // 遷移先のURLを確認
    await expect(page).toHaveURL(/\/fun-toys\/#\/ball-play$/);

    // ボール遊びのCanvasが表示されていること
    await expect(page.locator('.stage-canvas')).toBeVisible();

    // ぬり絵に戻るリンクを取得
    const painterLink = page.getByRole('link', {
      name: 'またぬりえする',
      exact: true,
    });

    await expect(painterLink).toBeVisible();

    // ぬり絵画面に戻る
    await painterLink.click();

    // ぬり絵画面のURLに戻っていること
    await expect(page).toHaveURL(/\/fun-toys\/#\/$/);

    // ボール遊びのCanvasがなくなっていること
    await expect(page.locator('.stage-canvas')).toHaveCount(0);

    // ぬり絵画面のリンクが再表示されること
    await expect(ballLink).toBeVisible();
  });
});
