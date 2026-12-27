import { test, expect, type Locator } from '@playwright/test';

test.describe('ボール遊びの基本操作', () => {
  // Canvas上部に描画されているボールの中心座標を取得する
  async function getBallCenter(canvas: Locator) {
    return canvas.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        throw new Error('描画コンテキストが取得できません');
      }

      const { width, height } = canvas;
      const rect = canvas.getBoundingClientRect();

      // 中央を移動する初回デモボールを検証対象から除外
      const scanHeight = Math.floor(height * 0.35);

      const data = ctx.getImageData(0, 0, width, scanHeight).data;

      let minX = width;
      let minY = height;
      let maxX = -1;
      let maxY = -1;

      // 描画されているピクセルの範囲を取得
      for (let y = 0; y < scanHeight; y++) {
        for (let x = 0; x < width; x++) {
          const alpha = data[(y * width + x) * 4 + 3];

          if (alpha === 0) continue;

          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }

      // 描画されているボールが存在しない
      if (maxX === -1) return null;

      // 内部座標をCanvasの表示座標に変換する
      return {
        x: ((minX + maxX) / 2 / width) * rect.width,
        y: ((minY + maxY) / 2 / height) * rect.height,
      };
    });
  }

  test('Canvasをクリックしてボールを生成・削除できる', async ({ page }) => {
    // 初回ローディング演出を省略
    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    // ボール遊び画面にアクセス
    await page.goto('./#/ball-play');

    const canvas = page.locator('.stage-canvas');

    await expect(canvas).toBeVisible();

    // ボールの移動方向・速度・生成位置の補正を固定
    await page.evaluate(() => {
      Math.random = () => 0.5;
    });

    const rect = await canvas.boundingBox();

    if (!rect) {
      throw new Error('Canvasの表示位置が取得できません');
    }

    // 初回デモボールと重ならない生成座標を設定
    const x = rect.width * 0.65;
    const y = rect.height * 0.2;

    // ==================================================
    // ボール生成
    // ==================================================

    // 生成前はCanvas上部にボールが存在しないこと
    expect(await getBallCenter(canvas)).toBeNull();

    // Canvasをクリックしてボールを生成
    await canvas.click({
      position: { x, y },
      delay: 100,
    });

    // ボールが描画されるまで待つ
    await expect.poll(() => getBallCenter(canvas)).not.toBeNull();

    // ==================================================
    // ボール削除
    // ==================================================

    // 移動中のボールの現在位置を取得
    const center = await getBallCenter(canvas);

    if (!center) {
      throw new Error('生成したボールが見つかりません');
    }

    // 生成されたボールをクリックして削除
    await canvas.click({
      position: center,
      delay: 100,
    });

    // ボールと削除エフェクトが消滅するまで待つ
    await expect.poll(() => getBallCenter(canvas)).toBeNull();
  });
});
