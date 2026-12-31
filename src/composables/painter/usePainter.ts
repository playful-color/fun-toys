/**
 * 【ぬり絵操作・総合制御 Composable】
 * 描画・座標変換・バケツ塗り・描画履歴の各モジュールを統合し、
 * ぬり絵の操作全体を管理する。
 *
 * NOTE:
 * - ブラシ描画とバケツ塗りの操作を各担当モジュールに委譲する。
 * - Undo/RedoはStoreの描画履歴とactionIndexに基づいて管理する。
 * - ズーム倍率・パンの変更に合わせて描画を再構築する。
 * - 線画の配置確定後に保存済みの描画を復元する。
 * - 描画のリセット時はStore・Canvas・領域キャッシュ・演出状態を初期化する。
 * - 描画履歴の永続化はStoreを通じて行う。
 * - サムネイル・保存画像は基準座標の描画内容と線画を合成し、
 *   現在の描画状態や保存データを変更しない。
 * - 線画の外側では自由描画の境界を考慮したバケツ操作を行う。
 * - 履歴圧縮時は確定画像・境界判定用データ・ブラシ色データを同時に生成する。
 * - 自由描画の領域判定では確定済みのブラシ関連データも利用する。
 *
 * TODO:
 * - 描画状態の管理方法の整理。
 * - リセット処理の責務整理。
 * - ズーム・パンの履歴管理の検討。
 */

