import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createApp, nextTick, type App } from 'vue';
import { createPinia } from 'pinia';
import ColorPicker from '@/components/Painter/ColorPicker.vue';
import { useColorStore } from '@/stores/useColorStore';

describe('カラー選択コンポーネント', () => {
  let app: App;
  let host: HTMLDivElement;
  let store: ReturnType<typeof useColorStore>;

  beforeEach(async () => {
    host = document.createElement('div');
    document.body.appendChild(host);

    const pinia = createPinia();

    app = createApp(ColorPicker);
    app.use(pinia);

    store = useColorStore(pinia);

    app.mount(host);
    // ChromePicker内部のDOM生成完了を待つ
    await expect
      .poll(() => {
        return (
          host.querySelector('.vc-chrome-fields .vc-input__input') !== null &&
          host.querySelector('.vc-alpha-container') !== null
        );
      })
      .toBe(true);
  });

  afterEach(() => {
    app.unmount();
    host.remove();
  });

  // HEX入力欄を取得する
  const getHexInput = () =>
    host.querySelector<HTMLInputElement>('.vc-chrome-fields .vc-input__input')!;

  // ==================================================
  // 初期表示
  // ==================================================

  it('ChromePickerとプリセットカラー12色が表示される', () => {
    expect(host.querySelector('.vc-chrome')).not.toBeNull();

    expect(getHexInput().value).toBe('#F2A5A0');

    expect(host.querySelectorAll('.palette .swatch')).toHaveLength(12);
  });

  // ==================================================
  // ChromePickerとStoreの同期
  // ==================================================

  it('ChromePickerで選択した色がStoreに反映される', async () => {
    const input = getHexInput();

    input.value = '#FF0000';
    input.dispatchEvent(new Event('input', { bubbles: true }));

    await nextTick();

    expect(store.selectedColor).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });

    // 色を選択しただけでは履歴に追加しない
    expect(store.recentColors).toHaveLength(0);
  });

  it('Storeの色変更がChromePickerに反映される', async () => {
    store.setSelectedColor({
      r: 0,
      g: 0,
      b: 255,
      a: 1,
    });

    await nextTick();

    expect(getHexInput().value).toBe('#0000FF');
  });

  // ==================================================
  // 不透明度の調整
  // ==================================================

  it('不透明度を変更してもRGB値は維持される', async () => {
    store.setSelectedColor({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });

    await nextTick();

    const slider = host.querySelector<HTMLElement>('.vc-alpha-container')!;

    const rect = slider.getBoundingClientRect();

    expect(rect.width).toBeGreaterThan(0);

    // スライダーの中央をクリックする
    const clientX = rect.left + rect.width / 2;
    const clientY = rect.top + rect.height / 2;

    slider.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        clientX,
        clientY,
      })
    );

    window.dispatchEvent(new MouseEvent('mouseup'));

    await nextTick();

    expect(store.selectedColor).toMatchObject({
      r: 255,
      g: 0,
      b: 0,
    });

    expect(store.selectedColor.a).toBeCloseTo(0.5, 1);
  });

  // ==================================================
  // プリセットカラー
  // ==================================================

  it('プリセットカラーを選択すると不透明度も初期化される', async () => {
    store.setSelectedColor({
      r: 255,
      g: 0,
      b: 0,
      a: 0.5,
    });

    await nextTick();

    const preset = host.querySelector<HTMLElement>('.palette .swatch')!;

    preset.click();

    await nextTick();

    expect(store.selectedColor).toEqual({
      r: 242,
      g: 165,
      b: 160,
      a: 1,
    });

    expect(getHexInput().value).toBe('#F2A5A0');

    expect(store.recentColors).toHaveLength(0);
  });

  // ==================================================
  // カラー履歴
  // ==================================================

  it('履歴から色を選択するとRGBA値が復元される', async () => {
    const recentColor = {
      r: 255,
      g: 0,
      b: 0,
      a: 0.5,
    };

    store.pushRecentColor(recentColor);

    await nextTick();

    const recent = host.querySelector<HTMLElement>('.recent-color .swatch')!;

    recent.click();

    await nextTick();

    expect(store.selectedColor).toEqual(recentColor);

    // 不透明度を含む8桁のHEX値が表示される
    expect(getHexInput().value).toBe('#FF000080');

    expect(store.recentColors).toHaveLength(1);
  });
});
