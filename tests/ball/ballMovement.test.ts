import { describe, it, expect, vi, afterEach } from 'vitest';
import { ref } from 'vue';
import { useBalls } from '@/composables/ballPlay/useBalls';
import type { Ball } from '@/types/ballPlay';

describe('ボールの移動・反射処理', () => {
  // 各テスト終了後にグローバル変数を元に戻す
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('通常ボールが設定された速度に応じて移動する', () => {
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

    const { addBall, updateBalls } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ボールを1個生成
    addBall(100, 200);

    // 移動速度を固定
    balls.value[0].vx = 3;
    balls.value[0].vy = 2;

    // 移動前の座標を保存
    const beforeX = balls.value[0].x;
    const beforeY = balls.value[0].y;

    // 実行：60fps相当の1フレーム分を更新
    updateBalls(1);

    // 検証：ボールが削除されていないこと
    expect(balls.value).toHaveLength(1);

    // 検証：設定された速度の分だけ移動していること
    expect(balls.value[0].x).toBeCloseTo(beforeX + 3);
    expect(balls.value[0].y).toBeCloseTo(beforeY + 2);

    // 検証：移動速度が変化していないこと
    expect(balls.value[0].vx).toBe(3);
    expect(balls.value[0].vy).toBe(2);
  });
  it('発射ボールが設定された速度に応じて移動する', () => {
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

    const { throwBall, updateBalls } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ボールを右上方向に発射
    throwBall(100, 200, 100, -50);

    // 移動前の座標を保存
    const beforeX = balls.value[0].x;
    const beforeY = balls.value[0].y;

    // 実行：60fps相当の1フレーム分を更新
    updateBalls(1);

    // 検証：発射ボールが削除されていないこと
    expect(balls.value).toHaveLength(1);

    // 検証：設定された速度の分だけ移動していること
    expect(balls.value[0].x).toBeCloseTo(beforeX + 8);
    expect(balls.value[0].y).toBeCloseTo(beforeY - 4);

    // 検証：移動速度が変化していないこと
    expect(balls.value[0].vx).toBeCloseTo(8);
    expect(balls.value[0].vy).toBeCloseTo(-4);
  });
  it.each([
    { frameScale: 0, expectedX: 70, expectedY: 170 },
    { frameScale: 0.5, expectedX: 72, expectedY: 171 },
    { frameScale: 1, expectedX: 74, expectedY: 172 },
    { frameScale: 2, expectedX: 78, expectedY: 174 },
  ])(
    'フレーム補正値に応じて移動量が変化する： $frameScale',
    ({ frameScale, expectedX, expectedY }) => {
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

      const { addBall, updateBalls } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // ボールを1個生成
      addBall(100, 200);

      // 移動速度を固定
      balls.value[0].vx = 4;
      balls.value[0].vy = 2;

      // 実行：指定したフレーム補正値で更新
      updateBalls(frameScale);

      // 検証：ボールが削除されていないこと
      expect(balls.value).toHaveLength(1);

      // 検証：フレーム補正後の座標が正しいこと
      expect(balls.value[0].x).toBeCloseTo(expectedX);
      expect(balls.value[0].y).toBeCloseTo(expectedY);

      // 検証：移動速度自体は変化していないこと
      expect(balls.value[0].vx).toBe(4);
      expect(balls.value[0].vy).toBe(2);
    }
  );
  it.each([
    { fps: 30, frameScale: 2 },
    { fps: 60, frameScale: 1 },
    { fps: 120, frameScale: 0.5 },
  ])(
    'フレームレートが異なっても1秒間の移動距離が等しい： $fps fps',
    ({ fps, frameScale }) => {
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

      const { addBall, updateBalls } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // ボールを1個生成
      addBall(100, 200);

      // 移動速度を固定
      balls.value[0].vx = 4;
      balls.value[0].vy = 2;

      // 移動前の座標を保存
      const beforeX = balls.value[0].x;
      const beforeY = balls.value[0].y;

      // 実行：1秒間に相当する回数だけ座標を更新
      for (let i = 0; i < fps; i++) {
        updateBalls(frameScale);
      }

      // 検証：ボールが削除されていないこと
      expect(balls.value).toHaveLength(1);

      // 検証：フレームレートに関係なく移動距離が等しいこと
      expect(balls.value[0].x - beforeX).toBeCloseTo(240);
      expect(balls.value[0].y - beforeY).toBeCloseTo(120);

      // 検証：移動速度が変化していないこと
      expect(balls.value[0].vx).toBe(4);
      expect(balls.value[0].vy).toBe(2);
    }
  );
  it('デモボールは通常の移動処理の対象外になる', () => {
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

    const { addBall, updateBalls } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 通常ボールとデモボールを用意
    addBall(100, 200);
    addBall(300, 200);

    // 2個目をデモボールとして設定
    balls.value[1].isDemo = true;

    // 両方のボールの移動速度を同じ値に固定
    balls.value.forEach((ball) => {
      ball.vx = 4;
      ball.vy = 2;
    });

    // 更新前のデモボールの状態をコピーして保存
    const beforeDemoBall = { ...balls.value[1] };

    // 実行：60fps相当の1フレーム分を更新
    updateBalls(1);

    // 検証：両方のボールが残っていること
    expect(balls.value).toHaveLength(2);

    // 検証：通常ボールが移動していること
    expect(balls.value[0].x).toBeCloseTo(74);
    expect(balls.value[0].y).toBeCloseTo(172);

    // 検証：デモボールの状態が変化していないこと
    expect(balls.value[1]).toEqual(beforeDemoBall);
  });
  it.each([
    {
      wall: '左',
      x: 1,
      y: 200,
      vx: -4,
      vy: 2,
      expectedX: 0,
      expectedY: 202,
      expectedVx: 4,
      expectedVy: 2,
    },
    {
      wall: '右',
      x: 739,
      y: 200,
      vx: 4,
      vy: 2,
      expectedX: 740,
      expectedY: 202,
      expectedVx: -4,
      expectedVy: 2,
    },
    {
      wall: '上',
      x: 300,
      y: 1,
      vx: 2,
      vy: -4,
      expectedX: 302,
      expectedY: 0,
      expectedVx: 2,
      expectedVy: 4,
    },
    {
      wall: '下',
      x: 300,
      y: 539,
      vx: 2,
      vy: 4,
      expectedX: 302,
      expectedY: 540,
      expectedVx: 2,
      expectedVy: -4,
    },
  ])(
    '通常ボールが壁で正しく反射する： $wall',
    ({ x, y, vx, vy, expectedX, expectedY, expectedVx, expectedVy }) => {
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

      const { addBall, updateBalls } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // ボールを1個生成
      addBall(100, 200);

      // 壁付近の座標と移動速度を設定
      balls.value[0].x = x;
      balls.value[0].y = y;
      balls.value[0].vx = vx;
      balls.value[0].vy = vy;

      // 実行：60fps相当の1フレーム分を更新
      updateBalls(1);

      // 検証：ボールが削除されていないこと
      expect(balls.value).toHaveLength(1);

      // 検証：反射後の座標が正しいこと
      expect(balls.value[0].x).toBeCloseTo(expectedX);
      expect(balls.value[0].y).toBeCloseTo(expectedY);

      // 検証：反射後の移動速度が正しいこと
      expect(balls.value[0].vx).toBe(expectedVx);
      expect(balls.value[0].vy).toBe(expectedVy);
    }
  );
  it.each([
    {
      wall: '左',
      x: 4,
      y: 200,
      vx: -4,
      vy: 0,
      expectedX: 0,
      expectedY: 200,
      expectedVx: 4,
      expectedVy: 0,
    },
    {
      wall: '右',
      x: 736,
      y: 200,
      vx: 4,
      vy: 0,
      expectedX: 740,
      expectedY: 200,
      expectedVx: -4,
      expectedVy: 0,
    },
    {
      wall: '上',
      x: 300,
      y: 4,
      vx: 0,
      vy: -4,
      expectedX: 300,
      expectedY: 0,
      expectedVx: 0,
      expectedVy: 4,
    },
    {
      wall: '下',
      x: 300,
      y: 536,
      vx: 0,
      vy: 4,
      expectedX: 300,
      expectedY: 540,
      expectedVx: 0,
      expectedVy: -4,
    },
  ])(
    '壁に接触した時点では反射せず壁を越えると反射する： $wall',
    ({ x, y, vx, vy, expectedX, expectedY, expectedVx, expectedVy }) => {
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

      const { addBall, updateBalls } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // ボールを1個生成
      addBall(100, 200);

      // 1フレームで壁に接触する座標と速度を設定
      balls.value[0].x = x;
      balls.value[0].y = y;
      balls.value[0].vx = vx;
      balls.value[0].vy = vy;

      // 実行：1フレーム目の更新
      updateBalls(1);

      // 検証：ボールが削除されていないこと
      expect(balls.value).toHaveLength(1);

      // 検証：壁にちょうど接触していること
      expect(balls.value[0].x).toBeCloseTo(expectedX);
      expect(balls.value[0].y).toBeCloseTo(expectedY);

      // 検証：接触しただけでは速度が反転しないこと
      expect(balls.value[0].vx).toBe(vx);
      expect(balls.value[0].vy).toBe(vy);

      // 実行：2フレーム目の更新
      updateBalls(1);

      // 検証：ボールが削除されていないこと
      expect(balls.value).toHaveLength(1);

      // 検証：座標が画面内に補正されていること
      expect(balls.value[0].x).toBeCloseTo(expectedX);
      expect(balls.value[0].y).toBeCloseTo(expectedY);

      // 検証：壁を越えたことで速度が反転すること
      expect(balls.value[0].vx).toBe(expectedVx);
      expect(balls.value[0].vy).toBe(expectedVy);
    }
  );
  it.each([
    {
      wall: '左',
      x: 1,
      y: 200,
      vx: -4,
      vy: 2,
      expectedX: -3,
      expectedY: 202,
    },
    {
      wall: '右',
      x: 739,
      y: 200,
      vx: 4,
      vy: 2,
      expectedX: 743,
      expectedY: 202,
    },
    {
      wall: '上',
      x: 300,
      y: 1,
      vx: 2,
      vy: -4,
      expectedX: 302,
      expectedY: -3,
    },
    {
      wall: '下',
      x: 300,
      y: 539,
      vx: 2,
      vy: 4,
      expectedX: 302,
      expectedY: 543,
    },
  ])(
    '発射ボールは壁を越えても反射しない： $wall',
    ({ x, y, vx, vy, expectedX, expectedY }) => {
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

      const { throwBall, updateBalls } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // 発射ボールを1個生成
      throwBall(100, 200, 80, 60);

      // 壁付近の座標と移動速度を設定
      balls.value[0].x = x;
      balls.value[0].y = y;
      balls.value[0].vx = vx;
      balls.value[0].vy = vy;

      // 実行：60fps相当の1フレーム分を更新
      updateBalls(1);

      // 検証：発射ボールが削除されていないこと
      expect(balls.value).toHaveLength(1);

      // 検証：壁を越えても座標が補正されないこと
      expect(balls.value[0].x).toBeCloseTo(expectedX);
      expect(balls.value[0].y).toBeCloseTo(expectedY);

      // 検証：移動速度が反転していないこと
      expect(balls.value[0].vx).toBe(vx);
      expect(balls.value[0].vy).toBe(vy);
    }
  );
  it.each([
    {
      direction: '左',
      x: -58,
      y: 200,
      vx: -1,
      vy: 0,
      boundaryX: -60,
      boundaryY: 200,
    },
    {
      direction: '右',
      x: 858,
      y: 200,
      vx: 1,
      vy: 0,
      boundaryX: 860,
      boundaryY: 200,
    },
    {
      direction: '上',
      x: 300,
      y: -58,
      vx: 0,
      vy: -1,
      boundaryX: 300,
      boundaryY: -60,
    },
    {
      direction: '下',
      x: 300,
      y: 658,
      vx: 0,
      vy: 1,
      boundaryX: 300,
      boundaryY: 660,
    },
  ])(
    '発射ボールが画面外の削除境界を越えると削除される： $direction',
    ({ x, y, vx, vy, boundaryX, boundaryY }) => {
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

      const { throwBall, updateBalls, effects } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // 発射ボールを1個生成
      throwBall(100, 200, 80, 60);

      // 削除境界付近の座標と移動速度を設定
      balls.value[0].x = x;
      balls.value[0].y = y;
      balls.value[0].vx = vx;
      balls.value[0].vy = vy;

      // 実行：1フレーム目の更新
      updateBalls(1);

      // 検証：削除境界の1px手前では削除されないこと
      expect(balls.value).toHaveLength(1);
      expect(balls.value[0].x).toBeCloseTo(boundaryX - vx);
      expect(balls.value[0].y).toBeCloseTo(boundaryY - vy);

      // 実行：2フレーム目の更新
      updateBalls(1);

      // 検証：削除境界に到達しても削除されないこと
      expect(balls.value).toHaveLength(1);
      expect(balls.value[0].x).toBeCloseTo(boundaryX);
      expect(balls.value[0].y).toBeCloseTo(boundaryY);

      // 実行：3フレーム目の更新
      updateBalls(1);

      // 検証：削除境界を1px越えると削除されること
      expect(balls.value).toHaveLength(0);

      // 検証：画面外への移動による削除では
      // 効果音やエフェクトが発生しないこと
      expect(playSound).not.toHaveBeenCalled();
      expect(playPon).not.toHaveBeenCalled();
      expect(effects.value).toHaveLength(0);
      expect(onDemoBallRemoved).not.toHaveBeenCalled();
    }
  );
  it('ヒット済みボールは寿命の上限を超えると削除される', () => {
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

    const { addBall, updateBalls } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ボールを1個生成
    addBall(100, 200);

    // ヒット済みの状態を再現
    balls.value[0].hit = true;

    // 移動処理の影響を排除
    balls.value[0].vx = 0;
    balls.value[0].vy = 0;

    // 検証：初期状態では寿命が未設定であること
    expect(balls.value[0].life).toBeUndefined();

    // 実行：1フレーム分を更新
    updateBalls(1);

    // 検証：寿命が0から加算されていること
    expect(balls.value).toHaveLength(1);
    expect(balls.value[0].life).toBe(1);

    // 実行：さらに13フレーム分を更新
    for (let i = 0; i < 13; i++) {
      updateBalls(1);
    }

    // 検証：寿命が14の場合は削除されないこと
    expect(balls.value).toHaveLength(1);
    expect(balls.value[0].life).toBe(14);

    // 実行：0.5フレーム相当の更新
    updateBalls(0.5);

    // 検証：フレーム補正値に応じて寿命が加算されること
    expect(balls.value).toHaveLength(1);
    expect(balls.value[0].life).toBe(14.5);

    // 実行：寿命の上限まで更新
    updateBalls(0.5);

    // 検証：寿命が15の場合は削除されないこと
    expect(balls.value).toHaveLength(1);
    expect(balls.value[0].life).toBe(15);

    // 実行：寿命の上限を超えるまで更新
    updateBalls(0.5);

    // 検証：寿命が15を超えると削除されること
    expect(balls.value).toHaveLength(0);
  });
  it('ボールが0個でもエラーが発生せず正常に処理される', () => {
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

    const { updateBalls, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 実行・検証：ボールが0個でもエラーが発生しないこと
    expect(() => updateBalls(1)).not.toThrow();

    // 検証：ボールが0個のままであること
    expect(balls.value).toHaveLength(0);

    // 検証：不要な効果音処理が呼び出されないこと
    expect(playSound).not.toHaveBeenCalled();
    expect(playPon).not.toHaveBeenCalled();

    // 検証：エフェクトが生成されないこと
    expect(effects.value).toHaveLength(0);

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
});
