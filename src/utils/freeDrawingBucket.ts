/**
 * 【自由描画のバケツ領域解析ユーティリティ】
 * 線画とブラシの境界データを合成し、
 * 自由に描いた絵の塗りつぶし領域を生成する。
 *
 * NOTE:
 * - ズーム・パンを適用していない基準座標を使用する。
 * - 元の線画・ブラシ境界データは変更しない。
 * - ブラシの境界は不透明な壁として扱う。
 * - 領域分割には既存のbucketRegionsを再利用する。
 * - 線画の外側に対する塗りつぶしで使用する。
 * - 塗りつぶし領域を横方向の連続したピクセル範囲として取得する。
 * - ブラシの半透明の縁は通常の塗りつぶし範囲と分けて取得する。
 * - 複数の領域に接する縁は補完対象外とし、色の漏れを防ぐ。
 * - 斜め方向に接する縁も補完し、角の補完漏れを防ぐ。
 */

import { createBucketRegions } from '@/utils/bucketRegions';
import type { Point, BucketFillArea, BucketFillSpan } from '@/types/painter';

interface PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** 線画とブラシの境界を組み合わせた領域を生成する。 */
export function createFreeDrawingBucketRegions(
  line: PixelBuffer,
  brushBoundary: PixelBuffer
) {
  if (
    line.width !== brushBoundary.width ||
    line.height !== brushBoundary.height ||
    line.data.length !== brushBoundary.data.length
  ) {
    throw new RangeError(
      'Line and brush boundary buffers must have the same size'
    );
  }

  // 元の線画データを変更しないようにコピーする。
  const data = new Uint8ClampedArray(line.data);

  // ブラシの境界を不透明な壁として合成する。
  for (let i = 3; i < data.length; i += 4) {
    if (brushBoundary.data[i] > 0) {
      data[i] = 255;
    }
  }

  return createBucketRegions({
    width: line.width,
    height: line.height,
    data,
  });
}

/** 指定座標の塗りつぶし範囲を生成する。 */
export function createBucketFillArea(
  regions: ReturnType<typeof createBucketRegions>,
  point: Point
): BucketFillArea | null {
  const { width, height } = regions;

  // 領域判定結果から塗りつぶしマスクを生成する。
  const mask = {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  };

  const result = regions.fillRegion(mask, point, {
    r: 255,
    g: 255,
    b: 255,
    a: 1,
  });

  if (!result) return null;

  const bounds = result.dirtyRect;
  const spans: BucketFillSpan[] = [];

  // 横方向に連続したピクセルを1つの範囲にまとめる。
  for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
    let x = bounds.x;
    const end = bounds.x + bounds.width;

    while (x < end) {
      if (!mask.data[(y * width + x) * 4 + 3]) {
        x++;
        continue;
      }

      const start = x++;

      while (x < end && mask.data[(y * width + x) * 4 + 3]) {
        x++;
      }

      spans.push({
        x: start,
        y,
        width: x - start,
      });
    }
  }

  return { spans, bounds };
}

/** 塗りつぶし領域に接するブラシの半透明の縁を取得する。 */
export function createBrushFringeSpans(
  regions: ReturnType<typeof createBucketRegions>,
  point: Point,
  brushBoundary: PixelBuffer
): BucketFillSpan[] {
  const { width, height } = regions;

  if (
    brushBoundary.width !== width ||
    brushBoundary.height !== height ||
    brushBoundary.data.length !== width * height * 4
  ) {
    throw new RangeError(
      'Region and brush boundary buffers must have the same size'
    );
  }

  const id = regions.getRegionAt(point);

  if (id === null) return [];

  const spans: BucketFillSpan[] = [];

  // 半透明の縁が指定領域だけに接しているか判定する。
  function isFringe(x: number, y: number): boolean {
    const alpha = brushBoundary.data[(y * width + x) * 4 + 3];

    if (alpha === 0 || alpha === 255) return false;

    const neighbors = [
      regions.getRegionAt({ x: x - 1, y }),
      regions.getRegionAt({ x: x + 1, y }),
      regions.getRegionAt({ x, y: y - 1 }),
      regions.getRegionAt({ x, y: y + 1 }),
      regions.getRegionAt({ x: x - 1, y: y - 1 }),
      regions.getRegionAt({ x: x + 1, y: y - 1 }),
      regions.getRegionAt({ x: x - 1, y: y + 1 }),
      regions.getRegionAt({ x: x + 1, y: y + 1 }),
    ];

    // 指定領域に接していない縁は対象外。
    if (!neighbors.includes(id)) return false;

    // 他の領域にも接している縁は補完しない。
    return neighbors.every((neighbor) => neighbor === null || neighbor === id);
  }

  // 横方向に連続した補完範囲をまとめる。
  for (let y = 0; y < height; y++) {
    let x = 0;

    while (x < width) {
      if (!isFringe(x, y)) {
        x++;
        continue;
      }

      const start = x++;

      while (x < width && isFringe(x, y)) {
        x++;
      }

      spans.push({
        x: start,
        y,
        width: x - start,
      });
    }
  }

  return spans;
}

/** 縁に隣接する、他の領域に接していない完全被覆ピクセルを取得する。 */
export function createBrushJoinSpans(
  regions: ReturnType<typeof createBucketRegions>,
  point: Point,
  boundary: PixelBuffer,
  fringeSpans: BucketFillSpan[]
): BucketFillSpan[] {
  const { width, height } = boundary;
  const id = regions.getRegionAt(point);
  if (id === null) return [];

  const pixels = new Set<number>();
  for (const span of fringeSpans) {
    for (let y = Math.max(0, span.y - 1); y <= Math.min(height - 1, span.y + 1); y++) {
      for (let x = Math.max(0, span.x - 1); x <= Math.min(width - 1, span.x + span.width); x++) {
        const index = y * width + x;
        if (boundary.data[index * 4 + 3] !== 255 || pixels.has(index)) continue;

        let safe = true;
        for (let dy = -1; dy <= 1 && safe; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const neighbor = regions.getRegionAt({ x: x + dx, y: y + dy });
            if (neighbor !== null && neighbor !== id) {
              safe = false;
              break;
            }
          }
        }
        if (safe) pixels.add(index);
      }
    }
  }

  const spans: BucketFillSpan[] = [];
  for (const index of [...pixels].sort((a, b) => a - b)) {
    const x = index % width;
    const y = Math.floor(index / width);
    const last = spans[spans.length - 1];
    if (last && last.y === y && last.x + last.width === x) last.width++;
    else spans.push({ x, y, width: 1 });
  }
  return spans;
}
