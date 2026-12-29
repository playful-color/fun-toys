<template>
  <div ref="toolbar" class="toolbar">
    <div class="toolbar-inner show">
      <div
        ref="pickerWrapper"
        class="color_wraper"
        v-show="showColorPicker"
        :style="pickerStyle"
      >
        <ColorPicker />

        <div v-if="!isBucket" class="brush_tools">
          <button
            @click="emit('update:brushType', 'normal')"
            :class="{
              selected: brushType === 'normal',
              'not-selected': brushType !== 'normal',
            }"
          >
            <font-awesome-icon
              icon="paintbrush"
              :style="{ color: brushIconColor }"
            />
            <span class="label">ふつう</span>
          </button>
          <button
            @click="emit('update:brushType', 'marker')"
            :class="{
              selected: brushType === 'marker',
              'not-selected': brushType !== 'marker',
            }"
          >
            <font-awesome-icon
              icon="wand-magic-sparkles"
              :style="{ color: brushIconColor }"
            />
            <span class="label">まほう</span>
          </button>
        </div>
        <!-- 選択した色で描画を開始する -->
        <button
          type="button"
          class="picker-confirm-btn"
          :style="{ backgroundColor: brushIconColor }"
          @click="emit('update:showColorPicker', false)"
        >
          <span class="picker-confirm-label">
            <font-awesome-icon icon="paintbrush" />
            このいろでぬる
          </span>
        </button>
      </div>

      <button
        ref="brushBtn"
        @click="onBrushClick"
        class="brush-btn icon-button"
        :class="{ 'tool-active': !isEraser && !isBucket }"
        :aria-pressed="!isEraser && !isBucket"
      >
        <font-awesome-icon
          :icon="brushIcon"
          :style="{ color: brushIconColor }"
        />
        <span class="label">ブラシ</span>
      </button>
      <button
        ref="bucketBtn"
        @click="onBucketClick"
        class="icon-button"
        :class="{ 'tool-active': isBucket }"
        :aria-pressed="isBucket"
        aria-label="バケツ"
      >
        <font-awesome-icon
          icon="fill-drip"
          :style="{ color: brushIconColor }"
        />
        <span class="label">バケツ</span>
      </button>
      <button
        @click="onEraserClick"
        :class="[
          'icon-button',
          { active: localIsEraser, 'tool-active': localIsEraser },
        ]"
        :aria-pressed="localIsEraser"
      >
        <font-awesome-icon icon="eraser" />
        <span class="label">消しゴム</span>
      </button>

      <input
        v-if="!isMobile && !localIsEraser && !isBucket"
        type="range"
        v-model.number="localBrushSize"
        min="5"
        max="100"
        aria-label="ブラシの太さ"
      />

      <div v-if="isMobile && !isEraser && !isBucket" class="size-control">
        <button @click="changeSize(5)" class="icon-button">
          <font-awesome-icon icon="plus" />
        </button>
        <div
          class="size-indicator"
          :style="{
            fontSize: Math.max(12, localBrushSize * 0.2) + 'px',
            backgroundColor: rgbaToString(selectedColor),
            color: '#fff',
            textAlign: 'center',
            borderRadius: '50%',
          }"
        >
          {{ localBrushSize }}
        </div>

        <button @click="changeSize(-5)" class="icon-button">
          <font-awesome-icon icon="minus" />
        </button>
      </div>

      <input
        v-if="!isMobile && localIsEraser"
        type="range"
        v-model.number="localEraserSize"
        min="5"
        max="100"
      />

      <div v-if="isMobile && isEraser" class="size-control">
        <button @click="changeSize(5)" class="icon-button">
          <font-awesome-icon icon="plus" />
        </button>
        <div
          class="size-indicator"
          :style="{
            borderRadius: '50%',
            textAlign: 'center',
            backgroundColor: 'lightgray',
            fontSize: Math.max(12, brushSize * 0.2) + 'px',
          }"
        >
          {{ eraserSize }}
        </div>
        <button @click="changeSize(-5)" class="icon-button">
          <font-awesome-icon icon="minus" />
        </button>
      </div>

      <button @click="props.undo" class="icon-button">
        <font-awesome-icon icon="undo" />
        <span class="label">ひとつもどる</span>
      </button>
      <button @click="props.redo" class="icon-button">
        <font-awesome-icon icon="redo" />
        <span class="label">つぎへ</span>
      </button>
      <button @click="props.saveImage()" class="icon-button">
        <font-awesome-icon icon="download" />
        <span class="label">ほぞん</span>
      </button>
      <button
        @click.prevent="emit('randomCharacter')"
        @touchstart.prevent="onRandomSwitchTouchStart"
        @touchmove.prevent="onRandomSwitchTouchMove"
        @touchend.prevent="onRandomSwitchTouchEnd"
        @touchcancel="cancelRandomSwitchTouch"
        :disabled="isPainting"
        class="icon-button random-switch-btn"
      >
        <font-awesome-icon icon="dice" />
        <span class="label">ランダムきりかえ</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 【ぬり絵ツールバーコンポーネント】
 * 描画ツールの選択・ブラシサイズの調整・カラーピッカーの
 * 表示制御および各種操作ボタンを管理する。
 *
 * NOTE:
 * - ブラシ・消しゴム・バケツ塗りの操作モードを切り替える。
 * - 描画ツールの設定値はpropsとemitを通じて親コンポーネントと同期する。
 * - PC・モバイルに応じてサイズ調整UIとカラーピッカーの表示位置を切り替える。
 * - 描画開始時や消しゴム選択時はカラーピッカーを閉じる。
 * - Undo/Redo・画像出力・線画切り替えは親コンポーネントを通じて実行する。
 */

