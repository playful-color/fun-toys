import { describe, expect, it } from 'vitest';
import { drawAction } from '@/utils/drawAction';
import type { BrushAction } from '@/types/painter';

describe('Canvasの描画処理', () => {
  // テスト用のCanvasを生成する
  function createContext() {
    const canvas = document.createElement('canvas');

    canvas.width = 100;
    canvas.height = 100;

    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Canvasの生成に失敗しました');
    }

    return ctx;
  }

  // テスト用のブラシアクションを生成する
  function createAction(overrides: Partial<BrushAction> = {}): BrushAction {
    return {
      type: 'brush',
      points: [
        { x: 20, y: 50 },
        { x: 50, y: 50 },
        { x: 80, y: 50 },
      ],
      color: { r: 255, g: 0, b: 0, a: 1 },
      size: 20,
      isEraser: false,
      brushType: 'normal',
      ...overrides,
    };
  }

  // 指定座標のRGBAを取得する
  function getPixel(ctx: CanvasRenderingContext2D, x: number, y: number) {
    return Array.from(ctx.getImageData(x, y, 1, 1).data);
  }

  it('ふつうブラシで指定した色を描画できる', () => {
    const ctx = createContext();

    drawAction(ctx, createAction());

    expect(getPixel(ctx, 50, 50)).toEqual([255, 0, 0, 255]);

    // 描画していない部分は透明のまま
    expect(getPixel(ctx, 0, 0)).toEqual([0, 0, 0, 0]);
  });

  it('まほうブラシは半透明で描画される', () => {
    const ctx = createContext();

    drawAction(ctx, createAction({ brushType: 'marker' }));

    const [r, g, b, a] = getPixel(ctx, 50, 50);

    expect(r).toBe(255);
    expect(g).toBe(0);
    expect(b).toBe(0);

    // 不透明度25%を確認する
    // ピクセル値の丸め誤差を考慮する
    expect(a).toBeGreaterThanOrEqual(63);
    expect(a).toBeLessThanOrEqual(65);
  });

  it('まほうブラシは重ね塗りすると濃くなる', () => {
    const ctx = createContext();
    const action = createAction({
      brushType: 'marker',
    });

    drawAction(ctx, action);

    const firstAlpha = getPixel(ctx, 50, 50)[3];

    drawAction(ctx, action);

    const secondAlpha = getPixel(ctx, 50, 50)[3];

    expect(secondAlpha).toBeGreaterThan(firstAlpha);
  });

  it('消しゴムで描画した色を消せる', () => {
    const ctx = createContext();

    drawAction(ctx, createAction());

    expect(getPixel(ctx, 50, 50)[3]).toBe(255);

    drawAction(ctx, createAction({ isEraser: true }));

    expect(getPixel(ctx, 50, 50)).toEqual([0, 0, 0, 0]);
  });
});
