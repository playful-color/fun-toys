import { test, expect, type Page, type Locator } from '@playwright/test';

const PC_KEY = 'currentCharacterSrc_pc';
const SP_KEY = 'currentCharacterSrc_sp';
// 月ごとのイラスト名には依存せず、PC用画像だけを対象にする。
const PC_IMAGE = /\/assets\/images\/painter\/.*_pc\.png(?:\?.*)?$/;

const paint = (page: Page) => page.locator('canvas.paint');
const line = (page: Page) => page.locator('canvas.line');
const dialog = (page: Page) => page.locator('dialog.character-switch-dialog');
// スマホではラベルが非表示になるため、既存のアイコンで特定する。
const randomButton = (page: Page) =>
  page.locator('.toolbar button').filter({
    has: page.locator('svg[data-icon="dice"]'),
  });
const savedSrc = (page: Page, key = PC_KEY) =>
  page.evaluate((k) => localStorage.getItem(k), key);

function canvasData(canvas: Locator) {
  return canvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
}

function hasPaint(canvas: Locator) {
  return canvas.evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
    return false;
  });
}

function transform(canvas: Locator) {
  return canvas.evaluate((el) => {
    const matrix = (el as HTMLCanvasElement).getContext('2d')!.getTransform();
    return [matrix.a, matrix.e, matrix.f];
  });
}

async function nextFrames(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      })
  );
}

// IndexedDBの確定済み履歴を確認する（保存は非同期のためpollで待つ）。
async function readHistory(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('fun-toys-painter-v2');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<{ count: number; index: number } | null>(
        (resolve, reject) => {
          const tx = db.transaction('painting', 'readonly');
          const request = tx.objectStore('painting').get('history');
          tx.oncomplete = () => {
            const history = request.result;
            resolve(
              history
                ? { count: history.actions.length, index: history.actionIndex }
                : null
            );
          };
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        }
      );
    } finally {
      db.close();
    }
  });
}

async function openPainter(page: Page) {
  await page.addInitScript(() => localStorage.setItem('loadingPlayed', 'true'));
  await page.goto('./#/');
  await expect(paint(page)).toBeVisible();
  await expect.poll(() => hasPaint(line(page))).toBe(true);
}

async function drawStroke(page: Page) {
  const canvas = paint(page);
  const rect = await canvas.boundingBox();
  if (!rect) throw new Error('Canvasの表示位置が取得できません');
  const y = rect.y + rect.height * 0.5;
  const x = (ratio: number) => rect.x + rect.width * ratio;
  await page.mouse.move(x(0.3), y);
  await page.mouse.down();
  await page.mouse.move(x(0.35), y);
  await expect.poll(() => hasPaint(canvas)).toBe(true);
  await nextFrames(page);
  await page.mouse.move(x(0.55), y, { steps: 5 });
  await nextFrames(page);
  await page.mouse.up();
  await expect.poll(() => readHistory(page)).toEqual({ count: 1, index: 0 });
}

