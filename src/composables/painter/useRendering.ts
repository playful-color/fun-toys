/**
 * 【描画キャッシュ・履歴合成 Composable】
 * 確定画像と直近の描画履歴を合成し、
 * 描画結果のキャッシュと履歴の圧縮処理を管理する。
 *
 * NOTE:
 * - 確定画像と直近の操作履歴を合成して描画キャッシュを生成する。
 * - 描画履歴・Canvasサイズ・ズーム倍率・パンを基準にキャッシュの再利用を判定する。
 * - 操作の追加時は条件に応じて差分描画を行い、再描画の負荷を軽減する。
 * - 古い描画履歴は確定画像に統合し、履歴の肥大化を防ぐ。
 * - 確定画像には線画やスパークエフェクトを含めない。
 * - サムネイル・保存用の描画画像はズーム・パンを適用せず、
 *   確定画像と現在の履歴位置までの操作から再構築する。
 */

import type { Ref } from 'vue';
import type {
  PainterStore,
  PaintAction,
  Color,
  BucketFillArea,
} from '@/types/painter';
import { drawAction } from '@/utils/drawAction';

interface UseRenderingParams {
  paintCanvas: Ref<HTMLCanvasElement | null>;
  scale: Ref<number>;
  panX: Ref<number>;
  panY: Ref<number>;
  painterStore: PainterStore & { getBaseSnapshot(): ImageData | null };
  bucketFill?: (
    x: number,
    y: number,
    color: Color,
    ctx: CanvasRenderingContext2D,
    fillArea?: BucketFillArea
  ) => void;
}
export function useRendering({
  paintCanvas,
  scale,
  panX,
  panY,
  painterStore,
  bucketFill,
}: UseRenderingParams) {
  const cache = document.createElement('canvas');
  const baseCanvas = document.createElement('canvas');
  let loadedBase: ImageData | null = null;
  let key: {
    actions: PaintAction[];
    index: number;
    base: ImageData | null;
    w: number;
    h: number;
    s: number;
    x: number;
    y: number;
  } | null = null;
  let sceneReady = false;

  function invalidate(): void {
    key = null;
  }
  function setSceneReady(ready: boolean): void {
    sceneReady = ready;
    invalidate();
  }
  function syncBase(base: ImageData | null): void {
    if (base === loadedBase) return;
    baseCanvas.width = base?.width ?? 1;
    baseCanvas.height = base?.height ?? 1;
    if (base) {
      const ctx = baseCanvas.getContext('2d');
      if (!ctx) throw new Error('Cannot create snapshot canvas');
      ctx.putImageData(base, 0, 0);
    }
    loadedBase = base;
  }

  // --- 等倍・移動なしの描画再構築 ----------------------
  function renderUntransformed(
    base: ImageData | null,
    actions: PaintAction[],
    width: number,
    height: number,
    willReadFrequently = false
  ): CanvasRenderingContext2D | null {
    const target = document.createElement('canvas');
    target.width = width;
    target.height = height;

    const ctx = target.getContext('2d', {
      willReadFrequently,
    });

    if (!ctx) return null;

    if (base) ctx.putImageData(base, 0, 0);

    // 等倍・移動なし。線画やキラキラ演出は焼き込まない。
    for (const action of actions) {
      drawAction(ctx, action, bucketFill);
    }

    return ctx;
  }

  // --- 描画履歴の圧縮 --------------------------------
  function compact(
    base: ImageData | null,
    oldActions: PaintAction[]
  ): ImageData | null {
    const view = paintCanvas.value;

    if (!sceneReady || !view?.width || !view.height) return null;

    const width = Math.max(view.width, base?.width ?? 0);
    const height = Math.max(view.height, base?.height ?? 0);

    const ctx = renderUntransformed(base, oldActions, width, height, true);

    if (!ctx) return null;

    return ctx.getImageData(0, 0, width, height);
  }

  // --- サムネイル・保存用の描画画像生成 -----------------
  function createPaintSnapshot(): HTMLCanvasElement | null {
    const view = paintCanvas.value;

    if (!sceneReady || !view?.width || !view.height) return null;

    const base = painterStore.getBaseSnapshot();

    // WHY:
    // - Undo後の状態を正しく反映するため、
    //   actionIndexより後ろの履歴は再構築に含めない。
    const actions = painterStore.actions.slice(0, painterStore.actionIndex + 1);

    const ctx = renderUntransformed(base, actions, view.width, view.height);

    return ctx?.canvas ?? null;
  }

  function ensureCache(): boolean {
    const view = paintCanvas.value;
    if (!sceneReady || !view?.width || !view.height) return false;
    const base = painterStore.getBaseSnapshot();
    const next = {
      actions: painterStore.actions,
      index: painterStore.actionIndex,
      base,
      w: view.width,
      h: view.height,
      s: scale.value,
      x: panX.value,
      y: panY.value,
    };
    if (
      key &&
      key.actions === next.actions &&
      key.index === next.index &&
      key.base === base &&
      key.w === next.w &&
      key.h === next.h &&
      key.s === next.s &&
      key.x === next.x &&
      key.y === next.y
    )
      return true;
    const old = key;
    if (cache.width !== next.w) cache.width = next.w;
    if (cache.height !== next.h) cache.height = next.h;
    const ctx = cache.getContext('2d');
    if (!ctx) return false;
    // 直前の状態に操作を追加できる場合だけ差分描画。それ以外は再構築。
    const append =
      old &&
      old.base === base &&
      old.w === next.w &&
      old.h === next.h &&
      old.s === next.s &&
      old.x === next.x &&
      old.y === next.y &&
      old.index < next.index &&
      old.actions
        .slice(0, old.index + 1)
        .every((a, i) => next.actions[i] === a);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!append) ctx.clearRect(0, 0, next.w, next.h);
    ctx.setTransform(next.s, 0, 0, next.s, next.x, next.y);
    if (!append && base) {
      syncBase(base);
      ctx.drawImage(baseCanvas, 0, 0);
    } else if (!base) syncBase(null);
    const start = append && old ? old.index + 1 : 0;
    for (let i = start; i <= next.index; i++)
      drawAction(ctx, next.actions[i], bucketFill);
    key = next;
    return true;
  }
  function redrawPaint(): void {
    const view = paintCanvas.value;
    if (!view || !ensureCache()) return;
    const ctx = view.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.drawImage(cache, 0, 0);
    ctx.setTransform(scale.value, 0, 0, scale.value, panX.value, panY.value);
  }
  return {
    redrawPaint,
    compact,
    invalidate,
    setSceneReady,
    createPaintSnapshot,
  };
}
