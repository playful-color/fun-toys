/**
 * 【バケツ塗り制御 Composable】
 * 線画の領域判定・描画パスの生成・塗りつぶし処理を管理する。
 *
 * NOTE:
 * - ズーム・パンの影響を受けない基準座標で領域を分割する。
 * - 領域ごとの描画パスをPath2Dとしてキャッシュし、再描画時に再利用する。
 * - 描画履歴の登録はusePainter側で行い、本モジュールは領域判定と描画を担当する。
 * - 線画の変更時に領域キャッシュを初期化する。
 */

import type { Ref } from 'vue';
import type { Character, Color, Point } from '@/types/painter';
import { rgbaToString } from '@/utils/colorUtils';
import { createBucketRegions } from '@/utils/bucketRegions';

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
  const paths = new Map<number, RegionPath>();

  function invalidate(): void {
    sceneReady = false;
    regions = null;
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
    regions = createBucketRegions(
      ctx.getImageData(0, 0, line.width, line.height)
    );
    return regions;
  }

  function getRegionAt(point: Point): number | null {
    return getRegions()?.getRegionAt(point) ?? null;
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

  /** drawAction から呼ぶ描画専用 API。現在の transform をそのまま利用。 */
  function drawBucket(
    x: number,
    y: number,
    color: Color,
    targetCtx?: CanvasRenderingContext2D
  ): void {
    if (!color || ![color.r, color.g, color.b, color.a].every(Number.isFinite))
      return;
    const ctx = targetCtx ?? paintCanvasRef.value?.getContext('2d');
    if (!ctx) return;
    const region = getPath({ x, y });
    if (!region) return;
    const a = Math.round(Math.max(0, Math.min(1, color.a)) * 255) / 255;
    const channel = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    // 半透明の色でも以前のブラシ・バケツ色を残さず置換する。
    if (a < 1) {
      ctx.save();
      ctx.clip(region.path);
      const b = region.bounds;
      ctx.clearRect(b.x, b.y, b.width, b.height);
      ctx.restore();
    }
    if (a > 0) {
      ctx.fillStyle = rgbaToString({
        r: channel(color.r),
        g: channel(color.g),
        b: channel(color.b),
        a,
      });
      ctx.fill(region.path);
    }
    ctx.restore();
  }

  return { prepareScene, invalidate, getRegionAt, drawBucket };
}
