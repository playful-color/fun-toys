import { test, expect } from '@playwright/test';

test.describe('カラーピッカーの表示制御', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({
      width: 1440,
      height: 900,
    });

    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    await page.goto('./#/');

    await expect(page.locator('canvas.paint')).toBeVisible();
  });

  // ==================================================
  // 表示位置
  // ==================================================

  test('PCで初回表示とリサイズ後の位置が正しい', async ({ page }) => {
    const brushButton = page.locator('.brush-btn');
    const picker = page.locator('.color_wraper');

    await brushButton.click();

    await expect(picker).toBeVisible();

    const isCorrectPosition = async () => {
      const brushRect = await brushButton.boundingBox();
      const pickerRect = await picker.boundingBox();

      if (!brushRect || !pickerRect) return false;

      return (
        Math.abs(pickerRect.x - brushRect.x) < 1 &&
        Math.abs(pickerRect.y - (brushRect.y + brushRect.height + 8)) < 1
      );
    };

    // 初回表示位置
    await expect.poll(isCorrectPosition).toBe(true);

    // PCの範囲内で画面幅を変更する
    await page.setViewportSize({
      width: 1280,
      height: 900,
    });

    await expect(picker).toBeVisible();
    await expect.poll(isCorrectPosition).toBe(true);
  });

  // ==================================================
  // 選択色の反映・ピッカーを閉じる
  // ==================================================

  test('このいろでぬるボタンに選択色が反映される', async ({ page }) => {
    const brushButton = page.locator('.brush-btn');
    const picker = page.getByRole('application', {
      name: 'Chrome color picker',
    });

    await brushButton.click();

    const hexInput = picker.getByRole('textbox', {
      name: 'hex',
      exact: true,
    });

    await hexInput.fill('#FF0000');

    const confirmButton = page.getByRole('button', {
      name: 'このいろでぬる',
    });

    await expect(confirmButton).toHaveCSS('background-color', 'rgb(255, 0, 0)');

    await confirmButton.click();

    await expect(picker).toBeHidden();

    // ブラシの選択状態を維持する
    await expect(brushButton).toHaveAttribute('aria-pressed', 'true');

    // 再表示しても選択色が維持される
    await brushButton.click();

    await expect(hexInput).toHaveValue('#FF0000');
  });

  // ==================================================
  // PC・SP切り替え
  // ==================================================

  test('PCとSPの切り替え時にピッカーが閉じる', async ({ page }) => {
    const brushButton = page.locator('.brush-btn');
    const picker = page.locator('.color_wraper');

    await brushButton.click();

    await expect(picker).toBeVisible();

    // PC → SP
    await page.setViewportSize({
      width: 390,
      height: 844,
    });

    await expect(picker).toBeHidden();

    await brushButton.click();

    await expect(picker).toBeVisible();

    // SPの範囲内では閉じない
    await page.setViewportSize({
      width: 375,
      height: 844,
    });

    await expect(picker).toBeVisible();

    // SP → PC
    await page.setViewportSize({
      width: 1440,
      height: 900,
    });

    await expect(picker).toBeHidden();
  });
});
