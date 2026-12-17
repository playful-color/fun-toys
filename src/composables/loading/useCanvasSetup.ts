import { ref, onMounted, onBeforeUnmount, type Ref } from 'vue';

export function useCanvasSetup() {
  const canvasRef: Ref<HTMLCanvasElement | null> = ref(null);
  const ctx: Ref<CanvasRenderingContext2D | null> = ref(null);
  const width: Ref<number> = ref(window.innerWidth);
  const height: Ref<number> = ref(window.innerHeight);
  const isMobile: Ref<boolean> = ref(false);

  // ==================================================
  // Canvasの初期化
  // ==================================================

  function initCanvas(): void {
    if (!canvasRef.value) return;

    const context = canvasRef.value.getContext('2d', {
      willReadFrequently: true,
    });

    if (!context) return;

    ctx.value = context;
    width.value = canvasRef.value.width = window.innerWidth;
    height.value = canvasRef.value.height = window.innerHeight;
    isMobile.value = window.matchMedia('(pointer: coarse)').matches;
  }

  // ==================================================
  // ウィンドウサイズ変更時の処理
  // ==================================================

  function handleResize(): void {
    const canvas = canvasRef.value;
    const context = ctx.value;
    if (!canvas || !context) return;

    const nextWidth = window.innerWidth;
    const nextHeight = window.innerHeight;

    if (nextWidth <= 0 || nextHeight <= 0) return;

    // サイズが変わっていなければ何もしない
    if (canvas.width === nextWidth && canvas.height === nextHeight) return;

    // WHY:
    // Canvasのサイズを変更すると描画内容が消えるため、
    // 途中まで描いた文字や消去済みの範囲を退避する。
    const snapshot = document.createElement('canvas');
    snapshot.width = canvas.width;
    snapshot.height = canvas.height;

    const snapshotContext = snapshot.getContext('2d');
    if (!snapshotContext) return;

    snapshotContext.drawImage(canvas, 0, 0);

    // NOTE:
    // サイズ変更時は描画設定も初期化される。
    // 文字の線幅・消去モードなど、演出に必要な設定を保持する。
    const {
      globalCompositeOperation,
      globalAlpha,
      strokeStyle,
      fillStyle,
      lineWidth,
      lineCap,
    } = context;

    // Canvasのサイズを変更する
    canvas.width = nextWidth;
    canvas.height = nextHeight;

    // 初期化直後の通常描画モードで、退避した内容を復元する
    context.drawImage(snapshot, 0, 0, nextWidth, nextHeight);

    // 描画設定を復元する
    context.globalCompositeOperation = globalCompositeOperation;
    context.globalAlpha = globalAlpha;
    context.strokeStyle = strokeStyle;
    context.fillStyle = fillStyle;
    context.lineWidth = lineWidth;
    context.lineCap = lineCap;

    // リアクティブな画面サイズを更新する
    width.value = nextWidth;
    height.value = nextHeight;
  }

  // ==================================================
  // ライフサイクル処理
  // ==================================================

  onMounted((): void => {
    initCanvas();
    window.addEventListener('resize', handleResize);
  });

  onBeforeUnmount((): void => {
    window.removeEventListener('resize', handleResize);
  });

  // ==================================================
  // 戻り値
  // ==================================================

  return {
    canvasRef,
    ctx,
    width,
    height,
    isMobile,
    initCanvas,
  };
}
