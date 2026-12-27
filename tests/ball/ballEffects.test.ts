import { describe, it, expect, vi, afterEach } from 'vitest';
import { ref } from 'vue';
import { useBalls } from '@/composables/ballPlay/useBalls';
import type { Ball } from '@/types/ballPlay';

describe('エフェクトの管理処理', () => {
  // 各テスト終了後にモックを元に戻す
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('指定した座標に正しい初期状態のエフェクトが1個生成される', () => {
    // 準備：現在時刻を1000msに固定
    vi.spyOn(performance, 'now').mockReturnValue(1000);

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { spawnEffect, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 検証：初期状態ではエフェクトが存在しないこと
    expect(effects.value).toHaveLength(0);

    // 実行：指定した座標にエフェクトを生成
    spawnEffect(100, 200);

    // 検証：エフェクトが1個生成されていること
    expect(effects.value).toHaveLength(1);

    // 検証：生成位置と初期状態が正しいこと
    expect(effects.value[0]).toMatchObject({
      x: 100,
      y: 200,
      radius: 0,
      alpha: 1,
      color: '#ffffff',
      createdAt: 1000,
    });
  });
  it.each([
    { elapsed: 50, expectedRadius: 6 },
    { elapsed: 100, expectedRadius: 12 },
    { elapsed: 150, expectedRadius: 18 },
    { elapsed: 250, expectedRadius: 30 },
  ])(
    '経過時間に応じてエフェクトの半径が拡大する： $elapsed ms',
    ({ elapsed, expectedRadius }) => {
      // 準備：現在時刻を1000msに固定
      const nowMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

      // ボールが存在しない初期状態を作成
      const balls = ref<Ball[]>([]);

      const playSound = vi.fn();
      const playPon = vi.fn();
      const onDemoBallRemoved = vi.fn();

      const { spawnEffect, updateEffects, effects } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // エフェクトを1個生成
      spawnEffect(100, 200);

      // 検証：生成直後の半径が0であること
      expect(effects.value[0].radius).toBe(0);

      // 指定した時間が経過した状態を再現
      nowMock.mockReturnValue(1000 + elapsed);

      // 実行：エフェクトを更新
      updateEffects();

      // 検証：エフェクトが削除されていないこと
      expect(effects.value).toHaveLength(1);

      // 検証：経過時間に応じた半径になっていること
      expect(effects.value[0].radius).toBeCloseTo(expectedRadius);

      // 検証：エフェクトの中心座標が変化していないこと
      expect(effects.value[0].x).toBe(100);
      expect(effects.value[0].y).toBe(200);
    }
  );
  it.each([
    { elapsed: 50, expectedAlpha: 0.85 },
    { elapsed: 100, expectedAlpha: 0.7 },
    { elapsed: 150, expectedAlpha: 0.55 },
    { elapsed: 250, expectedAlpha: 0.25 },
  ])(
    '経過時間に応じてエフェクトの透明度が減少する： $elapsed ms',
    ({ elapsed, expectedAlpha }) => {
      // 準備：現在時刻を1000msに固定
      const nowMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

      // ボールが存在しない初期状態を作成
      const balls = ref<Ball[]>([]);

      const playSound = vi.fn();
      const playPon = vi.fn();
      const onDemoBallRemoved = vi.fn();

      const { spawnEffect, updateEffects, effects } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // エフェクトを1個生成
      spawnEffect(100, 200);

      // 検証：生成直後の透明度が1であること
      expect(effects.value[0].alpha).toBe(1);

      // 指定した時間が経過した状態を再現
      nowMock.mockReturnValue(1000 + elapsed);

      // 実行：エフェクトを更新
      updateEffects();

      // 検証：エフェクトが削除されていないこと
      expect(effects.value).toHaveLength(1);

      // 検証：経過時間に応じた透明度になっていること
      expect(effects.value[0].alpha).toBeCloseTo(expectedAlpha);

      // 検証：エフェクトの色が変化していないこと
      expect(effects.value[0].color).toBe('#ffffff');
    }
  );
  it('経過時間が0の場合はエフェクトの初期状態が維持される', () => {
    // 準備：現在時刻を1000msに固定
    vi.spyOn(performance, 'now').mockReturnValue(1000);

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { spawnEffect, updateEffects, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // エフェクトを1個生成
    spawnEffect(100, 200);

    // 更新前のエフェクトの状態をコピーして保存
    const beforeEffect = { ...effects.value[0] };

    // 実行：時刻を進めずにエフェクトを更新
    updateEffects();

    // 検証：エフェクトが削除されていないこと
    expect(effects.value).toHaveLength(1);

    // 検証：半径が0のままであること
    expect(effects.value[0].radius).toBe(0);

    // 検証：不透明度が1のままであること
    expect(effects.value[0].alpha).toBe(1);

    // 検証：エフェクトのすべてのプロパティが
    // 変化していないこと
    expect(effects.value[0]).toEqual(beforeEffect);
  });
  it.each([
    { elapsed: 299, expectedCount: 1 },
    { elapsed: 300, expectedCount: 0 },
    { elapsed: 301, expectedCount: 0 },
  ])(
    '表示時間の境界値におけるエフェクトの残存数： $elapsed ms',
    ({ elapsed, expectedCount }) => {
      // 準備：現在時刻を1000msに固定
      const nowMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

      // ボールが存在しない初期状態を作成
      const balls = ref<Ball[]>([]);

      const playSound = vi.fn();
      const playPon = vi.fn();
      const onDemoBallRemoved = vi.fn();

      const { spawnEffect, updateEffects, effects } = useBalls(
        balls,
        playSound,
        playPon,
        onDemoBallRemoved
      );

      // エフェクトを1個生成
      spawnEffect(100, 200);

      // 検証：更新前はエフェクトが1個存在すること
      expect(effects.value).toHaveLength(1);

      // 指定した時間が経過した状態を再現
      nowMock.mockReturnValue(1000 + elapsed);

      // 実行：エフェクトを更新
      updateEffects();

      // 検証：経過時間に応じた残存数になっていること
      expect(effects.value).toHaveLength(expectedCount);

      // 検証：エフェクトの更新や削除によって
      // 効果音処理が呼び出されないこと
      expect(playSound).not.toHaveBeenCalled();
      expect(playPon).not.toHaveBeenCalled();

      // 検証：デモボールの削除通知が呼び出されないこと
      expect(onDemoBallRemoved).not.toHaveBeenCalled();
    }
  );
  it('経過時間が同じであれば更新回数に関係なくエフェクトの状態が等しくなる', () => {
    // 準備：現在時刻を1000msに固定
    const nowMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    // 更新回数の異なる2つの状態を用意
    const single = useBalls(
      ref<Ball[]>([]),
      playSound,
      playPon,
      onDemoBallRemoved
    );

    const multiple = useBalls(
      ref<Ball[]>([]),
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 同じ時刻・同じ座標にエフェクトを生成
    single.spawnEffect(100, 200);
    multiple.spawnEffect(100, 200);

    // 実行：50ms間隔で4回更新
    for (let elapsed = 50; elapsed <= 200; elapsed += 50) {
      nowMock.mockReturnValue(1000 + elapsed);
      multiple.updateEffects();
    }

    // 実行：200ms経過した時点で1回だけ更新
    single.updateEffects();

    // 検証：両方のエフェクトが残っていること
    expect(single.effects.value).toHaveLength(1);
    expect(multiple.effects.value).toHaveLength(1);

    // 検証：1回更新した場合の半径と不透明度
    expect(single.effects.value[0].radius).toBeCloseTo(24);
    expect(single.effects.value[0].alpha).toBeCloseTo(0.4);

    // 検証：4回更新した場合の半径と不透明度
    expect(multiple.effects.value[0].radius).toBeCloseTo(24);
    expect(multiple.effects.value[0].alpha).toBeCloseTo(0.4);

    // 検証：更新回数が異なっても状態が等しいこと
    expect(single.effects.value[0]).toEqual(multiple.effects.value[0]);
  });
  it('生成時刻が異なるエフェクトがそれぞれ独立して更新・削除される', () => {
    // 準備：現在時刻を1000msに固定
    const nowMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { spawnEffect, updateEffects, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 1個目のエフェクトを生成
    spawnEffect(100, 200);

    // 100ms経過した状態を再現
    nowMock.mockReturnValue(1100);

    // 2個目のエフェクトを生成
    spawnEffect(300, 400);

    // それぞれのエフェクトのIDを保存
    const firstId = effects.value[0].id;
    const secondId = effects.value[1].id;

    // 検証：エフェクトが2個存在すること
    expect(effects.value).toHaveLength(2);

    // 検証：それぞれの生成時刻が正しいこと
    expect(effects.value[0].createdAt).toBe(1000);
    expect(effects.value[1].createdAt).toBe(1100);

    // 実行：現在時刻を1200msに進めて更新
    nowMock.mockReturnValue(1200);
    updateEffects();

    // 検証：両方のエフェクトが残っていること
    expect(effects.value).toHaveLength(2);

    // 検証：1個目は200ms経過した状態になっていること
    expect(effects.value[0].radius).toBeCloseTo(24);
    expect(effects.value[0].alpha).toBeCloseTo(0.4);

    // 検証：2個目は100ms経過した状態になっていること
    expect(effects.value[1].radius).toBeCloseTo(12);
    expect(effects.value[1].alpha).toBeCloseTo(0.7);

    // 実行：現在時刻を1300msに進めて更新
    nowMock.mockReturnValue(1300);
    updateEffects();

    // 検証：1個目だけが削除されていること
    expect(effects.value).toHaveLength(1);
    expect(effects.value.map((effect) => effect.id)).not.toContain(firstId);

    // 検証：2個目のエフェクトが残っていること
    expect(effects.value[0].id).toBe(secondId);

    // 検証：残ったエフェクトが正常に更新されていること
    expect(effects.value[0].radius).toBeCloseTo(24);
    expect(effects.value[0].alpha).toBeCloseTo(0.4);

    // 検証：生成位置と生成時刻が維持されていること
    expect(effects.value[0].x).toBe(300);
    expect(effects.value[0].y).toBe(400);
    expect(effects.value[0].createdAt).toBe(1100);

    // 実行：現在時刻を1400msに進めて更新
    nowMock.mockReturnValue(1400);
    updateEffects();

    // 検証：2個目のエフェクトも削除されていること
    expect(effects.value).toHaveLength(0);
  });
  it('複数のエフェクトが同時に表示時間の上限に到達するとすべて削除される', () => {
    // 準備：現在時刻を1000msに固定
    const nowMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { spawnEffect, updateEffects, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 同じ時刻に3個のエフェクトを生成
    spawnEffect(100, 200);
    spawnEffect(300, 400);
    spawnEffect(500, 200);

    // 検証：エフェクトが3個存在すること
    expect(effects.value).toHaveLength(3);

    // 実行：299ms経過した状態で更新
    nowMock.mockReturnValue(1299);
    updateEffects();

    // 検証：表示時間の上限に到達する前は
    // すべてのエフェクトが残っていること
    expect(effects.value).toHaveLength(3);

    // 実行：300ms経過した状態で更新
    nowMock.mockReturnValue(1300);
    updateEffects();

    // 検証：1回の更新ですべて削除されること
    expect(effects.value).toHaveLength(0);

    // 検証：不要な効果音処理が呼び出されないこと
    expect(playSound).not.toHaveBeenCalled();
    expect(playPon).not.toHaveBeenCalled();

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
  it('エフェクトが0個の場合は不要な処理を行わず正常に終了する', () => {
    // 準備：現在時刻の取得処理をモック
    const nowMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

    // ボールが存在しない初期状態を作成
    const balls = ref<Ball[]>([]);

    const playSound = vi.fn();
    const playPon = vi.fn();
    const onDemoBallRemoved = vi.fn();

    const { updateEffects, effects } = useBalls(
      balls,
      playSound,
      playPon,
      onDemoBallRemoved
    );

    // 検証：初期状態ではエフェクトが存在しないこと
    expect(effects.value).toHaveLength(0);

    // 準備段階の時刻取得の呼び出し履歴をクリア
    nowMock.mockClear();

    // 実行・検証：エラーが発生しないこと
    expect(() => updateEffects()).not.toThrow();

    // 検証：不要な現在時刻の取得が行われないこと
    expect(nowMock).not.toHaveBeenCalled();

    // 検証：エフェクトが0個のままであること
    expect(effects.value).toHaveLength(0);

    // 検証：不要な効果音処理が呼び出されないこと
    expect(playSound).not.toHaveBeenCalled();
    expect(playPon).not.toHaveBeenCalled();

    // 検証：デモボールの削除通知が呼び出されないこと
    expect(onDemoBallRemoved).not.toHaveBeenCalled();
  });
});
