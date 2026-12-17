import { describe, it, expect, vi, afterEach } from 'vitest';
import { createApp, defineComponent, h, ref } from 'vue';
import { useEraser } from '@/composables/loading/useEraser';

describe('ローディングの消去処理', () => {
  let cleanup: (() => void) | undefined;

  // 指定座標の透明度を取得する
  const getAlpha = (
    context: CanvasRenderingContext2D,
    x: number,
    y: number
  ): number => {
    return context.getImageData(x, y, 1, 1).data[3];
  };

  // マウスによる消去操作
  const moveMouse = (canvas: HTMLCanvasElement, x: number, y: number): void => {
    canvas.dispatchEvent(
      new MouseEvent('mousemove', {
        clientX: x,
        clientY: y,
        bubbles: true,
      })
    );
  };

  // タッチによる消去操作
  const dispatchTouch = (
    canvas: HTMLCanvasElement,
    type: 'touchstart' | 'touchmove' | 'touchend',
    x: number,
    y: number
  ): void => {
    const touch = new Touch({
      identifier: 1,
      target: canvas,
      clientX: x,
      clientY: y,
    });

    canvas.dispatchEvent(
      new TouchEvent(type, {
        touches: type === 'touchend' ? [] : [touch],
        bubbles: true,
        cancelable: true,
      })
    );
  };

  // 消去処理用のコンポーネントをマウント
  const mountEraser = (
    mobile = false,
    canvasWidth = 640,
    canvasHeight = 480
  ) => {
    const canvasRef = ref<HTMLCanvasElement | null>(null);
    const ctx = ref<CanvasRenderingContext2D | null>(null);
    const width = ref(canvasWidth);
    const height = ref(canvasHeight);
    const isMobile = ref(mobile);
    const onFinish = vi.fn();

    // WHY:
    // ブラシのランダム性によるテスト結果の
    // ばらつきを防ぐ。
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // アニメーションの実行時刻と予約フレームを管理
    let time = 0;
    let nextFrameId = 0;

    const frames = new Map<number, FrameRequestCallback>();

    vi.spyOn(performance, 'now').mockImplementation(() => time);

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      const id = ++nextFrameId;
      frames.set(id, callback);
      return id;
    });

    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      frames.delete(id);
    });

    // 任意の時間を進めて1フレーム実行する
    const stepFrame = (elapsed = 16): void => {
      time += elapsed;

      const callbacks = [...frames.values()];
      frames.clear();

      callbacks.forEach((callback) => callback(time));
    };

    // 指定条件を満たすまでフレームを進める
    // 無限ループを防ぐため上限を設ける
    const advanceUntil = (condition: () => boolean): void => {
      for (let i = 0; i < 600 && !condition(); i++) {
        stepFrame();
      }

      expect(condition()).toBe(true);
    };

    const host = document.createElement('div');
    document.body.appendChild(host);

    let state!: ReturnType<typeof useEraser>;

    const app = createApp(
      defineComponent({
        setup() {
          state = useEraser({
            canvasRef,
            ctx,
            width,
            height,
            isMobile,
            onFinish,
          });

          return () =>
            h('canvas', {
              ref: canvasRef,
              width: canvasWidth,
              height: canvasHeight,
            });
        },
      })
    );

    app.mount(host);

    cleanup = () => {
      app.unmount();
      host.remove();
    };

    const canvas = canvasRef.value!;

    const context = canvas.getContext('2d', {
      willReadFrequently: true,
    })!;

    ctx.value = context;

    // 消去対象となる背景を描画する
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, canvasWidth, canvasHeight);

    return {
      ...state,
      canvas,
      context,
      width,
      height,
      onFinish,
      stepFrame,
      advanceUntil,
      frames,
    };
  };

  // 各テスト終了後にコンポーネントとモックを破棄
  afterEach(() => {
    cleanup?.();
    cleanup = undefined;

    vi.restoreAllMocks();
  });

  // ==================================================
  // 消去開始
  // ==================================================

  it('消去開始時に描画設定が変更され、重複開始されない', () => {
    const { startErase, canvas, context, frames } = mountEraser();

    startErase();

    expect(context.globalCompositeOperation).toBe('destination-out');
    expect(canvas.style.cursor).toContain('url(');
    expect(frames.size).toBe(1);

    startErase();

    // アニメーションが二重に予約されないこと
    expect(frames.size).toBe(1);
  });

  // ==================================================
  // 手動消去
  // ==================================================

  it('マウス操作でCanvasの描画内容を消去できる', () => {
    const { startErase, canvas, context } = mountEraser();

    startErase();

    expect(getAlpha(context, 320, 240)).toBe(255);

    moveMouse(canvas, 320, 240);

    expect(getAlpha(context, 320, 240)).toBeLessThan(255);

    // 操作位置から離れた部分は消去されない
    expect(getAlpha(context, 10, 10)).toBe(255);
  });

  it('PCでは手動消去中に自動消去が停止し、操作終了後に再開する', () => {
    const { startErase, canvas, context, stepFrame } = mountEraser();

    const fillSpy = vi.spyOn(context, 'fill');

    startErase();
    moveMouse(canvas, 600, 440);

    const manualFillCount = fillSpy.mock.calls.length;

    // マウス操作直後は自動消去されない
    stepFrame();

    expect(fillSpy).toHaveBeenCalledTimes(manualFillCount);

    // 手動操作の終了判定時間を経過させる
    stepFrame(300);

    expect(fillSpy.mock.calls.length).toBeGreaterThan(manualFillCount);
  });

  it('スマホではタッチ消去が優先され、指を離すと自動消去が再開する', () => {
    const { startErase, canvas, context, isUserErasing, stepFrame } =
      mountEraser(true);

    const fillSpy = vi.spyOn(context, 'fill');

    startErase();

    dispatchTouch(canvas, 'touchstart', 320, 240);

    expect(isUserErasing.value).toBe(true);

    dispatchTouch(canvas, 'touchmove', 320, 240);

    expect(getAlpha(context, 320, 240)).toBeLessThan(255);

    const manualFillCount = fillSpy.mock.calls.length;

    stepFrame();

    expect(fillSpy).toHaveBeenCalledTimes(manualFillCount);

    dispatchTouch(canvas, 'touchend', 320, 240);

    expect(isUserErasing.value).toBe(false);

    stepFrame();

    expect(fillSpy.mock.calls.length).toBeGreaterThan(manualFillCount);
  });

  // ==================================================
  // 自動消去
  // ==================================================

  it('自動消去では徐々に透明になり、描画設定が復元される', () => {
    const { startErase, context, stepFrame } = mountEraser();

    startErase();

    stepFrame();

    const alpha = getAlpha(context, 64, 64);

    // 一度に完全消去せず、徐々に透明になる
    expect(alpha).toBeLessThan(255);
    expect(alpha).toBeGreaterThan(0);

    // 手動消去に自動消去の透明度が引き継がれない
    expect(context.globalAlpha).toBe(1);
    expect(context.globalCompositeOperation).toBe('destination-out');
  });

  it('自動消去は消去済みの範囲を飛ばし、3エリアを順番に消去する', () => {
    const { startErase, context, stepFrame, advanceUntil } = mountEraser();

    context.clearRect(0, 0, 640, 480);

    // 各エリアに消去対象を配置する
    context.fillRect(200, 32, 8, 8);
    context.fillRect(600, 32, 8, 8);
    context.fillRect(320, 440, 8, 8);

    startErase();
    stepFrame();

    // 左上から消去する
    expect(getAlpha(context, 204, 36)).toBeLessThan(255);
    expect(getAlpha(context, 604, 36)).toBe(255);
    expect(getAlpha(context, 324, 444)).toBe(255);

    // 左上が消えた後、右上を消去する
    advanceUntil(() => getAlpha(context, 604, 36) < 255);

    expect(getAlpha(context, 204, 36)).toBe(0);
    expect(getAlpha(context, 324, 444)).toBe(255);

    // 右上が消えた後、下中央を消去する
    advanceUntil(() => getAlpha(context, 324, 444) < 255);

    expect(getAlpha(context, 604, 36)).toBe(0);
  });

  it('自動消去では薄い消し残しも透明化し、すべて消去してから完了する', () => {
    const { startErase, context, onFinish, stepFrame, advanceUntil, frames } =
      mountEraser(false, 96, 64);

    // 薄い消し残しを意図的に作る
    const faintPixel = new ImageData(
      new Uint8ClampedArray([255, 0, 0, 20]),
      1,
      1
    );

    context.putImageData(faintPixel, 0, 0);

    startErase();
    stepFrame();

    expect(getAlpha(context, 0, 0)).toBe(0);
    expect(onFinish).not.toHaveBeenCalled();

    advanceUntil(() => onFinish.mock.calls.length > 0);

    const { data } = context.getImageData(0, 0, 96, 64);

    // 透明でないピクセルが残っていないこと
    const hasRemainingPixels = data.some(
      (value, index) => index % 4 === 3 && value > 0
    );

    expect(hasRemainingPixels).toBe(false);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(frames.size).toBe(0);
  });

  // ==================================================
  // リサイズ
  // ==================================================

  it('自動消去中にリサイズすると新しいCanvasから消去対象を選び直す', () => {
    const { startErase, canvas, context, width, height, stepFrame } =
      mountEraser();

    startErase();
    stepFrame();

    const imageDataSpy = vi.spyOn(context, 'getImageData');

    // リサイズ後のCanvasに消去対象を配置する
    canvas.width = 800;
    canvas.height = 600;

    width.value = 800;
    height.value = 600;

    context.fillStyle = '#ff0000';
    context.fillRect(700, 32, 8, 8);

    // Canvasのサイズ変更で初期化された設定を復元する
    context.globalCompositeOperation = 'destination-out';

    // 消去率の通常の計算間隔を待たずに更新される
    stepFrame();

    expect(imageDataSpy).toHaveBeenCalledWith(0, 0, 800, 600);
    expect(getAlpha(context, 704, 36)).toBeLessThan(255);
  });

  // ==================================================
  // 完了判定
  // ==================================================

  it('手動消去では90%以上消去されると完了する', () => {
    const { startErase, canvas, context, onFinish, stepFrame, frames } =
      mountEraser();

    context.clearRect(0, 0, 640, 480);

    // 90%以上が透明な状態を作る
    context.fillRect(0, 0, 16, 16);

    startErase();
    moveMouse(canvas, 600, 440);

    stepFrame();

    // 手動消去では一部が残っていても終了する
    expect(getAlpha(context, 8, 8)).toBe(255);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(frames.size).toBe(0);
  });

  // ==================================================
  // ライフサイクル
  // ==================================================

  it('コンポーネント破棄後はイベントと自動消去処理が残らない', () => {
    const {
      startErase,
      canvas,
      context,
      isUserErasing,
      onFinish,
      stepFrame,
      frames,
    } = mountEraser(true);

    const fillSpy = vi.spyOn(context, 'fill');

    startErase();
    stepFrame();

    dispatchTouch(canvas, 'touchstart', 320, 240);

    expect(isUserErasing.value).toBe(true);

    const fillCount = fillSpy.mock.calls.length;

    cleanup?.();
    cleanup = undefined;

    expect(frames.size).toBe(0);
    expect(isUserErasing.value).toBe(false);

    // 破棄済みのCanvasにイベントを発生させる
    moveMouse(canvas, 320, 240);
    dispatchTouch(canvas, 'touchstart', 320, 240);
    dispatchTouch(canvas, 'touchmove', 320, 240);
    dispatchTouch(canvas, 'touchend', 320, 240);

    stepFrame();

    expect(fillSpy).toHaveBeenCalledTimes(fillCount);
    expect(isUserErasing.value).toBe(false);
    expect(onFinish).not.toHaveBeenCalled();
  });
});
