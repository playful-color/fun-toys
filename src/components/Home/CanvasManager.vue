<template>
  <div class="canvas-viewport">
    <div
      v-if="cursorVisible && !props.isBucket"
      :style="cursorStyle"
      class="mobile-cursor"
    ></div>
    <div class="canvas-container" ref="canvasWrapper">
      <canvas
        ref="lineCanvas"
        class="layer line"
        style="pointer-events: none"
      ></canvas>
      <canvas
        ref="paintCanvas"
        class="layer paint"
        @mousedown="startDrawing"
        @mousemove="draw"
        @mouseup="stopDrawing"
        @mouseleave="stopDrawing"
        :style="{ cursor: props.isBucket ? 'crosshair' : brushCursor }"
      >
      </canvas>
      <canvas
        ref="sparkCanvas"
        class="layer spark"
        style="pointer-events: none"
      ></canvas>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 【ぬり絵Canvas管理コンポーネント】
 * Canvasのレイヤー構成と各Composableを統合し、
 * 描画環境の初期化・入力操作・画像出力を管理する。
 *
 * NOTE:
 * - 線画・描画・演出用のCanvasを個別のレイヤーとして管理する。
 * - 描画処理やジェスチャー制御は各Composableに委譲する。
 * - リサイズ時は基準サイズと描画内容を維持し、表示サイズを調整する。
 * - 線画の切り替え時は描画履歴と領域キャッシュを同期する。
 * - 画像出力時は描画と線画を合成し、PNG形式で保存する。
 * - ライフサイクルに応じてイベントリスナーや監視処理を管理する。
 * - 線画切り替え候補を保持し、確認操作が行われるまで確定しない。
 * - キャンセル時は候補のみ破棄し、描画内容と保存状態を維持する。
 * - 確認ダイアログ表示中は描画・履歴・画像出力操作を抑止する。
 * - 複数指による操作中は線画切り替えの確認を開始しない。
 * - 端末切り替え・破棄時は未完了の候補読み込みを無効化する。
 *
 * TODO:
 * - Canvasの画像出力処理を共通ユーティリティへ切り出す。
 */

import {
  ref,
  shallowRef,
  computed,
  onMounted,
  onUnmounted,
  nextTick,
  type Ref,
} from 'vue';
import type {
  Color,
  Character,
  BrushType,
  PaintingScene,
} from '@/types/painter';
import { useBrushCursor } from '@/composables/home/useBrushCursor';
import { usePainter } from '@/composables/home/usePainter';
import { useCanvas } from '@/composables/home/useCanvas';
import { useCharacterRenderer } from '@/composables/home/useCharacterRenderer';
import { useCharacterImage } from '@/composables/home/useCharacterImage';
import { useTouchGestures } from '@/composables/home/useTouchGestures';
import { useSparkEffect } from '@/effects/useSparkEffect';

/** 親コンポーネントや共通Storeから受け取るペインターの各種属性パラメータ */
interface Props {
  characters: Character[];
  isEraser: boolean;
  isBucket: boolean;
  brushSize: number;
  eraserSize: number;
  selectedColor: Color;
  brushType: BrushType;
}
const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'update:isPainting', value: boolean): void;
  (e: 'closePalette'): void;
  (e: 'updateUndoRedo', value: { undo: () => void; redo: () => void }): void;
  (e: 'updateSaveImage', value: () => void): void;
  (e: 'update:showColorPicker', val: boolean): void;
}>();

const sparkEffect = useSparkEffect();

const lineCanvas = ref<HTMLCanvasElement | null>(null);
const paintCanvas = ref<HTMLCanvasElement | null>(null);
const canvasWrapper = ref<HTMLDivElement | null>(null);
const sparkCanvas = ref<HTMLCanvasElement | null>(null);

const scale = ref(1);
const initialScale = ref(1);
const panX = ref(0);
const panY = ref(0);
const isMobile = ref(window.innerWidth <= 768);
const isPinching = ref(false);
const canvasReady = ref(false);

const {
  loadRandomCharacterOnce,
  changeRandomCharacter,
  selectNextCharacterSrc,
  loadCharacterImage,
  changeCharacter,
} = useCharacterImage(isMobile);

