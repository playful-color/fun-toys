/** 確定画像（Undo対象外）と直近100件の操作履歴を管理する。 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { PaintAction, PaintingScene } from '@/types/painter';
import { loadPainter, queuePainterSave } from '@/utils/painterPersistence';

type Compactor = (base: ImageData | null, actions: PaintAction[]) => ImageData | null;
export const usePainterStore = defineStore('painter', () => {
  const isPainting = ref(false);
  const actions = ref<PaintAction[]>([]);
  const currentAction = ref<PaintAction | null>(null);
  const actionIndex = ref(-1);
  const MAX_HISTORY_SIZE = 100;
  // ピクセルバッファをリアクティブ化しない。
  let base: ImageData | null = null;
  let scene: PaintingScene | null = null;
  let compactor: Compactor | null = null;

  const startPainting = () => { isPainting.value = true; };
  const stopPainting = () => { isPainting.value = false; };
  const getBaseSnapshot = () => base;
  const getScene = () => scene;
  function setScene(value: PaintingScene): void {
    scene = { ...value };
    save();
  }
  const setCompactor = (fn: Compactor | null) => { compactor = fn; };

  function compactHistory(): boolean {
    const count = Math.min(actions.value.length - MAX_HISTORY_SIZE, actionIndex.value + 1);
    if (count <= 0 || !compactor) return false;
    try {
      const next = compactor(base, actions.value.slice(0, count));
      if (!next) return false;
      // 確定画像の生成が成功したときだけ履歴を削る。
      base = next;
      actions.value = actions.value.slice(count);
      actionIndex.value -= count;
      return true;
    } catch (error) {
      console.error('確定画像の生成に失敗しました。描画履歴は保持します。', error);
      return false;
    }
  }

  function save(): void {
    queuePainterSave({ actions: actions.value, actionIndex: actionIndex.value, base, scene });
  }
  function addAction(action: PaintAction): void {
    actions.value = [...actions.value.slice(0, actionIndex.value + 1), action];
    actionIndex.value = actions.value.length - 1;
    compactHistory();
    save();
  }
  function undo(): void {
    if (actionIndex.value >= 0) { actionIndex.value--; save(); }
  }
  function redo(): void {
    if (actionIndex.value < actions.value.length - 1) { actionIndex.value++; compactHistory(); save(); }
  }
  async function restore(): Promise<void> {
    const saved = await loadPainter();
    if (!saved) return;
    actions.value = Array.isArray(saved.actions) ? saved.actions : [];
    const index = Number.isInteger(saved.actionIndex) ? saved.actionIndex : actions.value.length - 1;
    actionIndex.value = Math.max(-1, Math.min(actions.value.length - 1, index));
    base = saved.base instanceof ImageData ? saved.base : null;
    const stored = saved.scene;
    scene = stored && typeof stored.key === 'string' &&
      Number.isSafeInteger(stored.width) && stored.width > 0 &&
      Number.isSafeInteger(stored.height) && stored.height > 0
      ? { ...stored } : null;
  }
  function clear(): void {
    base = null;
    scene = null;
    actions.value = [];
    actionIndex.value = -1;
    currentAction.value = null;
    isPainting.value = false;
    save();
  }
  return { isPainting, startPainting, stopPainting, actions, currentAction, actionIndex,
    getBaseSnapshot, getScene, setScene, setCompactor, compactHistory, addAction, undo, redo, save, restore, clear };
});
