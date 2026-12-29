<template>
  <div class="color-picker-with-alpha picker-container">
    <!-- 色選択・不透明度調整 -->
    <Chrome
      :model-value="colorStore.selectedColor"
      @update:model-value="onChromeChange"
    />

    <!-- 最近使った色 -->
    <div class="recent-color" v-if="colorStore.recentColors.length">
      <div
        v-for="(c, i) in colorStore.recentColors"
        :key="i"
        class="swatch"
        :style="{ backgroundColor: rgbaToString(c) }"
        @click="selectRecent(c)"
      ></div>
    </div>

    <!-- プリセットカラー -->
    <div class="palette">
      <div
        v-for="c in presetColors"
        :key="c.hex"
        class="swatch"
        :style="{ backgroundColor: rgbaToString(c.rgb) }"
        @click="selectPreset(c)"
      ></div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 【カラー選択コンポーネント】
 * プリセットカラー・自由な色選択・不透明度の調整と、
 * 最近使用した色の表示および再選択を担当する。
 *
 * NOTE:
 * - 選択色はuseColorStoreと同期する。
 * - ChromePickerとStoreの色情報をRGBA形式で同期する。
 * - 不透明度の調整時はRGB値を維持する。
 * - 最近使用した色の再選択時は不透明度も復元する。
 * - カラー履歴への登録は描画操作側で行う。
 */

import { ref } from 'vue';
import { Chrome } from '@ckpack/vue-color';
import type { Color } from '@/types/painter';
import { useColorStore } from '@/stores/useColorStore';
import { rgbaToString } from '@/utils/colorUtils';

/** パレットに並べるプリセットボタン用のデータ構造 */
interface PresetColor {
  hex: string;
  rgb: Color;
}

const colorStore = useColorStore();

// ツールバーと調和するパステル・基本色のパレット定義
const presetColors = ref<PresetColor[]>([
  { hex: '#F2A5A0', rgb: { r: 242, g: 165, b: 160, a: 1 } },
  { hex: '#F7C8A0', rgb: { r: 247, g: 200, b: 160, a: 1 } },
  { hex: '#F5E29F', rgb: { r: 245, g: 226, b: 159, a: 1 } },
  { hex: '#CDE6A6', rgb: { r: 205, g: 230, b: 166, a: 1 } },
  { hex: '#A6D8C9', rgb: { r: 166, g: 216, b: 201, a: 1 } },
  { hex: '#A7C4F2', rgb: { r: 167, g: 196, b: 242, a: 1 } },
  { hex: '#C7A7F2', rgb: { r: 199, g: 167, b: 242, a: 1 } },
  { hex: '#E2A6C8', rgb: { r: 226, g: 166, b: 200, a: 1 } },
  { hex: '#D1B38A', rgb: { r: 209, g: 179, b: 138, a: 1 } },
  { hex: '#B7B7B7', rgb: { r: 183, g: 183, b: 183, a: 1 } },
  { hex: '#A97B5B', rgb: { r: 169, g: 123, b: 91, a: 1 } },
  { hex: '#000000', rgb: { r: 0, g: 0, b: 0, a: 1 } },
]);

// --- chromepicker --------------
const onChromeChange = (color: {
  rgba: {
    r: string | number;
    g: string | number;
    b: string | number;
    a: number;
  };
}): void => {
  const { r, g, b, a } = color.rgba;

  colorStore.setSelectedColor({
    r: Number(r),
    g: Number(g),
    b: Number(b),
    a,
  });
};

const selectPreset = (c: PresetColor): void => {
  colorStore.setSelectedColor({ ...c.rgb });
};

const selectRecent = (c: Color): void => {
  // WHY: 過去履歴から色を再選択した際、透明度の設定値（a）も含めて完全なクローン状態で色状態を復元・同期させるため
  colorStore.setSelectedColor({ ...c });
};
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as vars;
@use '@/assets/styles/mixins' as *;
.picker-container {
  width: 200px;
  display: flex;
  flex-direction: column;
  gap: 10px;

  :deep(.vc-chrome) {
    width: 100%;
  }
}

.palette,
.recent-color {
  display: flex;
  gap: 8px;
}

.palette {
  display: flex;
  flex-wrap: wrap;
  position: fixed;
  bottom: 20px;
  left: 20px;
}
.swatch {
  width: 30px;
  height: 30px;
  border-radius: 4px;
  cursor: pointer;
  border: 1px solid #aaa;
}

@include sp {
  .palette {
    bottom: 0;
    left: 3vw;
    width: 98vw;
  }
}
</style>