import {
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  nextTick,
} from 'vue';
import type { BrushType } from '@/types/painter';
import ColorPicker from '/src/components/Painter/ColorPicker.vue';
import { useColorStore } from '@/stores/useColorStore';
import { rgbaToString } from '@/utils/colorUtils';
import { usePainterStore } from '@/stores/usePainterStore';
import { storeToRefs } from 'pinia';

const painterStore = usePainterStore();
const colorStore = useColorStore();
const { selectedColor } = storeToRefs(colorStore);

const props = defineProps<{
  isPainting: boolean;
  showColorPicker: boolean;
  isEraser: boolean;
  isBucket: boolean;
  brushSize: number;
  brushType: BrushType;
  eraserSize: number;
  undo: () => void;
  redo: () => void;
  saveImage: () => void;
}>();

const emit = defineEmits<{
  (e: 'update:brushSize', val: number): void;
  (e: 'update:brushType', val: BrushType): void;
  (e: 'update:eraserSize', val: number): void;
  (e: 'update:isEraser', val: boolean): void;
  (e: 'update:isBucket', val: boolean): void;
  (e: 'update:showColorPicker', val: boolean): void;
  (e: 'randomCharacter'): void;
}>();

// --- ブラシ表示状態 --------------------------------
const brushIcon = computed(() =>
  props.brushType === 'marker' ? 'wand-magic-sparkles' : 'paintbrush'
);

const brushIconColor = computed(() => {
  return rgbaToString(colorStore.selectedColor);
});

// --- カラーピッカー制御 -----------------------------
async function onBrushClick() {
  const wasBucket = props.isBucket;
  if (localIsEraser.value) localIsEraser.value = false;
  emit('update:isBucket', false);

  const next = wasBucket || !props.showColorPicker;
  emit('update:showColorPicker', next);

  // ツール切り替えによるDOM更新完了後に表示位置を取得する
  await nextTick();

  if (next && brushBtn.value) {
    updatePickerPosition(brushBtn.value);
  }
}

async function onBucketClick() {
  const next = !props.isBucket || !props.showColorPicker;
  localIsEraser.value = false;
  emit('update:isBucket', true);
  emit('update:showColorPicker', next);

  // ツール切り替えによるDOM更新完了後に表示位置を取得する
  await nextTick();

  if (next && bucketBtn.value) {
    updatePickerPosition(bucketBtn.value);
  }
}

function onEraserClick() {
  emit('update:isBucket', false);
  localIsEraser.value = true;
  emit('update:showColorPicker', false);
}

// --- ランダム切り替えのタップ制御 -------------------

let randomSwitchTouch: {
  identifier: number;
  x: number;
  y: number;
} | null = null;

const cancelRandomSwitchTouch = (): void => {
  randomSwitchTouch = null;
};

const onRandomSwitchTouchStart = (e: TouchEvent): void => {
  cancelRandomSwitchTouch();

  if (props.isPainting || e.touches.length !== 1) return;

  const touch = e.touches[0];

  randomSwitchTouch = {
    identifier: touch.identifier,
    x: touch.clientX,
    y: touch.clientY,
  };
};

