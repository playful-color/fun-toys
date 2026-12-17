import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import Loading from '@/components/Common/Loading.vue';

// 文字描画・消去処理のモック
const mocks = vi.hoisted(() => ({
  drawNext: vi.fn(),
  startErase: vi.fn(),
  useEraser: vi.fn(),
}));

vi.mock('@/composables/loading/useSvgDraw', () => ({
  useSvgDraw: () => ({
    drawNext: mocks.drawNext,
  }),
}));

vi.mock('@/composables/loading/useEraser', () => ({
  useEraser: mocks.useEraser,
}));

describe('ローディングコンポーネント', () => {
  let cleanup: (() => void) | undefined;
  let images: HTMLImageElement[];

  beforeEach(() => {
    vi.clearAllMocks();

    images = [];

    mocks.useEraser.mockReturnValue({
      startErase: mocks.startErase,
    });

    vi.stubGlobal('innerWidth', 800);
    vi.stubGlobal('innerHeight', 600);

    // WHY:
    // 画像読み込みの成功・失敗を任意のタイミングで
    // 再現できるようにする。
    vi.stubGlobal('Image', function () {
      const img = document.createElement('img');

      Object.defineProperty(img, 'src', {
        configurable: true,
        set: () => {},
      });

      images.push(img);

      return img;
    });

    // 未読み込み画像の描画によるエラーを防ぐ
    vi.spyOn(
      CanvasRenderingContext2D.prototype,
      'drawImage'
    ).mockImplementation(() => {});
  });

  // ローディングコンポーネントをマウントする
  const mountLoading = () => {
    const host = document.createElement('div');
    document.body.appendChild(host);

    const onFinished = vi.fn();

    const app = createApp({
      render: () => h(Loading, { onFinished }),
    });

    app.mount(host);

    cleanup = () => {
      app.unmount();
      host.remove();
    };

    return {
      host,
      onFinished,
      canvas: host.querySelector('canvas')!,
    };
  };

  // 背景画像の読み込み成功を再現する
  const loadBackground = async (): Promise<void> => {
    images[0].dispatchEvent(new Event('load'));

    await Promise.resolve();
    await nextTick();
  };

  // 文字描画の完了を再現する
  const finishDrawing = async (): Promise<void> => {
    const onFinish = mocks.drawNext.mock.calls[0][0];

    onFinish({
      x: 400,
      y: 300,
    });

    await nextTick();
  };

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;

    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // ==================================================
  // 演出の連携
  // ==================================================

  it('背景描画・文字描画・消去処理が順番に実行される', async () => {
    const { canvas, onFinished } = mountLoading();

    // 背景画像の読み込み前は文字描画を開始しない
    expect(mocks.drawNext).not.toHaveBeenCalled();
    expect(mocks.startErase).not.toHaveBeenCalled();

    await loadBackground();

    expect(CanvasRenderingContext2D.prototype.drawImage).toHaveBeenCalledWith(
      images[0],
      0,
      0,
      800,
      600
    );

    expect(mocks.drawNext).toHaveBeenCalledTimes(1);
    expect(mocks.startErase).not.toHaveBeenCalled();

    await finishDrawing();

    // 文字描画の完了後に消去を開始する
    expect(mocks.startErase).toHaveBeenCalledTimes(1);
    expect(onFinished).not.toHaveBeenCalled();

    // 消去処理の完了を再現する
    const { onFinish } = mocks.useEraser.mock.calls[0][0];

    onFinish();

    await nextTick();

    expect(canvas.classList.contains('finished')).toBe(true);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  // ==================================================
  // メッセージ表示
  // ==================================================

  it('メッセージの表示・リサイズ時の位置補正・非表示が正常に動作する', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout'],
    });

    const { host, canvas } = mountLoading();

    // 文字描画前はメッセージを表示しない
    expect(host.querySelector('.message-to-erase')).toBeNull();

    await loadBackground();
    await finishDrawing();

    const message = host.querySelector<HTMLElement>('.message-to-erase')!;

    expect(message).not.toBeNull();

    const rect = canvas.getBoundingClientRect();

    expect(parseFloat(message.style.left)).toBeCloseTo(rect.left + 400);

    expect(parseFloat(message.style.top)).toBeCloseTo(rect.top + 300 - 200);

    // メッセージ表示中にリサイズする
    vi.stubGlobal('innerWidth', 1000);
    vi.stubGlobal('innerHeight', 700);

    window.dispatchEvent(new Event('resize'));

    await nextTick();

    const resizedRect = canvas.getBoundingClientRect();

    expect(parseFloat(message.style.left)).toBeCloseTo(
      resizedRect.left + 400 * (1000 / 800)
    );

    expect(parseFloat(message.style.top)).toBeCloseTo(
      resizedRect.top + 300 * (700 / 600) - 200
    );

    // 3000ms経過前はDOMに存在する
    vi.advanceTimersByTime(2999);

    await nextTick();

    expect(host.querySelector('.message-to-erase')).not.toBeNull();

    // 3000ms経過すると非表示になる
    vi.advanceTimersByTime(1);

    await nextTick();

    expect(host.querySelector('.message-to-erase')).toBeNull();
  });

  // ==================================================
  // 画像読み込み失敗
  // ==================================================

  it('背景画像の読み込みに失敗してもローディングが終了する', async () => {
    const { canvas, onFinished } = mountLoading();

    images[0].dispatchEvent(new Event('error'));

    await Promise.resolve();
    await nextTick();

    expect(mocks.drawNext).not.toHaveBeenCalled();
    expect(mocks.startErase).not.toHaveBeenCalled();

    expect(canvas.classList.contains('finished')).toBe(true);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  // ==================================================
  // ライフサイクル
  // ==================================================

  it('背景画像の読み込み中に破棄されても後続処理が実行されない', async () => {
    const { onFinished } = mountLoading();

    const drawImageSpy = vi.mocked(
      CanvasRenderingContext2D.prototype.drawImage
    );

    cleanup?.();
    cleanup = undefined;

    // コンポーネント破棄後に画像読み込みが完了する
    await loadBackground();

    expect(drawImageSpy).not.toHaveBeenCalled();
    expect(mocks.drawNext).not.toHaveBeenCalled();
    expect(mocks.startErase).not.toHaveBeenCalled();
    expect(onFinished).not.toHaveBeenCalled();
  });
});
