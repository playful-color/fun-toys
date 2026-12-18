/**
 * 【カラー管理 Store（Pinia）】
 * 現在選択されている色と、最近使用した色の履歴を管理する。
 *
 * NOTE:
 * - カラー情報はRGBA形式で管理する。
 * - カラー履歴は最大6件とし、最近使用した順に保持する。
 * - 同じRGBA値の色が再使用された場合は、重複登録せず先頭へ移動する。
 *
 * TODO:
 * - カラー履歴の永続化と次回起動時の復元。
 */

import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { Color } from '@/types/painter';

export const useColorStore = defineStore('color', () => {
  const selectedColor = ref<Color>({ r: 242, g: 165, b: 160, a: 1 });
  const recentColors = ref<Color[]>([]);

  // --- カラー設定・比較 API ---------------------------
  const setSelectedColor = (color: Color | null): void => {
    if (!color) return;
    selectedColor.value = { ...color };
  };

  const isSameColor = (a: Color | null, b: Color | null): boolean => {
    if (!a || !b) return false;
    return a.r === b.r && a.g === b.g && a.b === b.b && a.a === b.a;
  };

  // --- カラー履歴（Recent）操作 API -------------------
  const pushRecentColor = (color: Color | null): void => {
    if (!color) return;

    // 履歴内における同色のインデックスを検索
    const index = recentColors.value.findIndex(
      (c) =>
        c.r === color.r && c.g === color.g && c.b === color.b && c.a === color.a
    );

    if (index === 0) return;

    if (index > 0) {
      recentColors.value.splice(index, 1);
    }

    // 最新の色を履歴の最上位（先頭）へスタック
    recentColors.value.unshift({ ...color });

    // WHY: パレットのUI表示枠（最大6マス想定）に綺麗に収め、無限に配列が肥大化してメモリを圧迫するのを防ぐための閾値制限
    if (recentColors.value.length > 6) {
      recentColors.value.pop();
    }
  };

  return {
    selectedColor,
    recentColors,
    setSelectedColor,
    pushRecentColor,
    isSameColor,
  };
});
