<template>
  <div>
    <canvas
      ref="canvasRef"
      class="loading-canvas"
      :class="{ finished: isFinished }"
    ></canvas>
    <div
      v-if="isMessageVisible"
      class="message-to-erase"
      :style="{ top: `${messagePos.top}px`, left: `${messagePos.left}px` }"
    >
      けして<br />みてね！
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { useCanvasSetup } from '@/composables/loading/useCanvasSetup';
import { useSvgDraw } from '@/composables/loading/useSvgDraw';
import { useEraser } from '@/composables/loading/useEraser';

import crayonBg from '@/assets/images/painter/crayon-bg.jpg';
// ==================================================
// メッセージ表示設定
// ==================================================
const MESSAGE_DISPLAY_MS = 3000;
const MESSAGE_OFFSET_Y = 200;

// ==================================================
// Canvasセットアップ
// ==================================================
const { canvasRef, ctx, width, height, isMobile } = useCanvasSetup();

const { drawNext } = useSvgDraw({
  canvasRef,
  ctx,
  width,
  height,
  isMobile,
});

// ==================================================
// 状態管理
// ==================================================
const isFinished = ref<boolean>(false);

// コンポーネントの破棄状態を管理する
let isUnmounted = false;

const emit = defineEmits<{
  (e: 'finished'): void;
}>();

const isMessageVisible = ref<boolean>(false);

// メッセージを非表示にするタイマーID
let messageTimerId: number | null = null;

const messagePos = ref<{ top: number; left: number }>({
  top: 0,
  left: 0,
});

// ==================================================
// メッセージ表示関数
// ==================================================
// 文字の最後の描画位置と、その時点の画面サイズを保持する
let messageAnchor: {
  x: number;
  y: number;
  width: number;
  height: number;
} | null = null;

function updateMessagePosition(): void {
  if (!canvasRef.value || !messageAnchor) return;

  const rect = canvasRef.value.getBoundingClientRect();

  // WHY:
  // リサイズ後の文字の位置に合わせて、
  // メッセージの表示座標も補正する。
  const x = messageAnchor.x * (width.value / messageAnchor.width);
  const y = messageAnchor.y * (height.value / messageAnchor.height);

  // 最後の文字描画位置から上方向にずらして表示する
  messagePos.value.top = rect.top + y - MESSAGE_OFFSET_Y;
  messagePos.value.left = rect.left + x;
}

function showMessageToErase(x: number, y: number): void {
  if (!canvasRef.value) return;

  messageAnchor = {
    x,
    y,
    width: width.value,
    height: height.value,
  };

  updateMessagePosition();

  isMessageVisible.value = true;

  messageTimerId = window.setTimeout(() => {
    // タイマーの処理は実行済みのため、IDをリセットする
    messageTimerId = null;

    isMessageVisible.value = false;
  }, MESSAGE_DISPLAY_MS);
}

// メッセージ表示中に画面サイズが変わったら位置を補正する
watch([width, height], () => {
  if (isMessageVisible.value) updateMessagePosition();
});

// ==================================================
// Canvas完了処理
// ==================================================
function finishCanvas(): void {
  isFinished.value = true;
  emit('finished');
}

// ==================================================
// 背景描画関数
// ==================================================
function drawImageBackground(
  context: CanvasRenderingContext2D,
  src: string
): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();

    img.onload = () => {
      // WHY:
      // コンポーネント破棄後に背景を描画しないようにする。
      if (isUnmounted) {
        resolve(false);
        return;
      }

      // 画像の読み込み中にリサイズされた場合も、
      // 現在のCanvasサイズに合わせて描画する。
      context.drawImage(img, 0, 0, context.canvas.width, context.canvas.height);

      resolve(true);
    };

    // WHY:
    // 画像の読み込みに失敗した場合も処理を終了できるようにする。
    img.onerror = () => {
      resolve(false);
    };

    // イベントを登録してから画像の読み込みを開始する
    img.src = src;
  });
}

// ==================================================
// useEraserのセットアップ
// ==================================================
const { startErase } = useEraser({
  canvasRef,
  ctx,
  width,
  height,
  isMobile,
  onFinish: finishCanvas,
});

// ==================================================
// ライフサイクル処理
// ==================================================
onMounted(async () => {
  if (!ctx.value) return;

  // 背景描画
  const hasBackground = await drawImageBackground(ctx.value, crayonBg);

  // コンポーネント破棄後は後続の演出を開始しない
  if (isUnmounted) return;

  // WHY:
  // 背景画像の読み込みに失敗した場合は、
  // ローディングを終了してアプリを操作できるようにする。
  if (!hasBackground) {
    finishCanvas();
    return;
  }

  // SVG描画開始
  drawNext((lastPos) => {
    showMessageToErase(lastPos.x, lastPos.y);

    startErase();
  });
});

onBeforeUnmount(() => {
  // 非同期処理が破棄後に継続しないようにする
  isUnmounted = true;

  // WHY:
  // コンポーネント破棄後にメッセージの
  // 非表示処理が実行されることを防ぐ。
  if (messageTimerId !== null) {
    clearTimeout(messageTimerId);
    messageTimerId = null;
  }
});
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as vars;
@use '@/assets/styles/mixins' as *;
.loading-canvas {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 9998;
  transition: opacity 0.5s;
  touch-action: none;
  &.finished {
    opacity: 0;
    pointer-events: none;
    z-index: -1;
  }
}

.message-to-erase {
  position: fixed;
  background-color: rgba(0, 0, 0, 0.8);
  color: #fff;
  padding: 5px 10px 10px;
  font-size: 16px;
  line-height: 1.4;
  border-radius: 20px;
  text-align: center;
  z-index: 99999;
  white-space: pre-line;
  animation: fadeOut 2s ease-in-out forwards;
  transform: rotate(45deg);
  transform-origin: left top;
  &::after {
    content: '';
    position: absolute;
    bottom: -10px;
    left: 50%;
    transform: translateX(-50%);
    border-width: 10px 10px 0 10px;
    border-style: solid;
    border-color: rgba(0, 0, 0, 0.8) transparent transparent transparent;
  }
  @include sp {
    width: 25vw;
    font-size: vw(16);
  }
}

@keyframes fadeOut {
  0% {
    opacity: 1;
    transform: rotate(45deg);
  }
  100% {
    opacity: 0;
    transform: rotate(45deg) translateY(-10px);
  }
}
</style>