test.describe('ぬり絵切り替え確認', () => {
  test.beforeEach(async ({ page }) => {
    await openPainter(page);
  });

  test('キャンセルで描画と履歴を維持し、確定時は表示した候補へ切り替える', async ({
    page,
  }) => {
    await drawStroke(page);
    const original = await savedSrc(page);
    expect(original).not.toBeNull();
    const originalLine = await canvasData(line(page));
    const painted = await canvasData(paint(page));
    const modal = dialog(page);

    await randomButton(page).click();
    await expect(modal).toBeVisible();
    await expect(modal.locator('.cancel-choice img')).toHaveAttribute(
      'src',
      /^data:image\/png;base64,/
    );
    const firstCandidate = await modal
      .locator('.confirm-choice img')
      .getAttribute('src');
    expect(firstCandidate).toBeTruthy();
    expect(firstCandidate).not.toBe(original);
    expect(await savedSrc(page)).toBe(original);

    // ダイアログ外のタップは選択にも描画にもならない。
    await page.mouse.click(2, 2);
    await expect(modal).toBeVisible();
    expect(await canvasData(paint(page))).toBe(painted);
    await modal
      .getByRole('button', { name: 'やっぱやめる', exact: true })
      .click();
    await expect(modal).toHaveCount(0);
    expect(await canvasData(paint(page))).toBe(painted);
    expect(await canvasData(line(page))).toBe(originalLine);
    expect(await savedSrc(page)).toBe(original);
    expect(await readHistory(page)).toEqual({ count: 1, index: 0 });

    // Undoした履歴もキャンセルで失われないことを確認する。
    await page
      .getByRole('button', { name: 'ひとつもどる', exact: true })
      .click();
    await expect.poll(() => hasPaint(paint(page))).toBe(false);
    await expect.poll(() => readHistory(page)).toEqual({ count: 1, index: -1 });
    await randomButton(page).click();
    await expect(modal).toBeVisible();
    await modal
      .getByRole('button', { name: 'やっぱやめる', exact: true })
      .click();
    await page.getByRole('button', { name: 'つぎへ', exact: true }).click();
    await expect.poll(() => canvasData(paint(page))).toBe(painted);
    await expect.poll(() => readHistory(page)).toEqual({ count: 1, index: 0 });

    // 確定は抽選し直さず、プレビューの候補を使用する。
    await randomButton(page).click();
    await expect(modal).toBeVisible();
    const candidate = await modal
      .locator('.confirm-choice img')
      .getAttribute('src');
    expect(candidate).toBeTruthy();
    expect(candidate).not.toBe(original);
    await modal.getByRole('button', { name: 'する', exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect.poll(() => savedSrc(page)).toBe(candidate);
    await expect.poll(() => canvasData(line(page))).not.toBe(originalLine);
    await expect.poll(() => hasPaint(paint(page))).toBe(false);
    await expect.poll(() => readHistory(page)).toEqual({ count: 0, index: -1 });

    await page.reload();
    await expect.poll(() => hasPaint(line(page))).toBe(true);
    expect(await savedSrc(page)).toBe(candidate);
    expect(await hasPaint(paint(page))).toBe(false);
  });

  test('同じ端末区分のリサイズでは維持し、768pxの境界では破棄する', async ({
    page,
  }) => {
    await randomButton(page).click();
    const modal = dialog(page);
    await expect(modal).toBeVisible();
    const candidate = await modal
      .locator('.confirm-choice img')
      .getAttribute('src');

    await page.setViewportSize({ width: 1000, height: 900 });
    await expect(modal).toBeVisible();
    await expect(modal.locator('.confirm-choice img')).toHaveAttribute(
      'src',
      candidate!
    );
    const oldWidth = await line(page).evaluate(
      (el) => (el as HTMLCanvasElement).width
    );

    await page.setViewportSize({ width: 768, height: 900 });
    await expect(modal).toHaveCount(0);
    await expect.poll(() => savedSrc(page, SP_KEY)).not.toBeNull();
    await expect
      .poll(() => line(page).evaluate((el) => (el as HTMLCanvasElement).width))
      .not.toBe(oldWidth);
    await expect.poll(() => hasPaint(line(page))).toBe(true);
    await randomButton(page).click();
    await expect(modal).toBeVisible();
    await expect(modal.locator('.confirm-choice img')).toHaveAttribute(
      'src',
      /_sp\.png(?:\?.*)?$/
    );

    await page.setViewportSize({ width: 769, height: 900 });
    await expect(modal).toHaveCount(0);
    await expect
      .poll(() => line(page).evaluate((el) => (el as HTMLCanvasElement).width))
      .toBe(oldWidth);
    await expect.poll(() => hasPaint(line(page))).toBe(true);
    await randomButton(page).click();
    await expect(modal).toBeVisible();
    await expect(modal.locator('.confirm-choice img')).toHaveAttribute(
      'src',
      /_pc\.png(?:\?.*)?$/
    );
  });

  test('候補画像の読み込みが失敗しても現在のぬり絵を維持し、再試行できる', async ({
    page,
  }) => {
    await drawStroke(page);
    const original = await savedSrc(page);
    const painted = await canvasData(paint(page));
    const originalLine = await canvasData(line(page));
    await page.route(PC_IMAGE, (route) => route.abort());
    try {
      const failed = page.waitForEvent(
        'console',
        (msg) =>
          msg.type() === 'warning' &&
          msg.text().includes('ぬり絵の切り替え準備に失敗しました')
      );
      await randomButton(page).click();
      await failed;
      await expect(dialog(page)).toHaveCount(0);
      expect(await savedSrc(page)).toBe(original);
      expect(await canvasData(paint(page))).toBe(painted);
      expect(await canvasData(line(page))).toBe(originalLine);
      expect(await readHistory(page)).toEqual({ count: 1, index: 0 });
    } finally {
      await page.unroute(PC_IMAGE);
    }
    await randomButton(page).click();
    await expect(dialog(page)).toBeVisible();
  });

  test('候補読み込み中の連打を無視し、端末切り替え後の古い候補を破棄する', async ({
    page,
  }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let requests = 0;
    await page.route(PC_IMAGE, async (route) => {
      requests++;
      await gate;
      await route.continue();
    });

    try {
      await randomButton(page).click();
      await expect.poll(() => requests).toBe(1);
      // 読み込みが終わる前に連続操作する。
      await randomButton(page).evaluate((el) => {
        for (let i = 0; i < 5; i++) (el as HTMLButtonElement).click();
      });
      await nextFrames(page);
      expect(requests).toBe(1);
      await expect(dialog(page)).toHaveCount(0);
      const oldWidth = await line(page).evaluate(
        (el) => (el as HTMLCanvasElement).width
      );

      await page.setViewportSize({ width: 768, height: 900 });
      await expect.poll(() => savedSrc(page, SP_KEY)).not.toBeNull();
      await expect
        .poll(() =>
          line(page).evaluate((el) => (el as HTMLCanvasElement).width)
        )
        .not.toBe(oldWidth);
      await expect.poll(() => hasPaint(line(page))).toBe(true);

      const finished = page.waitForEvent('requestfinished', (req) =>
        PC_IMAGE.test(req.url())
      );
      release();
      await finished;
      await nextFrames(page);
      await expect(dialog(page)).toHaveCount(0);
      await randomButton(page).click();
      await expect(dialog(page)).toBeVisible();
      await expect(dialog(page).locator('.confirm-choice img')).toHaveAttribute(
        'src',
        /_sp\.png(?:\?.*)?$/
      );
    } finally {
      release();
      await page.unroute(PC_IMAGE);
    }
  });

  test('連続保存しても異なるPNGファイル名でダウンロードできる', async ({
    page,
  }) => {
    const save = page.getByRole('button', { name: 'ほぞん', exact: true });
    const [first] = await Promise.all([
      page.waitForEvent('download'),
      save.click(),
    ]);
    expect(await first.failure()).toBeNull();
    const [second] = await Promise.all([
      page.waitForEvent('download'),
      save.click(),
    ]);
    expect(await second.failure()).toBeNull();
    expect(first.suggestedFilename()).toMatch(/^painting-\d+\.png$/);
    expect(second.suggestedFilename()).toMatch(/^painting-\d+\.png$/);
    expect(second.suggestedFilename()).not.toBe(first.suggestedFilename());
  });
});

test.describe('スマホの切り替え確認', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });

  test('ピンチ後のキャンセルでズームを維持し、複数指で誤確定せず、確定で等倍に戻る', async ({
    page,
  }) => {
    await openPainter(page);
    const canvas = paint(page);
    const rect = await canvas.boundingBox();
    if (!rect) throw new Error('Canvasの表示位置が取得できません');
    const client = await page.context().newCDPSession(page);
    const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    try {
      // Chromiumのタッチ入力を使い、実際のピンチイベントを送る。
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: center.x - 25, y: center.y, id: 1 },
          { x: center.x + 25, y: center.y, id: 2 },
        ],
      });
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: center.x - 60, y: center.y, id: 1 },
          { x: center.x + 60, y: center.y, id: 2 },
        ],
      });
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      await expect
        .poll(async () => (await transform(line(page)))[0])
        .toBeGreaterThan(1);
      const zoomed = await transform(line(page));
      const original = await savedSrc(page, SP_KEY);
      const modal = dialog(page);
      await randomButton(page).tap();
      await expect(modal).toBeVisible();

      const cancel = modal.getByRole('button', {
        name: 'やっぱやめる',
        exact: true,
      });
      const confirm = modal.getByRole('button', { name: 'する', exact: true });
      const left = await cancel.boundingBox();
      const right = await confirm.boundingBox();
      if (!left || !right) throw new Error('選択肢の表示位置が取得できません');
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: left.x + left.width / 2, y: left.y + left.height / 2, id: 1 },
          {
            x: right.x + right.width / 2,
            y: right.y + right.height / 2,
            id: 2,
          },
        ],
      });
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      await nextFrames(page);
      await expect(modal).toBeVisible();
      expect(await savedSrc(page, SP_KEY)).toBe(original);
      expect(await transform(line(page))).toEqual(zoomed);

      await cancel.tap();
      await expect(modal).toHaveCount(0);
      expect(await transform(line(page))).toEqual(zoomed);
      await randomButton(page).tap();
      await expect(modal).toBeVisible();
      const candidate = await modal
        .locator('.confirm-choice img')
        .getAttribute('src');
      await confirm.tap();
      await expect(modal).toHaveCount(0);
      await expect.poll(() => savedSrc(page, SP_KEY)).toBe(candidate);
      await expect.poll(() => transform(line(page))).toEqual([1, 0, 0]);
      await expect.poll(() => hasPaint(line(page))).toBe(true);
    } finally {
      await client.detach();
    }
  });
});
