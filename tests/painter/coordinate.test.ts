import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { useCoordinate } from '@/composables/painter/useCoordinate';

describe('Canvasの座標変換', () => {
  // テスト用のCanvasと表示状態を生成する
  function setup(displayWidth = 800, displayHeight = 600) {
    const paintCanvas = ref<HTMLCanvasElement | null>({
      width: 800,
      height: 600,
      getBoundingClientRect: () => ({
        left: 100,
        top: 50,
        width: displayWidth,
        height: displayHeight,
      }),
    } as HTMLCanvasElement);

    const scale = ref(1);
    const panX = ref(0);
    const panY = ref(0);

    const coordinate = useCoordinate({
      paintCanvas,
      scale,
      panX,
      panY,
    });

    return {
      ...coordinate,
      scale,
      panX,
      panY,
    };
  }

  it('Canvas上の基本座標を正しく取得できる', () => {
    const { getBucketPoint } = setup();

    const point = getBucketPoint({
      clientX: 300,
      clientY: 200,
    });

    expect(point).toEqual({ x: 200, y: 150 });
  });

  it('CSSで縮小表示しても内部座標に変換できる', () => {
    const { getBucketPoint } = setup(400, 300);

    const point = getBucketPoint({
      clientX: 200,
      clientY: 125,
    });

    expect(point).toEqual({ x: 200, y: 150 });
  });

  it('ズーム・パンを考慮して座標変換できる', () => {
    const { getBucketPoint, scale, panX, panY } = setup();

    scale.value = 2;
    panX.value = -100;
    panY.value = -50;

    const point = getBucketPoint({
      clientX: 400,
      clientY: 300,
    });

    expect(point).toEqual({ x: 200, y: 150 });
  });

  it('Canvasの描画範囲外ではバケツを無効にする', () => {
    const { getBucketPoint } = setup();

    // 左側
    expect(getBucketPoint({ clientX: 99, clientY: 200 })).toBeNull();

    // 上側
    expect(getBucketPoint({ clientX: 300, clientY: 49 })).toBeNull();

    // 右側
    expect(getBucketPoint({ clientX: 900, clientY: 200 })).toBeNull();

    // 下側
    expect(getBucketPoint({ clientX: 300, clientY: 650 })).toBeNull();
  });

  it('マウスイベントから正しい座標を取得できる', () => {
    const { getEventPos } = setup();

    const event = {
      clientX: 300,
      clientY: 200,
    } as MouseEvent;

    expect(getEventPos(event)).toEqual({
      x: 200,
      y: 150,
    });
  });

  it('タッチイベントから正しい座標を取得できる', () => {
    const { getEventPos } = setup();

    const event = {
      touches: [{ clientX: 300, clientY: 200 }],
      changedTouches: [],
    } as unknown as TouchEvent;

    expect(getEventPos(event)).toEqual({
      x: 200,
      y: 150,
    });
  });
});
