import { describe, it, expect, vi } from 'vitest';
import { ref } from 'vue';
import { useBalls } from '@/composables/ballPlay/useBalls';
import type { Ball } from '@/types/ballPlay';

describe('ボールの衝突判定', () => {
  it.each([
    { distance: 0, expected: true },
    { distance: 59, expected: true },
    { distance: 60, expected: false },
    { distance: 61, expected: false },
  ])(
    '中心間距離 $distance px の衝突判定： $expected',
    ({ distance, expected }) => {
      // 準備：ボールが存在しない初期状態を作成
      const balls = ref<Ball[]>([]);

      const playSound = vi.fn();
      const playPon = vi.fn();
      const onDemoBallRemoved = vi.fn();

      const { addBall, throwBall, hitTest } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // 通常ボールを1個生成
      addBall(100, 200);

      // 指定した距離だけ離れた位置に発射ボールを生成
      throwBall(100 + distance, 200, 80, 60);

      // 実行：ボール同士の衝突判定
      const result = hitTest(balls.value[0], balls.value[1]);

      // 検証：中心間距離に応じた衝突判定が正しいこと
      expect(result).toBe(expected);
    }
  );
  it.each([
    { dx: 36, dy: 47, expected: true },
    { dx: 36, dy: 48, expected: false },
    { dx: 36, dy: 49, expected: false },
  ])(
    '斜め方向の距離 ($dx, $dy) の衝突判定： $expected',
    ({ dx, dy, expected }) => {
      // 準備：ボールが存在しない初期状態を作成
      const balls = ref<Ball[]>([]);

      const playSound = vi.fn();
      const playPon = vi.fn();
      const onDemoBallRemoved = vi.fn();

      const { addBall, throwBall, hitTest } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // 通常ボールを1個生成
      addBall(100, 200);

      // 斜め方向に離れた位置に発射ボールを生成
      throwBall(100 + dx, 200 + dy, 80, 60);

      // 実行：ボール同士の衝突判定
      const result = hitTest(balls.value[0], balls.value[1]);

      // 検証：斜め方向の衝突判定が正しいこと
      expect(result).toBe(expected);
    }
  );
  it('衝突した通常ボールと発射ボールが両方削除される', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
    });

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, throwBall, updateBalls, hitTest } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 通常ボールを1個生成
    addBall(200, 200);

    // 通常ボールの移動を停止
    balls.value[0].vx = 0;
    balls.value[0].vy = 0;

    // 通常ボールに向かって発射ボールを生成
    throwBall(130, 200, 150, 0);

    // 検証：衝突前はボールが2個存在すること
    expect(balls.value).toHaveLength(2);

    // 検証：移動前は衝突していないこと
    expect(hitTest(balls.value[0], balls.value[1])).toBe(false);

    // 実行：60fps相当の1フレーム分を更新
    updateBalls(1);

    // 検証：衝突した両方のボールが削除されていること
    expect(balls.value).toHaveLength(0);
  });
  it('ボールの衝突時に削除用の効果音処理だけが1回呼び出される', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
    });

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, throwBall, updateBalls } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 通常ボールを1個生成
    addBall(200, 200);

    // 通常ボールの移動を停止
    balls.value[0].vx = 0;
    balls.value[0].vy = 0;

    // 通常ボールに向かって発射ボールを生成
    throwBall(130, 200, 150, 0);

    // 通常ボール生成時の効果音の呼び出し履歴をクリア
    playSound.mockClear();

    // 検証：衝突前は削除用の効果音処理が
    // 呼び出されていないこと
    expect(playPon).not.toHaveBeenCalled();

    // 実行：1フレーム目の更新で衝突させる
    updateBalls(1);

    // 検証：衝突時に削除用の効果音処理が
    // 1回だけ呼び出されること
    expect(playPon).toHaveBeenCalledTimes(1);

    // 検証：生成用の効果音処理が呼び出されないこと
    expect(playSound).not.toHaveBeenCalled();

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();

    // 実行：2フレーム目の更新
    updateBalls(1);

    // 検証：削除用の効果音処理が重複実行されないこと
    expect(playPon).toHaveBeenCalledTimes(1);
  });
  it('衝突した2つのボールの中心の中間地点にエフェクトが1個生成される', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
    });

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, throwBall, updateBalls, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 通常ボールを1個生成
    addBall(200, 200);

    // 通常ボールの移動を停止
    balls.value[0].vx = 0;
    balls.value[0].vy = 0;

    // 通常ボールに向かって斜め方向に発射
    throwBall(130, 180, 150, 100);

    // 検証：衝突前にはエフェクトが存在しないこと
    expect(effects.value).toHaveLength(0);

    // 実行：1フレーム目の更新で衝突させる
    updateBalls(1);

    // 検証：エフェクトが1個だけ生成されていること
    expect(effects.value).toHaveLength(1);

    // 検証：衝突時の中心同士の中間地点に
    // エフェクトが生成されていること
    expect(effects.value[0].x).toBeCloseTo(171);
    expect(effects.value[0].y).toBeCloseTo(194);
  });
  it('衝突したボールだけが削除され衝突していないボールは残る', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
    });

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, throwBall, updateBalls } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 衝突対象となる通常ボールを生成
    addBall(200, 200);

    // 衝突しない通常ボールを生成
    addBall(500, 400);

    // 通常ボールの移動を停止
    balls.value.forEach((ball) => {
      ball.vx = 0;
      ball.vy = 0;
    });

    // 通常ボールに衝突する発射ボールを生成
    throwBall(130, 200, 150, 0);

    // どの通常ボールにも衝突しない発射ボールを生成
    throwBall(600, 100, 100, 0);

    // 削除されるべきボールのIDを保存
    const removedIds = [balls.value[0].id, balls.value[2].id];

    // 残るべきボールのIDを保存
    const remainingIds = [balls.value[1].id, balls.value[3].id];

    // 検証：衝突前はボールが4個存在すること
    expect(balls.value).toHaveLength(4);

    // 実行：1フレーム目の更新で衝突させる
    updateBalls(1);

    // 更新後のボールのIDを取得
    const actualIds = balls.value.map((ball) => ball.id);

    // 検証：ボールが2個残っていること
    expect(balls.value).toHaveLength(2);

    // 検証：衝突したボールが削除されていること
    removedIds.forEach((id) => {
      expect(actualIds).not.toContain(id);
    });

    // 検証：衝突していないボールが残っていること
    remainingIds.forEach((id) => {
      expect(actualIds).toContain(id);
    });

    // 検証：残ったボールがヒット済みになっていないこと
    balls.value.forEach((ball) => {
      expect(ball.hit).toBe(false);
    });
  });
  it('通常ボール同士が重なっても削除や反射が発生しない', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
    });

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, updateBalls, hitTest, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 通常ボールを2個生成
    addBall(130, 200);
    addBall(200, 200);

    // 互いに向かって移動するように速度を設定
    balls.value[0].vx = 6;
    balls.value[0].vy = 0;

    balls.value[1].vx = -6;
    balls.value[1].vy = 0;

    // ボール生成時の効果音の呼び出し履歴をクリア
    playSound.mockClear();

    // 検証：移動前はボール同士が重なっていないこと
    expect(hitTest(balls.value[0], balls.value[1])).toBe(false);

    // 実行：1フレーム分を更新
    updateBalls(1);

    // 検証：両方のボールが残っていること
    expect(balls.value).toHaveLength(2);

    // 検証：移動後はボール同士が重なっていること
    expect(hitTest(balls.value[0], balls.value[1])).toBe(true);

    // 検証：両方のボールの座標が正しく更新されていること
    expect(balls.value[0].x).toBeCloseTo(106);
    expect(balls.value[1].x).toBeCloseTo(164);

    // 検証：移動速度が反転していないこと
    expect(balls.value[0].vx).toBe(6);
    expect(balls.value[1].vx).toBe(-6);

    // 検証：ヒット済みになっていないこと
    expect(balls.value[0].hit).toBe(false);
    expect(balls.value[1].hit).toBe(false);

    // 検証：効果音やエフェクトが発生しないこと
    expect(playSound).not.toHaveBeenCalled();
    expect(playPon).not.toHaveBeenCalled();
    expect(effects.value).toHaveLength(0);

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it('発射ボール同士が重なっても削除や反射が発生しない', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
    });

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { throwBall, updateBalls, hitTest, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 互いに向かって移動する発射ボールを2個生成
    throwBall(130, 200, 75, 0);
    throwBall(200, 200, -75, 0);

    // 検証：移動前はボール同士が重なっていないこと
    expect(balls.value).toHaveLength(2);
    expect(hitTest(balls.value[0], balls.value[1])).toBe(false);

    // 実行：1フレーム分を更新
    updateBalls(1);

    // 検証：両方のボールが残っていること
    expect(balls.value).toHaveLength(2);

    // 検証：移動後はボール同士が重なっていること
    expect(hitTest(balls.value[0], balls.value[1])).toBe(true);

    // 検証：両方のボールの座標が正しく更新されていること
    expect(balls.value[0].x).toBeCloseTo(106);
    expect(balls.value[1].x).toBeCloseTo(164);

    // 検証：移動速度が反転していないこと
    expect(balls.value[0].vx).toBeCloseTo(6);
    expect(balls.value[1].vx).toBeCloseTo(-6);

    // 検証：ヒット済みになっていないこと
    expect(balls.value[0].hit).toBe(false);
    expect(balls.value[1].hit).toBe(false);

    // 検証：効果音やエフェクトが発生しないこと
    expect(playSound).not.toHaveBeenCalled();
    expect(playPon).not.toHaveBeenCalled();
    expect(effects.value).toHaveLength(0);

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it('発射ボールがデモボールと重なっても削除されない', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
    });

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, throwBall, updateBalls, hitTest, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // デモボールを用意
    addBall(200, 200);
    balls.value[0].isDemo = true;

    // デモボールの移動速度を固定
    balls.value[0].vx = 0;
    balls.value[0].vy = 0;

    // デモボールに向かって発射ボールを生成
    throwBall(130, 200, 150, 0);

    // ボール生成時の効果音の呼び出し履歴をクリア
    playSound.mockClear();

    // 検証：移動前はボール同士が重なっていないこと
    expect(balls.value).toHaveLength(2);
    expect(hitTest(balls.value[0], balls.value[1])).toBe(false);

    // 実行：1フレーム分を更新
    updateBalls(1);

    // 検証：両方のボールが残っていること
    expect(balls.value).toHaveLength(2);

    // 検証：移動後はボール同士が重なっていること
    expect(hitTest(balls.value[0], balls.value[1])).toBe(true);

    // 検証：デモボールの状態が維持されていること
    expect(balls.value[0].isDemo).toBe(true);
    expect(balls.value[0].hit).toBe(false);

    // 検証：発射ボールがヒット済みになっていないこと
    expect(balls.value[1].hit).toBe(false);

    // 検証：発射ボールの座標と速度が正しいこと
    expect(balls.value[1].x).toBeCloseTo(112);
    expect(balls.value[1].y).toBeCloseTo(170);
    expect(balls.value[1].vx).toBeCloseTo(12);
    expect(balls.value[1].vy).toBe(0);

    // 検証：効果音やエフェクトが発生しないこと
    expect(playSound).not.toHaveBeenCalled();
    expect(playPon).not.toHaveBeenCalled();
    expect(effects.value).toHaveLength(0);

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it('発射ボールがヒット済みターゲットと重なっても衝突処理が実行されない', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
    });

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, throwBall, updateBalls, hitTest, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ヒット済みの通常ボールを用意
    addBall(200, 200);
    balls.value[0].hit = true;

    // 通常ボールの移動を停止
    balls.value[0].vx = 0;
    balls.value[0].vy = 0;

    // ヒット済みターゲットに向かって発射
    throwBall(130, 200, 150, 0);

    // ボール生成時の効果音の呼び出し履歴をクリア
    playSound.mockClear();

    // 検証：移動前はボール同士が重なっていないこと
    expect(balls.value).toHaveLength(2);
    expect(hitTest(balls.value[0], balls.value[1])).toBe(false);

    // 実行：1フレーム分を更新
    updateBalls(1);

    // 検証：両方のボールが残っていること
    expect(balls.value).toHaveLength(2);

    // 検証：移動後はボール同士が重なっていること
    expect(hitTest(balls.value[0], balls.value[1])).toBe(true);

    // 検証：ターゲットのヒット済み状態が維持されていること
    expect(balls.value[0].hit).toBe(true);

    // 検証：ヒット済みターゲットの寿命が更新されること
    expect(balls.value[0].life).toBe(1);

    // 検証：発射ボールがヒット済みになっていないこと
    expect(balls.value[1].hit).toBe(false);

    // 検証：発射ボールが正常に移動していること
    expect(balls.value[1].x).toBeCloseTo(112);
    expect(balls.value[1].y).toBeCloseTo(170);
    expect(balls.value[1].vx).toBeCloseTo(12);
    expect(balls.value[1].vy).toBe(0);

    // 検証：効果音やエフェクトが発生しないこと
    expect(playSound).not.toHaveBeenCalled();
    expect(playPon).not.toHaveBeenCalled();
    expect(effects.value).toHaveLength(0);

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
});
