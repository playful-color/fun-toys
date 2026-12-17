import { describe, it, expect, vi, afterEach } from 'vitest';
import { createApp, defineComponent, h } from 'vue';
import { useCanvasSetup } from '@/composables/loading/useCanvasSetup';

describe('ローディングのCanvas初期化', () => {
  // テスト用コンポーネントの破棄処理を保持
  let cleanup: (() => void) | undefined;

  // Canvas初期化用のコンポーネントをマウント
  const mountCanvas = () => {
    vi.stubGlobal('innerWidth', 800);
    vi.stubGlobal('innerHeight', 600);

    const host = document.createElement('div');
    document.body.appendChild(host);

    let state!: ReturnType<typeof useCanvasSetup>;

    const app = createApp(
      defineComponent({
        setup() {
          state = useCanvasSetup();

          return () =>
            h('canvas', {
              ref: state.canvasRef,
            });
        },
      })
    );

    app.mount(host);

    cleanup = () => {
      app.unmount();
      host.remove();
    };

    return state;
  };

  // 各テスト終了後にコンポーネントとモックを破棄
  afterEach(() => {
    cleanup?.();
    cleanup = undefined;

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('Canvasと描画コンテキストが初期化される', () => {
    const { canvasRef, ctx } = mountCanvas();

    expect(canvasRef.value).toBeInstanceOf(HTMLCanvasElement);
    expect(ctx.value).toBeInstanceOf(CanvasRenderingContext2D);
  });

  it('Canvasが画面サイズに合わせて初期化される', () => {
    const { canvasRef, width, height } = mountCanvas();

    expect(canvasRef.value?.width).toBe(800);
    expect(canvasRef.value?.height).toBe(600);

    expect(width.value).toBe(800);
    expect(height.value).toBe(600);
  });

  it('リサイズ時にCanvasと画面サイズが更新される', () => {
    const { canvasRef, width, height } = mountCanvas();

    vi.stubGlobal('innerWidth', 1000);
    vi.stubGlobal('innerHeight', 700);

    window.dispatchEvent(new Event('resize'));

    expect(canvasRef.value?.width).toBe(1000);
    expect(canvasRef.value?.height).toBe(700);

    expect(width.value).toBe(1000);
    expect(height.value).toBe(700);
  });
  it('リサイズ後も描画内容と消去済みの範囲が保持される', () => {
    const { ctx } = mountCanvas();
    const context = ctx.value!;

    // Canvas全体を赤色で塗りつぶす
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 800, 600);

    // 右半分を消去する
    context.globalCompositeOperation = 'destination-out';
    context.fillRect(400, 0, 400, 600);

    // 画面サイズを変更する
    vi.stubGlobal('innerWidth', 1000);
    vi.stubGlobal('innerHeight', 700);

    window.dispatchEvent(new Event('resize'));

    // 描画内容が残っていることを確認する
    const painted = context.getImageData(250, 350, 1, 1).data;

    expect(Array.from(painted)).toEqual([255, 0, 0, 255]);

    // 消去済みの範囲が復活していないことを確認する
    const erased = context.getImageData(750, 350, 1, 1).data;

    expect(erased[3]).toBe(0);
  });
  it('リサイズ後も描画設定が保持される', () => {
    const { ctx } = mountCanvas();
    const context = ctx.value!;

    // 描画設定を変更する
    context.globalCompositeOperation = 'destination-out';
    context.globalAlpha = 0.3;
    context.strokeStyle = '#123456';
    context.fillStyle = '#abcdef';
    context.lineWidth = 6;
    context.lineCap = 'round';

    // 画面サイズを変更する
    vi.stubGlobal('innerWidth', 1000);
    vi.stubGlobal('innerHeight', 700);

    window.dispatchEvent(new Event('resize'));

    // リサイズ後も描画設定が保持されていることを確認する
    expect(context.globalCompositeOperation).toBe('destination-out');
    expect(context.globalAlpha).toBeCloseTo(0.3);
    expect(context.strokeStyle).toBe('#123456');
    expect(context.fillStyle).toBe('#abcdef');
    expect(context.lineWidth).toBe(6);
    expect(context.lineCap).toBe('round');
  });
  it('コンポーネント破棄時にresizeイベントが解除される', () => {
    // イベントの登録・解除処理を監視する
    const addEventSpy = vi.spyOn(window, 'addEventListener');
    const removeEventSpy = vi.spyOn(window, 'removeEventListener');

    mountCanvas();

    // 登録されたresizeイベントのハンドラーを取得する
    const resizeHandler = addEventSpy.mock.calls.find(
      ([type]) => type === 'resize'
    )?.[1];

    // resizeイベントが登録されていることを確認する
    expect(resizeHandler).toBeTypeOf('function');

    // コンポーネントを破棄する
    cleanup?.();
    cleanup = undefined;

    // 登録時と同じハンドラーが解除されていることを確認する
    expect(removeEventSpy).toHaveBeenCalledWith('resize', resizeHandler);
  });
});
