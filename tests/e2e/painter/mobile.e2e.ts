import { test, expect } from '@playwright/test';

// このファイルだけスマホ環境で実行する
test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

test.describe('スマホでのぬり絵操作', () => {
  test('スマホ用のUIが表示されタップで塗りつぶせる', async ({ page }) => {
    // 初回ローディング演出を省略
    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    await page.goto('./#/');

    const paintCanvas = page.locator('canvas.paint');
    const lineCanvas = page.locator('canvas.line');

    await expect(paintCanvas).toBeVisible();

    // ==================================================
    // スマホ用UIの確認
    // ==================================================

    // スマホとして認識されていること
    expect(await page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(
      768
    );

    // スマホ用のサイズ変更UIが表示されること
    await expect(page.locator('.size-control')).toBeVisible();

    // PC用のブラシ・消しゴムの太さスライダーが存在しないこと
    await expect(page.locator('.toolbar input[type="range"]')).toHaveCount(0);

    // スマホ用の線画が選択されていること
    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem('currentCharacterSrc_sp'))
      )
      .not.toBeNull();

    // 線画の読み込み完了を待つ
    await expect
      .poll(() =>
        lineCanvas.evaluate((element) => {
          const canvas = element as HTMLCanvasElement;
          const ctx = canvas.getContext('2d');

          if (!ctx) return false;

          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 0) return true;
          }

          return false;
        })
      )
      .toBe(true);

    // ==================================================
    // バケツの選択
    // ==================================================

    const bucketButton = page.getByRole('button', {
      name: 'バケツ',
      exact: true,
    });

    await bucketButton.tap();

    await expect(bucketButton).toHaveAttribute('aria-pressed', 'true');

    // バケツ選択中はサイズ変更UIが非表示になること
    await expect(page.locator('.size-control')).toHaveCount(0);

    // カラーピッカーを閉じる
    await bucketButton.tap();

    // ==================================================
    // 塗りつぶし可能な位置を取得
    // ==================================================

    const position = await lineCanvas.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        throw new Error('線画の取得に失敗しました');
      }

      const { width, height } = canvas;
      const data = ctx.getImageData(0, 0, width, height).data;

      // 線画に重ならない透明領域を探す
      for (let y = 30; y < height - 30; y += 10) {
        for (let x = 30; x < width - 30; x += 10) {
          let clear = true;

          // タップ位置の丸め誤差を考慮して
          // 周辺のピクセルも確認する
          for (let dy = -5; dy <= 5 && clear; dy++) {
            for (let dx = -5; dx <= 5; dx++) {
              const index = ((y + dy) * width + x + dx) * 4 + 3;

              if (data[index] !== 0) {
                clear = false;
                break;
              }
            }
          }

          if (clear) {
            return {
              x: (x + 0.5) / width,
              y: (y + 0.5) / height,
            };
          }
        }
      }

      throw new Error('塗りつぶし可能な領域が見つかりません');
    });

    // 指定位置のRGBA値を取得する
    const getPixel = () =>
      paintCanvas.evaluate((element, position) => {
        const canvas = element as HTMLCanvasElement;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          throw new Error('描画コンテキストが取得できません');
        }

        return Array.from(
          ctx.getImageData(
            Math.floor(canvas.width * position.x),
            Math.floor(canvas.height * position.y),
            1,
            1
          ).data
        );
      }, position);

    // ==================================================
    // タッチ操作による塗りつぶし
    // ==================================================

    const rect = await paintCanvas.boundingBox();

    if (!rect) {
      throw new Error('Canvasの表示位置が取得できません');
    }

    // 描画前は透明であること
    expect(await getPixel()).toEqual([0, 0, 0, 0]);

    // Canvasを指でタップする
    await paintCanvas.tap({
      position: {
        x: rect.width * position.x,
        y: rect.height * position.y,
      },
    });

    // 初期設定のピンク色で塗りつぶされること
    await expect.poll(getPixel).toEqual([242, 165, 160, 255]);
  });

  test('スマホでChromePickerをタップして色を選択できる', async ({ page }) => {
    // 初回ローディング演出を省略
    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    await page.goto('./#/');

    await expect(page.locator('canvas.paint')).toBeVisible();

    const bucketButton = page.getByRole('button', {
      name: 'バケツ',
      exact: true,
    });

    const picker = page.getByRole('application', {
      name: 'Chrome color picker',
    });

    // カラーピッカーを開く
    await bucketButton.tap();

    await expect(picker).toBeVisible();

    const hexInput = picker.getByRole('textbox', {
      name: 'hex',
      exact: true,
    });

    // 初期色を確認する
    await expect(hexInput).toHaveValue('#F2A5A0');

    // 色選択エリアを指でタップする
    await picker.locator('.vc-saturation').tap();

    // 選択色が変更されること
    await expect(hexInput).not.toHaveValue('#F2A5A0');

    const selectedColor = await hexInput.inputValue();

    // カラーピッカーを閉じる
    await bucketButton.tap();

    await expect(picker).toBeHidden();

    // 再度開いても選択色が維持されること
    await bucketButton.tap();

    await expect(picker).toBeVisible();
    await expect(hexInput).toHaveValue(selectedColor);
  });
});
