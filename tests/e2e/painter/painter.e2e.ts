import { test, expect, type Locator } from '@playwright/test';

test.describe('ぬり絵の基本操作', () => {
  // Canvas上の相対位置からピクセルのRGBA値を取得する
  async function getPixel(canvas: Locator, x: number, y: number) {
    return canvas.evaluate(
      (element, position) => {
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
      },
      { x, y }
    );
  }

  test('色を選択して描画しUndo・Redoできる', async ({ page }) => {
    // 初回ローディング演出を省略
    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    // ぬり絵画面にアクセス
    await page.goto('./#/');

    const paintCanvas = page.locator('canvas.paint');
    const lineCanvas = page.locator('canvas.line');

    await expect(paintCanvas).toBeVisible();

    // 線画の読み込みとCanvasの初期化完了を待つ
    await expect
      .poll(async () => {
        return lineCanvas.evaluate((element) => {
          const canvas = element as HTMLCanvasElement;
          const ctx = canvas.getContext('2d');

          if (!ctx) return false;

          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

          // 不透明なピクセルが存在するか確認
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 0) return true;
          }

          return false;
        });
      })
      .toBe(true);

    // ==================================================
    // 色の選択
    // ==================================================

    const brushButton = page.getByRole('button', {
      name: 'ブラシ',
      exact: true,
    });

    await brushButton.click();

    // ChromePickerが表示されること
    const picker = page.getByRole('application', {
      name: 'Chrome color picker',
    });

    await expect(picker).toBeVisible();

    // ふつうブラシを選択
    await page
      .getByRole('button', {
        name: 'ふつう',
        exact: true,
      })
      .click();

    // カラーピッカーから赤色を選択
    const colorInput = page
      .getByRole('application', { name: 'Chrome color picker' })
      .getByRole('textbox', { name: 'hex', exact: true });

    await colorInput.fill('#FF0000');

    // 選択した色を確認
    await expect(colorInput).toHaveValue('#FF0000');

    // カラーピッカーを閉じる
    await brushButton.click();

    // ChromePickerが非表示になること
    await expect(picker).toBeHidden();

    // ==================================================
    // 描画操作
    // ==================================================

    const rect = await paintCanvas.boundingBox();

    if (!rect) {
      throw new Error('Canvasの表示位置が取得できません');
    }

    const startX = rect.x + rect.width * 0.3;
    const firstX = rect.x + rect.width * 0.35;
    const endX = rect.x + rect.width * 0.55;
    const y = rect.y + rect.height * 0.5;

    const red = [255, 0, 0, 255];
    const transparent = [0, 0, 0, 0];

    // 描画前は透明であること
    expect(await getPixel(paintCanvas, 0.45, 0.5)).toEqual(transparent);

    // マウスで描画を開始
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(firstX, y);

    // 最初の描画フレームが反映されるまで待つ
    await expect.poll(() => getPixel(paintCanvas, 0.35, 0.5)).toEqual(red);

    // 描画処理のフレーム間隔を確保する
    await page.evaluate(() => {
      return new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
    });

    // マウスを移動して線を描く
    await page.mouse.move(endX, y);

    // 描画処理が反映されるまで待つ
    await expect.poll(() => getPixel(paintCanvas, 0.45, 0.5)).toEqual(red);

    await page.mouse.up();

    // 描画終了後も赤色が残っていること
    await expect.poll(() => getPixel(paintCanvas, 0.45, 0.5)).toEqual(red);

    // ==================================================
    // Undo
    // ==================================================

    await page
      .getByRole('button', {
        name: 'ひとつもどる',
        exact: true,
      })
      .click();

    // 描画が消えていること
    await expect
      .poll(() => getPixel(paintCanvas, 0.45, 0.5))
      .toEqual(transparent);

    // ==================================================
    // Redo
    // ==================================================

    await page
      .getByRole('button', {
        name: 'つぎへ',
        exact: true,
      })
      .click();

    // 描画が復元されていること
    await expect.poll(() => getPixel(paintCanvas, 0.45, 0.5)).toEqual(red);
  });
  test('バケツで塗りつぶした色を消しゴムで消せる', async ({ page }) => {
    // 初回ローディング演出を省略
    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    await page.goto('./#/');

    const paintCanvas = page.locator('canvas.paint');
    const lineCanvas = page.locator('canvas.line');

    await expect(paintCanvas).toBeVisible();

    // 線画の読み込み完了を待つ
    await expect
      .poll(async () => {
        return lineCanvas.evaluate((element) => {
          const canvas = element as HTMLCanvasElement;
          const ctx = canvas.getContext('2d');

          if (!ctx) return false;

          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 0) return true;
          }

          return false;
        });
      })
      .toBe(true);

    // ==================================================
    // 塗りつぶし可能な座標を取得
    // ==================================================

    const position = await lineCanvas.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        throw new Error('線画の取得に失敗しました');
      }

      const { width, height } = canvas;
      const data = ctx.getImageData(0, 0, width, height).data;

      // 線画に重ならない連続した透明領域を探す
      for (let y = 40; y < height - 40; y += 10) {
        for (let x = 40; x < width - 50; x += 10) {
          let clear = true;

          for (let dx = -15; dx <= 40; dx++) {
            if (data[(y * width + x + dx) * 4 + 3] !== 0) {
              clear = false;
              break;
            }
          }

          if (clear) {
            return {
              x: (x + 0.5) / width,
              y: (y + 0.5) / height,
              unit: 1 / width,
            };
          }
        }
      }

      throw new Error('塗りつぶし可能な領域が見つかりません');
    });

    const { x, y, unit } = position;

    const red = [255, 0, 0, 255];
    const transparent = [0, 0, 0, 0];

    // ==================================================
    // バケツによる塗りつぶし
    // ==================================================

    const bucketButton = page.getByRole('button', {
      name: 'バケツ',
      exact: true,
    });

    await bucketButton.click();

    await expect(bucketButton).toHaveAttribute('aria-pressed', 'true');

    // 赤色を選択
    await page
      .getByRole('application', { name: 'Chrome color picker' })
      .getByRole('textbox', { name: 'hex', exact: true })
      .fill('#FF0000');

    // カラーピッカーを閉じる
    await bucketButton.click();

    const rect = await paintCanvas.boundingBox();

    if (!rect) {
      throw new Error('Canvasの表示位置が取得できません');
    }

    const screenX = (value: number) => rect.x + rect.width * value;

    const screenY = rect.y + rect.height * y;

    // 塗りつぶし前は透明であること
    expect(await getPixel(paintCanvas, x, y)).toEqual(transparent);

    // バケツで塗りつぶす
    await page.mouse.click(screenX(x), screenY);

    // クリックした位置が赤色になること
    await expect.poll(() => getPixel(paintCanvas, x, y)).toEqual(red);

    // 離れた同一領域の位置も塗られていること
    await expect
      .poll(() => getPixel(paintCanvas, x + 40 * unit, y))
      .toEqual(red);

    // ==================================================
    // 消しゴムによる消去
    // ==================================================

    const eraserButton = page.getByRole('button', {
      name: '消しゴム',
      exact: true,
    });

    await eraserButton.click();

    await expect(eraserButton).toHaveAttribute('aria-pressed', 'true');

    // バケツが解除されていること
    await expect(bucketButton).toHaveAttribute('aria-pressed', 'false');

    // 消しゴムで描画を開始
    await page.mouse.move(screenX(x - 12 * unit), screenY);

    await page.mouse.down();
    await page.mouse.move(screenX(x), screenY);

    // 最初の消去処理が反映されるまで待つ
    await expect.poll(() => getPixel(paintCanvas, x, y)).toEqual(transparent);

    // 描画処理のフレーム間隔を確保する
    await page.evaluate(() => {
      return new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
    });

    // 消しゴムを移動
    await page.mouse.move(screenX(x + 16 * unit), screenY);

    await expect
      .poll(() => getPixel(paintCanvas, x + 8 * unit, y))
      .toEqual(transparent);

    await page.mouse.up();

    // 消去した部分が透明のままであること
    await expect.poll(() => getPixel(paintCanvas, x, y)).toEqual(transparent);

    // 消していない部分は赤色のままであること
    expect(await getPixel(paintCanvas, x + 40 * unit, y)).toEqual(red);

    // ==================================================
    // Undoによる復元
    // ==================================================

    await page
      .getByRole('button', {
        name: 'ひとつもどる',
        exact: true,
      })
      .click();

    // 消しゴムで消した部分が復元されること
    await expect.poll(() => getPixel(paintCanvas, x, y)).toEqual(red);
  });
  test('ページを再読み込みしても描画が復元されUndo・Redoできる', async ({
    page,
  }) => {
    // 初回ローディング演出を省略
    await page.addInitScript(() => {
      localStorage.setItem('loadingPlayed', 'true');
    });

    await page.goto('./#/');

    const paintCanvas = page.locator('canvas.paint');
    const lineCanvas = page.locator('canvas.line');

    await expect(paintCanvas).toBeVisible();

    // 線画の読み込み完了を待つ
    await expect
      .poll(async () => {
        return lineCanvas.evaluate((element) => {
          const canvas = element as HTMLCanvasElement;
          const ctx = canvas.getContext('2d');

          if (!ctx) return false;

          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 0) return true;
          }

          return false;
        });
      })
      .toBe(true);

    // 現在の線画の保存情報を取得
    const characterSrc = await page.evaluate(() =>
      localStorage.getItem('currentCharacterSrc_pc')
    );

    expect(characterSrc).not.toBeNull();

    // 初期設定のブラシの色を使用
    const pink = [242, 165, 160, 255];
    const transparent = [0, 0, 0, 0];

    // ==================================================
    // 描画操作
    // ==================================================

    const rect = await paintCanvas.boundingBox();

    if (!rect) {
      throw new Error('Canvasの表示位置が取得できません');
    }

    const startX = rect.x + rect.width * 0.3;
    const firstX = rect.x + rect.width * 0.35;
    const endX = rect.x + rect.width * 0.55;
    const y = rect.y + rect.height * 0.5;

    // 描画前は透明であること
    expect(await getPixel(paintCanvas, 0.45, 0.5)).toEqual(transparent);

    // ブラシで描画を開始
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(firstX, y);

    await expect.poll(() => getPixel(paintCanvas, 0.35, 0.5)).toEqual(pink);

    // 描画処理のフレーム間隔を確保
    await page.evaluate(() => {
      return new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
    });

    await page.mouse.move(endX, y);

    await expect.poll(() => getPixel(paintCanvas, 0.45, 0.5)).toEqual(pink);

    await page.mouse.up();

    // 描画終了後も色が残っていること
    await expect.poll(() => getPixel(paintCanvas, 0.45, 0.5)).toEqual(pink);

    // ==================================================
    // IndexedDBへの保存完了を確認
    // ==================================================

    await expect
      .poll(async () => {
        return page.evaluate(async () => {
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('fun-toys-painter-v2');

            request.onsuccess = () => resolve(request.result);

            request.onerror = () => reject(request.error);
          });

          try {
            return await new Promise<boolean>((resolve, reject) => {
              const tx = db.transaction('painting', 'readonly');

              const request = tx.objectStore('painting').get('history');

              tx.oncomplete = () => {
                const history = request.result;

                resolve(
                  history?.actions?.length === 1 && history.actionIndex === 0
                );
              };

              tx.onerror = () => reject(tx.error);
              tx.onabort = () => reject(tx.error);
            });
          } finally {
            db.close();
          }
        });
      })
      .toBe(true);

    // ==================================================
    // ページの再読み込み
    // ==================================================

    await page.reload();

    await expect(paintCanvas).toBeVisible();

    // 描画した色が復元されること
    await expect.poll(() => getPixel(paintCanvas, 0.45, 0.5)).toEqual(pink);

    // 同じ線画の保存情報が維持されていること
    expect(
      await page.evaluate(() => localStorage.getItem('currentCharacterSrc_pc'))
    ).toBe(characterSrc);

    // ==================================================
    // 再読み込み後のUndo
    // ==================================================

    await page
      .getByRole('button', {
        name: 'ひとつもどる',
        exact: true,
      })
      .click();

    await expect
      .poll(() => getPixel(paintCanvas, 0.45, 0.5))
      .toEqual(transparent);

    // ==================================================
    // 再読み込み後のRedo
    // ==================================================

    await page
      .getByRole('button', {
        name: 'つぎへ',
        exact: true,
      })
      .click();

    await expect.poll(() => getPixel(paintCanvas, 0.45, 0.5)).toEqual(pink);
  });
});
