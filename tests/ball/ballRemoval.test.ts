import { describe, it, expect, vi } from 'vitest';
import { ref } from 'vue';
import { useBalls } from '@/composables/ballPlay/useBalls';
import type { Ball } from '@/types/ballPlay';

describe('ボールの削除処理', () => {
  it('指定したIDのボールだけが削除される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, removeBall } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ボールを3個生成
    addBall(100, 200);
    addBall(200, 200);
    addBall(300, 200);

    // 削除前のボールのIDを保存
    const firstId = balls.value[0].id;
    const secondId = balls.value[1].id;
    const thirdId = balls.value[2].id;

    // 実行：2番目のボールを削除
    removeBall(secondId);

    // 検証：ボールが2個になっていること
    expect(balls.value).toHaveLength(2);

    // 検証：指定したIDのボールが削除されていること
    const remainingIds = balls.value.map((ball) => ball.id);

    expect(remainingIds).not.toContain(secondId);

    // 検証：削除対象以外のボールが残っていること
    expect(remainingIds).toEqual([firstId, thirdId]);
  });
  it('存在しないIDを指定してもボールの状態が変化しない', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, removeBall, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ボールを2個生成
    addBall(100, 200);
    addBall(200, 200);

    // 削除前のボールの状態をコピーして保存
    const beforeBalls = balls.value.map((ball) => ({ ...ball }));

    // 実行・検証：存在しないIDを指定しても例外が発生しないこと
    expect(() => removeBall(-1)).not.toThrow();

    // 検証：ボールの個数と状態が変化していないこと
    expect(balls.value).toHaveLength(2);
    expect(balls.value).toEqual(beforeBalls);

    // 検証：削除用の効果音処理が呼び出されないこと
    expect(playPon).not.toHaveBeenCalled();

    // 検証：エフェクトが生成されないこと
    expect(effects.value).toHaveLength(0);

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it('ヒット済みのボールに対して削除処理を重複実行しない', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, removeBall, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ボールを1個生成
    addBall(100, 200);

    // ヒット済みの状態を再現
    balls.value[0].hit = true;

    // ボールのIDと削除前の状態を保存
    const ballId = balls.value[0].id;
    const beforeBalls = balls.value.map((ball) => ({ ...ball }));

    // 実行：ヒット済みボールに対して削除処理を呼び出す
    removeBall(ballId);

    // 検証：ボールの状態が変化していないこと
    expect(balls.value).toHaveLength(1);
    expect(balls.value).toEqual(beforeBalls);

    // 検証：削除用の効果音処理が呼び出されないこと
    expect(playPon).not.toHaveBeenCalled();

    // 検証：エフェクトが生成されないこと
    expect(effects.value).toHaveLength(0);

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it('通常ボールの削除時に削除用の効果音処理だけが1回呼び出される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, removeBall } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ボールを1個生成
    addBall(100, 200);

    // ボールのIDを取得
    const ballId = balls.value[0].id;

    // 準備段階で発生した効果音の呼び出し履歴をクリア
    playSound.mockClear();

    // 実行：ボールを削除
    removeBall(ballId);

    // 検証：削除用の効果音処理が1回呼び出されること
    expect(playPon).toHaveBeenCalledTimes(1);

    // 検証：生成用の効果音処理が呼び出されないこと
    expect(playSound).not.toHaveBeenCalled();

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it('削除したボールの中心にエフェクトが1個生成される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, removeBall, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ボールを1個生成
    addBall(100, 200);

    // ボールのIDを取得
    const ballId = balls.value[0].id;

    // 検証：削除前にはエフェクトが存在しないこと
    expect(effects.value).toHaveLength(0);

    // 実行：ボールを削除
    removeBall(ballId);

    // 検証：エフェクトが1個生成されていること
    expect(effects.value).toHaveLength(1);

    // 検証：エフェクトがボールの中心に生成されていること
    expect(effects.value[0]).toMatchObject({
      x: 100,
      y: 200,
    });
  });
  it('デモボールの削除時に削除したボールの情報が通知される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, removeBall } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // ボールを1個生成
    addBall(100, 200);

    // デモボールの状態を再現
    balls.value[0].isDemo = true;

    // 削除対象のボールとIDを保存
    const demoBall = balls.value[0];
    const ballId = demoBall.id;

    // 実行：デモボールを削除
    removeBall(ballId);

    // 検証：デモボールが削除されていること
    expect(balls.value).toHaveLength(0);

    // 検証：デモボールの削除通知が1回呼び出されること
    expect(onDemoBallRemoved).toHaveBeenCalledTimes(1);

    // 検証：削除したデモボールが引数として渡されること
    expect(onDemoBallRemoved).toHaveBeenCalledWith(demoBall);
  });
  it('ボールの中心をタップすると対象のボールが削除される', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, removeBallsAt } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 異なる座標にボールを2個生成
    addBall(100, 200);
    addBall(300, 200);

    // 削除対象と削除対象外のボールのIDを保存
    const targetId = balls.value[0].id;
    const remainingId = balls.value[1].id;

    // 実行：1個目のボールの中心を指定
    const result = removeBallsAt(100, 200);

    // 検証：当たり判定がtrueになること
    expect(result).toBe(true);

    // 検証：ボールが1個になっていること
    expect(balls.value).toHaveLength(1);

    // 検証：対象のボールが削除されていること
    const remainingIds = balls.value.map((ball) => ball.id);

    expect(remainingIds).not.toContain(targetId);

    // 検証：削除対象外のボールが残っていること
    expect(balls.value[0].id).toBe(remainingId);
  });
  it('ボールがない位置をタップしてもボールの状態が変化しない', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, removeBallsAt, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 異なる座標にボールを2個生成
    addBall(100, 200);
    addBall(300, 200);

    // タップ前のボールの状態をコピーして保存
    const beforeBalls = balls.value.map((ball) => ({ ...ball }));

    // 実行：ボールが存在しない位置を指定
    const result = removeBallsAt(200, 200);

    // 検証：当たり判定がfalseになること
    expect(result).toBe(false);

    // 検証：ボールの個数と状態が変化していないこと
    expect(balls.value).toHaveLength(2);
    expect(balls.value).toEqual(beforeBalls);

    // 検証：削除用の効果音処理が呼び出されないこと
    expect(playPon).not.toHaveBeenCalled();

    // 検証：エフェクトが生成されないこと
    expect(effects.value).toHaveLength(0);

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it.each([
    { distance: 29, expected: true, remaining: 0 },
    { distance: 30, expected: false, remaining: 1 },
    { distance: 31, expected: false, remaining: 1 },
  ])(
    '中心から $distance px 離れた位置の当たり判定： $expected',
    ({ distance, expected, remaining }) => {
      // 準備：ボールが存在しない初期状態を作成
      const balls = ref<Ball[]>([]);

      const playSound = vi.fn();
      const playPon = vi.fn();
      const onDemoBallRemoved = vi.fn();

      const { addBall, removeBallsAt } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // 中心座標が（100, 200）のボールを生成
      addBall(100, 200);

      // 実行：中心から指定した距離の位置をタップ
      const result = removeBallsAt(100 + distance, 200);

      // 検証：当たり判定の戻り値が正しいこと
      expect(result).toBe(expected);

      // 検証：残っているボールの個数が正しいこと
      expect(balls.value).toHaveLength(remaining);
    }
  );
  it('重なっている複数のボールを一度に削除できる', () => {
    // 準備：ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { addBall, removeBallsAt, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 一部が重なっているボールを2個生成
    addBall(100, 200);
    addBall(120, 200);

    // 離れた位置にボールを1個生成
    addBall(300, 200);

    // 削除対象外のボールのIDを保存
    const remainingId = balls.value[2].id;

    // 実行：2個のボールが重なっている位置を指定
    const result = removeBallsAt(110, 200);

    // 検証：当たり判定がtrueになること
    expect(result).toBe(true);

    // 検証：重なっている2個のボールが削除されること
    expect(balls.value).toHaveLength(1);

    // 検証：削除対象外のボールが残っていること
    expect(balls.value[0].id).toBe(remainingId);

    // 検証：削除用の効果音処理が2回呼び出されること
    expect(playPon).toHaveBeenCalledTimes(2);

    // 検証：エフェクトが2個生成されること
    expect(effects.value).toHaveLength(2);
  });
});
