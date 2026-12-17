import { describe, it, expect, vi, afterEach } from 'vitest';
import { createApp, defineComponent, h, ref } from 'vue';
import { useSvgDraw } from '@/composables/loading/useSvgDraw';

describe('ローディングのSVG文字描画', () => {
  // テスト用コンポーネントの破棄処理を保持
  let cleanup: (() => void) | undefined;

  // SVG文字描画用のコンポーネントをマウント
  const mountSvgDraw = () => {
    const canvasRef = ref<HTMLCanvasElement | null>(null);
    const ctx = ref<CanvasRenderingContext2D | null>(null);
    const width = ref(800);
    const height = ref(600);
    const isMobile = ref(false);

    const host = document.createElement('div');
    document.body.appendChild(host);

    let state!: ReturnType<typeof useSvgDraw>;

    const app = createApp(
      defineComponent({
        setup() {
          state = useSvgDraw({
            canvasRef,
            ctx,
            width,
            height,
            isMobile,
          });

          return () =>
            h('canvas', {
              ref: canvasRef,
              width: width.value,
              height: height.value,
            });
        },
      })
    );

    app.mount(host);

    cleanup = () => {
      app.unmount();
      host.remove();
    };

    ctx.value = canvasRef.value!.getContext('2d');

    return {
      ...state,
      canvasRef,
      ctx,
      width,
      height,
      isMobile,
    };
  };

  // 各テスト終了後にコンポーネントとモックを破棄
  afterEach(() => {
    cleanup?.();
    cleanup = undefined;

    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('文字描画開始時に描画スタイルが設定される', () => {
    vi.useFakeTimers({
      toFake: [
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'setTimeout',
        'clearTimeout',
      ],
    });

    const { drawNext, ctx } = mountSvgDraw();
    const context = ctx.value!;

    drawNext();

    // 文字の色・線幅・線端の形状を確認する
    expect(context.strokeStyle).toBe('rgba(209, 179, 138, 0.9)');
    expect(context.lineWidth).toBe(6);
    expect(context.lineCap).toBe('round');
  });

  it('すべての文字を描画すると完了コールバックが実行される', () => {
    vi.useFakeTimers({
      toFake: [
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'setTimeout',
        'clearTimeout',
      ],
    });

    const { drawNext, ctx, lastDrawPos } = mountSvgDraw();
    const context = ctx.value!;
    const onFinish = vi.fn();

    drawNext(onFinish);

    // 描画途中では完了していないことを確認する
    expect(onFinish).not.toHaveBeenCalled();

    // 予約されたアニメーションとタイマーを実行する
    vi.runAllTimers();

    // 描画完了時に一度だけ呼び出されることを確認する
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith(lastDrawPos.value);

    // 実際にCanvasへ文字が描画されていることを確認する
    const imageData = context.getImageData(0, 0, 800, 600);

    const hasDrawnPixels = imageData.data.some(
      (value, index) => index % 4 === 3 && value > 0
    );

    expect(hasDrawnPixels).toBe(true);
  });
  it('スマホでも文字描画が正常に完了する', () => {
    vi.useFakeTimers({
      toFake: [
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'setTimeout',
        'clearTimeout',
      ],
    });

    const { drawNext, isMobile, ctx } = mountSvgDraw();
    const onFinish = vi.fn();

    isMobile.value = true;

    drawNext(onFinish);
    vi.runAllTimers();

    expect(onFinish).toHaveBeenCalledTimes(1);

    const { data } = ctx.value!.getImageData(0, 0, 800, 600);

    expect(data.some((value, index) => index % 4 === 3 && value > 0)).toBe(
      true
    );
  });

  it('描画途中でリサイズしても文字描画が完了する', () => {
    vi.useFakeTimers({
      toFake: [
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'setTimeout',
        'clearTimeout',
      ],
    });

    const { drawNext, width, height, canvasRef, ctx } = mountSvgDraw();
    const onFinish = vi.fn();
    const scaleSpy = vi.spyOn(ctx.value!, 'scale');

    drawNext(onFinish);

    // 描画途中で画面サイズを変更する
    width.value = 1000;
    height.value = 700;

    canvasRef.value!.width = 1000;
    canvasRef.value!.height = 700;

    vi.runAllTimers();

    expect(scaleSpy).toHaveBeenCalledWith(1000 / 800, 700 / 600);
    expect(onFinish).toHaveBeenCalledTimes(1);

    // 拡縮設定が後続処理に残っていないことを確認する
    expect(ctx.value!.getTransform().isIdentity).toBe(true);
  });

  it('コンポーネント破棄後は文字描画が継続しない', () => {
    vi.useFakeTimers({
      toFake: [
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'setTimeout',
        'clearTimeout',
      ],
    });

    const { drawNext, ctx } = mountSvgDraw();
    const onFinish = vi.fn();
    const strokeSpy = vi.spyOn(ctx.value!, 'stroke');

    drawNext(onFinish);

    const strokeCount = strokeSpy.mock.calls.length;

    cleanup?.();
    cleanup = undefined;

    vi.runAllTimers();

    expect(strokeSpy).toHaveBeenCalledTimes(strokeCount);
    expect(onFinish).not.toHaveBeenCalled();
  });
});
