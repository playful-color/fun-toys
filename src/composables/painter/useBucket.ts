/**
 * 【バケツ塗り制御 Composable】
 * 線画の領域判定・描画パスの生成・塗りつぶし処理を管理する。
 *
 * NOTE:
 * - ズーム・パンの影響を受けない基準座標で領域を分割する。
 * - 領域ごとの描画パスをPath2Dとしてキャッシュし、再描画時に再利用する。
 * - 描画履歴の登録はusePainter側で行い、本モジュールは領域判定と描画を担当する。
 * - 線画の変更時に領域キャッシュを初期化する。
 * - 自由描画では操作時に確定した塗りつぶし範囲を再利用する。
 * - 描画履歴から境界判定用の画像データを再構築する。
 * - バケツで上書きされた範囲はブラシの境界から除外する。
 * - 線画の外側ではブラシの境界を考慮して塗りつぶし範囲を生成する。
 * - 縁補完用にブラシ本来の色と不透明度を再構築する。
 * - 境界判定用とブラシ色取得用の履歴再構築処理を共通化する。
 * - 縁補完の範囲と元のブラシ色を操作時に確定する。
 * - 縁補完ではバケツ色の上に元のブラシ色を合成する。
 * - 塗り直し時も以前のバケツ色を残さず置換する。
 * - 縁補完ではブラシの被覆率を考慮し、半透明色の境目が濃くなるのを防ぐ。
 * - 変形表示時は通常領域・縁・接続部分を同じピクセルマスクで置換する。
 */

import type { Ref } from 'vue';
import type {
  Character,
  Color,
  Point,
  BrushAction,
  BucketFillArea,
  BucketFillFringeSpan,
  PaintAction,
} from '@/types/painter';
import { rgbaToString } from '@/utils/colorUtils';
import { createBucketRegions } from '@/utils/bucketRegions';
import { drawBrushBoundary } from '@/utils/brushBoundary';
import {
  createFreeDrawingBucketRegions,
  createBucketFillArea,
  createBrushFringeSpans,
  createBrushJoinSpans,
} from '@/utils/freeDrawingBucket';
import { drawAction } from '@/utils/drawAction';

interface UseBucketParams {
  paintCanvasRef: Ref<HTMLCanvasElement | null>;
  characters: Character[];
}

interface RegionPath {
  path: Path2D;
  bounds: { x: number; y: number; width: number; height: number };
}

