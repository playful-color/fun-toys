import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useTouchGestures } from '@/composables/painter/useTouchGestures';

describe('スマホのタッチ・ピンチ操作', () => {
  // テスト用のCanvasと操作状態を生成する
  function setup() {
    const paintCanvas = ref<HTMLCanvasElement | null>({
      width: 800,
      height: 600,
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
      }),
    } as HTMLCanvasElement);

    const scale = ref(1);
    const panX = ref(0);
    const panY = ref(0);
    const onBucketTap = vi.fn();
    const startDrawing = vi.fn();
    const draw = vi.fn();
    const clampPan = vi.fn();

    const gestures = useTouchGestures({
      paintCanvas,
      startDrawing,
      draw,
      stopDrawing: vi.fn(),
      isPainting: ref(false),
      updateCursorPosition: vi.fn(),
      hideCursor: vi.fn(),
      panX,
      panY,
      scale,
      clampPan,
      isBucket: ref(true),
      onBucketTap,
    });

    return {
      ...gestures,
      scale,
      panX,
      panY,
      onBucketTap,
      startDrawing,
      draw,
      clampPan,
    };
  }

  // テスト用の指の位置を生成する
  function createTouch(x: number, y: number, identifier = 0): Touch {
    return {
      identifier,
      clientX: x,
      clientY: y,
    } as Touch;
  }

  // テスト用のタッチイベントを生成する
  function createEvent(
    type: string,
    touches: Touch[],
    changedTouches: Touch[] = []
  ): TouchEvent {
    return {
      type,
      touches,
      changedTouches,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as TouchEvent;
  }

  it('タッチ開始時には塗りつぶさない', () => {
    const gestures = setup();
    const touch = createTouch(100, 100);

    gestures.handleTouchStart(createEvent('touchstart', [touch]));

    expect(gestures.onBucketTap).not.toHaveBeenCalled();
  });

  it('指を離したときに塗りつぶしを実行する', () => {
    const gestures = setup();
    const touch = createTouch(100, 100);

    gestures.handleTouchStart(createEvent('touchstart', [touch]));

    gestures.handleTouchEnd(createEvent('touchend', [], [touch]));

    expect(gestures.onBucketTap).toHaveBeenCalledTimes(1);
    expect(gestures.onBucketTap).toHaveBeenCalledWith(touch);
  });

  it('指を大きく移動すると塗りつぶしをキャンセルする', () => {
    const gestures = setup();
    const start = createTouch(100, 100);
    const moved = createTouch(120, 100);

    gestures.handleTouchStart(createEvent('touchstart', [start]));

    gestures.handleTouchMove(createEvent('touchmove', [moved]));

    gestures.handleTouchEnd(createEvent('touchend', [], [moved]));

    expect(gestures.onBucketTap).not.toHaveBeenCalled();
  });

  it('2本指で操作すると塗りつぶしをキャンセルする', () => {
    const gestures = setup();
    const first = createTouch(100, 100, 0);
    const second = createTouch(200, 100, 1);

    gestures.handleTouchStart(createEvent('touchstart', [first]));

    gestures.handleTouchStart(createEvent('touchstart', [first, second]));

    // 2本目の指を離す
    gestures.handleTouchEnd(createEvent('touchend', [first], [second]));

    // 1本目の指を離す
    gestures.handleTouchEnd(createEvent('touchend', [], [first]));

    expect(gestures.onBucketTap).not.toHaveBeenCalled();
  });

  it('タッチキャンセル時は塗りつぶさない', () => {
    const gestures = setup();
    const touch = createTouch(100, 100);

    gestures.handleTouchStart(createEvent('touchstart', [touch]));

    gestures.handleTouchEnd(createEvent('touchcancel', [], [touch]));

    expect(gestures.onBucketTap).not.toHaveBeenCalled();
  });

  it('バケツ選択中でもピンチ操作で拡大できる', () => {
    const gestures = setup();

    gestures.handleTouchStart(
      createEvent('touchstart', [
        createTouch(80, 100, 0),
        createTouch(120, 100, 1),
      ])
    );

    gestures.handleTouchMove(
      createEvent('touchmove', [
        createTouch(60, 100, 0),
        createTouch(140, 100, 1),
      ])
    );

    expect(gestures.scale.value).toBe(2);
    expect(gestures.clampPan).toHaveBeenCalled();

    expect(gestures.onBucketTap).not.toHaveBeenCalled();
    expect(gestures.startDrawing).not.toHaveBeenCalled();
    expect(gestures.draw).not.toHaveBeenCalled();
  });
});