// --- 線画切り替え確認用の状態管理 --------------------

const isPreparingCharacterSwitch = ref(false);

// 非同期の候補読み込みを識別するためのID
let characterSwitchRequestId = 0;

// 画面全体のタッチ操作数
let activeTouchCount = 0;

const pendingCharacterSwitch = shallowRef<{
  candidate: Awaited<ReturnType<typeof loadCharacterImage>>;
  currentThumbnail: string;
  originalImage: HTMLImageElement;
} | null>(null);

// WHY:
// - 候補画像はCanvasManager内で保持する。
// - 親コンポーネントには表示に必要な情報だけを公開する。
const switchPreview = computed(() => {
  const pending = pendingCharacterSwitch.value;

  if (!pending) return null;

  return {
    currentThumbnail: pending.currentThumbnail,
    nextThumbnail: pending.candidate.src,
  };
});

// --- 描画・操作系子モジュール（Composable）の展開 -----
const { initCtx, centerAllCharacters, drawAllCharacters } =
  useCharacterRenderer({
    characters: props.characters,
    lineCanvas,
    scale,
    panX,
    panY,
  });

const {
  measureWrapper,
  setDocumentSize,
  fitToWrapper,
  displayLayout,
  clampPan,
} = useCanvas(props, canvasWrapper, lineCanvas, paintCanvas, scale, panX, panY);

const {
  brushCursor,
  cursorPos,
  cursorVisible,
  updateBrushCursor,
  updateCursorPosition,
  hideCursor,
  cursorStyle,
} = useBrushCursor({
  isEraser: computed(() => props.isEraser),
  brushSize: computed(() => props.brushSize),
  eraserSize: computed(() => props.eraserSize),
  selectedColor: computed(() => props.selectedColor),
  isMobile,
  isPinching,
  displayLayout,
  canvasRect: computed(() => {
    const rect = paintCanvas.value?.getBoundingClientRect();
    return rect ?? { left: 0, top: 0, width: 0, height: 0 };
  }),
  panX,
  panY,
  scale,
});

//usePainter から動的に結合する命令的 API 群
let startDrawing: ((e: MouseEvent | TouchEvent) => void) | undefined;
let draw: ((e: MouseEvent | TouchEvent) => void) | undefined;
let stopDrawing: (() => void) | undefined;
let isPainting: Ref<boolean> | undefined;
let undo: (() => void) | undefined;
let redo: (() => void) | undefined;
let resetPaint: (() => void) | undefined;
let refreshScene: (() => void) | undefined;
let createThumbnail: (() => string | null) | undefined;

let lineCtx: CanvasRenderingContext2D | null = null;
let resizeObserver: ResizeObserver | null = null;
let prepareDocument:
  | ((key: string, width: number, height: number) => PaintingScene)
  | undefined;
let disposed = false;
let sceneNeedsInit = false;

// --- 確認ダイアログ表示中の入力制御 ------------------

const canAcceptCanvasInput = (): boolean => {
  return (
    !disposed && canvasReady.value && pendingCharacterSwitch.value === null
  );
};

// WHY:
// - 描画中だけでなく、描画待ち・ピンチ・バケツの
//   タップ待ち状態でもダイアログが開かないようにする。
const trackActiveTouches = (e: TouchEvent): void => {
  activeTouchCount = e.touches.length;
};

// WHY:
// - 読み込み済みの候補だけでなく、読み込み途中の
//   非同期処理も無効化する。
const invalidateCharacterSwitch = (): void => {
  characterSwitchRequestId++;
  isPreparingCharacterSwitch.value = false;
  pendingCharacterSwitch.value = null;
};

// --- リサイズ・デバイス最適化ロジック ----------------
// 表示サイズの変更だけでは線画・描画履歴・領域キャッシュを再生成しない。
const handleResize = (): void => {
  fitToWrapper(sparkCanvas.value);
  updateBrushCursor();
};

