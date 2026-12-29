/**
 * 【バケツ塗り領域解析ユーティリティ】
 * 線画のピクセルデータから連結領域を抽出し、
 * 塗りつぶし対象の判定とピクセルの更新を行う。
 *
 * NOTE:
 * - 線画のアルファ値を基準に境界を判定する。
 * - 4方向探索によって連結領域を分割し、領域IDを割り当てる。
 * - 半透明の境界を補完し、線画と塗りの間に隙間が生じるのを抑える。
 * - 塗りレイヤーの色は境界判定に使用しない。
 * - 描画履歴やUIの状態管理から独立した処理とする。
 * - Canvasの端につながる領域を線画の外側として識別する。
 */

import type { Color, Point } from '@/types/painter';

// ズーム・パンを適用していない固定座標の RGBA データ。
interface PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface BucketFillResult {
  regionId: number;
  changedPixels: number;
  dirtyRect: { x: number; y: number; width: number; height: number };
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** 線画だけを使う領域キャッシュ。塗りレイヤーの色は境界判定に使わない。 */
export function createBucketRegions(line: PixelBuffer, alphaThreshold = 64) {
  const { width, height, data } = line;
  const count = width * height;
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    !Number.isSafeInteger(count) ||
    data.length !== count * 4
  ) {
    throw new RangeError('Invalid line buffer');
  }
  if (
    !Number.isInteger(alphaThreshold) ||
    alphaThreshold < 1 ||
    alphaThreshold > 255
  ) {
    throw new RangeError('Invalid alpha threshold');
  }

  // 0: 未探索、-1: 線画の壁、正数: 連結領域ID。
  const labels = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    if (data[i * 4 + 3] >= alphaThreshold) labels[i] = -1;
  }
  const queue = new Int32Array(count);
  const bounds: Bounds[] = [];
  const exteriorRegions = new Set<number>();
  let regionCount = 0;

  // 4方向探索。キューに入れる時点でIDを付け、重複追加を防止。
  for (let start = 0; start < count; start++) {
    if (labels[start] !== 0) continue;
    const id = ++regionCount;
    let head = 0;
    let tail = 0;
    const box: Bounds = { minX: width, minY: height, maxX: -1, maxY: -1 };
    const enqueue = (index: number) => {
      if (labels[index] !== 0) return;
      labels[index] = id;
      queue[tail++] = index;
    };
    enqueue(start);
    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const y = Math.floor(index / width);
      box.minX = Math.min(box.minX, x);
      box.maxX = Math.max(box.maxX, x);
      box.minY = Math.min(box.minY, y);
      box.maxY = Math.max(box.maxY, y);
      if (x > 0) enqueue(index - 1);
      if (x + 1 < width) enqueue(index + 1);
      if (y > 0) enqueue(index - width);
      if (y + 1 < height) enqueue(index + width);
    }
    bounds[id] = box;
    // Canvasの端につながっている領域を外側として記録する。
    if (
      box.minX === 0 ||
      box.minY === 0 ||
      box.maxX === width - 1 ||
      box.maxY === height - 1
    ) {
      exteriorRegions.add(id);
    }
  }

  // 半透明の縁を1pxだけ補完する。探索時のlabelsは変更しない。
  // 隣接領域が複数ある場合は補完しない（薄い境界をまたがない）。
  // 線画は上のレイヤーに描くため、塗り側のalphaを線画alphaで減衰させない。
  const fringe = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    if (labels[i] !== -1 || data[i * 4 + 3] === 255) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    let owner = 0;
    const consider = (neighbor: number) => {
      const id = labels[neighbor];
      if (id > 0) owner = owner === 0 || owner === id ? id : -1;
    };
    if (x > 0) consider(i - 1);
    if (x + 1 < width) consider(i + 1);
    if (y > 0) consider(i - width);
    if (y + 1 < height) consider(i + width);
    if (owner <= 0) continue;
    fringe[i] = owner;
    const box = bounds[owner];
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, y);
    box.maxY = Math.max(box.maxY, y);
  }

  // クリック/タップ位置の判定は元の領域のみ。線上・範囲外は無操作。
  function getRegionAt(point: Point): number | null {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
    const x = Math.floor(point.x);
    const y = Math.floor(point.y);
    if (x < 0 || y < 0 || x >= width || y >= height) return null;
    const id = labels[y * width + x];
    return id > 0 ? id : null;
  }

  /** 指定座標が線画の外側の領域に属するか判定する。 */
  function isExteriorRegion(point: Point): boolean {
    const id = getRegionAt(point);
    return id !== null && exteriorRegions.has(id);
  }

  /** 同じ基準座標・同じサイズの塗りバッファに直接上書き。履歴操作はしない。 */
  function fillRegion(
    paint: PixelBuffer,
    point: Point,
    color: Color
  ): BucketFillResult | null {
    if (
      paint.width !== width ||
      paint.height !== height ||
      paint.data.length !== count * 4
    ) {
      throw new RangeError('Line and paint buffers must have the same size');
    }
    if (![color.r, color.g, color.b, color.a].every(Number.isFinite))
      return null;
    const id = getRegionAt(point);
    if (id === null) return null;
    const { minX, minY, maxX, maxY } = bounds[id];
    const channel = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
    const a = channel(color.a * 255);
    // alpha=0は透明に置換する。透明ピクセルのRGBも0に統一。
    const r = a === 0 ? 0 : channel(color.r);
    const g = a === 0 ? 0 : channel(color.g);
    const b = a === 0 ? 0 : channel(color.b);
    const dst = paint.data;
    let changedPixels = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const i = y * width + x;
        if (labels[i] !== id && fringe[i] !== id) continue;
        const k = i * 4;
        if (
          dst[k] === r &&
          dst[k + 1] === g &&
          dst[k + 2] === b &&
          dst[k + 3] === a
        )
          continue;
        dst[k] = r;
        dst[k + 1] = g;
        dst[k + 2] = b;
        dst[k + 3] = a;
        changedPixels++;
      }
    }
    return {
      regionId: id,
      changedPixels,
      dirtyRect: {
        x: minX,
        y: minY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
      },
    };
  }

  return {
    width,
    height,
    regionCount,
    getRegionAt,
    isExteriorRegion,
    fillRegion,
  };
}
