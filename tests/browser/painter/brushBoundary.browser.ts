import { describe, expect, it } from 'vitest';
import { drawBrushBoundary } from '@/utils/brushBoundary';
import type { BrushAction } from '@/types/painter';

describe('ブラシの境界描画', () => {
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
      renderVersion: 2,
      ...overrides,
    };
  }

  // 指定座標のアルファ値を取得する
  function getAlpha(ctx: CanvasRenderingContext2D, x: number, y: number) {
    return ctx.getImageData(x, y, 1, 1).data[3];
  }

  it('ふつうブラシの線を連続した境界として描画できる', () => {
    const ctx = createContext();

    drawBrushBoundary(ctx, createAction());

    expect(getAlpha(ctx, 20, 50)).toBe(255);
    expect(getAlpha(ctx, 35, 50)).toBe(255);
    expect(getAlpha(ctx, 50, 50)).toBe(255);
    expect(getAlpha(ctx, 65, 50)).toBe(255);
    expect(getAlpha(ctx, 80, 50)).toBe(255);

    // 描画範囲外は境界にしない
    expect(getAlpha(ctx, 0, 0)).toBe(0);
    expect(getAlpha(ctx, 50, 70)).toBe(0);
  });

  it('不透明度が低いブラシも不透明な境界として扱う', () => {
    const ctx = createContext();

    const action = createAction({
      color: { r: 255, g: 0, b: 0, a: 0.01 },
    });

    drawBrushBoundary(ctx, action);

    expect(getAlpha(ctx, 50, 50)).toBe(255);

    // 元の描画情報は変更しない
    expect(action.color).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0.01,
    });
  });

  it('不透明度0のブラシは境界として扱わない', () => {
    const ctx = createContext();

    drawBrushBoundary(
      ctx,
      createAction({
        color: { r: 255, g: 0, b: 0, a: 0 },
      })
    );

    expect(
      ctx.getImageData(0, 0, 100, 100).data.every((value) => value === 0)
    ).toBe(true);
  });

  it('まほうブラシは境界として扱わない', () => {
    const ctx = createContext();

    drawBrushBoundary(ctx, createAction({ brushType: 'marker' }));

    expect(
      ctx.getImageData(0, 0, 100, 100).data.every((value) => value === 0)
    ).toBe(true);
  });

  it('消しゴムで境界の一部を消去できる', () => {
    const ctx = createContext();

    drawBrushBoundary(ctx, createAction());

    expect(getAlpha(ctx, 50, 50)).toBe(255);

    drawBrushBoundary(
      ctx,
      createAction({
        isEraser: true,
        brushType: 'marker',
        points: [{ x: 50, y: 50 }],
      })
    );

    expect(getAlpha(ctx, 50, 50)).toBe(0);

    // 消していない境界は維持する
    expect(getAlpha(ctx, 35, 50)).toBe(255);
    expect(getAlpha(ctx, 65, 50)).toBe(255);
  });

  it('旧描画方式のブラシは従来の形状で境界を生成する', () => {
    const ctx = createContext();

    drawBrushBoundary(ctx, createAction({ renderVersion: undefined }));

    expect(getAlpha(ctx, 20, 50)).toBe(255);
    expect(getAlpha(ctx, 50, 50)).toBe(255);
    expect(getAlpha(ctx, 80, 50)).toBe(255);

    // 旧描画方式では離れた座標間を補完しない
    expect(getAlpha(ctx, 35, 50)).toBe(0);
    expect(getAlpha(ctx, 65, 50)).toBe(0);
  });
});
