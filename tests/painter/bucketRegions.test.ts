import { describe, expect, it } from 'vitest';
import { createBucketRegions } from '@/utils/bucketRegions';

describe('バケツの領域判定', () => {
  // テスト用の画像サイズ
  const width = 5;
  const height = 3;

  const red = { r: 255, g: 0, b: 0, a: 1 };
  const blue = { r: 0, g: 0, b: 255, a: 1 };

  // テスト用の透明なピクセルデータを作成
  function createBuffer() {
    return {
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    };
  }

  // 中央に縦の境界線を持つ線画を作成
  function createLine() {
    const line = createBuffer();

    for (let y = 0; y < height; y++) {
      const index = (y * width + 2) * 4;

      // アルファ値を255にして不透明な線を作る
      line.data[index + 3] = 255;
    }

    return line;
  }

  // 指定座標のRGBAを取得
  function getPixel(
    buffer: ReturnType<typeof createBuffer>,
    x: number,
    y: number
  ) {
    const index = (y * width + x) * 4;

    return Array.from(buffer.data.slice(index, index + 4));
  }

  it('線画で区切られた領域を識別できる', () => {
    const regions = createBucketRegions(createLine());

    expect(regions.regionCount).toBe(2);

    const left = regions.getRegionAt({ x: 0, y: 1 });
    const right = regions.getRegionAt({ x: 4, y: 1 });

    expect(left).not.toBeNull();
    expect(right).not.toBeNull();
    expect(left).not.toBe(right);
  });

  it('線画の境界を越えて色が漏れない', () => {
    const regions = createBucketRegions(createLine());
    const paint = createBuffer();

    regions.fillRegion(paint, { x: 0, y: 1 }, red);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        expect(getPixel(paint, x, y)).toEqual(
          x < 2 ? [255, 0, 0, 255] : [0, 0, 0, 0]
        );
      }
    }
  });

  it('同じ領域を別の色で塗り直せる', () => {
    const regions = createBucketRegions(createLine());
    const paint = createBuffer();

    regions.fillRegion(paint, { x: 0, y: 1 }, red);
    regions.fillRegion(paint, { x: 0, y: 1 }, blue);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < 2; x++) {
        expect(getPixel(paint, x, y)).toEqual([0, 0, 255, 255]);
      }
    }
  });

  it('線画の上では塗りつぶされない', () => {
    const regions = createBucketRegions(createLine());
    const paint = createBuffer();

    const result = regions.fillRegion(paint, { x: 2, y: 1 }, red);

    expect(result).toBeNull();
    expect(paint.data.every((value) => value === 0)).toBe(true);
  });

  it('描画範囲外では塗りつぶされない', () => {
    const regions = createBucketRegions(createLine());
    const paint = createBuffer();

    const result = regions.fillRegion(paint, { x: -1, y: 0 }, red);

    expect(result).toBeNull();
    expect(paint.data.every((value) => value === 0)).toBe(true);
  });

  it('閉じた線画の内側と外側を判定できる', () => {
    const line = {
      width: 5,
      height: 5,
      data: new Uint8ClampedArray(5 * 5 * 4),
    };

    // 中央に閉じた四角形を作る
    for (let y = 1; y <= 3; y++) {
      for (let x = 1; x <= 3; x++) {
        if (x === 1 || x === 3 || y === 1 || y === 3) {
          line.data[(y * line.width + x) * 4 + 3] = 255;
        }
      }
    }

    const regions = createBucketRegions(line);

    expect(regions.isExteriorRegion({ x: 0, y: 0 })).toBe(true);
    expect(regions.isExteriorRegion({ x: 2, y: 2 })).toBe(false);
  });

  it('Canvasの端につながる複数の領域を外側と判定できる', () => {
    const regions = createBucketRegions(createLine());

    expect(regions.isExteriorRegion({ x: 0, y: 1 })).toBe(true);
    expect(regions.isExteriorRegion({ x: 4, y: 1 })).toBe(true);
  });

  it('線上や範囲外の座標を外側と判定しない', () => {
    const regions = createBucketRegions(createLine());

    expect(regions.isExteriorRegion({ x: 2, y: 1 })).toBe(false);
    expect(regions.isExteriorRegion({ x: -1, y: 0 })).toBe(false);
    expect(regions.isExteriorRegion({ x: width, y: 0 })).toBe(false);
    expect(regions.isExteriorRegion({ x: 0, y: height })).toBe(false);
    expect(regions.isExteriorRegion({ x: NaN, y: 0 })).toBe(false);
  });

  it('半透明の縁がCanvasの端に接していても内側の判定を維持する', () => {
    const line = createBuffer();

    for (let y = 0; y < height; y++) {
      for (let x = 1; x <= 3; x++) {
        if (x === 1 || x === 3 || y === 0 || y === 2) {
          line.data[(y * width + x) * 4 + 3] = 128;
        }
      }
    }

    const regions = createBucketRegions(line);

    expect(regions.isExteriorRegion({ x: 2, y: 1 })).toBe(false);
    expect(regions.isExteriorRegion({ x: 0, y: 1 })).toBe(true);
  });
});
