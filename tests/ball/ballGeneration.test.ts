import { describe, it, expect, vi } from 'vitest';
import { ref } from 'vue';
import { useBalls } from '@/composables/ballPlay/useBalls';
import type { Ball } from '@/types/ballPlay';
import { COLORS } from '@/config/balls';

describe('ボールの生成処理', () => {
  it('指定した座標を中心に通常ボールが1個生成される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    // 効果音とデモ関連の処理をモック化
    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    // テスト対象のComposableを取得
    const { addBall } = useBalls(balls, playSound, playPon, onDemoBallRemoved);

    // 実行：指定した座標にボールを生成
    addBall(100, 200);

    // 検証：ボールが1個生成されていること
    expect(balls.value).toHaveLength(1);

    // 検証：ボールの種類・座標・初期状態が正しいこと
    expect(balls.value[0]).toMatchObject({
      type: 'target',
      x: 70,
      y: 170,
      scale: 1,
      hit: false,
    });
  });
  it('乱数の境界値で最初と最後の色が正しく選択される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall } = useBalls(balls, playSound, playPon, onDemoBallRemoved);

    // Math.randomの戻り値を操作できるようにする
    const randomMock = vi.spyOn(Math, 'random');

    // 実行：乱数を最小値に固定してボールを生成
    randomMock.mockReturnValue(0);
    addBall(100, 200);

    // 実行：乱数を上限に近い値に固定してボールを生成
    randomMock.mockReturnValue(0.999999);
    addBall(100, 200);

    // 検証：最初の色が選択されていること
    expect(balls.value[0].color).toBe(COLORS[0]);

    // 検証：最後の色が選択されていること
    expect(balls.value[1].color).toBe(COLORS[COLORS.length - 1]);
  });
  it('移動速度が設定された範囲内になる', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall } = useBalls(balls, playSound, playPon, onDemoBallRemoved);

    // 乱数を操作できるようにする
    const randomMock = vi.spyOn(Math, 'random');

    // 実行：最低速度のボールを生成
    randomMock.mockReturnValue(0);
    addBall(100, 200);

    // 実行：上限付近の速度のボールを生成
    randomMock.mockReturnValue(0.999999);
    addBall(100, 200);

    // 横方向と縦方向の速度から実際の移動速度を算出
    const minSpeed = Math.hypot(balls.value[0].vx, balls.value[0].vy);

    const nearMaxSpeed = Math.hypot(balls.value[1].vx, balls.value[1].vy);

    // 検証：最低速度が0.5であること
    expect(minSpeed).toBeCloseTo(0.5);

    // 検証：上限付近の速度が正しいこと
    expect(nearMaxSpeed).toBeCloseTo(1.9999985, 8);

    // 検証：最大速度の2.0未満であること
    expect(nearMaxSpeed).toBeLessThan(2.0);
  });
  it('ボール生成時に生成用の効果音処理だけが呼び出される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall } = useBalls(balls, playSound, playPon, onDemoBallRemoved);

    // 実行：ボールを1個生成
    addBall(100, 200);

    // 検証：生成用の効果音処理が1回呼び出されること
    expect(playSound).toHaveBeenCalledTimes(1);

    // 検証：削除用の効果音処理が呼び出されないこと
    expect(playPon).not.toHaveBeenCalled();

    // 検証：デモボールの削除処理が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it('複数の通常ボールを生成してもIDが重複しない', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall } = useBalls(balls, playSound, playPon, onDemoBallRemoved);

    // 実行：ボールを5個生成
    for (let i = 0; i < 5; i++) {
      addBall(100, 200);
    }

    // 生成されたボールからIDだけを取り出す
    const ids = balls.value.map((ball) => ball.id);

    // 重複を除いたIDの集合を作成
    const uniqueIds = new Set(ids);

    // 検証：ボールが5個生成されていること
    expect(balls.value).toHaveLength(5);

    // 検証：すべてのIDが異なること
    expect(uniqueIds.size).toBe(ids.length);
  });
  it('19個の状態から既存のボールを削除せず20個まで追加できる', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall } = useBalls(balls, playSound, playPon, onDemoBallRemoved);

    // ボールを19個生成
    for (let i = 0; i < 19; i++) {
      addBall(100, 200);
    }

    // 追加前のボールのIDを保存
    const existingIds = balls.value.map((ball) => ball.id);

    // 検証：追加前のボールが19個であること
    expect(balls.value).toHaveLength(19);

    // 実行：20個目のボールを生成
    addBall(100, 200);

    // 検証：ボールが20個になっていること
    expect(balls.value).toHaveLength(20);

    // 検証：既存の19個のボールがそのまま残っていること
    expect(balls.value.slice(0, 19).map((ball) => ball.id)).toEqual(
      existingIds
    );
  });
  it('21個目を追加すると最も古いボールが削除されて20個に維持される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall } = useBalls(balls, playSound, playPon, onDemoBallRemoved);

    // 上限までボールを生成
    for (let i = 0; i < 20; i++) {
      addBall(100, 200);
    }

    // 追加前のボールのIDを保存
    const existingIds = balls.value.map((ball) => ball.id);

    // 最も古いボールのIDを取得
    const oldestId = existingIds[0];

    // 実行：21個目のボールを生成
    addBall(100, 200);

    // 追加後のボールのIDを取得
    const currentIds = balls.value.map((ball) => ball.id);

    // 検証：ボールが20個に維持されていること
    expect(balls.value).toHaveLength(20);

    // 検証：最も古いボールが削除されていること
    expect(currentIds).not.toContain(oldestId);

    // 検証：残りの19個が維持されていること
    expect(currentIds.slice(0, 19)).toEqual(existingIds.slice(1));

    // 検証：新しいボールが追加されていること
    expect(existingIds).not.toContain(currentIds[19]);
  });
});
