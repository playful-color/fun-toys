import { describe, it, expect, vi } from 'vitest';
import { ref } from 'vue';
import { useBalls } from '@/composables/ballPlay/useBalls';
import type { Ball } from '@/types/ballPlay';

describe('ボールの発射処理', () => {
  it('指定した座標を中心に白い発射ボールが1個生成される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { throwBall } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 実行：指定した座標からボールを発射
    throwBall(100, 200, 80, 60);

    // 検証：発射ボールが1個生成されていること
    expect(balls.value).toHaveLength(1);

    // 検証：発射ボールの種類・色・座標・初期状態
    expect(balls.value[0]).toMatchObject({
      type: 'shot',
      x: 70,
      y: 170,
      color: '#ffffff',
      scale: 1,
      hit: false,
    });
  });
  it('フリックの移動量に比例して発射速度が変化する', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { throwBall } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 実行：異なる移動量でボールを発射
    throwBall(100, 200, 80, 60);
    throwBall(100, 200, 160, 120);

    // 検証：ボールが2個生成されていること
    expect(balls.value).toHaveLength(2);

    // 検証：1個目のボールの発射速度
    expect(balls.value[0].vx).toBeCloseTo(6.4);
    expect(balls.value[0].vy).toBeCloseTo(4.8);

    // 検証：2個目のボールの発射速度
    expect(balls.value[1].vx).toBeCloseTo(12.8);
    expect(balls.value[1].vy).toBeCloseTo(9.6);

    // 検証：移動量が2倍になると発射速度も2倍になること
    expect(balls.value[1].vx).toBeCloseTo(balls.value[0].vx * 2);

    expect(balls.value[1].vy).toBeCloseTo(balls.value[0].vy * 2);
  });
  it.each([
    { direction: '右', dx: 100, dy: 0, vx: 8, vy: 0 },
    { direction: '左', dx: -100, dy: 0, vx: -8, vy: 0 },
    { direction: '下', dx: 0, dy: 100, vx: 0, vy: 8 },
    { direction: '上', dx: 0, dy: -100, vx: 0, vy: -8 },
    { direction: '右下', dx: 100, dy: 100, vx: 8, vy: 8 },
    { direction: '右上', dx: 100, dy: -100, vx: 8, vy: -8 },
    { direction: '左下', dx: -100, dy: 100, vx: -8, vy: 8 },
    { direction: '左上', dx: -100, dy: -100, vx: -8, vy: -8 },
  ])('指定した方向に正しく発射される： $direction', ({ dx, dy, vx, vy }) => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { throwBall } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 実行：指定した方向にボールを発射
    throwBall(100, 200, dx, dy);

    // 検証：発射ボールが1個生成されていること
    expect(balls.value).toHaveLength(1);

    // 検証：横方向の発射速度が正しいこと
    expect(balls.value[0].vx).toBeCloseTo(vx);

    // 検証：縦方向の発射速度が正しいこと
    expect(balls.value[0].vy).toBeCloseTo(vy);
  });
  it('ボールの発射時には効果音やエフェクトが発生しない', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { throwBall, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 実行：ボールを発射
    throwBall(100, 200, 80, 60);

    // 検証：発射ボールが1個生成されていること
    expect(balls.value).toHaveLength(1);

    // 検証：生成用の効果音処理が呼び出されないこと
    expect(playSound).not.toHaveBeenCalled();

    // 検証：削除用の効果音処理が呼び出されないこと
    expect(playPon).not.toHaveBeenCalled();

    // 検証：エフェクトが生成されないこと
    expect(effects.value).toHaveLength(0);

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it('通常ボールと発射ボールが混在してもIDが重複しない', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, throwBall } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 実行：通常ボールと発射ボールを交互に生成
    addBall(100, 200);
    throwBall(200, 200, 80, 60);
    addBall(300, 200);
    throwBall(400, 200, -80, 60);

    // すべてのボールのIDを取得
    const ids = balls.value.map((ball) => ball.id);

    // 重複を除いたIDの集合を作成
    const uniqueIds = new Set(ids);

    // 検証：ボールが4個生成されていること
    expect(balls.value).toHaveLength(4);

    // 検証：通常ボールと発射ボールが交互に生成されていること
    expect(balls.value.map((ball) => ball.type)).toEqual([
      'target',
      'shot',
      'target',
      'shot',
    ]);

    // 検証：異なる種類のボール間でもIDが重複しないこと
    expect(uniqueIds.size).toBe(ids.length);
  });
});