// 初回ロード・線画切替時だけ基準サイズと中央位置を確定する。
function initializeScene(): void {
  if (disposed || !prepareDocument) return;
  const size = measureWrapper();
  const ch = props.characters[0];
  if (!size || !ch?.img.complete || !ch.img.naturalWidth) {
    sceneNeedsInit = true;
    return;
  }
  sceneNeedsInit = false;
  const key = `${isMobile.value ? 'sp' : 'pc'}:${ch.img.src}`;
  const scene = prepareDocument(key, size.width, size.height);
  setDocumentSize(scene);
  if (sparkCanvas.value) {
    sparkCanvas.value.width = scene.width;
    sparkCanvas.value.height = scene.height;
  }
  clampPan();
  centerAllCharacters();
  drawAllCharacters();
  refreshScene?.();
  handleResize();
  canvasReady.value = true;
}

const switchDevice = (): void => {
  if (!paintCanvas.value) return;

  canvasReady.value = false;

  // PC/SP切替で線画が変わるため、旧線画の画像を復元しない。
  changeRandomCharacter({
    resetPaint,
    characters: props.characters,
    onAfterChange: async () => {
      await nextTick();
      initializeScene();
    },
  });
};

// --- リサイズ・端末切り替え -------------------------
const handleResizeDevice = (): void => {
  const wasMobile = isMobile.value;
  isMobile.value = window.innerWidth <= 768;

  if (wasMobile !== isMobile.value) {
    // 端末区分が変わった場合、読み込み途中の候補も含めて破棄する。
    invalidateCharacterSwitch();

    if (canvasReady.value) {
      switchDevice();
      return;
    }
  }

  // シーンの初期化状態に応じてリサイズ処理を行う。
  if (sceneNeedsInit) initializeScene();
  else if (canvasReady.value) handleResize();
};

// --- 現在のぬり絵のサムネイル取得 --------------------
const getCurrentThumbnail = (): string | null => {
  if (!canvasReady.value || isPainting?.value) return null;

  return createThumbnail?.() ?? null;
};

// --- 線画切り替え確認 -------------------------------

// 次の線画を選択し、確認用のサムネイルを準備する。
const prepareCharacterSwitch = async (): Promise<void> => {
  if (
    !canAcceptCanvasInput() ||
    isPainting?.value ||
    activeTouchCount > 0 ||
    isPreparingCharacterSwitch.value
  ) {
    return;
  }

  const originalImage = props.characters[0]?.img;

  if (!originalImage) return;

  const requestId = ++characterSwitchRequestId;

  isPreparingCharacterSwitch.value = true;

  try {
    const src = selectNextCharacterSrc();
    const candidate = await loadCharacterImage(src);

    // WHY:
    // - 端末切り替えやページ移動などで無効化された
    //   古い読み込み結果を使用しない。
    if (
      requestId !== characterSwitchRequestId ||
      !canAcceptCanvasInput() ||
      isPainting?.value ||
      activeTouchCount > 0 ||
      candidate.isMobile !== isMobile.value ||
      props.characters[0]?.img !== originalImage
    ) {
      return;
    }

    const currentThumbnail = getCurrentThumbnail();

    if (!currentThumbnail) return;

    hideCursor();

    pendingCharacterSwitch.value = {
      candidate,
      currentThumbnail,
      originalImage,
    };
  } catch (error) {
    // 画像読み込み失敗時は現在のぬり絵を維持する。
    if (!disposed && requestId === characterSwitchRequestId) {
      console.warn('ぬり絵の切り替え準備に失敗しました。', error);
    }
  } finally {
    // 古い処理が新しい読み込み状態を解除しないようにする。
    if (requestId === characterSwitchRequestId) {
      isPreparingCharacterSwitch.value = false;
    }
  }
};

// 候補を破棄し、現在の描画内容を維持する。
const cancelCharacterSwitch = (): void => {
  if (activeTouchCount > 0) return;

  invalidateCharacterSwitch();
};

