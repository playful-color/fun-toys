<template>
  <div class="drawing-area">
    <Toolbar
      v-model:showColorPicker="showColorPicker"
      v-model:isEraser="isEraser"
      v-model:isBucket="isBucket"
      v-model:brushType="brushType"
      v-model:brushSize="brushSize"
      v-model:eraserSize="eraserSize"
      v-model:isPainting="isPainting"
      :recentColors="colorStore.recentColors"
      :undo="undoFn"
      :redo="redoFn"
      :saveImage="saveImageFn"
      @randomCharacter="changeRandomCharacter"
    />

    <CanvasManager
      ref="canvasManagerRef"
      :characters="characters"
      :is-eraser="isEraser"
      :is-bucket="isBucket"
      :brush-type="brushType"
      :brush-size="brushSize"
      :eraser-size="eraserSize"
      :selected-color="colorStore.selectedColor"
      @update:isPainting="isPainting = $event"
      @closePalette="showColorPicker = false"
      @updateUndoRedo="setUndoRedo"
      @updateSaveImage="setSaveImage"
    />

    <CharacterSwitchDialog
      v-if="switchPreview"
      :current-thumbnail="switchPreview.currentThumbnail"
      :next-thumbnail="switchPreview.nextThumbnail"
      @cancel="cancelCharacterSwitch"
      @confirm="confirmCharacterSwitch"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 【ぬり絵ページコンポーネント】
 * ToolbarとCanvasManagerを統合し、
 * ぬり絵ページ全体のUI状態とコンポーネント間の連携を管理する。
 *
 * NOTE:
 * - ブラシの種類・サイズ・操作モードなどのUI状態を管理する。
 * - 選択色とカラー履歴はuseColorStoreで管理する。
 * - Undo/Redo・画像出力・線画切り替えはCanvasManagerに委譲する。
 * - ToolbarとCanvasManager間で操作状態を同期する。
 * - 線画切り替え確認ダイアログの表示と選択イベントを連携する。
 */

import { ref, computed } from 'vue';
import type { Character, BrushType } from '@/types/painter';
import CanvasManager from '@/components/Painter/CanvasManager.vue';
import Toolbar from '@/components/Painter/Toolbar.vue';
import { useColorStore } from '@/stores/useColorStore';
import CharacterSwitchDialog from '@/components/Painter/CharacterSwitchDialog.vue';

// ==================================================
// ストア
// ==================================================
const colorStore = useColorStore();

// ==================================================
// 描画状態
// ==================================================
const isPainting = ref(false);
const showColorPicker = ref(false);
const isEraser = ref(false);
const isBucket = ref(false);
const brushSize = ref(20);
const eraserSize = ref(30);
const brushType = ref<BrushType>('normal');

// ==================================================
// キャラクター
// ==================================================
const characters = ref<Character[]>([]);

// 初期キャラクター用の仮データをCharacter型に変換する。
// 実際の線画はCanvasManagerで読み込み、置き換える。
const apiData = [
  { id: 1, name: 'Alice', imageUrl: 'https://placekitten.com/200/200' },
  { id: 2, name: 'Bob', imageUrl: 'https://placekitten.com/300/300' },
];

characters.value = apiData.map((d) => {
  const img = new Image();
  img.src = d.imageUrl;

  return {
    img,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
  };
});

// ==================================================
// Undo / Redo / 保存
// ==================================================
const undoFn = ref<() => void>(() => {});
const redoFn = ref<() => void>(() => {});
const saveImageFn = ref<() => void>(() => {});

function setUndoRedo({ undo, redo }: { undo: () => void; redo: () => void }) {
  undoFn.value = undo;
  redoFn.value = redo;
}

function undo() {
  undoFn.value();
}

function redo() {
  redoFn.value();
}

function setSaveImage(fn: () => void) {
  saveImageFn.value = fn;
}

// ==================================================
// CanvasManager
// ==================================================
const canvasManagerRef = ref<InstanceType<typeof CanvasManager> | null>(null);

// --- 線画切り替え確認 -------------------------------

const switchPreview = computed(
  () => canvasManagerRef.value?.switchPreview ?? null
);

function changeRandomCharacter() {
  void canvasManagerRef.value?.prepareCharacterSwitch();
}

function cancelCharacterSwitch() {
  canvasManagerRef.value?.cancelCharacterSwitch();
}

function confirmCharacterSwitch() {
  canvasManagerRef.value?.confirmCharacterSwitch();

  // 線画の切り替え確定時にカラーピッカーを閉じる
  showColorPicker.value = false;
}
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as vars;
@use '@/assets/styles/mixins' as *;
.drawing-area {
  position: relative;
  width: 1200px;
  height: calc(100% - 40px);
  margin: 0 auto;
  overflow: hidden;
  @include sp {
    width: 100%;
    height: calc(100% - 9vw);
    margin: 0 0 0 auto;
  }
}

.canvas-container {
  .line {
    z-index: 2;
  }
  .paint {
    z-index: 1;
  }
}
</style>