const onRandomSwitchTouchMove = (e: TouchEvent): void => {
  if (!randomSwitchTouch) return;

  const touch = e.touches[0];

  if (
    e.touches.length !== 1 ||
    !touch ||
    touch.identifier !== randomSwitchTouch.identifier ||
    Math.hypot(
      touch.clientX - randomSwitchTouch.x,
      touch.clientY - randomSwitchTouch.y
    ) > 10
  ) {
    cancelRandomSwitchTouch();
  }
};

const onRandomSwitchTouchEnd = (e: TouchEvent): void => {
  const tap = randomSwitchTouch;

  cancelRandomSwitchTouch();

  if (!tap || props.isPainting || e.touches.length !== 0) return;

  const touch = Array.from(e.changedTouches).find(
    (t) => t.identifier === tap.identifier
  );

  if (!touch) return;

  if (Math.hypot(touch.clientX - tap.x, touch.clientY - tap.y) > 10) return;

  const button = e.currentTarget as HTMLButtonElement;
  const rect = button.getBoundingClientRect();

  if (
    touch.clientX < rect.left ||
    touch.clientX > rect.right ||
    touch.clientY < rect.top ||
    touch.clientY > rect.bottom
  )
    return;

  emit('randomCharacter');
};

// 別の場所に2本目の指が触れた場合もタップを取り消す。
const guardRandomSwitchMultiTouch = (e: TouchEvent): void => {
  if (e.touches.length > 1) {
    cancelRandomSwitchTouch();
  }
};

// --- 双方向バインド状態 -----------------------------
const localIsEraser = computed({
  get: () => props.isEraser,
  set: (val) => emit('update:isEraser', val),
});

const localBrushSize = computed({
  get: () => props.brushSize,
  set: (val) => emit('update:brushSize', val),
});

const localEraserSize = computed({
  get: () => props.eraserSize,
  set: (val) => emit('update:eraserSize', val),
});

// --- カラーピッカー自動クローズ ----------------------
watch(
  () => painterStore.isPainting,
  (val) => {
    if (val) emit('update:showColorPicker', false);
  }
);

watch(
  () => props.isEraser,
  (val) => {
    if (val) emit('update:showColorPicker', false);
  }
);

const brushBtn = ref<HTMLElement | null>(null);
const bucketBtn = ref<HTMLElement | null>(null);
const toolbar = ref<HTMLElement | null>(null);
const canvasEl = ref<HTMLElement | null>(null);
const pickerWrapper = ref<HTMLElement | null>(null);
const isMobile = ref(window.innerWidth <= 768);

const onResize = async () => {
  const nextIsMobile = window.innerWidth <= 768;

  // PC・SPの切り替えを検知する
  const isDeviceChanged = isMobile.value !== nextIsMobile;

  isMobile.value = nextIsMobile;
  updateToolbarPosition();

  // PC・SPが切り替わった場合はピッカーを閉じる
  if (isDeviceChanged) {
    emit('update:showColorPicker', false);
    return;
  }

  // ピッカーが閉じている場合は位置を更新しない
  if (!props.showColorPicker) return;

  // DOM更新完了後に表示位置を再計算する
  await nextTick();

  const btn = props.isBucket ? bucketBtn.value : brushBtn.value;

  if (btn && props.showColorPicker) {
    await updatePickerPosition(btn);
  }
};

onMounted(() => {
  window.addEventListener('resize', onResize);
  window.addEventListener('resize', updateToolbarPosition);

  window.addEventListener('touchstart', guardRandomSwitchMultiTouch, {
    capture: true,
    passive: true,
  });

  updateToolbarPosition();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  window.removeEventListener('resize', updateToolbarPosition);

  window.removeEventListener('touchstart', guardRandomSwitchMultiTouch, true);
});

// --- カラーピッカー位置 -----------------------------
const pickerStyle = ref<Record<string, string>>({});

