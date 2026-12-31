import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { useBucket } from '@/composables/painter/useBucket';
import { drawAction } from '@/utils/drawAction';
import type {
  BrushAction,
  BucketAction,
  BucketFillArea,
  Character,
} from '@/types/painter';

describe('自由描画のバケツ塗り', () => {
  const red = { r: 255, g: 0, b: 0, a: 1 };

  // テスト用のCanvasとバケツ描画処理を生成する
  function createContext(characters: Character[] = []) {
    const canvas = document.createElement('canvas');

    canvas.width = 40;
    canvas.height = 40;

    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Canvasの生成に失敗しました');
    }

    const bucket = useBucket({
      paintCanvasRef: ref(canvas),
      characters,
    });

    bucket.prepareScene();

    return { ctx, bucket };
  }

  // テスト用の塗りつぶし範囲を生成する
  function createArea(): BucketFillArea {
    return {
      spans: [
        { x: 5, y: 5, width: 5 },
        { x: 5, y: 6, width: 5 },
        { x: 5, y: 7, width: 5 },
      ],
      bounds: {
        x: 5,
        y: 5,
        width: 5,
        height: 3,
      },
    };
  }

  // テスト用のバケツアクションを生成する
  function createAction(overrides: Partial<BucketAction> = {}): BucketAction {
    return {
      type: 'bucket',
      startPoint: { x: 7, y: 6 },
      fillColor: red,
      fillArea: createArea(),
      ...overrides,
    };
  }

  // 指定座標のRGBAを取得する
  function getPixel(ctx: CanvasRenderingContext2D, x: number, y: number) {
    return Array.from(ctx.getImageData(x, y, 1, 1).data);
  }

  // 境界データ生成用の線画とCanvasを用意する
  async function createBoundaryContext() {
    const line = document.createElement('canvas');

    line.width = 40;
    line.height = 40;

    const lineCtx = line.getContext('2d');

    if (!lineCtx) {
      throw new Error('線画Canvasの生成に失敗しました');
    }

    // 閉じた四角形の線画を生成する
    lineCtx.fillStyle = '#000000';
    lineCtx.fillRect(5, 5, 10, 10);
    lineCtx.clearRect(6, 6, 8, 8);

    const img = new Image();

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('線画の読み込みに失敗しました'));
      img.src = line.toDataURL();
    });

    return createContext([
      {
        img,
        x: 0,
        y: 0,
        width: 40,
        height: 40,
      },
    ]);
  }

  // テスト用のブラシアクションを生成する
  function createBrushAction(
    overrides: Partial<BrushAction> = {}
  ): BrushAction {
    return {
      type: 'brush',
      points: [
        { x: 20, y: 25 },
        { x: 30, y: 25 },
      ],
      color: red,
      size: 10,
      isEraser: false,
      brushType: 'normal',
      renderVersion: 2,
      ...overrides,
    };
  }

  // 境界画像の指定座標のアルファ値を取得する
  function getBoundaryAlpha(snapshot: ImageData, x: number, y: number) {
    return snapshot.data[(y * snapshot.width + x) * 4 + 3];
  }

  // 半透明のブラシの縁を持つ塗りつぶし範囲を生成する。
  function createFringeArea(): BucketFillArea {
    return {
      ...createArea(),
      fringeSpans: [
        {
          x: 4,
          y: 6,
          width: 1,
          brushRgba: [255, 0, 0, 128],
        },
      ],
    };
  }

  it('確定した塗りつぶし範囲だけを描画できる', () => {
    const { ctx, bucket } = createContext();

    drawAction(ctx, createAction(), bucket.drawBucket);

    expect(getPixel(ctx, 5, 5)).toEqual([255, 0, 0, 255]);
    expect(getPixel(ctx, 7, 6)).toEqual([255, 0, 0, 255]);
    expect(getPixel(ctx, 9, 7)).toEqual([255, 0, 0, 255]);

    // 塗りつぶし範囲外には影響しない
    expect(getPixel(ctx, 4, 6)).toEqual([0, 0, 0, 0]);
    expect(getPixel(ctx, 10, 6)).toEqual([0, 0, 0, 0]);
    expect(getPixel(ctx, 7, 8)).toEqual([0, 0, 0, 0]);
  });

  it('半透明の色で以前の塗りつぶしを置換できる', () => {
    const { ctx, bucket } = createContext();
    const action = createAction();

    drawAction(ctx, action, bucket.drawBucket);

    drawAction(
      ctx,
      {
        ...action,
        fillColor: { r: 0, g: 0, b: 255, a: 0.5 },
      },
      bucket.drawBucket
    );

    const [r, g, b, a] = getPixel(ctx, 7, 6);

    expect(r).toBe(0);
    expect(g).toBe(0);
    expect(b).toBe(255);
    expect(a).toBeGreaterThanOrEqual(127);
    expect(a).toBeLessThanOrEqual(128);
  });

  it('不透明度0の色で指定範囲だけを消去できる', () => {
    const { ctx, bucket } = createContext();

    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 40, 40);

    drawAction(
      ctx,
      createAction({
        fillColor: { r: 0, g: 0, b: 0, a: 0 },
      }),
      bucket.drawBucket
    );

    expect(getPixel(ctx, 7, 6)).toEqual([0, 0, 0, 0]);

    // 消去範囲外の色は維持する
    expect(getPixel(ctx, 4, 6)).toEqual([255, 0, 0, 255]);
    expect(getPixel(ctx, 10, 6)).toEqual([255, 0, 0, 255]);
  });

  it('ズーム・パンを適用した状態で描画できる', () => {
    const { ctx, bucket } = createContext();

    ctx.setTransform(2, 0, 0, 2, 3, 4);

    drawAction(ctx, createAction(), bucket.drawBucket);

    // 基準座標(7, 6) → 表示座標(17, 16)
    expect(getPixel(ctx, 17, 16)).toEqual([255, 0, 0, 255]);

    // 変換前の座標には描画されない
    expect(getPixel(ctx, 7, 6)).toEqual([0, 0, 0, 0]);

    // 描画後もtransformを維持する
    const transform = ctx.getTransform();

    expect(transform.a).toBe(2);
    expect(transform.d).toBe(2);
    expect(transform.e).toBe(3);
    expect(transform.f).toBe(4);
  });

  it('塗りつぶし範囲を持たない旧バケツも描画できる', async () => {
    const line = document.createElement('canvas');

    line.width = 40;
    line.height = 40;

    const lineCtx = line.getContext('2d');

    if (!lineCtx) {
      throw new Error('線画Canvasの生成に失敗しました');
    }

    // 閉じた四角形の線画を生成する
    lineCtx.fillStyle = '#000000';
    lineCtx.fillRect(5, 5, 10, 10);
    lineCtx.clearRect(6, 6, 8, 8);

    const img = new Image();

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('線画の読み込みに失敗しました'));
      img.src = line.toDataURL();
    });

    const { ctx, bucket } = createContext([
      {
        img,
        x: 0,
        y: 0,
        width: 40,
        height: 40,
      },
    ]);

    const action: BucketAction = {
      type: 'bucket',
      startPoint: { x: 8, y: 8 },
      fillColor: red,
    };

    drawAction(ctx, action, bucket.drawBucket);

    // 線画の内側だけを塗りつぶす
    expect(getPixel(ctx, 8, 8)).toEqual([255, 0, 0, 255]);
    expect(getPixel(ctx, 5, 8)).toEqual([0, 0, 0, 0]);
    expect(getPixel(ctx, 20, 20)).toEqual([0, 0, 0, 0]);
  });

  it('描画履歴からふつうブラシの境界を再構築できる', async () => {
    const { bucket } = await createBoundaryContext();

    const snapshot = bucket.createBrushBoundarySnapshot([createBrushAction()]);

    expect(snapshot).not.toBeNull();

    expect(getBoundaryAlpha(snapshot!, 25, 25)).toBe(255);

    // 線画自体はブラシの境界データに含めない
    expect(getBoundaryAlpha(snapshot!, 5, 8)).toBe(0);

    // 描画していない部分は透明のまま
    expect(getBoundaryAlpha(snapshot!, 35, 35)).toBe(0);
  });

  it('まほうブラシと完全透明なブラシは境界に含めない', async () => {
    const { bucket } = await createBoundaryContext();

    const snapshot = bucket.createBrushBoundarySnapshot([
      createBrushAction({
        brushType: 'marker',
      }),
      createBrushAction({
        color: { r: 255, g: 0, b: 0, a: 0 },
      }),
    ]);

    expect(snapshot).not.toBeNull();

    expect(snapshot!.data.every((value) => value === 0)).toBe(true);
  });

  it('消しゴムによる境界の消去を反映する', async () => {
    const { bucket } = await createBoundaryContext();

    const snapshot = bucket.createBrushBoundarySnapshot([
      createBrushAction(),
      createBrushAction({
        isEraser: true,
        size: 20,
        points: [{ x: 25, y: 25 }],
      }),
    ]);

    expect(snapshot).not.toBeNull();

    // 消しゴムで消去した位置
    expect(getBoundaryAlpha(snapshot!, 25, 25)).toBe(0);

    // 消していない境界は維持する
    expect(getBoundaryAlpha(snapshot!, 18, 25)).toBe(255);
    expect(getBoundaryAlpha(snapshot!, 31, 25)).toBe(255);
  });

  it('旧バケツで上書きされたブラシの境界を除去する', async () => {
    const { bucket } = await createBoundaryContext();

    const snapshot = bucket.createBrushBoundarySnapshot([
      createBrushAction(),
      {
        type: 'bucket',
        startPoint: { x: 35, y: 35 },
        fillColor: red,
      },
    ]);

    expect(snapshot).not.toBeNull();

    expect(getBoundaryAlpha(snapshot!, 25, 25)).toBe(0);

    // バケツ自体は新しい境界を作らない
    expect(snapshot!.data.every((value) => value === 0)).toBe(true);
  });

  it('確定した塗りつぶし範囲だけから境界を除去する', async () => {
    const { bucket } = await createBoundaryContext();

    const snapshot = bucket.createBrushBoundarySnapshot([
      createBrushAction({
        points: [
          { x: 7, y: 6 },
          { x: 20, y: 6 },
        ],
      }),
      createAction(),
    ]);

    expect(snapshot).not.toBeNull();

    // 記録された塗りつぶし範囲内
    expect(getBoundaryAlpha(snapshot!, 7, 6)).toBe(0);

    // 塗りつぶし範囲外の境界は維持する
    expect(getBoundaryAlpha(snapshot!, 12, 6)).toBe(255);
    expect(getBoundaryAlpha(snapshot!, 20, 6)).toBe(255);
  });

  it('バケツ操作の後に描いたブラシは境界として残る', async () => {
    const { bucket } = await createBoundaryContext();

    const snapshot = bucket.createBrushBoundarySnapshot([
      {
        type: 'bucket',
        startPoint: { x: 35, y: 35 },
        fillColor: red,
      },
      createBrushAction(),
    ]);

    expect(snapshot).not.toBeNull();

    // 操作順に再構築されていることを確認する
    expect(getBoundaryAlpha(snapshot!, 25, 25)).toBe(255);
    expect(getBoundaryAlpha(snapshot!, 35, 35)).toBe(0);
  });

  it('圧縮済みの境界データに新しい描画履歴を反映できる', async () => {
    const { bucket } = await createBoundaryContext();

    const baseBoundary = new ImageData(40, 40);

    baseBoundary.data.set([0, 0, 0, 255], (35 * 40 + 35) * 4);

    const original = new Uint8ClampedArray(baseBoundary.data);

    const snapshot = bucket.createBrushBoundarySnapshot(
      [createBrushAction()],
      baseBoundary
    );

    expect(snapshot).not.toBeNull();

    // 圧縮済みの境界を維持する
    expect(getBoundaryAlpha(snapshot!, 35, 35)).toBe(255);

    // 新しいブラシの境界も追加する
    expect(getBoundaryAlpha(snapshot!, 25, 25)).toBe(255);

    // 元の圧縮済みデータは変更しない
    expect(baseBoundary.data).toEqual(original);
  });

  it('ブラシ本来の色と不透明度を再構築できる', async () => {
    const { bucket } = await createBoundaryContext();

    const action = createBrushAction({
      color: { r: 255, g: 0, b: 0, a: 0.5 },
    });

    const snapshot = bucket.createBrushColorSnapshot([action]);

    expect(snapshot).not.toBeNull();

    // 実際のブラシ描画結果と比較する
    const { ctx } = createContext();

    drawAction(ctx, action);

    expect(snapshot!.data).toEqual(ctx.getImageData(0, 0, 40, 40).data);

    const alpha = getBoundaryAlpha(snapshot!, 25, 25);

    expect(alpha).toBeGreaterThanOrEqual(127);
    expect(alpha).toBeLessThanOrEqual(128);
  });

  it('まほうブラシの描画色も再構築できる', async () => {
    const { bucket } = await createBoundaryContext();

    const actions = [
      createBrushAction(),
      createBrushAction({
        brushType: 'marker',
        color: { r: 0, g: 0, b: 255, a: 1 },
      }),
    ];

    const snapshot = bucket.createBrushColorSnapshot(actions);

    expect(snapshot).not.toBeNull();

    // 実際の描画順と合成結果が一致することを確認する
    const { ctx } = createContext();

    for (const action of actions) {
      drawAction(ctx, action);
    }

    expect(snapshot!.data).toEqual(ctx.getImageData(0, 0, 40, 40).data);
  });

  it('消しゴムによるブラシ色の消去を反映する', async () => {
    const { bucket } = await createBoundaryContext();

    const snapshot = bucket.createBrushColorSnapshot([
      createBrushAction(),
      createBrushAction({
        isEraser: true,
        size: 20,
        points: [{ x: 25, y: 25 }],
      }),
    ]);

    expect(snapshot).not.toBeNull();

    // 消しゴムで消去した部分
    expect(getBoundaryAlpha(snapshot!, 25, 25)).toBe(0);

    // 消去していない部分
    expect(getBoundaryAlpha(snapshot!, 18, 25)).toBe(255);
    expect(getBoundaryAlpha(snapshot!, 31, 25)).toBe(255);
  });

  it('旧バケツで上書きされたブラシ色を除去する', async () => {
    const { bucket } = await createBoundaryContext();

    const snapshot = bucket.createBrushColorSnapshot([
      createBrushAction(),
      {
        type: 'bucket',
        startPoint: { x: 35, y: 35 },
        fillColor: { r: 0, g: 0, b: 255, a: 1 },
      },
    ]);

    expect(snapshot).not.toBeNull();

    // 上書きされたブラシ色もバケツ色も残さない
    expect(snapshot!.data.every((value) => value === 0)).toBe(true);
  });

  it('確定した塗りつぶし範囲だけからブラシ色を除去する', async () => {
    const { bucket } = await createBoundaryContext();

    const snapshot = bucket.createBrushColorSnapshot([
      createBrushAction({
        points: [
          { x: 7, y: 6 },
          { x: 20, y: 6 },
        ],
      }),
      createAction({
        fillColor: { r: 0, g: 0, b: 255, a: 1 },
      }),
    ]);

    expect(snapshot).not.toBeNull();

    // 塗りつぶし範囲内のブラシ色は除去する
    expect(getBoundaryAlpha(snapshot!, 7, 6)).toBe(0);

    // 塗りつぶし範囲外のブラシ色は維持する
    const index = (6 * snapshot!.width + 12) * 4;

    expect(Array.from(snapshot!.data.slice(index, index + 4))).toEqual([
      255, 0, 0, 255,
    ]);
  });

  it('圧縮済みのブラシ色に新しい描画履歴を反映できる', async () => {
    const { bucket } = await createBoundaryContext();

    const baseBrushColor = new ImageData(40, 40);
    const index = (35 * 40 + 35) * 4;

    baseBrushColor.data.set([0, 0, 255, 255], index);

    const original = new Uint8ClampedArray(baseBrushColor.data);

    const snapshot = bucket.createBrushColorSnapshot(
      [createBrushAction()],
      baseBrushColor
    );

    expect(snapshot).not.toBeNull();

    // 圧縮済みのブラシ色を維持する
    expect(Array.from(snapshot!.data.slice(index, index + 4))).toEqual([
      0, 0, 255, 255,
    ]);

    // 新しいブラシ色も反映する
    const brushIndex = (25 * 40 + 25) * 4;

    expect(
      Array.from(snapshot!.data.slice(brushIndex, brushIndex + 4))
    ).toEqual([255, 0, 0, 255]);

    // 元のデータは変更しない
    expect(baseBrushColor.data).toEqual(original);
  });

  it('ブラシの半透明の縁にバケツ色を補完できる', () => {
    const { ctx, bucket } = createContext();

    drawAction(
      ctx,
      createAction({
        fillArea: createFringeArea(),
        fillColor: { r: 0, g: 0, b: 255, a: 1 },
      }),
      bucket.drawBucket
    );

    // 赤いブラシの縁と青いバケツ色の合成結果
    expect(getPixel(ctx, 4, 6)).toEqual([128, 0, 127, 255]);

    // 通常の塗りつぶし範囲
    expect(getPixel(ctx, 5, 6)).toEqual([0, 0, 255, 255]);

    // 補完範囲外には影響しない
    expect(getPixel(ctx, 3, 6)).toEqual([0, 0, 0, 0]);
    expect(getPixel(ctx, 4, 5)).toEqual([0, 0, 0, 0]);
  });

  it('塗り直しても以前のバケツ色を縁に残さない', () => {
    const { ctx, bucket } = createContext();

    const action = createAction({
      fillArea: createFringeArea(),
      fillColor: { r: 0, g: 0, b: 255, a: 1 },
    });

    drawAction(ctx, action, bucket.drawBucket);

    drawAction(
      ctx,
      {
        ...action,
        fillColor: { r: 0, g: 255, b: 0, a: 1 },
      },
      bucket.drawBucket
    );

    expect(getPixel(ctx, 4, 6)).toEqual([128, 127, 0, 255]);
    expect(getPixel(ctx, 5, 6)).toEqual([0, 255, 0, 255]);
  });

  it('半透明のバケツ色でも正しく縁を合成する', () => {
    const { ctx, bucket } = createContext();

    drawAction(
      ctx,
      createAction({
        fillArea: createFringeArea(),
        fillColor: { r: 0, g: 0, b: 255, a: 0.5 },
      }),
      bucket.drawBucket
    );

    const [r, g, b, a] = getPixel(ctx, 4, 6);

    // Canvasのピクセル値の丸め誤差を考慮する。
    expect(Math.abs(r - 170)).toBeLessThanOrEqual(2);
    expect(g).toBe(0);
    expect(Math.abs(b - 85)).toBeLessThanOrEqual(2);
    expect(Math.abs(a - 192)).toBeLessThanOrEqual(1);
  });

  it('透明色で塗ると縁が元のブラシ色に戻る', () => {
    const { ctx, bucket } = createContext();

    const action = createAction({
      fillArea: createFringeArea(),
      fillColor: { r: 0, g: 0, b: 255, a: 1 },
    });

    drawAction(ctx, action, bucket.drawBucket);

    drawAction(
      ctx,
      {
        ...action,
        fillColor: { r: 0, g: 0, b: 0, a: 0 },
      },
      bucket.drawBucket
    );

    // 元のブラシ色と不透明度を維持する
    expect(getPixel(ctx, 4, 6)).toEqual([255, 0, 0, 128]);

    // 通常の塗りつぶし部分は透明になる
    expect(getPixel(ctx, 5, 6)).toEqual([0, 0, 0, 0]);
  });

  it('縁補完にもズーム・パンが適用される', () => {
    const { ctx, bucket } = createContext();

    ctx.setTransform(2, 0, 0, 2, 3, 4);

    drawAction(
      ctx,
      createAction({
        fillArea: createFringeArea(),
        fillColor: { r: 0, g: 0, b: 255, a: 1 },
      }),
      bucket.drawBucket
    );

    // 基準座標(4, 6) → 表示座標(11, 16)
    expect(getPixel(ctx, 11, 16)).toEqual([128, 0, 127, 255]);

    expect(getPixel(ctx, 4, 6)).toEqual([0, 0, 0, 0]);

    const transform = ctx.getTransform();

    expect(transform.a).toBe(2);
    expect(transform.d).toBe(2);
    expect(transform.e).toBe(3);
    expect(transform.f).toBe(4);
  });

  it('実際のブラシ描画から半透明の縁を取得して補完できる', async () => {
    const { ctx, bucket } = await createBoundaryContext();

    // 小数座標を使用し、アンチエイリアスのある境界を生成する。
    const brush = createBrushAction({
      points: [
        { x: 20.25, y: 20.25 },
        { x: 32.25, y: 20.25 },
        { x: 32.25, y: 32.25 },
        { x: 20.25, y: 32.25 },
        { x: 20.25, y: 20.25 },
      ],
    });

    drawAction(ctx, brush);

    const point = { x: 26, y: 26 };

    const area = bucket.createFreeDrawingFillArea(point, [brush]);

    expect(area).not.toBeNull();
    expect(area?.fringeSpans?.length).toBeGreaterThan(0);

    const span = area!.fringeSpans![0];

    // 補完前のブラシの縁は半透明
    const before = getPixel(ctx, span.x, span.y);

    expect(before[3]).toBeGreaterThan(0);
    expect(before[3]).toBeLessThan(255);

    const action = createAction({
      startPoint: point,
      fillArea: area!,
      fillColor: { r: 0, g: 0, b: 255, a: 1 },
    });

    drawAction(ctx, action, bucket.drawBucket);

    // 補完後は透明部分が残らない
    expect(getPixel(ctx, span.x, span.y)[3]).toBe(255);

    // ブラシの中心は元の色を維持する
    expect(getPixel(ctx, 20, 26)).toEqual([255, 0, 0, 255]);

    // 背景側には色が漏れない
    expect(getPixel(ctx, 16, 26)).toEqual([0, 0, 0, 0]);

    // 縁補完後も境界判定と元のブラシ色を維持する
    const nextArea = bucket.createFreeDrawingFillArea(point, [brush, action]);

    expect(nextArea).toEqual(area);
  });

  it('同じ半透明色では縁と塗りつぶし部分の不透明度が一致する', () => {
    const { ctx, bucket } = createContext();

    const area: BucketFillArea = {
      ...createArea(),
      fringeSpans: [
        {
          x: 4,
          y: 6,
          width: 1,
          brushRgba: [255, 0, 0, 64],
          brushCoverage: [128],
        },
      ],
    };

    drawAction(
      ctx,
      createAction({
        fillArea: area,
        fillColor: { r: 255, g: 0, b: 0, a: 0.5 },
      }),
      bucket.drawBucket
    );

    // 縁と通常の塗りつぶし部分が同じRGBAになる。
    expect(getPixel(ctx, 4, 6)).toEqual(getPixel(ctx, 5, 6));

    expect(getPixel(ctx, 4, 6)).toEqual([255, 0, 0, 128]);
  });

  it('異なる半透明色でも被覆率に応じて自然に合成する', () => {
    const { ctx, bucket } = createContext();

    const area: BucketFillArea = {
      ...createArea(),
      fringeSpans: [
        {
          x: 4,
          y: 6,
          width: 1,
          brushRgba: [255, 0, 0, 64],
          brushCoverage: [128],
        },
      ],
    };

    drawAction(
      ctx,
      createAction({
        fillArea: area,
        fillColor: { r: 0, g: 0, b: 255, a: 0.5 },
      }),
      bucket.drawBucket
    );

    const [r, g, b, a] = getPixel(ctx, 4, 6);

    // Canvasの丸め誤差を考慮する。
    expect(Math.abs(r - 128)).toBeLessThanOrEqual(2);
    expect(g).toBe(0);
    expect(Math.abs(b - 127)).toBeLessThanOrEqual(2);
    expect(Math.abs(a - 128)).toBeLessThanOrEqual(1);
  });

  it('ブラシとバケツの不透明度が異なる場合も被覆率に応じて合成する', () => {
    const { ctx, bucket } = createContext();

    const area: BucketFillArea = {
      ...createArea(),
      fringeSpans: [
        {
          x: 4,
          y: 6,
          width: 1,
          brushRgba: [255, 0, 0, 32],
          brushCoverage: [128],
        },
      ],
    };

    drawAction(
      ctx,
      createAction({
        fillArea: area,
        fillColor: { r: 255, g: 0, b: 0, a: 0.75 },
      }),
      bucket.drawBucket
    );

    // ブラシ25%・バケツ75%・被覆率約50%。
    // 合成結果は不透明度約50%になる。
    const [r, g, b, a] = getPixel(ctx, 4, 6);

    expect(r).toBe(255);
    expect(g).toBe(0);
    expect(b).toBe(0);
    expect(Math.abs(a - 128)).toBeLessThanOrEqual(1);
  });

  it('不透明なブラシでは従来の縁補完結果を維持する', () => {
    const { ctx, bucket } = createContext();

    const area: BucketFillArea = {
      ...createArea(),
      fringeSpans: [
        {
          x: 4,
          y: 6,
          width: 1,
          brushRgba: [255, 0, 0, 128],
          brushCoverage: [128],
        },
      ],
    };

    drawAction(
      ctx,
      createAction({
        fillArea: area,
        fillColor: { r: 0, g: 0, b: 255, a: 1 },
      }),
      bucket.drawBucket
    );

    expect(getPixel(ctx, 4, 6)).toEqual([128, 0, 127, 255]);
  });

  it('実際の半透明ブラシを同じ色で塗ると縁の不透明度が均一になる', async () => {
    const { ctx, bucket } = await createBoundaryContext();

    const color = { r: 255, g: 0, b: 0, a: 0.5 };

    const brush = createBrushAction({
      color,
      points: [
        { x: 20.25, y: 20.25 },
        { x: 32.25, y: 20.25 },
        { x: 32.25, y: 32.25 },
        { x: 20.25, y: 32.25 },
        { x: 20.25, y: 20.25 },
      ],
    });

    drawAction(ctx, brush);

    const point = { x: 26, y: 26 };

    const area = bucket.createFreeDrawingFillArea(point, [brush]);

    expect(area).not.toBeNull();
    expect(area?.fringeSpans?.length).toBeGreaterThan(0);

    drawAction(
      ctx,
      createAction({
        startPoint: point,
        fillArea: area!,
        fillColor: color,
      }),
      bucket.drawBucket
    );

    const fillAlpha = getPixel(ctx, 26, 26)[3];

    // 補完対象のすべてのピクセルを検証する。
    for (const span of area!.fringeSpans!) {
      expect(span.brushCoverage).toHaveLength(span.width);

      for (let i = 0; i < span.width; i++) {
        const alpha = getPixel(ctx, span.x + i, span.y)[3];

        // アンチエイリアスによる丸め誤差を許容する。
        expect(Math.abs(alpha - fillAlpha)).toBeLessThanOrEqual(2);
      }
    }

    // ブラシの中心も同じ不透明度を維持する。
    expect(Math.abs(getPixel(ctx, 20, 26)[3] - fillAlpha)).toBeLessThanOrEqual(
      1
    );

    // 背景側には色が漏れない。
    expect(getPixel(ctx, 16, 26)).toEqual([0, 0, 0, 0]);
  });

  it.each([
    { scale: 0.75, panX: 0.35, panY: 0.45, opacity: 1 },
    { scale: 1.25, panX: -5.35, panY: -5.45, opacity: 1 },
    { scale: 2.4, panX: -40.35, panY: -40.45, opacity: 1 },
    { scale: 0.75, panX: 0.35, panY: 0.45, opacity: 0.5 },
    { scale: 1.25, panX: -5.35, panY: -5.45, opacity: 0.5 },
    { scale: 2.4, panX: -40.35, panY: -40.45, opacity: 0.5 },
  ])(
    '倍率$scale・不透明度$opacityでもブラシとバケツの境目に隙間ができない',
    async ({ scale, panX, panY, opacity }) => {
      const { ctx, bucket } = await createBoundaryContext();

      const color = {
        r: 255,
        g: 0,
        b: 0,
        a: opacity,
      };

      const brush = createBrushAction({
        color,
        points: [
          { x: 20.25, y: 20.25 },
          { x: 32.25, y: 20.25 },
          { x: 32.25, y: 32.25 },
          { x: 20.25, y: 32.25 },
          { x: 20.25, y: 20.25 },
        ],
      });

      const point = { x: 26, y: 26 };

      const area = bucket.createFreeDrawingFillArea(point, [brush]);

      expect(area).not.toBeNull();
      expect(area?.fringeSpans?.length).toBeGreaterThan(0);

      // 小数倍率・小数座標での再描画を再現する。
      ctx.setTransform(scale, 0, 0, scale, panX, panY);

      drawAction(ctx, brush);

      drawAction(
        ctx,
        createAction({
          startPoint: point,
          fillArea: area!,
          fillColor: color,
        }),
        bucket.drawBucket
      );

      const expectedAlpha = Math.round(opacity * 255);

      // ブラシの中心線から図形の内側までを検証する。
      // 外周のアンチエイリアスは検証対象に含めない。
      const left = Math.ceil(20.25 * scale + panX);
      const right = Math.floor(32.25 * scale + panX);
      const top = Math.ceil(20.25 * scale + panY);
      const bottom = Math.floor(32.25 * scale + panY);

      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const alpha = getPixel(ctx, x, y)[3];

          // 隙間や不自然な不透明度の変化を検出する。
          expect(
            Math.abs(alpha - expectedAlpha),
            `座標(${x}, ${y}): alpha=${alpha}`
          ).toBeLessThanOrEqual(2);
        }
      }
    }
  );

  it.each([
    { scale: 1, panX: 0, panY: 0 },
    { scale: 1, panX: 0.35, panY: 0.45 },
    { scale: 0.75, panX: 0.35, panY: 0.45 },
    { scale: 1.25, panX: -5.35, panY: -5.45 },
    { scale: 2.4, panX: -43.35, panY: -43.45 },
  ])(
    '細いブラシで描いた楕円の境界に隙間ができない %j',
    async ({ scale, panX, panY }) => {
      const { ctx, bucket } = await createBoundaryContext();

      const color = {
        r: 165,
        g: 120,
        b: 245,
        a: 0.5,
      };

      const center = { x: 26.25, y: 26.25 };
      const rx = 8;
      const ry = 6;

      // 細いブラシで閉じた楕円を描く。
      const points = Array.from({ length: 121 }, (_, i) => {
        const angle = (i / 120) * Math.PI * 2;

        return {
          x: center.x + Math.cos(angle) * rx,
          y: center.y + Math.sin(angle) * ry,
        };
      });

      const brush = createBrushAction({
        size: 5,
        color,
        points,
      });

      const area = bucket.createFreeDrawingFillArea(center, [brush]);

      expect(area).not.toBeNull();
      expect(area?.fringeSpans?.length).toBeGreaterThan(0);

      ctx.setTransform(scale, 0, 0, scale, panX, panY);

      drawAction(ctx, brush);

      drawAction(
        ctx,
        createAction({
          startPoint: center,
          fillArea: area!,
          fillColor: color,
        }),
        bucket.drawBucket
      );

      const expectedAlpha = Math.round(color.a * 255);

      // 楕円の中心線より内側の全ピクセルを検証する。
      for (let y = 0; y < ctx.canvas.height; y++) {
        for (let x = 0; x < ctx.canvas.width; x++) {
          const wx = (x + 0.5 - panX) / scale;
          const wy = (y + 0.5 - panY) / scale;

          const distance =
            ((wx - center.x) / rx) ** 2 + ((wy - center.y) / ry) ** 2;

          if (distance > 1) continue;

          const alpha = getPixel(ctx, x, y)[3];

          expect(
            Math.abs(alpha - expectedAlpha),
            `座標(${x}, ${y}): alpha=${alpha}`
          ).toBeLessThanOrEqual(2);
        }
      }
    }
  );
});
