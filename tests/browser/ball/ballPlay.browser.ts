import { describe, it, expect, vi, afterEach } from 'vitest';
import { createApp, defineComponent, h, nextTick } from 'vue';
import BallPlay from '@/pages/BallPlay.vue';
import { BASE_FRAME_TIME } from '@/config/balls';
import miSoundSrc from '@/assets/sounds/mi.mp3';
import ponSoundSrc from '@/assets/sounds/pon.mp3';

describe('ボール遊びの結合テスト', () => {
  // テスト用コンポーネントの破棄処理を保持
  let cleanup: (() => void) | undefined;

  // ボール遊びのコンポーネントをマウント
  const mountBallPlay = () => {
    // ゲームループのフレームIDを管理
    let frameId = 0;

    // 予約されたフレーム処理を保持
    const frameCallbacks = new Map<number, FrameRequestCallback>();

    // requestAnimationFrameを手動実行できるようにする
    const requestFrameMock = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((callback) => {
        const id = ++frameId;
        frameCallbacks.set(id, callback);
        return id;
      });

    // フレームのキャンセル処理を再現
    const cancelFrameMock = vi
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation((id) => {
        frameCallbacks.delete(id);
      });

    // 指定した時刻で1フレーム分の処理を実行
    const runFrame = (time: number) => {
      const callbacks = [...frameCallbacks.values()];

      // 実行済みのフレーム予約を削除
      frameCallbacks.clear();

      // 予約されていたフレーム処理を実行
      callbacks.forEach((callback) => {
        callback(time);
      });
    };

    // PC環境の画面サイズに固定
    vi.stubGlobal('innerWidth', 1000);
    vi.stubGlobal('innerHeight', 800);

    // マウント先のDOM要素を作成
    const host = document.createElement('div');

    Object.assign(host.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: '300px',
      height: '200px',
    });

    document.body.appendChild(host);

    // 実際のBallPlay.vueを使用
    const app = createApp(BallPlay);

    // 画面遷移用のRouterLinkを代替コンポーネントに置き換え
    app.component(
      'RouterLink',
      defineComponent({
        setup(_, { slots }) {
          return () => h('a', slots.default?.());
        },
      })
    );

    // ボール遊びをマウント
    app.mount(host);

    // テスト終了時の破棄処理を登録
    cleanup = () => {
      app.unmount();
      host.remove();
    };

    // 実際のCanvasを取得
    const canvas = host.querySelector('canvas');

    if (!canvas) {
      throw new Error('Canvasが見つかりません');
    }

    // 実際の描画コンテキストを取得
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('描画コンテキストが取得できません');
    }

    return {
      host,
      canvas,
      ctx,
      runFrame,
      frameCallbacks,
      requestFrameMock,
      cancelFrameMock,
    };
  };

  // Canvas基準の座標でポインターイベントを発生させる
  const dispatchPointer = (
    canvas: HTMLCanvasElement,
    type: 'pointerdown' | 'pointerup' | 'pointercancel',
    x: number,
    y: number,
    pointerId = 1,
    pointerType = 'mouse'
  ) => {
    const rect = canvas.getBoundingClientRect();

    canvas.dispatchEvent(
      new PointerEvent(type, {
        clientX: rect.left + x,
        clientY: rect.top + y,
        pointerId,
        pointerType,
        bubbles: true,
      })
    );
  };

  // Canvas基準の座標からピクセルのRGBA値を取得
  const getPixel = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    const dpr = window.devicePixelRatio || 1;

    return ctx.getImageData(Math.floor(x * dpr), Math.floor(y * dpr), 1, 1)
      .data;
  };

  // 各テスト終了後にコンポーネントとモックを破棄
  afterEach(() => {
    cleanup?.();
    cleanup = undefined;

    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('Canvasをタップするとボールが生成され描画される', () => {
    // 準備：実際のボール遊びをマウント
    const { canvas, ctx, runFrame } = mountBallPlay();

    // 最初のフレームを実行
    runFrame(1000);

    // タップ座標を設定
    const x = 100;
    const y = 80;

    // 検証：タップ前は指定座標に何も描画されていないこと
    expect(getPixel(ctx, x, y)[3]).toBe(0);

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // タップ座標の補正を無効化し
    // ボールの移動方向・速度・色を固定
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // 実行：Canvasをタップ
    dispatchPointer(canvas, 'pointerdown', x, y);

    // 100ms経過した状態を再現
    nowMock.mockReturnValue(1100);

    dispatchPointer(canvas, 'pointerup', x, y);

    // 検証：次のフレームまでは描画されないこと
    expect(getPixel(ctx, x, y)[3]).toBe(0);

    // 実行：次のフレームで更新・描画処理を実行
    runFrame(1000 + BASE_FRAME_TIME);

    // 検証：タップした座標付近にボールが描画されること
    const pixel = getPixel(ctx, x, y);

    expect(pixel[3]).toBeGreaterThan(0);
  });
  it('既存のボールをタップすると削除されエフェクトが描画される', () => {
    // 準備：実際のボール遊びをマウント
    const { canvas, ctx, runFrame } = mountBallPlay();

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // エフェクトの経過時間を制御
    const performanceMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

    // タップ座標の補正を無効化し
    // ボールの移動方向・速度・色を固定
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // 最初のフレームを実行
    runFrame(1000);

    // タップ座標を設定
    const x = 100;
    const y = 80;

    // ボールの中心から20px離れた検証座標を設定
    const outerX = x + 20;

    // 検証：ボール生成前は何も描画されていないこと
    expect(getPixel(ctx, x, y)[3]).toBe(0);
    expect(getPixel(ctx, outerX, y)[3]).toBe(0);

    // 実行：1回目のタップでボールを生成
    dispatchPointer(canvas, 'pointerdown', x, y);

    nowMock.mockReturnValue(1100);

    dispatchPointer(canvas, 'pointerup', x, y);

    // 次のフレームでボールを描画
    runFrame(1000 + BASE_FRAME_TIME);

    // 検証：ボールの中心付近に描画があること
    expect(getPixel(ctx, x, y)[3]).toBeGreaterThan(0);

    // 検証：中心から20px離れた位置にも描画があること
    expect(getPixel(ctx, outerX, y)[3]).toBeGreaterThan(0);

    // 2回目の操作開始時刻を設定
    nowMock.mockReturnValue(1200);

    // 実行：生成したボールを再度タップ
    dispatchPointer(canvas, 'pointerdown', x, y);

    nowMock.mockReturnValue(1300);

    // エフェクトの生成時刻を設定
    performanceMock.mockReturnValue(1300);

    dispatchPointer(canvas, 'pointerup', x, y);

    // 検証：次のフレームまではボールの描画が残ること
    expect(getPixel(ctx, outerX, y)[3]).toBeGreaterThan(0);

    // エフェクト生成から50ms経過した状態を再現
    performanceMock.mockReturnValue(1350);

    // 実行：ボール削除とエフェクトを描画
    runFrame(1000 + BASE_FRAME_TIME * 2);

    // 検証：ボールの外側部分の描画が消えていること
    expect(getPixel(ctx, outerX, y)[3]).toBe(0);

    // エフェクトの中心付近のピクセルを取得
    const effectPixel = getPixel(ctx, x, y);

    // 検証：エフェクトが描画されていること
    expect(effectPixel[3]).toBeGreaterThan(0);

    // 検証：エフェクトが白色であること
    expect(effectPixel[0]).toBe(255);
    expect(effectPixel[1]).toBe(255);
    expect(effectPixel[2]).toBe(255);

    // 検証：エフェクトが半透明であること
    expect(effectPixel[3]).toBeLessThan(255);
  });
  it('Canvasをフリックすると白いボールが生成されフリック方向へ移動する', () => {
    // 準備：実際のボール遊びをマウント
    const { canvas, ctx, runFrame } = mountBallPlay();

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // 最初のフレームを実行
    runFrame(1000);

    // フリックの開始座標と終了座標を設定
    const startX = 60;
    const endX = 260;
    const y = 80;

    // 1フレーム目と5フレーム目の検証座標を設定
    const firstX = 76;
    const laterX = 140;

    // 検証：フリック前は何も描画されていないこと
    expect(getPixel(ctx, startX, y)[3]).toBe(0);
    expect(getPixel(ctx, firstX, y)[3]).toBe(0);
    expect(getPixel(ctx, laterX, y)[3]).toBe(0);
    expect(getPixel(ctx, endX, y)[3]).toBe(0);

    // 実行：フリック操作を開始
    dispatchPointer(canvas, 'pointerdown', startX, y);

    // 100ms経過した状態を再現
    nowMock.mockReturnValue(1100);

    // 実行：右方向へ200px移動して操作を終了
    dispatchPointer(canvas, 'pointerup', endX, y);

    // 検証：次のフレームまでは描画されないこと
    expect(getPixel(ctx, startX, y)[3]).toBe(0);

    // 実行：発射後の1フレーム目を描画
    runFrame(1000 + BASE_FRAME_TIME);

    // 発射ボールの中心付近のピクセルを取得
    const firstPixel = getPixel(ctx, firstX, y);

    // 検証：発射ボールが描画されていること
    expect(firstPixel[3]).toBeGreaterThan(0);

    // 検証：発射ボールが白色であること
    expect(firstPixel[0]).toBe(255);
    expect(firstPixel[1]).toBe(255);
    expect(firstPixel[2]).toBe(255);

    // 検証：移動先にはまだ描画されていないこと
    expect(getPixel(ctx, laterX, y)[3]).toBe(0);

    // 検証：フリック終了位置には生成されないこと
    expect(getPixel(ctx, endX, y)[3]).toBe(0);

    // 実行：さらに4フレーム分の移動・描画を行う
    for (let frame = 2; frame <= 5; frame++) {
      runFrame(1000 + BASE_FRAME_TIME * frame);
    }

    // 検証：移動前の位置からボールの描画が消えること
    expect(getPixel(ctx, startX, y)[3]).toBe(0);
    expect(getPixel(ctx, firstX, y)[3]).toBe(0);

    // 移動後のボールの中心付近のピクセルを取得
    const laterPixel = getPixel(ctx, laterX, y);

    // 検証：右方向の移動先にボールが描画されること
    expect(laterPixel[3]).toBeGreaterThan(0);

    // 検証：移動後も白色であること
    expect(laterPixel[0]).toBe(255);
    expect(laterPixel[1]).toBe(255);
    expect(laterPixel[2]).toBe(255);

    // 検証：フリック終了位置にはまだ到達していないこと
    expect(getPixel(ctx, endX, y)[3]).toBe(0);
  });
  it('発射ボールとカラーボールが衝突すると両方が消えてエフェクトが描画される', () => {
    // 準備：実際のボール遊びをマウント
    const { canvas, ctx, runFrame } = mountBallPlay();

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // エフェクトの経過時間を制御
    const performanceMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

    // タップ座標の補正を無効化し
    // カラーボールの移動方向・速度・色を固定
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // 最初のフレームを実行
    runFrame(1000);

    // カラーボールの生成座標を設定
    const targetX = 200;
    const y = 80;

    // フリックの開始座標と終了座標を設定
    const startX = 60;
    const endX = 280;

    // 衝突直前の各ボールの検証座標を設定
    const shotCheckX = 130;
    const targetCheckX = 194;

    // 衝突エフェクトの検証座標を設定
    const effectX = 170;

    // 検証：操作前は何も描画されていないこと
    expect(getPixel(ctx, targetX, y)[3]).toBe(0);
    expect(getPixel(ctx, shotCheckX, y)[3]).toBe(0);

    // 実行：タップ操作でカラーボールを生成
    dispatchPointer(canvas, 'pointerdown', targetX, y);

    nowMock.mockReturnValue(1100);

    dispatchPointer(canvas, 'pointerup', targetX, y);

    // カラーボールを描画
    runFrame(1000 + BASE_FRAME_TIME);

    // 検証：カラーボールが描画されていること
    expect(getPixel(ctx, targetX, y)[3]).toBeGreaterThan(0);

    // フリック操作の開始時刻を設定
    nowMock.mockReturnValue(1200);

    // 実行：右方向へのフリック操作を開始
    dispatchPointer(canvas, 'pointerdown', startX, y);

    nowMock.mockReturnValue(1300);

    // 実行：フリック操作を終了してボールを発射
    dispatchPointer(canvas, 'pointerup', endX, y);

    // 発射後の4フレーム分の移動・描画を実行
    for (let frame = 2; frame <= 5; frame++) {
      runFrame(1000 + BASE_FRAME_TIME * frame);
    }

    // 検証：衝突直前の発射ボールが描画されていること
    const shotPixel = getPixel(ctx, shotCheckX, y);

    expect(shotPixel[3]).toBeGreaterThan(0);
    expect(shotPixel[0]).toBe(255);
    expect(shotPixel[1]).toBe(255);
    expect(shotPixel[2]).toBe(255);

    // 検証：衝突直前のカラーボールも描画されていること
    expect(getPixel(ctx, targetCheckX, y)[3]).toBeGreaterThan(0);

    // エフェクトの生成時刻を設定
    performanceMock.mockReturnValue(1300);

    // 実行：発射後の5フレーム目で衝突
    runFrame(1000 + BASE_FRAME_TIME * 6);

    // 検証：衝突した両方のボールが消えること
    expect(getPixel(ctx, shotCheckX, y)[3]).toBe(0);
    expect(getPixel(ctx, targetCheckX, y)[3]).toBe(0);

    // 検証：エフェクト生成直後は半径0なので描画されないこと
    expect(getPixel(ctx, effectX, y)[3]).toBe(0);

    // エフェクト生成から50ms経過した状態を再現
    performanceMock.mockReturnValue(1350);

    // 実行：エフェクトを更新して描画
    runFrame(1000 + BASE_FRAME_TIME * 7);

    // 検証：両方のボールの描画が消えたままであること
    expect(getPixel(ctx, shotCheckX, y)[3]).toBe(0);
    expect(getPixel(ctx, targetCheckX, y)[3]).toBe(0);

    // 衝突地点のエフェクトのピクセルを取得
    const effectPixel = getPixel(ctx, effectX, y);

    // 検証：白い半透明のエフェクトが描画されること
    expect(effectPixel[3]).toBeGreaterThan(0);
    expect(effectPixel[3]).toBeLessThan(255);
    expect(effectPixel[0]).toBe(255);
    expect(effectPixel[1]).toBe(255);
    expect(effectPixel[2]).toBe(255);
  });
  it('エフェクトは時間の経過とともに拡大・フェードアウトし300msで消滅する', () => {
    // 準備：実際のボール遊びをマウント
    const { canvas, ctx, runFrame } = mountBallPlay();

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // エフェクトの経過時間を制御
    const performanceMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

    // タップ座標の補正を無効化し
    // ボールの移動方向・速度・色を固定
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // 最初のフレームを実行
    runFrame(1000);

    // ボールの生成座標を設定
    const x = 100;
    const y = 80;

    // エフェクトの拡大を検証する座標を設定
    const middleX = x + 12;
    const outerX = x + 30;

    // タップ操作でボールを生成
    dispatchPointer(canvas, 'pointerdown', x, y);

    nowMock.mockReturnValue(1100);

    dispatchPointer(canvas, 'pointerup', x, y);

    // ボールを描画
    runFrame(1000 + BASE_FRAME_TIME);

    // 検証：ボールが描画されていること
    expect(getPixel(ctx, x, y)[3]).toBeGreaterThan(0);

    // 2回目のタップ操作を開始
    nowMock.mockReturnValue(1200);

    dispatchPointer(canvas, 'pointerdown', x, y);

    nowMock.mockReturnValue(1300);

    // エフェクトの生成時刻を設定
    const createdAt = 1300;

    performanceMock.mockReturnValue(createdAt);

    // 実行：ボールを削除してエフェクトを生成
    dispatchPointer(canvas, 'pointerup', x, y);

    // エフェクト生成直後のフレームを実行
    runFrame(createdAt);

    // 検証：生成直後は半径0なので描画されないこと
    expect(getPixel(ctx, x, y)[3]).toBe(0);
    expect(getPixel(ctx, middleX, y)[3]).toBe(0);
    expect(getPixel(ctx, outerX, y)[3]).toBe(0);

    // ==================================================
    // エフェクト生成から50ms後
    // ==================================================

    performanceMock.mockReturnValue(createdAt + 50);

    runFrame(createdAt + 50);

    // 中心付近のアルファ値を取得
    const alpha50 = getPixel(ctx, x, y)[3];

    // 検証：半透明のエフェクトが描画されること
    expect(alpha50).toBeGreaterThan(0);
    expect(alpha50).toBeLessThan(255);

    // 検証：まだ外側には描画されていないこと
    expect(getPixel(ctx, middleX, y)[3]).toBe(0);
    expect(getPixel(ctx, outerX, y)[3]).toBe(0);

    // ==================================================
    // エフェクト生成から150ms後
    // ==================================================

    performanceMock.mockReturnValue(createdAt + 150);

    runFrame(createdAt + 150);

    // 中心付近のアルファ値を取得
    const alpha150 = getPixel(ctx, x, y)[3];

    // 検証：エフェクトがフェードアウトしていること
    expect(alpha150).toBeGreaterThan(0);
    expect(alpha150).toBeLessThan(alpha50);

    // 検証：エフェクトの描画範囲が広がること
    expect(getPixel(ctx, middleX, y)[3]).toBeGreaterThan(0);

    // 検証：さらに外側にはまだ描画されていないこと
    expect(getPixel(ctx, outerX, y)[3]).toBe(0);

    // ==================================================
    // エフェクト生成から299ms後
    // ==================================================

    performanceMock.mockReturnValue(createdAt + 299);

    runFrame(createdAt + 299);

    // 中心付近のアルファ値を取得
    const alpha299 = getPixel(ctx, x, y)[3];

    // 検証：消滅直前もエフェクトが残っていること
    expect(alpha299).toBeGreaterThan(0);

    // 検証：さらにフェードアウトしていること
    expect(alpha299).toBeLessThan(alpha150);

    // 検証：描画範囲がさらに広がっていること
    expect(getPixel(ctx, middleX, y)[3]).toBeGreaterThan(0);
    expect(getPixel(ctx, outerX, y)[3]).toBeGreaterThan(0);

    // ==================================================
    // エフェクト生成から300ms後
    // ==================================================

    performanceMock.mockReturnValue(createdAt + 300);

    runFrame(createdAt + 300);

    // 検証：エフェクトの描画が消滅すること
    expect(getPixel(ctx, x, y)[3]).toBe(0);
    expect(getPixel(ctx, middleX, y)[3]).toBe(0);
    expect(getPixel(ctx, outerX, y)[3]).toBe(0);

    // ==================================================
    // エフェクト生成から500ms後
    // ==================================================

    performanceMock.mockReturnValue(createdAt + 500);

    runFrame(createdAt + 500);

    // 検証：消滅後もエフェクトが再描画されないこと
    expect(getPixel(ctx, x, y)[3]).toBe(0);
    expect(getPixel(ctx, middleX, y)[3]).toBe(0);
    expect(getPixel(ctx, outerX, y)[3]).toBe(0);
  });
  it('初回デモボールの移動に応じてメッセージが表示され半透明になる', async () => {
    // 準備：実際のボール遊びをマウント
    const { host, canvas, ctx, runFrame } = mountBallPlay();

    // テスト用の画面サイズをPC環境の設定値に合わせる
    host.style.width = '1000px';
    host.style.height = '800px';

    // メッセージのDOM要素を取得
    const message = host.querySelector<HTMLElement>('.message');

    if (!message) {
      throw new Error('メッセージが見つかりません');
    }

    // メッセージの表示領域を固定
    message.style.width = '200px';
    message.style.height = '120px';
    message.style.flex = '0 0 200px';

    // 実行：Canvasのサイズを更新
    window.dispatchEvent(new Event('resize'));

    // Canvasとメッセージの表示位置を取得
    const canvasRect = canvas.getBoundingClientRect();
    const messageRect = message.getBoundingClientRect();

    // 検証：テスト用の画面サイズが正しいこと
    expect(canvasRect.width).toBe(1000);
    expect(canvasRect.height).toBe(800);

    // 検証：メッセージの表示位置が正しいこと
    expect(messageRect.left).toBeCloseTo(400);
    expect(messageRect.right).toBeCloseTo(600);
    expect(messageRect.top).toBeCloseTo(340);
    expect(messageRect.bottom).toBeCloseTo(460);

    // デモボールが移動する高さを設定
    const y = 400;

    // 検証：初期状態ではメッセージが表示されていないこと
    expect(message.classList.contains('show')).toBe(false);
    expect(message.classList.contains('transparent')).toBe(false);

    // 検証：最初のフレーム実行前は描画されていないこと
    expect(getPixel(ctx, 36, y)[3]).toBe(0);

    // ==================================================
    // 初回デモボールの出現
    // ==================================================

    // 最初の6フレーム分の移動・描画を実行
    for (let frame = 1; frame <= 6; frame++) {
      runFrame(1000 + BASE_FRAME_TIME * (frame - 1));
    }

    // VueによるDOM更新を待つ
    await nextTick();

    // 検証：画面左側にデモボールが描画されること
    expect(getPixel(ctx, 36, y)[3]).toBeGreaterThan(0);

    // 検証：メッセージ付近にはまだ到達していないこと
    expect(getPixel(ctx, 379, y)[3]).toBe(0);

    // 検証：メッセージがまだ表示されていないこと
    expect(message.classList.contains('show')).toBe(false);
    expect(message.classList.contains('transparent')).toBe(false);

    // ==================================================
    // メッセージへの到達
    // ==================================================

    // デモボールがメッセージに重なるまで移動
    for (let frame = 7; frame <= 35; frame++) {
      runFrame(1000 + BASE_FRAME_TIME * (frame - 1));
    }

    // VueによるDOM更新を待つ
    await nextTick();

    // 検証：移動前の位置から描画が消えていること
    expect(getPixel(ctx, 36, y)[3]).toBe(0);

    // 検証：メッセージ付近にデモボールが描画されること
    expect(getPixel(ctx, 379, y)[3]).toBeGreaterThan(0);

    // 検証：メッセージが表示されること
    expect(message.classList.contains('show')).toBe(true);

    // 検証：まだ半透明になっていないこと
    expect(message.classList.contains('transparent')).toBe(false);

    // ==================================================
    // メッセージの右端への到達
    // ==================================================

    // デモボールをさらに移動
    for (let frame = 36; frame <= 140; frame++) {
      runFrame(1000 + BASE_FRAME_TIME * (frame - 1));
    }

    // VueによるDOM更新を待つ
    await nextTick();

    // 検証：移動前の位置から描画が消えていること
    expect(getPixel(ctx, 379, y)[3]).toBe(0);

    // 検証：メッセージ右側にデモボールが描画されること
    expect(getPixel(ctx, 589, y)[3]).toBeGreaterThan(0);

    // 検証：メッセージが表示されたままであること
    expect(message.classList.contains('show')).toBe(true);

    // 検証：メッセージが半透明になること
    expect(message.classList.contains('transparent')).toBe(true);
  });
  it('初回デモボールを削除すると8個のボールが四方へ散布される', async () => {
    // 準備：実際のボール遊びをマウント
    const { host, canvas, ctx, runFrame } = mountBallPlay();

    // テスト用の画面サイズをPC環境に合わせる
    host.style.width = '1000px';
    host.style.height = '800px';

    // メッセージのDOM要素を取得
    const message = host.querySelector<HTMLElement>('.message');

    if (!message) {
      throw new Error('メッセージが見つかりません');
    }

    // メッセージの表示領域を固定
    message.style.width = '200px';
    message.style.height = '120px';
    message.style.flex = '0 0 200px';

    // Canvasのサイズを更新
    window.dispatchEvent(new Event('resize'));

    // 操作時刻を制御
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // エフェクトの経過時間を制御
    const performanceMock = vi.spyOn(performance, 'now').mockReturnValue(1000);

    // 散布するボールの速度・色を固定
    const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // Canvasの円描画処理を監視
    const arcMock = vi.spyOn(ctx, 'arc');

    // 初回デモボールを20フレーム分移動
    for (let frame = 1; frame <= 20; frame++) {
      arcMock.mockClear();

      runFrame(1000 + BASE_FRAME_TIME * (frame - 1));
    }

    // 初回デモボールの中心座標
    const x = 204;
    const y = 400;

    // 検証：初回デモボールが1個だけ描画されること
    expect(arcMock).toHaveBeenCalledTimes(1);

    // 検証：初回デモボールが指定座標に存在すること
    expect(getPixel(ctx, x, y)[3]).toBeGreaterThan(0);

    // 検証：メッセージがまだ表示されていないこと
    expect(message.classList.contains('show')).toBe(false);

    // 操作開始時刻を設定
    nowMock.mockReturnValue(1400);

    // 実行：初回デモボールをタップ
    dispatchPointer(canvas, 'pointerdown', x, y);

    nowMock.mockReturnValue(1500);

    // エフェクトの生成時刻を設定
    const createdAt = 1500;

    performanceMock.mockReturnValue(createdAt);

    // 散布する8個のボールの乱数を設定
    // 速度と色は固定し、ID生成用の乱数だけ変化させる
    for (let i = 0; i < 8; i++) {
      randomMock
        .mockReturnValueOnce(0.5)
        .mockReturnValueOnce((i + 1) / 10)
        .mockReturnValueOnce(0.5);
    }

    // 実行：初回デモボールを削除
    dispatchPointer(canvas, 'pointerup', x, y);

    // VueによるDOM更新を待つ
    await nextTick();

    // 検証：初回演出を途中で終了しても
    // メッセージが表示されること
    expect(message.classList.contains('show')).toBe(true);

    // 描画処理の呼び出し履歴を初期化
    arcMock.mockClear();

    // 散布後の最初のフレームを実行
    performanceMock.mockReturnValue(createdAt + BASE_FRAME_TIME);

    runFrame(1000 + BASE_FRAME_TIME * 20);

    // 半径30pxの円描画を取得
    const scatteredBalls = arcMock.mock.calls.filter(
      ([, , radius]) => radius === 30
    );

    // 検証：散布されたボールが8個描画されること
    expect(scatteredBalls).toHaveLength(8);

    // 実行：ボールを合計64フレーム分移動
    for (let frame = 2; frame <= 64; frame++) {
      performanceMock.mockReturnValue(createdAt + BASE_FRAME_TIME * frame);

      // 現在のフレームの描画履歴だけを保持
      arcMock.mockClear();

      runFrame(1000 + BASE_FRAME_TIME * (19 + frame));
    }

    // 検証：エフェクトが消滅し
    // 散布された8個のボールだけが描画されること
    expect(arcMock).toHaveBeenCalledTimes(8);

    // 散布元からの移動距離を設定
    const distance = 80;

    // 斜め方向のx・yそれぞれの移動量
    const diagonal = distance / Math.sqrt(2);

    // 8方向のボールの中心座標を設定
    const expectedPositions = [
      { x: x + distance, y },
      { x: x + diagonal, y: y + diagonal },
      { x, y: y + distance },
      { x: x - diagonal, y: y + diagonal },
      { x: x - distance, y },
      { x: x - diagonal, y: y - diagonal },
      { x, y: y - distance },
      { x: x + diagonal, y: y - diagonal },
    ];

    // 検証：8方向すべてにボールが描画されること
    expectedPositions.forEach((position) => {
      expect(getPixel(ctx, position.x, position.y)[3]).toBeGreaterThan(0);
    });

    // 検証：散布元には元のボールも
    // エフェクトも残っていないこと
    expect(getPixel(ctx, x, y)[3]).toBe(0);

    // 検証：メッセージが表示されたままであること
    expect(message.classList.contains('show')).toBe(true);
  });
  it('サウンドボタンのON・OFFに応じてボール操作時の効果音が切り替わる', async () => {
    // 準備：再生された音声ファイルを保持
    const playedSources: string[] = [];

    // 音声の再生処理をモック
    const playMock = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockImplementation(function (this: HTMLMediaElement) {
        playedSources.push(this.src);

        return Promise.resolve();
      });

    // 音声の停止処理をモック
    const pauseMock = vi
      .spyOn(HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {});

    // 実際のボール遊びをマウント
    const { host, canvas, ctx, runFrame } = mountBallPlay();

    // サウンドボタンを取得
    const soundButton = host.querySelector<HTMLButtonElement>('.sound-btn');

    if (!soundButton) {
      throw new Error('サウンドボタンが見つかりません');
    }

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // エフェクトの経過時間を固定
    vi.spyOn(performance, 'now').mockReturnValue(1000);

    // タップ座標の補正を無効化し
    // ボールの移動方向・速度・色・音階を固定
    const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // タップ操作を行うテスト内の共通関数
    let operationTime = 1000;

    const tap = (x: number, y: number) => {
      nowMock.mockReturnValue(operationTime);

      dispatchPointer(canvas, 'pointerdown', x, y);

      nowMock.mockReturnValue(operationTime + 100);

      dispatchPointer(canvas, 'pointerup', x, y);

      operationTime += 200;
    };

    // 最初のフレームを実行
    runFrame(1000);

    // ボールの生成座標を設定
    const x = 100;
    const y = 80;

    // ==================================================
    // 初期状態：サウンドOFF
    // ==================================================

    // 検証：初期状態ではサウンドがOFFであること
    expect(soundButton.classList.contains('on')).toBe(false);

    // 実行：ボールを生成
    tap(x, y);

    runFrame(1000 + BASE_FRAME_TIME);

    // 検証：サウンドOFFでもボールが描画されること
    expect(getPixel(ctx, x, y)[3]).toBeGreaterThan(0);

    // 検証：生成時に音声が再生されないこと
    expect(playMock).not.toHaveBeenCalled();

    // 実行：生成したボールを削除
    tap(x, y);

    runFrame(1000 + BASE_FRAME_TIME * 2);

    // 検証：ボールが削除されていること
    expect(getPixel(ctx, x, y)[3]).toBe(0);

    // 検証：削除時も音声が再生されないこと
    expect(playMock).not.toHaveBeenCalled();

    // ==================================================
    // サウンドONへの切り替え
    // ==================================================

    // 実行：サウンドボタンをクリック
    soundButton.click();

    // VueによるDOM更新を待つ
    await nextTick();

    // 検証：サウンドがONになること
    expect(soundButton.classList.contains('on')).toBe(true);

    // 検証：ボタンのクリックだけでは音声が再生されないこと
    expect(playMock).not.toHaveBeenCalled();
    expect(pauseMock).not.toHaveBeenCalled();

    // 実行：ボールを生成
    tap(x, y);

    // 検証：生成時にドレミ音が1回再生されること
    expect(playMock).toHaveBeenCalledTimes(1);

    // 検証：「ミ」の音声ファイルが選択されること
    expect(playedSources[0]).toBe(new URL(miSoundSrc, document.baseURI).href);

    runFrame(1000 + BASE_FRAME_TIME * 3);

    // 検証：ボールが描画されること
    expect(getPixel(ctx, x, y)[3]).toBeGreaterThan(0);

    // 実行：生成したボールを削除
    tap(x, y);

    // 検証：削除時にポン音が1回再生されること
    expect(playMock).toHaveBeenCalledTimes(2);

    expect(playedSources[1]).toBe(new URL(ponSoundSrc, document.baseURI).href);

    runFrame(1000 + BASE_FRAME_TIME * 4);

    // 検証：ボールが削除されていること
    expect(getPixel(ctx, x, y)[3]).toBe(0);

    // 実行：ボールをフリックで発射
    nowMock.mockReturnValue(operationTime);

    dispatchPointer(canvas, 'pointerdown', 60, 150);

    nowMock.mockReturnValue(operationTime + 100);

    dispatchPointer(canvas, 'pointerup', 260, 150);

    operationTime += 200;

    // 検証：発射時は音声が再生されないこと
    expect(playMock).toHaveBeenCalledTimes(2);

    // ==================================================
    // サウンドOFFへの切り替え
    // ==================================================

    // 実行：サウンドボタンを再度クリック
    soundButton.click();

    await nextTick();

    // 検証：サウンドがOFFに戻ること
    expect(soundButton.classList.contains('on')).toBe(false);

    // 検証：すべての音声の停止処理が実行されること
    expect(pauseMock).toHaveBeenCalledTimes(6);

    // 検証：切り替え時に追加再生されないこと
    expect(playMock).toHaveBeenCalledTimes(2);

    // タップ座標の補正は無効化したまま
    // 音階選択用の乱数を変更
    randomMock
      .mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0.5)
      .mockReturnValue(0.25);

    // 実行：サウンドOFFの状態でボールを生成
    tap(x, y);

    runFrame(1000 + BASE_FRAME_TIME * 5);

    // 検証：ボールは正常に描画されること
    expect(getPixel(ctx, x, y)[3]).toBeGreaterThan(0);

    // 検証：音声が追加再生されないこと
    expect(playMock).toHaveBeenCalledTimes(2);

    // 実行：ボールを削除
    tap(x, y);

    runFrame(1000 + BASE_FRAME_TIME * 6);

    // 検証：ボールが削除されていること
    expect(getPixel(ctx, x, y)[3]).toBe(0);

    // 検証：削除時も音声が追加再生されないこと
    expect(playMock).toHaveBeenCalledTimes(2);
  });
  it('Canvasのリサイズ時に解像度が補正されボールの描画と操作が維持される', () => {
    // 準備：初期状態のデバイスピクセル比を1に固定
    vi.stubGlobal('devicePixelRatio', 1);

    // 実際のボール遊びをマウント
    const { host, canvas, ctx, runFrame } = mountBallPlay();

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // タップ座標の補正を無効化し
    // ボールの移動方向・速度・色を固定
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // ==================================================
    // 初期状態：300×200px、DPR 1
    // ==================================================

    const initialRect = canvas.getBoundingClientRect();

    // 検証：Canvasの表示サイズが正しいこと
    expect(initialRect.width).toBe(300);
    expect(initialRect.height).toBe(200);

    // 検証：Canvasの内部解像度が正しいこと
    expect(canvas.width).toBe(300);
    expect(canvas.height).toBe(200);

    // 初期状態の座標変換行列を取得
    const initialTransform = ctx.getTransform();

    // 検証：描画座標の補正倍率が1であること
    expect(initialTransform.a).toBe(1);
    expect(initialTransform.d).toBe(1);

    // 最初のフレームを実行
    runFrame(1000);

    // ボールの生成座標を設定
    const x = 100;
    const y = 80;

    // 実行：リサイズ前にボールを生成
    dispatchPointer(canvas, 'pointerdown', x, y);

    nowMock.mockReturnValue(1100);

    dispatchPointer(canvas, 'pointerup', x, y);

    runFrame(1000 + BASE_FRAME_TIME);

    // 検証：ボールが正常に描画されること
    expect(getPixel(ctx, x, y)[3]).toBeGreaterThan(0);

    // ==================================================
    // リサイズ後：500×300px、DPR 2
    // ==================================================

    // Canvasの表示領域を拡張
    host.style.width = '500px';
    host.style.height = '300px';

    // デバイスピクセル比を2に変更
    vi.stubGlobal('devicePixelRatio', 2);

    // 実行：リサイズイベントを発生させる
    window.dispatchEvent(new Event('resize'));

    const resizedRect = canvas.getBoundingClientRect();

    // 検証：Canvasの表示サイズが更新されること
    expect(resizedRect.width).toBe(500);
    expect(resizedRect.height).toBe(300);

    // 検証：DPRに応じて内部解像度が補正されること
    expect(canvas.width).toBe(1000);
    expect(canvas.height).toBe(600);

    // リサイズ後の座標変換行列を取得
    const resizedTransform = ctx.getTransform();

    // 検証：x方向・y方向の補正倍率が2であること
    expect(resizedTransform.a).toBe(2);
    expect(resizedTransform.d).toBe(2);

    // 検証：不要な傾きや平行移動がないこと
    expect(resizedTransform.b).toBe(0);
    expect(resizedTransform.c).toBe(0);
    expect(resizedTransform.e).toBe(0);
    expect(resizedTransform.f).toBe(0);

    // 実行：リサイズ後のフレームを描画
    runFrame(1000 + BASE_FRAME_TIME * 2);

    // 検証：リサイズ前のボールが維持されること
    expect(getPixel(ctx, x, y)[3]).toBeGreaterThan(0);

    // 検証：補正前の内部座標には描画されていないこと
    expect(ctx.getImageData(x, y, 1, 1).data[3]).toBe(0);

    // ==================================================
    // リサイズ後の新しい領域での操作
    // ==================================================

    const newX = 400;
    const newY = 220;

    // 検証：新しい領域にはまだ描画されていないこと
    expect(getPixel(ctx, newX, newY)[3]).toBe(0);

    // 新しい操作開始時刻を設定
    nowMock.mockReturnValue(1200);

    // 実行：リサイズによって広がった領域をタップ
    dispatchPointer(canvas, 'pointerdown', newX, newY);

    nowMock.mockReturnValue(1300);

    dispatchPointer(canvas, 'pointerup', newX, newY);

    // 次のフレームを描画
    runFrame(1000 + BASE_FRAME_TIME * 3);

    // 検証：新しい領域にもボールが描画されること
    expect(getPixel(ctx, newX, newY)[3]).toBeGreaterThan(0);

    // 検証：リサイズ前のボールも維持されること
    expect(getPixel(ctx, x, y)[3]).toBeGreaterThan(0);
  });
  it.each([
    { fps: 30, frameCount: 6, expectedScale: 2 },
    { fps: 60, frameCount: 12, expectedScale: 1 },
    { fps: 120, frameCount: 24, expectedScale: 0.5 },
  ])(
    'フレームレートが異なっても同じ経過時間で同じ距離を移動する： $fps fps',
    ({ fps, frameCount, expectedScale }) => {
      // 準備：実際のボール遊びをマウント
      const { canvas, ctx, runFrame, frameCallbacks, requestFrameMock } =
        mountBallPlay();

      // 操作開始時刻を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      // タップ座標の補正を無効化し
      // ボールの移動方向・速度・色を固定
      vi.spyOn(Math, 'random').mockReturnValue(0.5);

      // Canvasの円描画処理を監視
      const arcMock = vi.spyOn(ctx, 'arc');

      // ボールの生成座標を設定
      const x = 200;
      const y = 80;

      // 60fpsを基準としたボールの移動速度
      const speed = 1.25;

      // タップ操作でボールを生成
      dispatchPointer(canvas, 'pointerdown', x, y);

      nowMock.mockReturnValue(1100);

      dispatchPointer(canvas, 'pointerup', x, y);

      // カラーボールの描画時の中心座標を取得
      const getBallCenter = () => {
        // y座標で通常ボールと初回デモボールを区別
        const ballArc = arcMock.mock.calls.find(
          ([, cy, radius]) => Math.abs(cy - y) < 0.001 && radius === 30
        );

        if (!ballArc) {
          throw new Error('ボールの描画が見つかりません');
        }

        return {
          x: ballArc[0],
          y: ballArc[1],
        };
      };

      // 検証：最初のフレームが予約されていること
      expect(requestFrameMock).toHaveBeenCalledTimes(1);
      expect(frameCallbacks.size).toBe(1);

      // ==================================================
      // 初回フレーム
      // ==================================================

      // 最初のフレーム時刻を設定
      const firstFrameTime = 1000;

      // 実行：最初のフレームを描画
      runFrame(firstFrameTime);

      const firstCenter = getBallCenter();

      // 検証：初回は基準フレーム時間で移動すること
      expect(firstCenter.x).toBeCloseTo(x - speed, 5);
      expect(firstCenter.y).toBeCloseTo(y, 5);

      // 検証：次のフレームが予約されること
      expect(requestFrameMock).toHaveBeenCalledTimes(2);
      expect(frameCallbacks.size).toBe(1);

      // ==================================================
      // フレームレートに応じた移動量補正
      // ==================================================

      // 指定されたfpsでの1フレームの経過時間
      const frameTime = 1000 / fps;

      // 描画履歴を初期化
      arcMock.mockClear();

      // 実行：次のフレームを描画
      runFrame(firstFrameTime + frameTime);

      const secondCenter = getBallCenter();

      // 検証：フレームレートに応じて移動量が補正されること
      expect(firstCenter.x - secondCenter.x).toBeCloseTo(
        speed * expectedScale,
        5
      );

      expect(secondCenter.y).toBeCloseTo(y, 5);

      // ==================================================
      // 初回フレームから200ms経過するまで移動
      // ==================================================

      for (let frame = 2; frame <= frameCount; frame++) {
        // 現在のフレームの描画履歴だけを保持
        arcMock.mockClear();

        runFrame(firstFrameTime + frameTime * frame);

        // 検証：次のフレームが1件だけ予約されること
        expect(frameCallbacks.size).toBe(1);
      }

      const lastCenter = getBallCenter();

      // 検証：200ms経過後の移動距離が15pxであること
      expect(firstCenter.x - lastCenter.x).toBeCloseTo(15, 5);

      // 検証：フレームレートによらず同じ座標に到達すること
      expect(lastCenter.x).toBeCloseTo(183.75, 5);
      expect(lastCenter.y).toBeCloseTo(y, 5);

      // 検証：実際のCanvasにもボールが描画されること
      expect(getPixel(ctx, lastCenter.x, lastCenter.y)[3]).toBeGreaterThan(0);

      // 検証：実行したフレーム数に応じて
      // 次のフレームが予約されていること
      expect(requestFrameMock).toHaveBeenCalledTimes(frameCount + 2);

      expect(frameCallbacks.size).toBe(1);
    }
  );
  it('フレーム間の経過時間が長くても移動量が制限され再開後は通常速度に戻る', () => {
    // 準備：実際のボール遊びをマウント
    const { canvas, ctx, runFrame, frameCallbacks, requestFrameMock } =
      mountBallPlay();

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // タップ座標の補正を無効化し
    // ボールの移動方向・速度・色を固定
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // Canvasの円描画処理を監視
    const arcMock = vi.spyOn(ctx, 'arc');

    // ボールの生成座標を設定
    const x = 200;
    const y = 80;

    // 60fpsを基準としたボールの移動速度
    const speed = 1.25;

    // カラーボールの描画時の中心座標を取得
    const getBallCenter = () => {
      const ballArc = arcMock.mock.calls.find(
        ([, cy, radius]) => Math.abs(cy - y) < 0.001 && radius === 30
      );

      if (!ballArc) {
        throw new Error('ボールの描画が見つかりません');
      }

      return {
        x: ballArc[0],
        y: ballArc[1],
      };
    };

    // タップ操作でボールを生成
    dispatchPointer(canvas, 'pointerdown', x, y);

    nowMock.mockReturnValue(1100);

    dispatchPointer(canvas, 'pointerup', x, y);

    // ==================================================
    // 初回フレーム
    // ==================================================

    const firstFrameTime = 1000;

    runFrame(firstFrameTime);

    const firstCenter = getBallCenter();

    // 検証：初回フレームの移動量が正しいこと
    expect(firstCenter.x).toBeCloseTo(198.75, 5);
    expect(firstCenter.y).toBeCloseTo(y, 5);

    // ==================================================
    // 通常のフレーム
    // ==================================================

    const secondFrameTime = firstFrameTime + BASE_FRAME_TIME;

    arcMock.mockClear();

    runFrame(secondFrameTime);

    const secondCenter = getBallCenter();

    // 検証：通常時は1.25px移動すること
    expect(firstCenter.x - secondCenter.x).toBeCloseTo(speed, 5);

    expect(secondCenter.x).toBeCloseTo(197.5, 5);

    // ==================================================
    // 1000msの処理停止後
    // ==================================================

    const resumedFrameTime = secondFrameTime + 1000;

    arcMock.mockClear();

    // 実行：1000ms経過した状態でゲームループを再開
    runFrame(resumedFrameTime);

    const resumedCenter = getBallCenter();

    // 検証：移動量が基準速度の2倍に制限されること
    expect(secondCenter.x - resumedCenter.x).toBeCloseTo(speed * 2, 5);

    // 検証：ボールが急激に移動していないこと
    expect(resumedCenter.x).toBeCloseTo(195, 5);
    expect(resumedCenter.y).toBeCloseTo(y, 5);

    // 検証：次のフレームが予約されていること
    expect(frameCallbacks.size).toBe(1);

    // ==================================================
    // 処理再開後の通常フレーム
    // ==================================================

    arcMock.mockClear();

    runFrame(resumedFrameTime + BASE_FRAME_TIME);

    const finalCenter = getBallCenter();

    // 検証：通常の移動量に戻ること
    expect(resumedCenter.x - finalCenter.x).toBeCloseTo(speed, 5);

    expect(finalCenter.x).toBeCloseTo(193.75, 5);
    expect(finalCenter.y).toBeCloseTo(y, 5);

    // 検証：実際のCanvasにボールが描画されること
    expect(getPixel(ctx, finalCenter.x, finalCenter.y)[3]).toBeGreaterThan(0);

    // 検証：ゲームループが正常に継続すること
    expect(requestFrameMock).toHaveBeenCalledTimes(5);
    expect(frameCallbacks.size).toBe(1);
  });
  it('アンマウント時にゲームループが停止しイベントリスナーが解除される', () => {
    // 準備：windowのイベント登録・解除処理を監視
    const addListenerMock = vi.spyOn(window, 'addEventListener');

    const removeListenerMock = vi.spyOn(window, 'removeEventListener');

    // 実際のボール遊びをマウント
    const {
      host,
      canvas,
      ctx,
      runFrame,
      frameCallbacks,
      requestFrameMock,
      cancelFrameMock,
    } = mountBallPlay();

    // Canvasのイベント解除処理を監視
    const canvasRemoveListenerMock = vi.spyOn(canvas, 'removeEventListener');

    // Canvasの描画処理と座標変換処理を監視
    const clearRectMock = vi.spyOn(ctx, 'clearRect');
    const transformMock = vi.spyOn(ctx, 'setTransform');

    // 登録されたリサイズリスナーを取得
    const resizeListener = addListenerMock.mock.calls.find(
      ([type]) => type === 'resize'
    )?.[1];

    // 検証：リサイズイベントが登録されていること
    expect(resizeListener).toBeTypeOf('function');

    // ==================================================
    // アンマウント前の正常動作
    // ==================================================

    // 3フレーム分のゲームループを実行
    for (let frame = 0; frame < 3; frame++) {
      runFrame(1000 + BASE_FRAME_TIME * frame);
    }

    // 検証：ゲームループが正常に動作していること
    expect(clearRectMock).toHaveBeenCalledTimes(3);
    expect(requestFrameMock).toHaveBeenCalledTimes(4);

    // 検証：次のフレームが予約されていること
    expect(frameCallbacks.size).toBe(1);

    // 現在予約されているフレームIDを取得
    const pendingFrameId = [...frameCallbacks.keys()][0];

    // 検証：まだキャンセル処理が行われていないこと
    expect(cancelFrameMock).not.toHaveBeenCalled();

    // 実行：アンマウント前にリサイズイベントを発生
    window.dispatchEvent(new Event('resize'));

    // 検証：リサイズ処理が正常に機能していること
    expect(transformMock).toHaveBeenCalledTimes(1);

    // ==================================================
    // アンマウント
    // ==================================================

    // 操作途中の状態を再現
    dispatchPointer(canvas, 'pointerdown', 100, 80);

    // 描画・座標変換処理の呼び出し履歴を初期化
    clearRectMock.mockClear();
    transformMock.mockClear();

    // 実行：ボール遊びをアンマウント
    cleanup?.();
    cleanup = undefined;

    // 検証：最新のフレーム予約がキャンセルされること
    expect(cancelFrameMock).toHaveBeenCalledTimes(1);
    expect(cancelFrameMock).toHaveBeenCalledWith(pendingFrameId);

    // 検証：フレーム予約が残っていないこと
    expect(frameCallbacks.size).toBe(0);

    // 検証：登録時と同じリサイズリスナーが解除されること
    expect(removeListenerMock).toHaveBeenCalledWith('resize', resizeListener);

    // 検証：3種類のポインターイベントが解除されること
    expect(canvasRemoveListenerMock).toHaveBeenCalledTimes(3);

    for (const type of ['pointerdown', 'pointerup', 'pointercancel']) {
      expect(canvasRemoveListenerMock).toHaveBeenCalledWith(
        type,
        expect.any(Function)
      );
    }

    // 検証：DOMからコンポーネントが取り外されること
    expect(host.isConnected).toBe(false);
    expect(canvas.isConnected).toBe(false);

    // ==================================================
    // アンマウント後の動作
    // ==================================================

    // 実行：アンマウント後にフレームを進める
    runFrame(2000);
    runFrame(2000 + BASE_FRAME_TIME);

    // 実行：アンマウント後にリサイズイベントを発生
    window.dispatchEvent(new Event('resize'));

    // 検証：Canvasの描画処理が行われないこと
    expect(clearRectMock).not.toHaveBeenCalled();

    // 検証：リサイズによる座標変換が行われないこと
    expect(transformMock).not.toHaveBeenCalled();

    // 検証：新しいフレームが予約されないこと
    expect(requestFrameMock).toHaveBeenCalledTimes(4);
    expect(frameCallbacks.size).toBe(0);

    // 検証：キャンセル処理が重複して行われないこと
    expect(cancelFrameMock).toHaveBeenCalledTimes(1);
  });
});