const updatePickerPosition = async (btn: HTMLElement) => {
  const rect = btn.getBoundingClientRect();

  pickerStyle.value = isMobile.value
    ? {
        top: `${rect.top}px`,
        left: `${rect.right + 8}px`,
        position: 'fixed',
        zIndex: '1000',
      }
    : {
        top: `${rect.bottom + 8}px`,
        left: `${rect.left}px`,
        position: 'fixed',
        zIndex: '1000',
      };

  // PCでは従来の表示位置を維持する
  if (!isMobile.value) return;

  await nextTick();

  if (!pickerWrapper.value || !props.showColorPicker) return;

  const pickerRect = pickerWrapper.value.getBoundingClientRect();
  const buttonRect = btn.getBoundingClientRect();
  const paletteRect = pickerWrapper.value
    .querySelector('.palette')
    ?.getBoundingClientRect();

  const margin = 8;

  // プリセットパレットの上端を表示範囲の下限とする
  const bottomLimit = Math.min(
    window.innerHeight,
    paletteRect?.top ?? window.innerHeight
  );

  // 画面外にはみ出さないように位置を補正する
  const top = Math.max(
    margin,
    Math.min(buttonRect.top, bottomLimit - pickerRect.height - margin)
  );

  const left = Math.max(
    margin,
    Math.min(
      buttonRect.right + margin,
      window.innerWidth - pickerRect.width - margin
    )
  );

  pickerStyle.value = {
    ...pickerStyle.value,
    top: `${rect.top + top - pickerRect.top}px`,
    left: `${rect.right + 8 + left - pickerRect.left}px`,
  };
};

// --- サイズ変更 ------------------------------------
function changeSize(delta: number) {
  if (localIsEraser.value) {
    localEraserSize.value = Math.min(
      100,
      Math.max(5, localEraserSize.value + delta)
    );
  } else {
    localBrushSize.value = Math.min(
      100,
      Math.max(5, localBrushSize.value + delta)
    );
  }
}

// --- ツールバー位置 ---------------------------------
const updateToolbarPosition = () => {
  if (!toolbar.value || !canvasEl.value) return;

  const rect = canvasEl.value.getBoundingClientRect();

  toolbar.value.style.top = `${rect.top}px`;
  toolbar.value.style.left = `${rect.left}px`;
};
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as vars;
@use '@/assets/styles/mixins' as *;
.color_wraper {
  position: fixed;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  background: white;
  padding: 10px;
  border-radius: 8px;
  box-shadow: rgba(0, 0, 0, 0.2) 0px 3px 10px;
  .brush_tools {
    display: flex;
    gap: 10px;
  }
}
.toolbar {
  width: 1200px;
  margin: 0 auto;
  z-index: 100;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  padding: 10px;
  .toolbar-inner {
    display: flex;
    gap: 10px;
    button {
      font-family: vars.$yomogi;
      font-weight: bold;
      font-size: 16px;
      position: relative;
      z-index: 10;
      border: none;
      background: none;
      cursor: pointer;
      &.tool-active {
        background: rgba(0, 0, 0, 0.08);
        border-radius: 6px;
      }
      &.picker-confirm-btn {
        width: 100%;
        min-height: 44px;
        padding: 8px;
        border: 1px solid #aaa;
        border-radius: 8px;
        font-size: 16px;
        cursor: pointer;

        .picker-confirm-label {
          background-color: #fff;
          color: #333;
          padding: 4px 8px;
          border-radius: 6px;
        }
      }
    }
  }
  .not-selected {
    opacity: 0.3;
  }
  .selected {
    opacity: 1;
    transform: scale(1.05);
  }
  @include sp {
    width: 10vw;
    height: 100%;
    position: absolute;
    top: 0;
    left: 0;
    transform: none;
    flex-direction: column;
    padding: 0;
    -webkit-backdrop-filter: blur(6px);
    backdrop-filter: blur(6px);
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    .toolbar-inner {
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: center;
      position: fixed;
      left: 0;
      top: 0;
      z-index: 1000;
      gap: 16px;
      button {
        font-size: vw(24);
        min-width: vw(40);
        min-height: vw(40);
        display: flex;
        justify-content: center;
        align-items: center;
        .label {
          display: none;
        }
      }
      .size-control {
        font-family: vars.$yomogi;
        display: flex;
        flex-direction: column;
        align-items: center;
        .size-indicator {
          display: flex;
          justify-content: center;
          align-items: center;
          font-weight: bold;
          width: vw(30);
          height: vw(30);
          margin: 2vw 0;
        }
      }
      &.show {
        box-shadow:
          0 8px 32px rgba(0, 0, 0, 0.1),
          inset 0 1px 0 rgba(255, 255, 255, 0.3),
          inset 0 -1px 0 rgba(255, 255, 255, 0.1),
          inset 0 0 10px 5px rgb(255, 255, 255);
      }
    }
  }
}
.random-switch-btn {
  touch-action: manipulation;
}
</style>
