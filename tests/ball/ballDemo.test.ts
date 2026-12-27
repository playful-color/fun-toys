import { describe, it, expect, vi, afterEach } from 'vitest';
import { ref } from 'vue';
import { useDemo } from '@/composables/ballPlay/useDemo';
import type { Ball } from '@/types/ballPlay';

describe('デモ演出の管理処理', () => {
  // 各テスト終了後にモックとグローバル変数を元に戻す
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    {
      device: 'PC',
      width: 800,
      height: 600,
      expectedX: -60,
      expectedY: 220,
    },
    {
      device: 'スマホ',
      width: 360,
      height: 600,
      expectedX: 150,
      expectedY: 540,
    },
  ])(
    '初回デモボールが正しい位置と初期状態で生成される： $device',
    ({ width, height, expectedX, expectedY }) => {
      // 準備：画面サイズを再現
      vi.stubGlobal('window', {
        innerWidth: width,
        innerHeight: height,
        scrollY: 0,
      });

      // メッセージ要素をモック
      const messageEl = {
        getBoundingClientRect: vi.fn().mockReturnValue({
          top: 200,
          bottom: 300,
          left: 100,
          right: 260,
          width: 160,
          height: 100,
        }),
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      };

      // documentからメッセージ要素を取得できる状態を再現
      vi.stubGlobal('document', {
        querySelector: vi.fn().mockReturnValue(messageEl),
      });

      // 生成時刻とランダムな色を固定
      vi.spyOn(Date, 'now').mockReturnValue(1000);
      vi.spyOn(Math, 'random').mockReturnValue(0);

      // デモ演出の初期状態を作成
      const balls = ref<Ball[]>([]);
      const messageVisible = ref<boolean>(false);

      const { spawnFirstDemoBall, demoPlayed } = useDemo(messageVisible, balls);

      // 実行：初回デモボールを生成
      spawnFirstDemoBall();

      // 検証：デモボールが1個生成されていること
      expect(balls.value).toHaveLength(1);

      // 検証：生成位置と初期状態が正しいこと
      expect(balls.value[0]).toMatchObject({
        id: 1000,
        type: 'target',
        x: expectedX,
        y: expectedY,
        vx: 0,
        vy: 0,
        color: '#F2A5A0',
        scale: 1,
        hit: false,
        isDemo: true,
        isFirst: true,
      });

      // 検証：デモの実行済みフラグがfalseであること
      expect(demoPlayed.value).toBe(false);
    }
  );
  it.each([
    {
      width: 767,
      expectedX: 353.5,
      expectedY: 540,
    },
    {
      width: 768,
      expectedX: 354,
      expectedY: 540,
    },
    {
      width: 769,
      expectedX: -60,
      expectedY: 220,
    },
  ])(
    '画面幅の境界値に応じて初回デモボールの生成位置が切り替わる： $width px',
    ({ width, expectedX, expectedY }) => {
      // 準備：境界値に対応した画面サイズを再現
      vi.stubGlobal('window', {
        innerWidth: width,
        innerHeight: 600,
        scrollY: 0,
      });

      // メッセージ要素をモック
      const messageEl = {
        getBoundingClientRect: vi.fn().mockReturnValue({
          top: 200,
          bottom: 300,
          left: 100,
          right: 260,
          width: 160,
          height: 100,
        }),
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      };

      // documentからメッセージ要素を取得できる状態を再現
      vi.stubGlobal('document', {
        querySelector: vi.fn().mockReturnValue(messageEl),
      });

      // 生成時刻とランダムな色を固定
      vi.spyOn(Date, 'now').mockReturnValue(1000);
      vi.spyOn(Math, 'random').mockReturnValue(0);

      // デモ演出の初期状態を作成
      const balls = ref<Ball[]>([]);
      const messageVisible = ref<boolean>(false);

      const { spawnFirstDemoBall } = useDemo(messageVisible, balls);

      // 実行：初回デモボールを生成
      spawnFirstDemoBall();

      // 検証：デモボールが1個生成されていること
      expect(balls.value).toHaveLength(1);

      // 検証：画面幅に応じた生成位置になっていること
      expect(balls.value[0].x).toBe(expectedX);
      expect(balls.value[0].y).toBe(expectedY);

      // 検証：初回デモボールとして生成されていること
      expect(balls.value[0].isDemo).toBe(true);
      expect(balls.value[0].isFirst).toBe(true);
    }
  );
  it('メッセージ要素が存在しない場合は初回デモボールが生成されない', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
      scrollY: 0,
    });

    // メッセージ要素が存在しない状態を再現
    const querySelector = vi.fn().mockReturnValue(null);

    vi.stubGlobal('document', {
      querySelector,
    });

    // デモ演出の初期状態を作成
    const balls = ref<Ball[]>([]);
    const messageVisible = ref<boolean>(false);

    const { spawnFirstDemoBall, demoPlayed } = useDemo(messageVisible, balls);

    // 検証：初期状態ではボールが存在しないこと
    expect(balls.value).toHaveLength(0);

    // 実行・検証：例外が発生しないこと
    expect(() => spawnFirstDemoBall()).not.toThrow();

    // 検証：メッセージ要素の取得処理が行われていること
    expect(querySelector).toHaveBeenCalledWith('.message');

    // 検証：初回デモボールが生成されていないこと
    expect(balls.value).toHaveLength(0);

    // 検証：メッセージの表示状態が変化していないこと
    expect(messageVisible.value).toBe(false);

    // 検証：デモの実行済みフラグが変化していないこと
    expect(demoPlayed.value).toBe(false);
  });
  it('デモ演出の初期化時にメッセージへ透過クラスが追加される', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
      scrollY: 0,
    });

    // メッセージ要素のクラス操作をモック
    const messageEl = {
      classList: {
        add: vi.fn(),
        remove: vi.fn(),
      },
    };

    // documentからメッセージ要素を取得できる状態を再現
    const querySelector = vi.fn().mockReturnValue(messageEl);

    vi.stubGlobal('document', {
      querySelector,
    });

    // デモ演出の初期状態を作成
    const balls = ref<Ball[]>([]);
    const messageVisible = ref<boolean>(false);

    // 実行：デモ演出を初期化
    const { demoPlayed } = useDemo(messageVisible, balls);

    // 検証：メッセージ要素が取得されていること
    expect(querySelector).toHaveBeenCalledWith('.message');

    // 検証：透過クラスの追加処理が呼び出されること
    expect(messageEl.classList.add).toHaveBeenCalledWith('transparent');

    // 検証：クラスの追加処理が1回だけ呼び出されること
    expect(messageEl.classList.add).toHaveBeenCalledTimes(1);

    // 検証：クラスの削除処理が呼び出されないこと
    expect(messageEl.classList.remove).not.toHaveBeenCalled();

    // 検証：メッセージの表示フラグが変化していないこと
    expect(messageVisible.value).toBe(false);

    // 検証：ボールが生成されていないこと
    expect(balls.value).toHaveLength(0);

    // 検証：デモの実行済みフラグがfalseであること
    expect(demoPlayed.value).toBe(false);
  });
  it.each([
    {
      device: 'PC',
      width: 800,
      frameScale: 0,
      first: [-60, 270],
      second: [-60, 270],
      velocity: [6, 0],
    },
    {
      device: 'PC',
      width: 800,
      frameScale: 0.5,
      first: [-57, 270],
      second: [-51, 270],
      velocity: [6, 0],
    },
    {
      device: 'PC',
      width: 800,
      frameScale: 1,
      first: [-54, 270],
      second: [-42, 270],
      velocity: [6, 0],
    },
    {
      device: 'PC',
      width: 800,
      frameScale: 2,
      first: [-48, 270],
      second: [-24, 270],
      velocity: [6, 0],
    },
    {
      device: 'スマホ',
      width: 360,
      frameScale: 0,
      first: [150, 540],
      second: [150, 540],
      velocity: [0, -3],
    },
    {
      device: 'スマホ',
      width: 360,
      frameScale: 0.5,
      first: [150, 538.5],
      second: [150, 535.5],
      velocity: [0, -3],
    },
    {
      device: 'スマホ',
      width: 360,
      frameScale: 1,
      first: [150, 537],
      second: [150, 531],
      velocity: [0, -3],
    },
    {
      device: 'スマホ',
      width: 360,
      frameScale: 2,
      first: [150, 534],
      second: [150, 522],
      velocity: [0, -3],
    },
  ])(
    '初回デモボールがフレーム補正に応じて移動する： $device / frameScale = $frameScale',
    ({ width, frameScale, first, second, velocity }) => {
      // 準備：画面サイズを再現
      vi.stubGlobal('window', {
        innerWidth: width,
        innerHeight: 600,
        scrollY: 0,
      });

      // メッセージ要素を画面中央の高さに配置
      const messageEl = {
        getBoundingClientRect: vi.fn().mockReturnValue({
          top: 250,
          bottom: 350,
          left: 100,
          right: 260,
          width: 160,
          height: 100,
        }),
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      };

      vi.stubGlobal('document', {
        querySelector: vi.fn().mockReturnValue(messageEl),
      });

      // 生成時刻とランダムな色を固定
      vi.spyOn(Date, 'now').mockReturnValue(1000);
      vi.spyOn(Math, 'random').mockReturnValue(0);

      // デモ演出の初期状態を作成
      const balls = ref<Ball[]>([]);
      const messageVisible = ref<boolean>(false);

      const { spawnFirstDemoBall, updateFirstDemoBall } = useDemo(
        messageVisible,
        balls
      );

      // 初回デモボールを生成
      spawnFirstDemoBall();

      // 検証：生成直後の速度が0であること
      expect(balls.value).toHaveLength(1);
      expect(balls.value[0].vx).toBe(0);
      expect(balls.value[0].vy).toBe(0);

      // 実行：1回目の更新
      updateFirstDemoBall(frameScale);

      // 検証：1回目の移動先と速度が正しいこと
      expect([balls.value[0].x, balls.value[0].y]).toEqual(first);

      expect([balls.value[0].vx, balls.value[0].vy]).toEqual(velocity);

      // 実行：2回目の更新
      updateFirstDemoBall(frameScale);

      // 検証：2回目の移動先と速度が正しいこと
      expect([balls.value[0].x, balls.value[0].y]).toEqual(second);

      expect([balls.value[0].vx, balls.value[0].vy]).toEqual(velocity);

      // 検証：初回デモボールの状態が維持されること
      expect(balls.value).toHaveLength(1);
      expect(balls.value[0].isDemo).toBe(true);
      expect(balls.value[0].isFirst).toBe(true);
      expect(balls.value[0].hit).toBe(false);

      // 検証：メッセージに到達していないこと
      expect(messageVisible.value).toBe(false);
    }
  );
  it.each([
    {
      device: 'PC',
      width: 800,
      before: [34, 270],
      inside: [41, 270],
      slowVelocity: [1, 0],
      after: [260, 270],
      passed: [267, 270],
      normalVelocity: [6, 0],
    },
    {
      device: 'スマホ',
      width: 360,
      before: [150, 313],
      inside: [150, 309],
      slowVelocity: [0, -1],
      after: [150, 130],
      passed: [150, 126],
      normalVelocity: [0, -3],
    },
  ])(
    '初回デモボールがメッセージ付近で減速し通過後に通常速度へ戻る： $device',
    ({
      width,
      before,
      inside,
      slowVelocity,
      after,
      passed,
      normalVelocity,
    }) => {
      // 準備：画面サイズを再現
      vi.stubGlobal('window', {
        innerWidth: width,
        innerHeight: 600,
        scrollY: 0,
      });

      // メッセージ要素をモック
      const messageEl = {
        getBoundingClientRect: vi.fn().mockReturnValue({
          top: 250,
          bottom: 350,
          left: 100,
          right: 260,
          width: 160,
          height: 100,
        }),
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      };

      vi.stubGlobal('document', {
        querySelector: vi.fn().mockReturnValue(messageEl),
      });

      // 生成時刻とランダムな色を固定
      vi.spyOn(Date, 'now').mockReturnValue(1000);
      vi.spyOn(Math, 'random').mockReturnValue(0);

      // デモ演出の初期状態を作成
      const balls = ref<Ball[]>([]);
      const messageVisible = ref<boolean>(false);

      const { spawnFirstDemoBall, updateFirstDemoBall } = useDemo(
        messageVisible,
        balls
      );

      // 初回デモボールを生成し、通常速度を設定
      spawnFirstDemoBall();
      updateFirstDemoBall(1);

      // 検証：メッセージ到達前の速度が正しいこと
      expect([balls.value[0].vx, balls.value[0].vy]).toEqual(normalVelocity);

      expect(messageVisible.value).toBe(false);

      // 初期化時の透過クラス追加の呼び出し履歴をクリア
      messageEl.classList.add.mockClear();

      // メッセージ到達直前の座標を再現
      balls.value[0].x = before[0];
      balls.value[0].y = before[1];

      // 実行：メッセージに到達
      updateFirstDemoBall(1);

      // 検証：メッセージの表示フラグがtrueになること
      expect(messageVisible.value).toBe(true);

      // 検証：移動速度が低下していること
      expect([balls.value[0].vx, balls.value[0].vy]).toEqual(slowVelocity);

      // 検証：減速後の移動先が正しいこと
      expect([balls.value[0].x, balls.value[0].y]).toEqual(inside);

      // 検証：通過後の透過クラス追加処理が
      // まだ呼び出されていないこと
      expect(messageEl.classList.add).not.toHaveBeenCalled();

      // メッセージ通過時の座標を再現
      balls.value[0].x = after[0];
      balls.value[0].y = after[1];

      // 実行：メッセージ通過後の更新
      updateFirstDemoBall(1);

      // 検証：通常速度に戻っていること
      expect([balls.value[0].vx, balls.value[0].vy]).toEqual(normalVelocity);

      // 検証：通過後の移動先が正しいこと
      expect([balls.value[0].x, balls.value[0].y]).toEqual(passed);

      // 検証：透過クラスの追加処理が呼び出されること
      expect(messageEl.classList.add).toHaveBeenCalledWith('transparent');

      expect(messageEl.classList.add).toHaveBeenCalledTimes(1);

      // 検証：メッセージの表示状態が維持されること
      expect(messageVisible.value).toBe(true);

      // 検証：初回デモボールが残っていること
      expect(balls.value).toHaveLength(1);
      expect(balls.value[0].hit).toBe(false);
    }
  );
  it.each([
    {
      device: 'PC',
      width: 800,
      before: [799, 270],
      edge: [800, 270],
      outside: [801, 270],
    },
    {
      device: 'スマホ',
      width: 360,
      before: [150, 1],
      edge: [150, 0],
      outside: [150, -61],
    },
  ])(
    '初回デモボールが画面外に移動し終了判定時間を超えると終了する： $device',
    ({ width, before, edge, outside }) => {
      // 準備：画面サイズを再現
      vi.stubGlobal('window', {
        innerWidth: width,
        innerHeight: 600,
        scrollY: 0,
      });

      // メッセージ要素をモック
      const messageEl = {
        getBoundingClientRect: vi.fn().mockReturnValue({
          top: 250,
          bottom: 350,
          left: 100,
          right: 260,
          width: 160,
          height: 100,
        }),
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      };

      vi.stubGlobal('document', {
        querySelector: vi.fn().mockReturnValue(messageEl),
      });

      // 現在時刻とランダムな色を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      vi.spyOn(Math, 'random').mockReturnValue(0);

      // デモ演出の初期状態を作成
      const balls = ref<Ball[]>([]);
      const messageVisible = ref<boolean>(false);

      const { spawnFirstDemoBall, updateFirstDemoBall } = useDemo(
        messageVisible,
        balls
      );

      // 初回デモボールを生成
      spawnFirstDemoBall();

      // 画面端に到達する直前の座標を再現
      balls.value[0].x = before[0];
      balls.value[0].y = before[1];

      // 実行：座標を移動させずに更新
      updateFirstDemoBall(0);

      // 検証：終了判定の開始時刻が未設定であること
      expect(balls.value[0].exitTime).toBeUndefined();
      expect(balls.value[0].hit).toBe(false);

      // 画面端に到達した状態を再現
      nowMock.mockReturnValue(1100);
      balls.value[0].x = edge[0];
      balls.value[0].y = edge[1];

      // 実行：画面端での更新
      updateFirstDemoBall(0);

      // 検証：終了判定の開始時刻が記録されること
      expect(balls.value[0].exitTime).toBe(1100);
      expect(balls.value[0].hit).toBe(false);

      // 完全に画面外へ移動した状態を再現
      nowMock.mockReturnValue(1200);
      balls.value[0].x = outside[0];
      balls.value[0].y = outside[1];

      // 実行：画面外での更新
      updateFirstDemoBall(0);

      // 検証：開始時刻が上書きされないこと
      expect(balls.value[0].exitTime).toBe(1100);
      expect(balls.value[0].hit).toBe(false);

      // 実行：終了判定開始から499ms経過
      nowMock.mockReturnValue(1599);
      updateFirstDemoBall(0);

      // 検証：まだ終了していないこと
      expect(balls.value[0].hit).toBe(false);

      // 実行：終了判定開始から500ms経過
      nowMock.mockReturnValue(1600);
      updateFirstDemoBall(0);

      // 検証：500msちょうどでは終了しないこと
      expect(balls.value[0].hit).toBe(false);

      // 実行：終了判定開始から501ms経過
      nowMock.mockReturnValue(1601);
      updateFirstDemoBall(0);

      // 検証：終了条件を満たしていること
      expect(balls.value[0].hit).toBe(true);

      // 検証：終了判定の開始時刻が維持されること
      expect(balls.value[0].exitTime).toBe(1100);

      // 検証：終了判定の段階では配列に残っていること
      expect(balls.value).toHaveLength(1);

      // 終了後の状態をコピーして保存
      const finishedBall = { ...balls.value[0] };

      // 実行：終了後に再度更新
      nowMock.mockReturnValue(1700);
      updateFirstDemoBall(1);

      // 検証：終了済みの初回デモボールが更新されないこと
      expect(balls.value[0]).toEqual(finishedBall);
    }
  );
  it('初回デモボールを途中で削除するとメッセージが表示され初回演出が終了する', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
      scrollY: 0,
    });

    // メッセージ要素をモック
    const messageEl = {
      getBoundingClientRect: vi.fn().mockReturnValue({
        top: 250,
        bottom: 350,
        left: 100,
        right: 260,
        width: 160,
        height: 100,
      }),
      classList: {
        add: vi.fn(),
        remove: vi.fn(),
      },
    };

    const querySelector = vi.fn().mockReturnValue(messageEl);

    vi.stubGlobal('document', {
      querySelector,
    });

    // デモ演出の初期状態を作成
    const balls = ref<Ball[]>([]);
    const messageVisible = ref<boolean>(false);

    const {
      spawnFirstDemoBall,
      updateFirstDemoBall,
      handleDemoBallRemoved,
      demoPlayed,
    } = useDemo(messageVisible, balls);

    // 初回デモボールを生成して移動を開始
    spawnFirstDemoBall();
    updateFirstDemoBall(1);

    // 削除対象の初回デモボールを保存
    const firstBall = balls.value[0];

    // 検証：メッセージに到達していないこと
    expect(messageVisible.value).toBe(false);
    expect(demoPlayed.value).toBe(false);

    // 初期化時の透過クラス追加の呼び出し履歴をクリア
    messageEl.classList.add.mockClear();

    // useBalls側で初回デモボールが削除された状態を再現
    firstBall.hit = true;
    balls.value = [];

    // 実行：初回デモボールの削除を通知
    handleDemoBallRemoved(firstBall);

    // 検証：メッセージが表示状態になること
    expect(messageVisible.value).toBe(true);

    // 検証：透過クラスの追加処理が呼び出されること
    expect(messageEl.classList.add).toHaveBeenCalledWith('transparent');

    expect(messageEl.classList.add).toHaveBeenCalledTimes(1);

    // 検証：デモの実行済みフラグがtrueになること
    expect(demoPlayed.value).toBe(true);

    // 削除済みボールの状態をコピーして保存
    const removedBall = { ...firstBall };

    // メッセージ要素の取得処理の呼び出し履歴をクリア
    querySelector.mockClear();

    // 実行：初回デモボールの更新処理を再度実行
    updateFirstDemoBall(1);

    // 検証：メッセージ要素の取得処理が行われないこと
    expect(querySelector).not.toHaveBeenCalled();

    // 検証：削除済みの初回デモボールが更新されないこと
    expect(firstBall).toEqual(removedBall);

    // 検証：メッセージの表示状態が維持されること
    expect(messageVisible.value).toBe(true);
  });
  it('初めてデモボールを削除すると8方向に散布するボールが生成される', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
      scrollY: 0,
    });

    // メッセージ要素をモック
    const messageEl = {
      classList: {
        add: vi.fn(),
        remove: vi.fn(),
      },
    };

    vi.stubGlobal('document', {
      querySelector: vi.fn().mockReturnValue(messageEl),
    });

    // 生成時刻とランダム値を固定
    vi.spyOn(Date, 'now').mockReturnValue(1000);

    const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0);

    // デモ演出の初期状態を作成
    const balls = ref<Ball[]>([]);
    const messageVisible = ref<boolean>(false);

    const { spawnNormalDemoBall, handleDemoBallRemoved, demoPlayed } = useDemo(
      messageVisible,
      balls
    );

    // 通常デモボールを1個生成
    spawnNormalDemoBall();

    // 削除対象のデモボールを保存
    const demoBall = balls.value[0];

    // 画面内に移動した状態を再現
    demoBall.x = 200;
    demoBall.y = 250;

    // 検証：まだデモボールが削除されていないこと
    expect(demoPlayed.value).toBe(false);
    expect(balls.value).toHaveLength(1);

    // 散布ボールごとのランダム値を設定
    for (let i = 0; i < 8; i++) {
      randomMock
        .mockReturnValueOnce(0.5)
        .mockReturnValueOnce((i + 1) / 16)
        .mockReturnValueOnce(0);
    }

    // デモボールが削除された状態を再現
    demoBall.hit = true;
    balls.value = [];

    // 実行：デモボールの削除を通知
    handleDemoBallRemoved(demoBall);

    // 検証：散布ボールが8個生成されること
    expect(balls.value).toHaveLength(8);

    // 検証：デモの実行済みフラグがtrueになること
    expect(demoPlayed.value).toBe(true);

    // 斜め方向の速度成分を計算
    const diagonal = 1.25 / Math.sqrt(2);

    // 8方向の期待する速度
    const expectedVelocities = [
      [1.25, 0],
      [diagonal, diagonal],
      [0, 1.25],
      [-diagonal, diagonal],
      [-1.25, 0],
      [-diagonal, -diagonal],
      [0, -1.25],
      [diagonal, -diagonal],
    ];

    balls.value.forEach((ball, index) => {
      // 検証：削除されたデモボールと同じ座標に生成されること
      expect(ball.x).toBe(200);
      expect(ball.y).toBe(250);

      // 検証：通常のカラーボールとして生成されること
      expect(ball.type).toBe('target');
      expect(ball.color).toBe('#F2A5A0');
      expect(ball.scale).toBe(1);
      expect(ball.hit).toBe(false);
      expect(ball.isDemo).toBeUndefined();
      expect(ball.isFirst).toBeUndefined();

      // 検証：45度間隔の方向に速度が設定されること
      expect(ball.vx).toBeCloseTo(expectedVelocities[index][0]);
      expect(ball.vy).toBeCloseTo(expectedVelocities[index][1]);

      // 検証：すべてのボールの移動速度が等しいこと
      expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(1.25);
    });
  });
  it('四方散布は最初のデモボール削除時だけ実行される', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
      scrollY: 0,
    });

    // メッセージ要素をモック
    const messageEl = {
      classList: {
        add: vi.fn(),
        remove: vi.fn(),
      },
    };

    vi.stubGlobal('document', {
      querySelector: vi.fn().mockReturnValue(messageEl),
    });

    // 生成時刻とランダム値を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0);

    // デモ演出の初期状態を作成
    const balls = ref<Ball[]>([]);
    const messageVisible = ref<boolean>(false);

    const { spawnNormalDemoBall, handleDemoBallRemoved, demoPlayed } = useDemo(
      messageVisible,
      balls
    );

    // 削除済みの通常カラーボールを用意
    const normalBall: Ball = {
      id: 1,
      type: 'target',
      x: 200,
      y: 250,
      vx: 1,
      vy: 0,
      color: '#F2A5A0',
      scale: 1,
      hit: true,
    };

    // 実行：通常カラーボールの削除を通知
    handleDemoBallRemoved(normalBall);

    // 検証：四方散布が実行されないこと
    expect(balls.value).toHaveLength(0);
    expect(demoPlayed.value).toBe(false);

    // 1個目のデモボールを生成
    spawnNormalDemoBall();

    const firstDemo = balls.value[0];

    // 散布ボールごとのランダム値を設定
    for (let i = 0; i < 8; i++) {
      randomMock
        .mockReturnValueOnce(0.5)
        .mockReturnValueOnce((i + 1) / 16)
        .mockReturnValueOnce(0);
    }

    // 1個目のデモボールが削除された状態を再現
    firstDemo.hit = true;
    balls.value = [];

    // 実行：1個目のデモボールの削除を通知
    handleDemoBallRemoved(firstDemo);

    // 検証：四方散布が実行されること
    expect(balls.value).toHaveLength(8);
    expect(demoPlayed.value).toBe(true);

    // 散布されたボールの状態をコピーして保存
    const scatteredBalls = balls.value.map((ball) => ({
      ...ball,
    }));

    // 現在時刻を進めて2個目のデモボールを生成
    nowMock.mockReturnValue(2000);
    spawnNormalDemoBall();

    // 検証：散布ボール8個とデモボール1個が存在すること
    expect(balls.value).toHaveLength(9);

    const secondDemo = balls.value[8];

    // 2個目のデモボールが削除された状態を再現
    secondDemo.hit = true;
    balls.value = balls.value.filter((ball) => ball.id !== secondDemo.id);

    // 実行：2個目のデモボールの削除を通知
    handleDemoBallRemoved(secondDemo);

    // 検証：四方散布が再実行されないこと
    expect(balls.value).toHaveLength(8);

    // 検証：デモの実行済みフラグが維持されること
    expect(demoPlayed.value).toBe(true);

    // 検証：既存の散布ボールの状態が変化しないこと
    expect(balls.value).toEqual(scatteredBalls);

    // 検証：メッセージの表示状態が変化しないこと
    expect(messageVisible.value).toBe(false);
  });
  it.each([
    {
      device: 'PC',
      width: 800,
      expectedX: -60,
      expectedY: 270,
      expectedVx: 2,
      expectedVy: 0,
    },
    {
      device: 'スマホ',
      width: 360,
      expectedX: 150,
      expectedY: 540,
      expectedVx: 0,
      expectedVy: -2,
    },
  ])(
    '通常デモボールが正しい位置と初期状態で生成される： $device',
    ({ width, expectedX, expectedY, expectedVx, expectedVy }) => {
      // 準備：画面サイズを再現
      vi.stubGlobal('window', {
        innerWidth: width,
        innerHeight: 600,
        scrollY: 0,
      });

      // メッセージ要素をモック
      const messageEl = {
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      };

      vi.stubGlobal('document', {
        querySelector: vi.fn().mockReturnValue(messageEl),
      });

      // 生成時刻とランダムな色を固定
      vi.spyOn(Date, 'now').mockReturnValue(1000);
      vi.spyOn(Math, 'random').mockReturnValue(0);

      // デモ演出の初期状態を作成
      const balls = ref<Ball[]>([]);
      const messageVisible = ref<boolean>(false);

      const { spawnNormalDemoBall, demoPlayed } = useDemo(
        messageVisible,
        balls
      );

      // 検証：初期状態ではボールが存在しないこと
      expect(balls.value).toHaveLength(0);

      // 実行：通常デモボールを生成
      spawnNormalDemoBall();

      // 検証：通常デモボールが1個生成されていること
      expect(balls.value).toHaveLength(1);

      // 検証：生成位置・速度・初期状態が正しいこと
      expect(balls.value[0]).toMatchObject({
        id: 1000,
        type: 'target',
        x: expectedX,
        y: expectedY,
        vx: expectedVx,
        vy: expectedVy,
        color: '#F2A5A0',
        scale: 1,
        hit: false,
        isDemo: true,
        isFirst: false,
      });

      // 検証：終了判定の開始時刻が未設定であること
      expect(balls.value[0].exitTime).toBeUndefined();

      // 検証：メッセージの表示状態が変化しないこと
      expect(messageVisible.value).toBe(false);

      // 検証：デモの実行済みフラグが変化しないこと
      expect(demoPlayed.value).toBe(false);
    }
  );
  it.each([
    { device: 'PC', width: 800, frameScale: 0, expectedX: -60, expectedY: 270 },
    {
      device: 'PC',
      width: 800,
      frameScale: 0.5,
      expectedX: -58,
      expectedY: 270,
    },
    { device: 'PC', width: 800, frameScale: 1, expectedX: -56, expectedY: 270 },
    { device: 'PC', width: 800, frameScale: 2, expectedX: -52, expectedY: 270 },
    {
      device: 'スマホ',
      width: 360,
      frameScale: 0,
      expectedX: 150,
      expectedY: 540,
    },
    {
      device: 'スマホ',
      width: 360,
      frameScale: 0.5,
      expectedX: 150,
      expectedY: 538,
    },
    {
      device: 'スマホ',
      width: 360,
      frameScale: 1,
      expectedX: 150,
      expectedY: 536,
    },
    {
      device: 'スマホ',
      width: 360,
      frameScale: 2,
      expectedX: 150,
      expectedY: 532,
    },
  ])(
    '通常デモボールがフレーム補正に応じて移動する： $device / frameScale = $frameScale',
    ({ width, frameScale, expectedX, expectedY }) => {
      // 準備：画面サイズを再現
      vi.stubGlobal('window', {
        innerWidth: width,
        innerHeight: 600,
        scrollY: 0,
      });

      // メッセージ要素をモック
      const messageEl = {
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      };

      vi.stubGlobal('document', {
        querySelector: vi.fn().mockReturnValue(messageEl),
      });

      // 生成時刻とランダムな色を固定
      vi.spyOn(Date, 'now').mockReturnValue(1000);
      vi.spyOn(Math, 'random').mockReturnValue(0);

      // デモ演出の初期状態を作成
      const balls = ref<Ball[]>([]);
      const messageVisible = ref<boolean>(false);

      const { spawnNormalDemoBall, updateNormalDemoBalls } = useDemo(
        messageVisible,
        balls
      );

      // 通常デモボールを生成
      spawnNormalDemoBall();

      // 更新前の速度を保存
      const beforeVx = balls.value[0].vx;
      const beforeVy = balls.value[0].vy;

      // 移動処理の対象外となる初回デモボールを用意
      const firstDemo: Ball = {
        ...balls.value[0],
        id: 1,
        x: 100,
        y: 100,
        vx: 3,
        vy: 2,
        isFirst: true,
      };

      // 移動処理の対象外となる通常カラーボールを用意
      const normalBall: Ball = {
        ...balls.value[0],
        id: 2,
        x: 200,
        y: 200,
        vx: 3,
        vy: 2,
        isDemo: false,
        isFirst: false,
      };

      balls.value.push(firstDemo, normalBall);

      // 移動対象外のボールの状態をコピーして保存
      const beforeOtherBalls = balls.value
        .slice(1)
        .map((ball) => ({ ...ball }));

      // 実行：指定したフレーム補正値で更新
      updateNormalDemoBalls(frameScale);

      // 検証：すべてのボールが残っていること
      expect(balls.value).toHaveLength(3);

      // 検証：通常デモボールの移動先が正しいこと
      expect(balls.value[0].x).toBeCloseTo(expectedX);
      expect(balls.value[0].y).toBeCloseTo(expectedY);

      // 検証：通常デモボールの速度が維持されること
      expect(balls.value[0].vx).toBe(beforeVx);
      expect(balls.value[0].vy).toBe(beforeVy);

      // 検証：通常デモボールの状態が維持されること
      expect(balls.value[0].isDemo).toBe(true);
      expect(balls.value[0].isFirst).toBe(false);
      expect(balls.value[0].hit).toBe(false);
      expect(balls.value[0].exitTime).toBeUndefined();

      // 検証：初回デモボールと通常カラーボールが
      // 更新されていないこと
      expect(balls.value.slice(1)).toEqual(beforeOtherBalls);

      // 検証：メッセージの表示状態が変化しないこと
      expect(messageVisible.value).toBe(false);
    }
  );
  it.each([
    {
      device: 'PC',
      width: 800,
      before: [799, 270],
      edge: [800, 270],
      outside: [801, 270],
    },
    {
      device: 'スマホ',
      width: 360,
      before: [150, 1],
      edge: [150, 0],
      outside: [150, -61],
    },
  ])(
    '通常デモボールが終了判定時間を超えると削除される： $device',
    ({ width, before, edge, outside }) => {
      // 準備：画面サイズを再現
      vi.stubGlobal('window', {
        innerWidth: width,
        innerHeight: 600,
        scrollY: 0,
      });

      // メッセージ要素をモック
      const messageEl = {
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      };

      vi.stubGlobal('document', {
        querySelector: vi.fn().mockReturnValue(messageEl),
      });

      // 現在時刻とランダムな色を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      vi.spyOn(Math, 'random').mockReturnValue(0);

      // デモ演出の初期状態を作成
      const balls = ref<Ball[]>([]);
      const messageVisible = ref<boolean>(false);

      const { spawnNormalDemoBall, updateNormalDemoBalls, demoPlayed } =
        useDemo(messageVisible, balls);

      // 通常デモボールを生成
      spawnNormalDemoBall();

      const demoBall = balls.value[0];

      // 削除対象外となる通常カラーボールを用意
      const normalBall: Ball = {
        id: 1,
        type: 'target',
        x: 200,
        y: 200,
        vx: 1,
        vy: 1,
        color: '#F2A5A0',
        scale: 1,
        hit: false,
      };

      balls.value.push(normalBall);

      // 通常カラーボールの状態をコピーして保存
      const beforeNormalBall = { ...normalBall };

      // 画面端に到達する直前の座標を再現
      demoBall.x = before[0];
      demoBall.y = before[1];

      // 実行：座標を移動させずに更新
      updateNormalDemoBalls(0);

      // 検証：終了判定の開始時刻が未設定であること
      expect(demoBall.exitTime).toBeUndefined();
      expect(demoBall.hit).toBe(false);
      expect(balls.value).toHaveLength(2);

      // 画面端に到達した状態を再現
      nowMock.mockReturnValue(1100);
      demoBall.x = edge[0];
      demoBall.y = edge[1];

      // 実行：画面端での更新
      updateNormalDemoBalls(0);

      // 検証：終了判定の開始時刻が記録されること
      expect(demoBall.exitTime).toBe(1100);
      expect(demoBall.hit).toBe(false);

      // 完全に画面外へ移動した状態を再現
      nowMock.mockReturnValue(1200);
      demoBall.x = outside[0];
      demoBall.y = outside[1];

      // 実行：画面外での更新
      updateNormalDemoBalls(0);

      // 検証：開始時刻が上書きされないこと
      expect(demoBall.exitTime).toBe(1100);
      expect(demoBall.hit).toBe(false);

      // 実行：終了判定開始から499ms経過
      nowMock.mockReturnValue(1599);
      updateNormalDemoBalls(0);

      // 検証：まだ削除されていないこと
      expect(demoBall.hit).toBe(false);
      expect(balls.value).toHaveLength(2);

      // 実行：終了判定開始から500ms経過
      nowMock.mockReturnValue(1600);
      updateNormalDemoBalls(0);

      // 検証：500msちょうどでは削除されないこと
      expect(demoBall.hit).toBe(false);
      expect(balls.value).toHaveLength(2);

      // 実行：終了判定開始から501ms経過
      nowMock.mockReturnValue(1601);
      updateNormalDemoBalls(0);

      // 検証：終了条件を満たしていること
      expect(demoBall.hit).toBe(true);

      // 検証：終了判定の開始時刻が維持されること
      expect(demoBall.exitTime).toBe(1100);

      // 検証：通常デモボールだけが削除されること
      expect(balls.value).toHaveLength(1);
      expect(balls.value.map((ball) => ball.id)).not.toContain(demoBall.id);

      // 検証：通常カラーボールの状態が維持されること
      expect(balls.value[0]).toEqual(beforeNormalBall);

      // 検証：四方散布が実行されていないこと
      expect(demoPlayed.value).toBe(false);

      // 検証：メッセージの表示状態が変化しないこと
      expect(messageVisible.value).toBe(false);
    }
  );
  it.each([
    { elapsed: 2999, expectedCount: 0 },
    { elapsed: 3000, expectedCount: 1 },
    { elapsed: 3001, expectedCount: 1 },
  ])(
    'ボールが存在しない状態で待機時間の境界値に応じてデモボールが生成される： $elapsed ms',
    ({ elapsed, expectedCount }) => {
      // 準備：画面サイズを再現
      vi.stubGlobal('window', {
        innerWidth: 800,
        innerHeight: 600,
        scrollY: 0,
      });

      // メッセージ要素をモック
      const messageEl = {
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      };

      vi.stubGlobal('document', {
        querySelector: vi.fn().mockReturnValue(messageEl),
      });

      // 現在時刻とランダムな色を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      vi.spyOn(Math, 'random').mockReturnValue(0);

      // デモ演出の初期状態を作成
      const balls = ref<Ball[]>([]);
      const messageVisible = ref<boolean>(false);

      const { checkAndSpawnNormalDemoBall, demoPlayed } = useDemo(
        messageVisible,
        balls
      );

      // 検証：初期状態ではボールが存在しないこと
      expect(balls.value).toHaveLength(0);

      // 実行：ボールが存在しない状態を検知
      checkAndSpawnNormalDemoBall();

      // 検証：待機開始時点ではボールが生成されないこと
      expect(balls.value).toHaveLength(0);

      // 指定した時間が経過した状態を再現
      nowMock.mockReturnValue(1000 + elapsed);

      // 実行：通常デモボールの自動生成を判定
      checkAndSpawnNormalDemoBall();

      // 検証：経過時間に応じたボール数になっていること
      expect(balls.value).toHaveLength(expectedCount);

      // 検証：生成されたボールは通常デモボールであること
      balls.value.forEach((ball) => {
        expect(ball.type).toBe('target');
        expect(ball.isDemo).toBe(true);
        expect(ball.isFirst).toBe(false);
        expect(ball.hit).toBe(false);
        expect(ball.id).toBe(1000 + elapsed);
      });

      // 検証：デモの実行済みフラグが変化しないこと
      expect(demoPlayed.value).toBe(false);

      // 検証：メッセージの表示状態が変化しないこと
      expect(messageVisible.value).toBe(false);
    }
  );
  it('ボールが存在する間は自動生成が抑制され待機時間がリセットされる', () => {
    // 準備：画面サイズを再現
    vi.stubGlobal('window', {
      innerWidth: 800,
      innerHeight: 600,
      scrollY: 0,
    });

    // メッセージ要素をモック
    const messageEl = {
      classList: {
        add: vi.fn(),
        remove: vi.fn(),
      },
    };

    vi.stubGlobal('document', {
      querySelector: vi.fn().mockReturnValue(messageEl),
    });

    // 現在時刻とランダムな色を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    vi.spyOn(Math, 'random').mockReturnValue(0);

    // デモ演出の初期状態を作成
    const balls = ref<Ball[]>([]);
    const messageVisible = ref<boolean>(false);

    const { checkAndSpawnNormalDemoBall, demoPlayed } = useDemo(
      messageVisible,
      balls
    );

    // 実行：ボールが存在しない状態を検知
    checkAndSpawnNormalDemoBall();

    // 検証：待機開始時点では生成されないこと
    expect(balls.value).toHaveLength(0);

    // 1500ms経過した状態を再現
    nowMock.mockReturnValue(2500);

    // ユーザーが通常カラーボールを生成した状態を再現
    const normalBall: Ball = {
      id: 1,
      type: 'target',
      x: 200,
      y: 200,
      vx: 1,
      vy: 1,
      color: '#F2A5A0',
      scale: 1,
      hit: false,
    };

    balls.value.push(normalBall);

    // 実行：ボールが存在する状態で自動生成を判定
    checkAndSpawnNormalDemoBall();

    // 検証：通常カラーボールだけが存在すること
    expect(balls.value).toEqual([normalBall]);

    // 実行：最初の待機開始から3000ms経過
    nowMock.mockReturnValue(4000);
    checkAndSpawnNormalDemoBall();

    // 検証：ボールが存在する間は自動生成されないこと
    expect(balls.value).toEqual([normalBall]);

    // 通常カラーボールが削除された状態を再現
    nowMock.mockReturnValue(4500);
    balls.value = [];

    // 実行：再びボールが存在しない状態を検知
    checkAndSpawnNormalDemoBall();

    // 検証：削除直後には自動生成されないこと
    expect(balls.value).toHaveLength(0);

    // 実行：新しい待機開始時刻から2999ms経過
    nowMock.mockReturnValue(7499);
    checkAndSpawnNormalDemoBall();

    // 検証：まだ自動生成されないこと
    expect(balls.value).toHaveLength(0);

    // 実行：新しい待機開始時刻から3000ms経過
    nowMock.mockReturnValue(7500);
    checkAndSpawnNormalDemoBall();

    // 検証：通常デモボールが1個生成されること
    expect(balls.value).toHaveLength(1);

    expect(balls.value[0]).toMatchObject({
      id: 7500,
      type: 'target',
      isDemo: true,
      isFirst: false,
      hit: false,
    });

    // 自動生成されたデモボールの状態をコピーして保存
    const generatedBall = { ...balls.value[0] };

    // 実行：さらに3000ms経過
    nowMock.mockReturnValue(10500);
    checkAndSpawnNormalDemoBall();

    // 検証：デモボールが追加生成されないこと
    expect(balls.value).toHaveLength(1);

    // 検証：既存のデモボールが変化していないこと
    expect(balls.value[0]).toEqual(generatedBall);

    // 検証：ほかのデモ演出の状態が変化しないこと
    expect(demoPlayed.value).toBe(false);
    expect(messageVisible.value).toBe(false);
  });
});