// ダイアログで選択された線画への切り替えを確定する。
const confirmCharacterSwitch = (): void => {
  const pending = pendingCharacterSwitch.value;

  if (!pending || activeTouchCount > 0) return;

  invalidateCharacterSwitch();

  if (
    disposed ||
    !canvasReady.value ||
    isPainting?.value ||
    pending.candidate.isMobile !== isMobile.value ||
    props.characters[0]?.img !== pending.originalImage
  ) {
    return;
  }

  canvasReady.value = false;

  const changed = changeCharacter(pending.candidate, {
    resetPaint,
    characters: props.characters,
    onAfterChange: async () => {
      // 新しいぬり絵は等倍・中央配置から開始する。
      scale.value = 1;
      panX.value = 0;
      panY.value = 0;

      await nextTick();
      initializeScene();
    },
  });

  if (!changed) {
    canvasReady.value = true;
  }
};

defineExpose({
  switchPreview,
  prepareCharacterSwitch,
  cancelCharacterSwitch,
  confirmCharacterSwitch,
  getCurrentThumbnail,
});

// --- 画像出力（ダウンロード） -----------------------
const saveImage = (): void => {
  if (!canAcceptCanvasInput() || !paintCanvas.value || !lineCanvas.value) {
    return;
  }

  const width = lineCanvas.value.width;
  const height = lineCanvas.value.height;

  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;

  const ctx = out.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.drawImage(paintCanvas.value, 0, 0, width, height);
  ctx.drawImage(lineCanvas.value, 0, 0, width, height);

  const link = document.createElement('a');
  link.download = 'painting.png';
  link.href = out.toDataURL('image/png');
  link.click();
};

