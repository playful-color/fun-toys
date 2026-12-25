import { test, expect, type Page } from '@playwright/test';

const paint = (page: Page) => page.locator('canvas.paint');
const dialog = (page: Page) => page.locator('dialog.character-switch-dialog');
const randomButton = (page: Page) => page.locator('.random-switch-btn');

async function nextFrames(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}

async function hasPaint(page: Page, selector: string): Promise<boolean> {
  return page.locator(selector).evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 0) return true;
    }
    return false;
  });
}

// --- スマホのランダム切り替え操作 --------------------
test.describe('ランダム切り替えボタンのタッチ操作', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('loadingPlayed', 'true'));
    await page.goto('./#/');
    await expect(paint(page)).toBeVisible();
    await expect.poll(() => hasPaint(page, 'canvas.line')).toBe(true);
  });

  test('ブラシ描画直後にclickが発生しなくても1回のタップで開く', async ({ page }) => {
    // WHY: 実機で発生したclickの遅延を、clickの遮断によって再現する。
    await page.evaluate(() => {
      document.addEventListener('click', (e) => {
        if (e.target instanceof Element && e.target.closest('.random-switch-btn')) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      }, { capture: true });
    });

    const rect = await paint(page).boundingBox();
    if (!rect) throw new Error('Canvasの表示位置が取得できません');
    const client = await page.context().newCDPSession(page);
    const point = (ratio: number) => ({
      x: rect.x + rect.width * ratio,
      y: rect.y + rect.height * 0.5,
      id: 1,
    });

    try {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [point(0.30)],
      });
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [point(0.40)],
      });
      await expect.poll(() => hasPaint(page, 'canvas.paint')).toBe(true);
      await nextFrames(page);
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [point(0.65)],
      });
      await nextFrames(page);
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchEnd', touchPoints: [],
      });

      // 描画終了直後にタップし、clickなしでダイアログが開くことを確認する。
      await randomButton(page).tap();
      await expect(dialog(page)).toBeVisible();
      await expect(dialog(page).locator('.cancel-choice img')).toHaveAttribute(
        'src', /^data:image\/png;base64,/
      );
      const original = await page.evaluate(() => localStorage.getItem('currentCharacterSrc_sp'));
      await dialog(page).locator('.cancel-choice').tap();
      await expect(dialog(page)).toHaveCount(0);
      expect(await hasPaint(page, 'canvas.paint')).toBe(true);
      expect(await page.evaluate(() => localStorage.getItem('currentCharacterSrc_sp'))).toBe(original);
    } finally {
      await client.detach();
    }
  });

  test('別の場所への2本目のタッチでは切り替えず次の通常タップで開く', async ({ page }) => {
    const button = await randomButton(page).boundingBox();
    const canvas = await paint(page).boundingBox();
    if (!button || !canvas) throw new Error('操作対象の位置が取得できません');
    const client = await page.context().newCDPSession(page);
    const first = { x: button.x + button.width / 2, y: button.y + button.height / 2, id: 1 };
    const second = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2, id: 2 };

    try {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] });
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first, second] });
      // すべての指を離しても、複数指のタップは成立させない。
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await nextFrames(page);
      await expect(dialog(page)).toHaveCount(0);
      await randomButton(page).tap();
      await expect(dialog(page)).toBeVisible();
    } finally {
      await client.detach();
    }
  });

  test('指を滑らせて元の位置に戻しても切り替えず次の通常タップで開く', async ({ page }) => {
    const button = await randomButton(page).boundingBox();
    if (!button) throw new Error('切り替えボタンの位置が取得できません');
    const client = await page.context().newCDPSession(page);
    const start = { x: button.x + button.width / 2, y: button.y + button.height / 2, id: 1 };

    try {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ ...start, x: start.x + 30 }],
      });
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [start] });
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await nextFrames(page);
      await expect(dialog(page)).toHaveCount(0);
      await randomButton(page).tap();
      await expect(dialog(page)).toBeVisible();
    } finally {
      await client.detach();
    }
  });
});
