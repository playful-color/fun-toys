/**
 * 【Painter操作・総合制御 Composable】
 * 描画・座標変換・再生成の各子モジュールを統合し、Undo/Redoやズーム/パンを統括する最上部レイヤー。
 *
 * NOTE:
 * - `scale / panX / panY` の変更を `watch` で一括監視し、自動で全体の再構築（redrawPaint）を実行。
 * - `resetPaint` は Store / Canvas / localStorage を跨いで同期初期化する。
 * - UI層は状態を持たず、Undo/Redoも含めて Store の `actionIndex` 制御に完全依存。
 *
 * TODO: currentAction の null 管理徹底による描画残留バグ防止、resetPaintのStore移行、ズーム・パンの履歴管理。
 */
import { onMounted, onUnmounted, watch, ref, Ref } from 'vue';
import type { Color, Point, BrushType, Character, PaintingScene } from '@/types/painter';
import { useColorStore } from '@/stores/useColorStore';
import { usePainterStore } from '@/stores/usePainterStore';
import { useCoordinate } from '@/composables/home/useCoordinate';
import { useDrawing } from '@/composables/home/useDrawing';
import { useRendering } from '@/composables/home/useRendering';
import { useBucket } from '@/composables/home/useBucket';

/** 総合制御レイヤー（usePainter）への入力：ブラシ設定、キャンバス状態、各種操作モードの同期パラメータ */
export interface UsePainterOptions {
  paintCanvas: Ref<HTMLCanvasElement | null>;
  characters: Character[];
  isEraser: Ref<boolean>;
  brushType: Ref<BrushType>;
  brushSize: Ref<number>;
  eraserSize: Ref<number>;
  selectedColor: Ref<Color>;
  scale: Ref<number>;
  panX: Ref<number>;
  panY: Ref<number>;
  cursorPos: Ref<Point>;
  isMobile: Ref<boolean>;
}

export function usePainter({
  paintCanvas,
  characters,
  isEraser,
  brushType,
  brushSize,
  eraserSize,
  scale,
  panX,
  panY,
  cursorPos,
  isMobile,
}: UsePainterOptions) {
  const colorStore = useColorStore();
  const painterStore = usePainterStore();

  const bucket = useBucket({ paintCanvasRef: paintCanvas, characters });

  // --- サブモジュール初期化（描画・座標・操作） ---------
  const { redrawPaint, compact, setSceneReady } = useRendering({
    paintCanvas,
    scale,
    panX,
    panY,
    painterStore,
    bucketFill: bucket.drawBucket,
  });

  const { getEventPos, getBucketPoint } = useCoordinate({
    paintCanvas,
    scale,
    panX,
    panY,
  });

  const { startDrawing, draw, stopDrawing, isPainting, resetDrawing } = useDrawing({
    paintCanvas,
    isEraser,
    brushType,
    brushSize,
    eraserSize,
    scale,
    panX,
    panY,
    colorStore,
    painterStore,
    cursorPos,
    isMobile,
    getEventPos,
    renderConfirmed: redrawPaint,
  });

  painterStore.setCompactor(compact);
  let sceneReady = false;

  // ユーザー操作時にだけ履歴を登録する。リプレイは drawBucket のみ。
  function fillBucketAt(input: { clientX: number; clientY: number }): void {
    if (!sceneReady || isPainting.value) return;
    const point = getBucketPoint(input);
    if (!point) return;
    const id = bucket.getRegionAt(point);
    if (id === null) return; // 線上・範囲外では操作しない
    const color = { ...colorStore.selectedColor };
    const last = painterStore.actions[painterStore.actionIndex];
    // 直前と同一領域・同一色なら重複履歴を作らない。
    if (last?.type === 'bucket' && last.startPoint && last.fillColor &&
        bucket.getRegionAt(last.startPoint) === id &&
        colorStore.isSameColor(last.fillColor, color)) return;
    painterStore.addAction({ type: 'bucket', startPoint: point, fillColor: color });
    colorStore.pushRecentColor(color);
    redrawPaint();
  }

  // 描画座標は最初の基準サイズに固定。保存済みなら同じサイズを再利用する。
  // 旧形式では確定画像のサイズを優先し、それもない場合は初回表示サイズを使う。
  function prepareDocument(key: string, width: number, height: number): PaintingScene {
    const saved = painterStore.getScene();
    if (saved?.key === key) return saved;
    if (saved && saved.key !== key) resetPaint();
    const base = painterStore.getBaseSnapshot();
    const scene = { key, width: base?.width ?? width, height: base?.height ?? height };
    painterStore.setScene(scene);
    return scene;
  }

  // 線画の配置が確定してから、保存済みの履歴を復元する。
  function refreshScene(): void {
    bucket.prepareScene();
    sceneReady = true;
    setSceneReady(true);
    if (painterStore.compactHistory()) painterStore.save();
    redrawPaint();
  }

  // --- スケール基準値 --------------------------------
  const initialScale = ref<number>(1);

  // --- Undo / Redo ----------------------------------
  const undo = (): void => {
    if (!sceneReady || isPainting.value) return;
    painterStore.undo();
    redrawPaint();
  };

  const redo = (): void => {
    if (!sceneReady || isPainting.value) return;
    painterStore.redo();
    redrawPaint();
  };

  // --- リセット --------------------------------------
  const resetPaint = (): void => {
    sceneReady = false;
    setSceneReady(false);
    resetDrawing();
    bucket.invalidate();
    painterStore.clear();

    if (!paintCanvas.value) return;

    const ctx = paintCanvas.value.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, paintCanvas.value.width, paintCanvas.value.height);
  };

  // --- 初期化処理 ------------------------------------
  const ready = painterStore.restore();
  // 初回の描画は線画読み込み後の refreshScene に任せる。

  watch([scale, panX, panY], redrawPaint);

  onMounted(() => {
    initialScale.value = scale.value;
  });

  onUnmounted(() => {
    resetDrawing();
    painterStore.setCompactor(null);
  });

  return {
    ready,
    prepareDocument,
    fillBucketAt,
    refreshScene,
    isPainting,
    startDrawing,
    draw,
    stopDrawing,
    undo,
    redo,
    resetPaint,
  };
}