// --- アプリケーション初期化・ライフサイクル -----------
onMounted(() => {
  if (!lineCanvas.value) return;

  lineCtx = lineCanvas.value.getContext('2d');
  initialScale.value = scale.value;

  initCtx();
  window.addEventListener('resize', handleResizeDevice);
  window.addEventListener('orientationchange', handleResizeDevice);
  if (typeof ResizeObserver !== 'undefined' && canvasWrapper.value) {
    resizeObserver = new ResizeObserver(handleResizeDevice);
    resizeObserver.observe(canvasWrapper.value);
  }

  window.addEventListener('touchstart', trackActiveTouches, {
    capture: true,
    passive: true,
  });

  window.addEventListener('touchend', trackActiveTouches, {
    capture: true,
    passive: true,
  });

  window.addEventListener('touchcancel', trackActiveTouches, {
    capture: true,
    passive: true,
  });

  // --- スパークエフェクト専用駆動ループ ---
  const canvas = sparkCanvas.value;
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let animationId: number | null = null;

  const loop = (): void => {
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    sparkEffect.updateAndRender(ctx);

    // WHY: エフェクトが画面に残っている間だけループ、すべてのパーティクルが消滅したら自動でループを止めてCPU/GPU負荷をゼロにする最適化
    if (sparkEffect.hasSparks()) {
      animationId = requestAnimationFrame(loop);
    } else {
      animationId = null;
    }
  };

  loop();

  // --- クリーンアップ --------------------------------
  onUnmounted((): void => {
    if (animationId !== null) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }

    sparkEffect.reset();
  });

  const painter = usePainter({
    paintCanvas,
    characters: props.characters,
    isEraser: computed(() => props.isEraser),
    brushType: computed(() => props.brushType),
    brushSize: computed(() => props.brushSize),
    eraserSize: computed(() => props.eraserSize),
    selectedColor: computed(() => props.selectedColor),
    scale,
    panX,
    panY,
    cursorPos,
    isMobile,
  });

  startDrawing = (e) => {
    if (!canAcceptCanvasInput()) return;

    if (props.isBucket) {
      if (e instanceof MouseEvent && e.button === 0) {
        emit('closePalette');
        painter.fillBucketAt(e);
      }
      return;
    }

    painter.startDrawing(e);
  };

  draw = (e) => {
    if (!canAcceptCanvasInput()) return;

    painter.draw(e);
  };

  stopDrawing = painter.stopDrawing;
  isPainting = painter.isPainting;

  undo = () => {
    if (!canAcceptCanvasInput()) return;

    painter.undo();
  };

  redo = () => {
    if (!canAcceptCanvasInput()) return;

    painter.redo();
  };

  resetPaint = painter.resetPaint;
  refreshScene = painter.refreshScene;
  prepareDocument = painter.prepareDocument;
  createThumbnail = painter.createThumbnail;

  const { handleTouchStart, handleTouchMove, handleTouchEnd } =
    useTouchGestures({
      paintCanvas,
      startDrawing,
      draw,
      stopDrawing,
      isPainting,
      updateCursorPosition: (e, options) => {
        if (props.isBucket) {
          hideCursor();
          return;
        }
        updateCursorPosition(e, options);
      },
      hideCursor,
      panX,
      panY,
      scale,
      clampPan,
      isBucket: computed(() => props.isBucket),
      onBucketTap: (touch) => {
        if (!canAcceptCanvasInput()) return;

        emit('closePalette');
        painter.fillBucketAt(touch);
      },
    });

  // WHY:
  // - 操作禁止中に始まったタッチは、ダイアログが閉じた後も
  //   指を離すまで描画操作として扱わない。
  let ignoreCanvasTouch = false;

  const onCanvasTouchStart = (e: TouchEvent): void => {
    if (!canAcceptCanvasInput() || ignoreCanvasTouch) {
      ignoreCanvasTouch = true;
      e.preventDefault();
      return;
    }

    handleTouchStart(e);
  };

  const onCanvasTouchMove = (e: TouchEvent): void => {
    if (!canAcceptCanvasInput() || ignoreCanvasTouch) {
      e.preventDefault();
      return;
    }

    handleTouchMove(e);
  };

  const onCanvasTouchEnd = (e: TouchEvent): void => {
    if (ignoreCanvasTouch) {
      e.preventDefault();

      if (e.targetTouches.length === 0) {
        ignoreCanvasTouch = false;
      }

      return;
    }

    handleTouchEnd(e);
  };

  paintCanvas.value?.addEventListener('touchstart', onCanvasTouchStart, {
    passive: false,
  });

  paintCanvas.value?.addEventListener('touchmove', onCanvasTouchMove, {
    passive: false,
  });

  paintCanvas.value?.addEventListener('touchend', onCanvasTouchEnd, {
    passive: false,
  });

  paintCanvas.value?.addEventListener('touchcancel', onCanvasTouchEnd, {
    passive: false,
  });

  emit('updateUndoRedo', { undo, redo });
  emit('updateSaveImage', saveImage);

  const img = new Image();
  let imageIsMobile = isMobile.value;
  img.onload = async () => {
    await painter.ready;
    if (disposed) return;
    // 初期復元中にPC/SPの境界をまたいだ場合は、今の端末用画像でやり直す。
    if (imageIsMobile !== isMobile.value) {
      imageIsMobile = isMobile.value;
      painter.resetPaint();
      img.src = loadRandomCharacterOnce();
      return;
    }
    props.characters.splice(0, props.characters.length, {
      img,
      x: 0,
      y: 0,
      width: isMobile.value ? 400 : 1000,
      height:
        (isMobile.value ? 400 : 1000) * (img.naturalHeight / img.naturalWidth),
    });

    initializeScene();
  };
  img.src = loadRandomCharacterOnce();
});

// --- クリーンアップ --------------------------------
onUnmounted(() => {
  disposed = true;

  // 読み込み途中の切り替え候補も無効化する。
  invalidateCharacterSwitch();

  resizeObserver?.disconnect();

  window.removeEventListener('resize', handleResizeDevice);
  window.removeEventListener('orientationchange', handleResizeDevice);
  window.removeEventListener('touchstart', trackActiveTouches, true);
  window.removeEventListener('touchend', trackActiveTouches, true);
  window.removeEventListener('touchcancel', trackActiveTouches, true);
});
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as vars;
@use '@/assets/styles/mixins' as *;

.canvas-viewport {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  @include sp {
    width: calc(100% - 11vw);
    position: absolute;
    right: 0;
  }
  .canvas-container {
    touch-action: none;
    -ms-touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    position: relative;
    overflow: hidden;
    width: 100%;
    height: 100%;
  }
  .layer {
    position: absolute;
    top: 0;
    left: 0;
    &.line {
      z-index: 2;
    }
    &.paint {
      z-index: 1;
      background: #ffffff;
    }
    &.spark {
      z-index: 3;
      pointer-events: none;
    }
  }
}

.mobile-cursor {
  z-index: 1000;
}
</style>