import { onMounted, onUnmounted, watch, ref, Ref } from 'vue';
import type {
  Color,
  Point,
  BucketFillArea,
  BrushType,
  Character,
  PaintingScene,
} from '@/types/painter';
import { useColorStore } from '@/stores/useColorStore';
import { usePainterStore } from '@/stores/usePainterStore';
import { useCoordinate } from '@/composables/painter/useCoordinate';
import { useDrawing } from '@/composables/painter/useDrawing';
import { useRendering } from '@/composables/painter/useRendering';
import { useBucket } from '@/composables/painter/useBucket';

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
  const { redrawPaint, compact, setSceneReady, createPaintSnapshot } =
    useRendering({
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

  const { startDrawing, draw, stopDrawing, isPainting, resetDrawing } =
    useDrawing({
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

  // 確定画像とブラシ関連の画像データを同じ履歴位置で生成する。
  painterStore.setCompactor((snapshots, oldActions) => {
    const base = compact(snapshots.base, oldActions);

    if (!base) return null;

    const baseBoundary = bucket.createBrushBoundarySnapshot(
      oldActions,
      snapshots.baseBoundary
    );

    if (!baseBoundary) return null;

    const baseBrushColor = bucket.createBrushColorSnapshot(
      oldActions,
      snapshots.baseBrushColor
    );

    if (!baseBrushColor) return null;

    return {
      base,
      baseBoundary,
      baseBrushColor,
    };
  });

  let sceneReady = false;

  /** 確定した塗りつぶし範囲と縁補完データが一致するか判定する。 */
  function isSameFillArea(
    first: BucketFillArea,
    second: BucketFillArea
  ): boolean {
    if (first.spans.length !== second.spans.length) {
      return false;
    }

    const sameSpans = first.spans.every((span, index) => {
      const other = second.spans[index];

      return (
        span.x === other.x && span.y === other.y && span.width === other.width
      );
    });

    if (!sameSpans) return false;

    // 縁補完データがない場合は空配列として比較する。
    const firstFringe = first.fringeSpans ?? [];
    const secondFringe = second.fringeSpans ?? [];

    if (firstFringe.length !== secondFringe.length) {
      return false;
    }

    const firstJoins = first.joinSpans ?? [];
    const secondJoins = second.joinSpans ?? [];
    if (
      firstJoins.length !== secondJoins.length ||
      !firstJoins.every((span, index) => {
        const other = secondJoins[index];
        return (
          span.x === other.x &&
          span.y === other.y &&
          span.width === other.width &&
          span.rgba.length === other.rgba.length &&
          span.rgba.every((value, i) => value === other.rgba[i])
        );
      })
    )
      return false;

    return firstFringe.every((span, index) => {
      const other = secondFringe[index];

      const coverage = span.brushCoverage ?? [];
      const otherCoverage = other.brushCoverage ?? [];

      return (
        span.x === other.x &&
        span.y === other.y &&
        span.width === other.width &&
        span.brushRgba.length === other.brushRgba.length &&
        span.brushRgba.every((value, i) => value === other.brushRgba[i]) &&
        coverage.length === otherCoverage.length &&
        coverage.every((value, i) => value === otherCoverage[i])
      );
    });
  }

  // ユーザー操作時にだけ履歴を登録する。リプレイは drawBucket のみ。
  function fillBucketAt(input: { clientX: number; clientY: number }): void {
    if (!sceneReady || isPainting.value) return;

    const point = getBucketPoint(input);

    if (!point) return;

    const id = bucket.getRegionAt(point);

    if (id === null) return; // 線上・範囲外では操作しない

    const color = { ...colorStore.selectedColor };
    const last = painterStore.actions[painterStore.actionIndex];

    let fillArea: BucketFillArea | undefined;

    // 線画の外側では自由描画の境界も考慮する。
    if (bucket.isExteriorRegion(point)) {
      // Undo後の状態も正しく反映する。
      const actions = painterStore.actions.slice(
        0,
        painterStore.actionIndex + 1
      );

      const area = bucket.createFreeDrawingFillArea(
        point,
        actions,
        painterStore.getBaseBoundarySnapshot(),
        painterStore.getBaseBrushColorSnapshot(),
        painterStore.getBaseSnapshot()
      );

      // ブラシの境界上では操作しない。
      if (!area) return;

      fillArea = area;
    }

    // 直前と同一領域・同一色なら重複履歴を作らない。
    if (
      last?.type === 'bucket' &&
      last.startPoint &&
      last.fillColor &&
      colorStore.isSameColor(last.fillColor, color)
    ) {
      if (fillArea && last.fillArea) {
        // 自由描画：確定した塗りつぶし範囲で比較する。
        if (isSameFillArea(fillArea, last.fillArea)) {
          return;
        }
      } else if (!fillArea && !last.fillArea) {
        // 従来のバケツ：線画の領域IDで比較する。
        if (bucket.getRegionAt(last.startPoint) === id) {
          return;
        }
      }
    }

    painterStore.addAction({
      type: 'bucket',
      startPoint: point,
      fillColor: color,
      ...(fillArea ? { fillArea } : {}),
    });

    colorStore.pushRecentColor(color);
    redrawPaint();
  }

  // 描画座標は最初の基準サイズに固定。保存済みなら同じサイズを再利用する。
  // 旧形式では確定画像のサイズを優先し、それもない場合は初回表示サイズを使う。
  function prepareDocument(
    key: string,
    width: number,
    height: number
  ): PaintingScene {
    const saved = painterStore.getScene();
    if (saved?.key === key) return saved;
    if (saved && saved.key !== key) resetPaint();
    const base = painterStore.getBaseSnapshot();
    const scene = {
      key,
      width: base?.width ?? width,
      height: base?.height ?? height,
    };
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

  // --- ぬり絵画像生成（サムネイル・保存共通） -----------
  function createPaintingImage(maxSize?: number): string | null {
    if (!sceneReady || isPainting.value) return null;

    if (
      !characters.length ||
      characters.some((ch) => !ch.img.complete || !ch.img.naturalWidth)
    ) {
      return null;
    }

    const paint = createPaintSnapshot();

    if (!paint) return null;

    // WHY:
    // - サムネイルは縦横比を維持したまま縮小し、
    //   保存画像は基準Canvasの解像度を維持する。
    const ratio =
      maxSize === undefined
        ? 1
        : Math.min(1, maxSize / Math.max(paint.width, paint.height));

    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(paint.width * ratio));
    out.height = Math.max(1, Math.round(paint.height * ratio));

    const ctx = out.getContext('2d');

    if (!ctx) return null;

    // --- 白背景 ---------------------------------------
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);

    // 基準座標を出力画像のサイズへ変換する。
    ctx.setTransform(
      out.width / paint.width,
      0,
      0,
      out.height / paint.height,
      0,
      0
    );

    // --- 描画内容 -------------------------------------
    ctx.drawImage(paint, 0, 0);

    // --- 線画 -----------------------------------------
    // 表示用lineCanvasはズーム・パン適用済みのため、
    // キャラクターの基準座標から直接描画する。
    for (const ch of characters) {
      ctx.drawImage(ch.img, ch.x, ch.y, ch.width, ch.height);
    }

    return out.toDataURL('image/png');
  }

  // --- サムネイル画像生成 -----------------------------
  function createThumbnail(): string | null {
    const MAX_THUMBNAIL_SIZE = 480;

    return createPaintingImage(MAX_THUMBNAIL_SIZE);
  }

  // --- 保存用画像生成 --------------------------------
  function createSaveImage(): string | null {
    return createPaintingImage();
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
    createThumbnail,
    createSaveImage,
  };
}