export function useBucket({ paintCanvasRef, characters }: UseBucketParams) {
  let sceneReady = false;
  let regions: ReturnType<typeof createBucketRegions> | null = null;
  let lineSnapshot: ImageData | null = null;
  const paths = new Map<number, RegionPath>();

  // 自由描画の塗りつぶし範囲に対応する描画パス。
  const freeDrawingPaths = new WeakMap<BucketFillArea, RegionPath>();

  function invalidate(): void {
    sceneReady = false;
    regions = null;
    lineSnapshot = null;
    paths.clear();
  }

  // 線画の読み込み・配置変更が終わってから呼ぶ。ズームやパンでは呼ばない。
  function prepareScene(): void {
    invalidate();
    sceneReady = true;
  }

  function getRegions() {
    if (!sceneReady) return null;
    const canvas = paintCanvasRef.value;
    if (
      !canvas ||
      !canvas.width ||
      !canvas.height ||
      !characters.length ||
      characters.some((ch) => !ch.img.complete || !ch.img.naturalWidth)
    )
      return null;
    if (
      regions &&
      regions.width === canvas.width &&
      regions.height === canvas.height
    ) {
      return regions;
    }
    paths.clear();
    const line = document.createElement('canvas');
    line.width = canvas.width;
    line.height = canvas.height;
    const ctx = line.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    // 表示用 lineCanvas はズーム済みなので読み取らない。
    for (const ch of characters) {
      ctx.drawImage(ch.img, ch.x, ch.y, ch.width, ch.height);
    }
    lineSnapshot = ctx.getImageData(0, 0, line.width, line.height);

    regions = createBucketRegions(lineSnapshot);
    return regions;
  }

  function getRegionAt(point: Point): number | null {
    return getRegions()?.getRegionAt(point) ?? null;
  }

  /** 指定座標が線画の外側に属するか判定する。 */
  function isExteriorRegion(point: Point): boolean {
    return getRegions()?.isExteriorRegion(point) ?? false;
  }

  function getPath(point: Point): RegionPath | null {
    const engine = getRegions();
    const id = engine?.getRegionAt(point);
    if (!engine || id == null) return null;
    const cached = paths.get(id);
    if (cached) return cached;

    // 領域分割と縁補完の結果から描画用のマスクを生成する。
    const mask = new ImageData(engine.width, engine.height);
    const result = engine.fillRegion(mask, point, {
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    });
    if (!result) return null;
    const bounds = result.dirtyRect;
    const path = new Path2D();
    // 連続したピクセルを横方向の矩形にまとめる。
    // 保存するのは描画パスのみ。Canvas 全体の ImageData は保持しない。
    for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
      let x = bounds.x;
      const end = bounds.x + bounds.width;
      while (x < end) {
        if (!mask.data[(y * engine.width + x) * 4 + 3]) {
          x++;
          continue;
        }
        const start = x++;
        while (x < end && mask.data[(y * engine.width + x) * 4 + 3]) x++;
        path.rect(start, y, x - start, 1);
      }
    }
    const value = { path, bounds };
    paths.set(id, value);
    return value;
  }

  /** 確定済みの塗りつぶし範囲から描画パスを取得する。 */
  function getFreeDrawingPath(area: BucketFillArea): RegionPath {
    const cached = freeDrawingPaths.get(area);
    if (cached) return cached;
    const path = new Path2D();
    for (const span of area.spans) {
      path.rect(span.x, span.y, span.width, 1);
    }
    const value: RegionPath = {
      path,
      bounds: area.bounds,
    };
    freeDrawingPaths.set(area, value);
    return value;
  }

  /** 指定された領域の描画内容を消去する。 */
  function clearRegion(
    ctx: CanvasRenderingContext2D,
    region: RegionPath
  ): void {
    ctx.save();
    ctx.clip(region.path);

    const b = region.bounds;

    ctx.clearRect(b.x, b.y, b.width, b.height);
    ctx.restore();
  }

  /** 元のブラシ色とバケツ色を被覆率に応じて合成する。 */
  function writeFringePixel(
    data: Uint8ClampedArray,
    index: number,
    span: BucketFillFringeSpan,
    i: number,
    color: Color
  ): void {
    const source = i * 4;
    const brushAlpha = span.brushRgba[source + 3] / 255;
    const coverage = Math.max(
      brushAlpha,
      (span.brushCoverage?.[i] ?? span.brushRgba[source + 3]) / 255
    );
    const bucketAlpha = color.a * (1 - coverage);
    const alpha = brushAlpha + bucketAlpha;
    if (alpha === 0) return;
    data[index] = Math.round((span.brushRgba[source] * brushAlpha + color.r * bucketAlpha) / alpha);
    data[index + 1] = Math.round((span.brushRgba[source + 1] * brushAlpha + color.g * bucketAlpha) / alpha);
    data[index + 2] = Math.round((span.brushRgba[source + 2] * brushAlpha + color.b * bucketAlpha) / alpha);
    data[index + 3] = Math.round(alpha * 255);
  }

  /** ブラシの半透明の縁にバケツ色を補完する。 */
  function drawBrushFringe(
    ctx: CanvasRenderingContext2D,
    spans: BucketFillFringeSpan[],
    color: Color
  ): void {
    if (!spans.length) return;

    // 縁補完に必要な矩形範囲を取得する。
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const path = new Path2D();

    for (const span of spans) {
      minX = Math.min(minX, span.x);
      minY = Math.min(minY, span.y);
      maxX = Math.max(maxX, span.x + span.width);
      maxY = Math.max(maxY, span.y + 1);

      path.rect(span.x, span.y, span.width, 1);
    }

    const bounds = {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    };

    // 縁補完専用のCanvasを生成する。
    const canvas = document.createElement('canvas');

    canvas.width = bounds.width;
    canvas.height = bounds.height;

    const fringeCtx = canvas.getContext('2d');

    if (!fringeCtx) return;

    const image = new ImageData(bounds.width, bounds.height);

    // バケツ色の上に元のブラシ色を合成する。
    for (const span of spans) {
      for (let i = 0; i < span.width; i++) {
        const x = span.x + i - bounds.x;
        const y = span.y - bounds.y;
        const index = (y * bounds.width + x) * 4;
        writeFringePixel(image.data, index, span, i, color);
      }
    }

    fringeCtx.putImageData(image, 0, 0);

    ctx.save();

    // 以前のバケツ色を残さず、補完部分だけ置換する。
    clearRegion(ctx, { path, bounds });

    // 基準座標のピクセルを補間せず描画する。
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas, bounds.x, bounds.y);

    ctx.restore();
  }

  /** バケツ操作に関係する範囲だけを、同じサンプリングで置換する。 */
  function drawTransformedFill(
    ctx: CanvasRenderingContext2D,
    area: BucketFillArea,
    color: Color
  ): boolean {
    const fringe = area.fringeSpans ?? [];
    const joins = area.joinSpans ?? [];
    const allSpans = [...area.spans, ...fringe, ...joins];
    if (!allSpans.length) return true;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const span of allSpans) {
      minX = Math.min(minX, span.x);
      minY = Math.min(minY, span.y);
      maxX = Math.max(maxX, span.x + span.width);
      maxY = Math.max(maxY, span.y + 1);
    }
    // drawImageの外周に透明な余白を設ける。
    minX--; minY--; maxX++; maxY++;
    const width = maxX - minX;
    const height = maxY - minY;
    const patch = document.createElement('canvas');
    const mask = document.createElement('canvas');
    patch.width = mask.width = width;
    patch.height = mask.height = height;
    const patchCtx = patch.getContext('2d');
    const maskCtx = mask.getContext('2d');
    if (!patchCtx || !maskCtx) return false;

    const image = new ImageData(width, height);
    const alpha = Math.round(color.a * 255);
    const offset = (x: number, y: number) => ((y - minY) * width + x - minX) * 4;

    maskCtx.fillStyle = '#ffffff';
    for (const span of allSpans) {
      maskCtx.fillRect(span.x - minX, span.y - minY, span.width, 1);
    }
    for (const span of joins) {
      image.data.set(span.rgba, offset(span.x, span.y));
    }
    for (const span of area.spans) {
      for (let i = 0; i < span.width; i++) {
        const index = offset(span.x + i, span.y);
        image.data[index] = color.r;
        image.data[index + 1] = color.g;
        image.data[index + 2] = color.b;
        image.data[index + 3] = alpha;
      }
    }
    for (const span of fringe) {
      for (let i = 0; i < span.width; i++) {
        writeFringePixel(image.data, offset(span.x + i, span.y), span, i, color);
      }
    }
    patchCtx.putImageData(image, 0, 0);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    // 同じ画像変換で消去と描画を行い、別々のパスによる隙間を防ぐ。
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, minX, minY);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(patch, minX, minY);
    ctx.restore();
    return true;
  }

  /** drawAction から呼ぶ描画専用 API。現在の transform をそのまま利用。 */
  function drawBucket(
    x: number,
    y: number,
    color: Color,
    targetCtx?: CanvasRenderingContext2D,
    fillArea?: BucketFillArea
  ): void {
    if (!color || ![color.r, color.g, color.b, color.a].every(Number.isFinite))
      return;
    const ctx = targetCtx ?? paintCanvasRef.value?.getContext('2d');
    if (!ctx) return;
    const region = fillArea ? getFreeDrawingPath(fillArea) : getPath({ x, y });
    if (!region) return;
    const a = Math.round(Math.max(0, Math.min(1, color.a)) * 255) / 255;
    const channel = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const fillColor: Color = {
      r: channel(color.r),
      g: channel(color.g),
      b: channel(color.b),
      a,
    };

    const transform = ctx.getTransform();
    const transformed =
      transform.a !== 1 || transform.d !== 1 ||
      transform.b !== 0 || transform.c !== 0 ||
      !Number.isInteger(transform.e) || !Number.isInteger(transform.f);
    if (fillArea && transformed && drawTransformedFill(ctx, fillArea, fillColor)) {
      ctx.restore();
      return;
    }

    // 基準座標・旧バケツでは既存の描画方式を維持する。
    if (a < 1) clearRegion(ctx, region);
    if (a > 0) {
      ctx.fillStyle = rgbaToString(fillColor);
      ctx.fill(region.path);
    }

    // 自由描画のブラシ境界にある半透明の縁を補完する。
    if (fillArea?.fringeSpans?.length) {
      drawBrushFringe(ctx, fillArea.fringeSpans, fillColor);
    }

    ctx.restore();
  }

  /** 描画履歴からブラシの画像データを再構築する。 */
  function createBrushSnapshot(
    actions: PaintAction[],
    base: ImageData | null,
    renderBrush: (ctx: CanvasRenderingContext2D, action: BrushAction) => void
  ): ImageData | null {
    const engine = getRegions();

    if (!engine) return null;

    const { width, height } = engine;

    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d', {
      willReadFrequently: true,
    });

    if (!ctx) return null;

    // 圧縮済みのデータがあれば先に復元する。
    if (base) {
      ctx.putImageData(base, 0, 0);
    }

    // 操作順にブラシの描画内容を再構築する。
    for (const action of actions) {
      if (action.type === 'brush') {
        renderBrush(ctx, action);
        continue;
      }

      // 不正な色によるバケツ操作は無視する。
      const color = action.fillColor;

      if (
        !color ||
        ![color.r, color.g, color.b, color.a].every(Number.isFinite)
      ) {
        continue;
      }

      // バケツで上書きされた通常の塗りつぶし範囲を除去する。
      const region = action.fillArea
        ? getFreeDrawingPath(action.fillArea)
        : getPath(action.startPoint);

      if (region) {
        clearRegion(ctx, region);
      }
    }

    return ctx.getImageData(0, 0, width, height);
  }

  /** 描画履歴から境界判定用の画像データを再構築する。 */
  function createBrushBoundarySnapshot(
    actions: PaintAction[],
    baseBoundary: ImageData | null = null
  ): ImageData | null {
    return createBrushSnapshot(actions, baseBoundary, drawBrushBoundary);
  }

  /** 描画履歴からブラシ本来の色を再構築する。 */
  function createBrushColorSnapshot(
    actions: PaintAction[],
    baseBrushColor: ImageData | null = null
  ): ImageData | null {
    return createBrushSnapshot(actions, baseBrushColor, (ctx, action) =>
      drawAction(ctx, action)
    );
  }

  /** 線画の外側における塗りつぶし範囲を生成する。 */
  function createFreeDrawingFillArea(
    point: Point,
    actions: PaintAction[],
    baseBoundary: ImageData | null = null,
    baseBrushColor: ImageData | null = null,
    basePaint: ImageData | null = null
  ): BucketFillArea | null {
    const engine = getRegions();

    if (!engine || !engine.isExteriorRegion(point) || !lineSnapshot) {
      return null;
    }

    const boundary = createBrushBoundarySnapshot(actions, baseBoundary);

    if (!boundary) return null;

    // 線画とブラシの境界を組み合わせる。
    const combined = createFreeDrawingBucketRegions(lineSnapshot, boundary);

    // 操作時点の通常の塗りつぶし範囲を確定する。
    const area = createBucketFillArea(combined, point);

    if (!area) return null;

    // 塗りつぶし領域に接するブラシの縁を取得する。
    const fringeSpans = createBrushFringeSpans(combined, point, boundary);

    // 補完対象がなければブラシ色の再構築は不要。
    if (!fringeSpans.length) return area;

    // 縁にある元のブラシ色を再構築する。
    const brushColor = createBrushColorSnapshot(actions, baseBrushColor);

    if (!brushColor) return null;

    const joins = createBrushJoinSpans(combined, point, boundary, fringeSpans);
    // 接続部分はブラシ色だけでなく、以前の塗りも含めた元の描画を保持する。
    let originalPaint = brushColor;
    if (joins.length && (basePaint || actions.some((action) => action.type === 'bucket'))) {
      const canvas = document.createElement('canvas');
      canvas.width = boundary.width;
      canvas.height = boundary.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      if (basePaint) ctx.putImageData(basePaint, 0, 0);
      else if (baseBrushColor) ctx.putImageData(baseBrushColor, 0, 0);
      for (const action of actions) drawAction(ctx, action, drawBucket);
      originalPaint = ctx.getImageData(0, 0, canvas.width, canvas.height);
    }

    return {
      ...area,
      ...(joins.length ? {
        joinSpans: joins.map((span) => {
          const start = (span.y * originalPaint.width + span.x) * 4;
          return {
            ...span,
            rgba: Array.from(originalPaint.data.subarray(start, start + span.width * 4)),
          };
        }),
      } : {}),
      fringeSpans: fringeSpans.map((span) => {
        const start = (span.y * brushColor.width + span.x) * 4;

        const end = start + span.width * 4;

        // 境界判定用データからブラシの被覆率を取得する。
        const brushCoverage = Array.from(
          { length: span.width },
          (_, i) => boundary.data[start + i * 4 + 3]
        );

        return {
          ...span,
          brushRgba: Array.from(brushColor.data.subarray(start, end)),
          brushCoverage,
        };
      }),
    };
  }

  return {
    prepareScene,
    invalidate,
    getRegionAt,
    isExteriorRegion,
    drawBucket,
    createBrushBoundarySnapshot,
    createBrushColorSnapshot,
    createFreeDrawingFillArea,
  };
}
