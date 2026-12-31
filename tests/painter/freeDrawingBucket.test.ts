import { describe, expect, it } from 'vitest';
import {
  createFreeDrawingBucketRegions,
  createBucketFillArea,
  createBrushFringeSpans,
} from '@/utils/freeDrawingBucket';

describe('自由描画のバケツ領域判定', () => {
  const width = 15;
  const height = 9;

  const red = { r: 255, g: 0, b: 0, a: 1 };
  const blue = { r: 0, g: 0, b: 255, a: 1 };

  // テスト用の透明なピクセルデータを生成する
  function createBuffer() {
    return {
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    };
  }

  // 閉じた四角形の境界を生成する
  function drawRectangle(
    buffer: ReturnType<typeof createBuffer>,
    left: number,
    top: number,
    right: number,
    bottom: number,
    alpha = 255
  ) {
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        if (x === left || x === right || y === top || y === bottom) {
          buffer.data[(y * width + x) * 4 + 3] = alpha;
        }
      }
    }
  }

  // 指定座標のRGBAを取得する
  function getPixel(
    buffer: ReturnType<typeof createBuffer>,
    x: number,
    y: number
  ) {
    const index = (y * width + x) * 4;

    return Array.from(buffer.data.slice(index, index + 4));
  }

  // 左側に線画、右側に自由描画の境界を生成する
  function createScene() {
    const line = createBuffer();
    const boundary = createBuffer();

    drawRectangle(line, 1, 2, 5, 6);
    drawRectangle(boundary, 9, 2, 13, 6);

    return { line, boundary };
  }

  it('線画・自由描画・背景を別々の領域として識別できる', () => {
    const { line, boundary } = createScene();

    const regions = createFreeDrawingBucketRegions(line, boundary);

    expect(regions.regionCount).toBe(3);

    const character = regions.getRegionAt({ x: 3, y: 4 });
    const drawing = regions.getRegionAt({ x: 11, y: 4 });
    const background = regions.getRegionAt({ x: 7, y: 4 });

    expect(character).not.toBeNull();
    expect(drawing).not.toBeNull();
    expect(background).not.toBeNull();

    expect(new Set([character, drawing, background]).size).toBe(3);
  });

  it('自由に描いた絵の内側だけを塗りつぶせる', () => {
    const { line, boundary } = createScene();
    const paint = createBuffer();

    const regions = createFreeDrawingBucketRegions(line, boundary);

    regions.fillRegion(paint, { x: 11, y: 4 }, red);

    expect(getPixel(paint, 11, 4)).toEqual([255, 0, 0, 255]);

    // ブラシの境界・背景・線画の内側は塗らない
    expect(getPixel(paint, 9, 4)).toEqual([0, 0, 0, 0]);
    expect(getPixel(paint, 7, 4)).toEqual([0, 0, 0, 0]);
    expect(getPixel(paint, 3, 4)).toEqual([0, 0, 0, 0]);
  });

  it('背景を塗りつぶしても自由描画の内側と境界を維持する', () => {
    const { line, boundary } = createScene();
    const paint = createBuffer();

    const regions = createFreeDrawingBucketRegions(line, boundary);

    // 自由描画の内側を先に塗る
    regions.fillRegion(paint, { x: 11, y: 4 }, red);

    // ブラシの境界を模した描画データ
    paint.data.set([0, 0, 0, 255], (4 * width + 9) * 4);

    // 背景を別の色で塗る
    regions.fillRegion(paint, { x: 7, y: 4 }, blue);

    expect(getPixel(paint, 7, 4)).toEqual([0, 0, 255, 255]);
    expect(getPixel(paint, 11, 4)).toEqual([255, 0, 0, 255]);
    expect(getPixel(paint, 9, 4)).toEqual([0, 0, 0, 255]);
    expect(getPixel(paint, 3, 4)).toEqual([0, 0, 0, 0]);
  });

  it('半透明の境界も不透明な壁として扱う', () => {
    const line = createBuffer();
    const boundary = createBuffer();

    drawRectangle(boundary, 9, 2, 13, 6, 1);

    const regions = createFreeDrawingBucketRegions(line, boundary);

    expect(regions.regionCount).toBe(2);
    expect(regions.getRegionAt({ x: 9, y: 4 })).toBeNull();

    expect(regions.getRegionAt({ x: 11, y: 4 })).not.toBe(
      regions.getRegionAt({ x: 7, y: 4 })
    );
  });

  it('境界の一部が消去されると内側と外側がつながる', () => {
    const { line, boundary } = createScene();

    // 四角形の左側の境界を一部消去する
    boundary.data[(4 * width + 9) * 4 + 3] = 0;

    const regions = createFreeDrawingBucketRegions(line, boundary);

    expect(regions.regionCount).toBe(2);

    expect(regions.getRegionAt({ x: 11, y: 4 })).toBe(
      regions.getRegionAt({ x: 7, y: 4 })
    );
  });

  it('合成処理によって元の境界データを変更しない', () => {
    const { line, boundary } = createScene();

    const originalLine = new Uint8ClampedArray(line.data);
    const originalBoundary = new Uint8ClampedArray(boundary.data);

    createFreeDrawingBucketRegions(line, boundary);

    expect(line.data).toEqual(originalLine);
    expect(boundary.data).toEqual(originalBoundary);
  });

  it('異なるサイズの境界データは合成できない', () => {
    const line = createBuffer();

    const boundary = {
      width: 5,
      height: 5,
      data: new Uint8ClampedArray(5 * 5 * 4),
    };

    expect(() => createFreeDrawingBucketRegions(line, boundary)).toThrow(
      RangeError
    );
  });

  it('塗りつぶし領域を横方向の連続した範囲に変換できる', () => {
    const { line, boundary } = createScene();

    const regions = createFreeDrawingBucketRegions(line, boundary);

    const area = createBucketFillArea(regions, {
      x: 11,
      y: 4,
    });

    expect(area).toEqual({
      spans: [
        { x: 10, y: 3, width: 3 },
        { x: 10, y: 4, width: 3 },
        { x: 10, y: 5, width: 3 },
      ],
      bounds: {
        x: 10,
        y: 3,
        width: 3,
        height: 3,
      },
    });
  });

  it('背景の塗りつぶし範囲から線画と自由描画を除外する', () => {
    const { line, boundary } = createScene();

    const regions = createFreeDrawingBucketRegions(line, boundary);

    const area = createBucketFillArea(regions, {
      x: 7,
      y: 4,
    });

    expect(area).not.toBeNull();

    // 線画と自由描画によって分割された横方向の範囲
    expect(area?.spans.filter((span) => span.y === 4)).toEqual([
      { x: 0, y: 4, width: 1 },
      { x: 6, y: 4, width: 3 },
      { x: 14, y: 4, width: 1 },
    ]);

    expect(area?.bounds).toEqual({
      x: 0,
      y: 0,
      width,
      height,
    });
  });

  it('生成した塗りつぶし範囲から元の領域を再現できる', () => {
    const { line, boundary } = createScene();

    // 線画の半透明の縁補完も検証対象に含める
    line.data[(4 * width + 7) * 4 + 3] = 128;

    const regions = createFreeDrawingBucketRegions(line, boundary);

    const point = { x: 0, y: 0 };
    const expected = createBuffer();
    const actual = createBuffer();

    regions.fillRegion(expected, point, red);

    const area = createBucketFillArea(regions, point);

    expect(area).not.toBeNull();

    for (const span of area!.spans) {
      for (let x = span.x; x < span.x + span.width; x++) {
        actual.data.set([255, 0, 0, 255], (span.y * width + x) * 4);
      }
    }

    expect(actual.data).toEqual(expected.data);
  });

  it('境界上や範囲外では塗りつぶし範囲を生成しない', () => {
    const { line, boundary } = createScene();

    const regions = createFreeDrawingBucketRegions(line, boundary);

    // 線画の境界上
    expect(createBucketFillArea(regions, { x: 1, y: 4 })).toBeNull();

    // ブラシの境界上
    expect(createBucketFillArea(regions, { x: 9, y: 4 })).toBeNull();

    // Canvasの範囲外
    expect(createBucketFillArea(regions, { x: -1, y: 4 })).toBeNull();

    expect(createBucketFillArea(regions, { x: width, y: 4 })).toBeNull();
  });

  it('自由描画の内側に接する半透明の縁を取得できる', () => {
    const { line, boundary } = createScene();

    // ブラシの内側に半透明の縁を追加する
    boundary.data[(4 * width + 10) * 4 + 3] = 128;

    // ブラシの外側にも半透明の縁を追加する
    boundary.data[(4 * width + 8) * 4 + 3] = 128;

    const regions = createFreeDrawingBucketRegions(line, boundary);

    const spans = createBrushFringeSpans(regions, { x: 11, y: 4 }, boundary);

    // 内側の縁だけを取得する
    expect(spans).toEqual([{ x: 10, y: 4, width: 1 }]);
  });

  it('背景に接する半透明の縁だけを取得できる', () => {
    const { line, boundary } = createScene();

    boundary.data[(4 * width + 10) * 4 + 3] = 128;
    boundary.data[(4 * width + 8) * 4 + 3] = 128;

    const regions = createFreeDrawingBucketRegions(line, boundary);

    const spans = createBrushFringeSpans(regions, { x: 7, y: 4 }, boundary);

    // 外側の縁だけを取得する
    expect(spans).toEqual([{ x: 8, y: 4, width: 1 }]);
  });

  it('複数の領域に接する半透明の境界は補完しない', () => {
    const { line, boundary } = createScene();

    // 内側と背景の両方に接する境界を半透明にする
    boundary.data[(4 * width + 9) * 4 + 3] = 128;

    const regions = createFreeDrawingBucketRegions(line, boundary);

    expect(createBrushFringeSpans(regions, { x: 11, y: 4 }, boundary)).toEqual(
      []
    );

    expect(createBrushFringeSpans(regions, { x: 7, y: 4 }, boundary)).toEqual(
      []
    );
  });

  it('完全に不透明な境界と透明な部分は補完しない', () => {
    const { line, boundary } = createScene();

    const regions = createFreeDrawingBucketRegions(line, boundary);

    expect(createBrushFringeSpans(regions, { x: 11, y: 4 }, boundary)).toEqual(
      []
    );

    expect(createBrushFringeSpans(regions, { x: 7, y: 4 }, boundary)).toEqual(
      []
    );
  });

  it('境界上や範囲外では縁補完の範囲を生成しない', () => {
    const { line, boundary } = createScene();

    boundary.data[(4 * width + 10) * 4 + 3] = 128;

    const regions = createFreeDrawingBucketRegions(line, boundary);

    expect(createBrushFringeSpans(regions, { x: 9, y: 4 }, boundary)).toEqual(
      []
    );

    expect(createBrushFringeSpans(regions, { x: -1, y: 4 }, boundary)).toEqual(
      []
    );
  });
});
