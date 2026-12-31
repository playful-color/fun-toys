/**
 * 【描画履歴管理 Store（Pinia）】
 * 描画状態・操作履歴・確定画像の管理と、
 * Undo/Redo・描画データの保存および復元を担当する。
 *
 * NOTE:
 * - 直近100件を基準に操作履歴を管理し、古い履歴は確定画像に統合する。
 * - 確定画像はUndo/Redoの対象外とする。
 * - 確定画像の生成に失敗した場合は、既存の操作履歴を保持する。
 * - ピクセルバッファはリアクティブ化せずに管理する。
 * - 描画データの永続化はpainterPersistenceに委譲する。
 * - 確定画像と境界判定用・ブラシ色取得用の画像データを同時に管理する。
 * - すべての画像データの生成に成功した場合だけ履歴を圧縮する。
 */

import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { PaintAction, PaintingScene } from '@/types/painter';
import { loadPainter, queuePainterSave } from '@/utils/painterPersistence';

interface BaseSnapshots {
  base: ImageData | null;
  baseBoundary: ImageData | null;
  baseBrushColor: ImageData | null;
}

type Compactor = (
  snapshots: BaseSnapshots,
  actions: PaintAction[]
) => {
  base: ImageData;
  baseBoundary: ImageData;
  baseBrushColor: ImageData;
} | null;
export const usePainterStore = defineStore('painter', () => {
  const isPainting = ref(false);
  const actions = ref<PaintAction[]>([]);
  const currentAction = ref<PaintAction | null>(null);
  const actionIndex = ref(-1);
  const MAX_HISTORY_SIZE = 100;
  // ピクセルバッファをリアクティブ化しない。
  let base: ImageData | null = null;
  let baseBoundary: ImageData | null = null;
  let baseBrushColor: ImageData | null = null;
  let scene: PaintingScene | null = null;
  let compactor: Compactor | null = null;

  const startPainting = () => {
    isPainting.value = true;
  };
  const stopPainting = () => {
    isPainting.value = false;
  };
  const getBaseSnapshot = () => base;
  const getBaseBoundarySnapshot = () => baseBoundary;
  const getBaseBrushColorSnapshot = () => baseBrushColor;
  const getScene = () => scene;
  function setScene(value: PaintingScene): void {
    scene = { ...value };
    save();
  }
  const setCompactor = (fn: Compactor | null) => {
    compactor = fn;
  };

  function compactHistory(): boolean {
    const count = Math.min(
      actions.value.length - MAX_HISTORY_SIZE,
      actionIndex.value + 1
    );

    if (count <= 0 || !compactor) return false;

    try {
      const next = compactor(
        {
          base,
          baseBoundary,
          baseBrushColor,
        },
        actions.value.slice(0, count)
      );

      if (!next) return false;

      // 3種類の画像データのサイズが一致することを確認する。
      const { width, height } = next.base;

      if (
        next.baseBoundary.width !== width ||
        next.baseBoundary.height !== height ||
        next.baseBrushColor.width !== width ||
        next.baseBrushColor.height !== height
      ) {
        return false;
      }

      // すべての画像データの生成が成功したときだけ履歴を削る。
      base = next.base;
      baseBoundary = next.baseBoundary;
      baseBrushColor = next.baseBrushColor;

      actions.value = actions.value.slice(count);
      actionIndex.value -= count;

      return true;
    } catch (error) {
      console.error(
        '確定画像の生成に失敗しました。描画履歴は保持します。',
        error
      );

      return false;
    }
  }

  function save(): void {
    queuePainterSave({
      actions: actions.value,
      actionIndex: actionIndex.value,
      base,
      baseBoundary,
      baseBrushColor,
      scene,
    });
  }

  function addAction(action: PaintAction): void {
    actions.value = [...actions.value.slice(0, actionIndex.value + 1), action];
    actionIndex.value = actions.value.length - 1;
    compactHistory();
    save();
  }
  function undo(): void {
    if (actionIndex.value >= 0) {
      actionIndex.value--;
      save();
    }
  }
  function redo(): void {
    if (actionIndex.value < actions.value.length - 1) {
      actionIndex.value++;
      compactHistory();
      save();
    }
  }
  async function restore(): Promise<void> {
    const saved = await loadPainter();
    if (!saved) return;
    actions.value = Array.isArray(saved.actions) ? saved.actions : [];
    const index = Number.isInteger(saved.actionIndex)
      ? saved.actionIndex
      : actions.value.length - 1;
    actionIndex.value = Math.max(-1, Math.min(actions.value.length - 1, index));
    base = saved.base instanceof ImageData ? saved.base : null;
    // 確定画像とブラシ関連データの整合性を確認する。
    const boundary = saved.baseBoundary;
    const brushColor = saved.baseBrushColor;

    if (
      base &&
      boundary instanceof ImageData &&
      brushColor instanceof ImageData &&
      boundary.width === base.width &&
      boundary.height === base.height &&
      brushColor.width === base.width &&
      brushColor.height === base.height
    ) {
      baseBoundary = boundary;
      baseBrushColor = brushColor;
    } else {
      // 旧保存形式や不整合のあるブラシ関連データは使用しない。
      baseBoundary = null;
      baseBrushColor = null;
    }
    const stored = saved.scene;
    scene =
      stored &&
      typeof stored.key === 'string' &&
      Number.isSafeInteger(stored.width) &&
      stored.width > 0 &&
      Number.isSafeInteger(stored.height) &&
      stored.height > 0
        ? { ...stored }
        : null;
  }
  function clear(): void {
    base = null;
    baseBoundary = null;
    baseBrushColor = null;
    scene = null;
    actions.value = [];
    actionIndex.value = -1;
    currentAction.value = null;
    isPainting.value = false;
    save();
  }
  return {
    isPainting,
    startPainting,
    stopPainting,
    actions,
    currentAction,
    actionIndex,
    getBaseSnapshot,
    getBaseBoundarySnapshot,
    getBaseBrushColorSnapshot,
    getScene,
    setScene,
    setCompactor,
    compactHistory,
    addAction,
    undo,
    redo,
    save,
    restore,
    clear,
  };
});
