import { describe, it, expect, vi, afterEach } from 'vitest';
import { createApp, defineComponent, h, ref } from 'vue';
import { usePointer } from '@/composables/ballPlay/usePointer';

describe('ポインター操作の管理処理', () => {
  // テスト用コンポーネントの破棄処理を保持
  let cleanup: (() => void) | undefined;

  // テスト用コンポーネントをマウント
  const mountPointer = () => {
    // ポインター操作時のコールバックをモック
    const onHit = vi.fn().mockReturnValue(false);
    const onTap = vi.fn();
    const onThrow = vi.fn();

    // マウント先のDOM要素を作成
    const host = document.createElement('div');
    document.body.appendChild(host);

    // テスト用コンポーネントを定義
    const TestComponent = defineComponent({
      setup() {
        const canvasRef = ref<HTMLCanvasElement | null>(null);

        usePointer(canvasRef, {
          onHit,
          onTap,
          onThrow,
        });

        // テスト用のCanvasを描画
        return () =>
          h('canvas', {
            ref: canvasRef,
            width: 300,
            height: 200,
            style: {
              position: 'fixed',
              left: '40px',
              top: '50px',
              width: '300px',
              height: '200px',
            },
          });
      },
    });

    // Vueコンポーネントをマウント
    const app = createApp(TestComponent);
    app.mount(host);

    // テスト終了時の破棄処理を登録
    cleanup = () => {
      app.unmount();
      host.remove();
    };

    // マウントされたCanvasを取得
    const canvas = host.querySelector('canvas');

    if (!canvas) {
      throw new Error('Canvasが見つかりません');
    }

    return {
      canvas,
      onHit,
      onTap,
      onThrow,
    };
  };

  // ポインターイベントを発生させる共通関数
  const dispatchPointer = (
    canvas: HTMLCanvasElement,
    type: 'pointerdown' | 'pointerup' | 'pointercancel',
    clientX: number,
    clientY: number,
    pointerId = 1,
    pointerType = 'mouse'
  ) => {
    canvas.dispatchEvent(
      new PointerEvent(type, {
        clientX,
        clientY,
        pointerId,
        pointerType,
        bubbles: true,
      })
    );
  };

  // 各テスト終了後にコンポーネントとモックを破棄
  afterEach(() => {
    cleanup?.();
    cleanup = undefined;

    vi.restoreAllMocks();
  });

  it('タップ操作でCanvas基準の座標が正しく取得される', () => {
    // 準備：テスト用コンポーネントをマウント
    const { canvas, onHit, onTap, onThrow } = mountPointer();

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // タップ時のランダムな座標補正を無効化
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // Canvasの表示位置を取得
    const rect = canvas.getBoundingClientRect();

    // 検証：Canvasが画面左上からずれていること
    expect(rect.left).toBe(40);
    expect(rect.top).toBe(50);

    // 実行：ポインター操作を開始
    dispatchPointer(canvas, 'pointerdown', rect.left + 100, rect.top + 80);

    // 検証：操作開始時点では各処理が呼ばれないこと
    expect(onHit).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
    expect(onThrow).not.toHaveBeenCalled();

    // 100ms経過した状態を再現
    nowMock.mockReturnValue(1100);

    // 実行：少し移動した位置でポインター操作を終了
    dispatchPointer(canvas, 'pointerup', rect.left + 105, rect.top + 83);

    // 検証：Canvas基準の座標で当たり判定が行われること
    expect(onHit).toHaveBeenCalledTimes(1);
    expect(onHit).toHaveBeenCalledWith(105, 83);

    // 検証：Canvas基準の座標でタップ処理が行われること
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onTap).toHaveBeenCalledWith(105, 83);

    // 検証：フリック処理が呼び出されないこと
    expect(onThrow).not.toHaveBeenCalled();
  });
  it.each([
    {
      randomX: 0,
      randomY: 0,
      expectedX: 60,
      expectedY: 40,
    },
    {
      randomX: 0.999999,
      randomY: 0.999999,
      expectedX: 139.99992,
      expectedY: 119.99992,
    },
    {
      randomX: 0.25,
      randomY: 0.75,
      expectedX: 80,
      expectedY: 100,
    },
    {
      randomX: 0.75,
      randomY: 0.25,
      expectedX: 120,
      expectedY: 60,
    },
  ])(
    'タップ時にランダム値に応じた座標補正が行われる： x = $randomX / y = $randomY',
    ({ randomX, randomY, expectedX, expectedY }) => {
      // 準備：テスト用コンポーネントをマウント
      const { canvas, onHit, onTap, onThrow } = mountPointer();

      // 操作開始時刻を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      // Canvasの表示位置を取得
      const rect = canvas.getBoundingClientRect();

      // ポインター操作を開始
      dispatchPointer(canvas, 'pointerdown', rect.left + 100, rect.top + 80);

      // 100ms経過した状態を再現
      nowMock.mockReturnValue(1100);

      // x座標とy座標の補正に使用するランダム値を設定
      const randomMock = vi
        .spyOn(Math, 'random')
        .mockReturnValueOnce(randomX)
        .mockReturnValueOnce(randomY)
        .mockReturnValue(0.5);

      // 実行：同じ位置でポインター操作を終了
      dispatchPointer(canvas, 'pointerup', rect.left + 100, rect.top + 80);

      // 検証：補正前の座標で当たり判定が行われること
      expect(onHit).toHaveBeenCalledTimes(1);
      expect(onHit).toHaveBeenCalledWith(100, 80);

      // 検証：ランダム値が2回取得されること
      expect(randomMock).toHaveBeenCalledTimes(2);

      // 検証：タップ処理が1回だけ呼び出されること
      expect(onTap).toHaveBeenCalledTimes(1);

      // タップ処理に渡された座標を取得
      const [actualX, actualY] = onTap.mock.calls[0];

      // 検証：補正後の座標が正しいこと
      expect(actualX).toBeCloseTo(expectedX, 5);
      expect(actualY).toBeCloseTo(expectedY, 5);

      // 検証：フリック処理が呼び出されないこと
      expect(onThrow).not.toHaveBeenCalled();
    }
  );
  it.each([
    { distance: 19, expectedTapCount: 1 },
    { distance: 20, expectedTapCount: 0 },
    { distance: 21, expectedTapCount: 0 },
  ])(
    '移動距離20pxの境界値に応じてタップが判定される： $distance px',
    ({ distance, expectedTapCount }) => {
      // 準備：テスト用コンポーネントをマウント
      const { canvas, onHit, onTap, onThrow } = mountPointer();

      // 操作開始時刻を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      // Canvasの表示位置を取得
      const rect = canvas.getBoundingClientRect();

      // 操作開始座標を設定
      const startX = 100;
      const startY = 80;

      // 指定した距離だけ右方向に移動した座標を設定
      const endX = startX + distance;
      const endY = startY;

      // ポインター操作を開始
      dispatchPointer(
        canvas,
        'pointerdown',
        rect.left + startX,
        rect.top + startY
      );

      // 100ms経過した状態を再現
      nowMock.mockReturnValue(1100);

      // タップ時のランダムな座標補正を無効化
      const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

      // 実行：指定した距離だけ移動して操作を終了
      dispatchPointer(canvas, 'pointerup', rect.left + endX, rect.top + endY);

      // 検証：移動距離にかかわらず当たり判定が行われること
      expect(onHit).toHaveBeenCalledTimes(1);
      expect(onHit).toHaveBeenCalledWith(endX, endY);

      // 検証：移動距離に応じてタップが判定されること
      expect(onTap).toHaveBeenCalledTimes(expectedTapCount);

      if (expectedTapCount === 1) {
        // 検証：タップ処理に終了座標が渡されること
        expect(onTap).toHaveBeenCalledWith(endX, endY);
      }

      // 検証：タップと判定された場合だけ座標補正が行われること
      expect(randomMock).toHaveBeenCalledTimes(expectedTapCount * 2);

      // 検証：フリック処理が呼び出されないこと
      expect(onThrow).not.toHaveBeenCalled();
    }
  );
  it.each([
    { elapsed: 299, expectedTapCount: 1 },
    { elapsed: 300, expectedTapCount: 0 },
    { elapsed: 301, expectedTapCount: 0 },
  ])(
    '経過時間300msの境界値に応じてタップが判定される： $elapsed ms',
    ({ elapsed, expectedTapCount }) => {
      // 準備：テスト用コンポーネントをマウント
      const { canvas, onHit, onTap, onThrow } = mountPointer();

      // 操作開始時刻を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      // Canvasの表示位置を取得
      const rect = canvas.getBoundingClientRect();

      // 操作座標を設定
      const x = 100;
      const y = 80;

      // ポインター操作を開始
      dispatchPointer(canvas, 'pointerdown', rect.left + x, rect.top + y);

      // 指定した時間が経過した状態を再現
      nowMock.mockReturnValue(1000 + elapsed);

      // タップ時のランダムな座標補正を無効化
      const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

      // 実行：移動せず同じ座標で操作を終了
      dispatchPointer(canvas, 'pointerup', rect.left + x, rect.top + y);

      // 検証：経過時間にかかわらず当たり判定が行われること
      expect(onHit).toHaveBeenCalledTimes(1);
      expect(onHit).toHaveBeenCalledWith(x, y);

      // 検証：経過時間に応じてタップが判定されること
      expect(onTap).toHaveBeenCalledTimes(expectedTapCount);

      if (expectedTapCount === 1) {
        // 検証：タップ処理に正しい座標が渡されること
        expect(onTap).toHaveBeenCalledWith(x, y);
      }

      // 検証：タップと判定された場合だけ座標補正が行われること
      expect(randomMock).toHaveBeenCalledTimes(expectedTapCount * 2);

      // 検証：フリック処理が呼び出されないこと
      expect(onThrow).not.toHaveBeenCalled();
    }
  );
  it.each([
    { direction: '右', dx: 60, dy: 0, elapsed: 100 },
    { direction: '左', dx: -60, dy: 0, elapsed: 100 },
    { direction: '下', dx: 0, dy: 60, elapsed: 100 },
    { direction: '上', dx: 0, dy: -60, elapsed: 100 },
    { direction: '右下', dx: 60, dy: 60, elapsed: 100 },
    { direction: '左下', dx: -60, dy: 60, elapsed: 100 },
    { direction: '右上', dx: 60, dy: -60, elapsed: 100 },
    { direction: '左上', dx: -60, dy: -60, elapsed: 100 },
    { direction: '右', dx: 60, dy: 0, elapsed: 500 },
  ])(
    'フリック操作で開始座標と移動量が正しく渡される： $direction / $elapsed ms',
    ({ dx, dy, elapsed }) => {
      // 準備：テスト用コンポーネントをマウント
      const { canvas, onHit, onTap, onThrow } = mountPointer();

      // 操作開始時刻を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      // Canvasの表示位置を取得
      const rect = canvas.getBoundingClientRect();

      // 操作開始座標を設定
      const startX = 150;
      const startY = 100;

      // 移動方向と移動量に応じた終了座標を設定
      const endX = startX + dx;
      const endY = startY + dy;

      // ポインター操作を開始
      dispatchPointer(
        canvas,
        'pointerdown',
        rect.left + startX,
        rect.top + startY
      );

      // 検証：操作開始時点では発射されないこと
      expect(onHit).not.toHaveBeenCalled();
      expect(onTap).not.toHaveBeenCalled();
      expect(onThrow).not.toHaveBeenCalled();

      // 指定した時間が経過した状態を再現
      nowMock.mockReturnValue(1000 + elapsed);

      // ランダム値の取得処理を監視
      const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

      // 実行：指定した方向へ移動して操作を終了
      dispatchPointer(canvas, 'pointerup', rect.left + endX, rect.top + endY);

      // 検証：操作終了座標で当たり判定が行われること
      expect(onHit).toHaveBeenCalledTimes(1);
      expect(onHit).toHaveBeenCalledWith(endX, endY);

      // 検証：フリック処理が1回だけ呼び出されること
      expect(onThrow).toHaveBeenCalledTimes(1);

      // 検証：操作開始座標と移動量が正しく渡されること
      expect(onThrow).toHaveBeenCalledWith(startX, startY, dx, dy);

      // 検証：タップ処理が呼び出されないこと
      expect(onTap).not.toHaveBeenCalled();

      // 検証：ランダムな座標補正が行われないこと
      expect(randomMock).not.toHaveBeenCalled();
    }
  );
  it.each([
    { distance: 39, expectedThrowCount: 0 },
    { distance: 40, expectedThrowCount: 0 },
    { distance: 41, expectedThrowCount: 1 },
  ])(
    '移動距離40pxの境界値に応じてフリックが判定される： $distance px',
    ({ distance, expectedThrowCount }) => {
      // 準備：テスト用コンポーネントをマウント
      const { canvas, onHit, onTap, onThrow } = mountPointer();

      // 操作開始時刻を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      // Canvasの表示位置を取得
      const rect = canvas.getBoundingClientRect();

      // 操作開始座標を設定
      const startX = 100;
      const startY = 80;

      // 指定した距離だけ右方向に移動した座標を設定
      const endX = startX + distance;
      const endY = startY;

      // ポインター操作を開始
      dispatchPointer(
        canvas,
        'pointerdown',
        rect.left + startX,
        rect.top + startY
      );

      // 100ms経過した状態を再現
      nowMock.mockReturnValue(1100);

      // ランダム値の取得処理を監視
      const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

      // 実行：指定した距離だけ移動して操作を終了
      dispatchPointer(canvas, 'pointerup', rect.left + endX, rect.top + endY);

      // 検証：移動距離にかかわらず当たり判定が行われること
      expect(onHit).toHaveBeenCalledTimes(1);
      expect(onHit).toHaveBeenCalledWith(endX, endY);

      // 検証：移動距離に応じてフリックが判定されること
      expect(onThrow).toHaveBeenCalledTimes(expectedThrowCount);

      if (expectedThrowCount === 1) {
        // 検証：操作開始座標と移動量が正しく渡されること
        expect(onThrow).toHaveBeenCalledWith(startX, startY, distance, 0);
      }

      // 検証：タップ処理が呼び出されないこと
      expect(onTap).not.toHaveBeenCalled();

      // 検証：ランダムな座標補正が行われないこと
      expect(randomMock).not.toHaveBeenCalled();
    }
  );
  it.each([
    { operation: 'タップ', dx: 0, dy: 0 },
    { operation: 'フリック', dx: 60, dy: 0 },
  ])(
    'ボールに当たった場合は当たり判定が優先される： $operation',
    ({ dx, dy }) => {
      // 準備：テスト用コンポーネントをマウント
      const { canvas, onHit, onTap, onThrow } = mountPointer();

      // ボールに当たった状態を再現
      onHit.mockReturnValue(true);

      // 操作開始時刻を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      // Canvasの表示位置を取得
      const rect = canvas.getBoundingClientRect();

      // 操作開始座標を設定
      const startX = 100;
      const startY = 80;

      // 操作終了座標を設定
      const endX = startX + dx;
      const endY = startY + dy;

      // ポインター操作を開始
      dispatchPointer(
        canvas,
        'pointerdown',
        rect.left + startX,
        rect.top + startY
      );

      // 100ms経過した状態を再現
      nowMock.mockReturnValue(1100);

      // ランダム値の取得処理を監視
      const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

      // 実行：ポインター操作を終了
      dispatchPointer(canvas, 'pointerup', rect.left + endX, rect.top + endY);

      // 検証：操作終了座標で当たり判定が行われること
      expect(onHit).toHaveBeenCalledTimes(1);
      expect(onHit).toHaveBeenCalledWith(endX, endY);

      // 検証：ボールの生成処理が呼び出されないこと
      expect(onTap).not.toHaveBeenCalled();

      // 検証：ボールの発射処理が呼び出されないこと
      expect(onThrow).not.toHaveBeenCalled();

      // 検証：ランダムな座標補正が行われないこと
      expect(randomMock).not.toHaveBeenCalled();
    }
  );
  it('操作開始情報が存在しない場合はポインター終了処理が行われない', () => {
    // 準備：テスト用コンポーネントをマウント
    const { canvas, onHit, onTap, onThrow } = mountPointer();

    // Canvasの表示位置を取得
    const rect = canvas.getBoundingClientRect();

    // 操作終了座標を設定
    const x = 100;
    const y = 80;

    // ランダム値の取得処理を監視
    const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // 実行・検証：操作開始イベントを発生させずに
    // ポインター終了イベントを発生させても
    // 例外が発生しないこと
    expect(() => {
      dispatchPointer(canvas, 'pointerup', rect.left + x, rect.top + y);
    }).not.toThrow();

    // 検証：ボールの当たり判定が行われないこと
    expect(onHit).not.toHaveBeenCalled();

    // 検証：ボールの生成処理が呼び出されないこと
    expect(onTap).not.toHaveBeenCalled();

    // 検証：ボールの発射処理が呼び出されないこと
    expect(onThrow).not.toHaveBeenCalled();

    // 検証：ランダムな座標補正が行われないこと
    expect(randomMock).not.toHaveBeenCalled();
  });
  it.each([
    {
      operation: 'タップ',
      distance: 0,
      hit: false,
      expectedTapCount: 1,
      expectedThrowCount: 0,
    },
    {
      operation: 'フリック',
      distance: 60,
      hit: false,
      expectedTapCount: 0,
      expectedThrowCount: 1,
    },
    {
      operation: 'ボールへのヒット',
      distance: 0,
      hit: true,
      expectedTapCount: 0,
      expectedThrowCount: 0,
    },
    {
      operation: '追加操作なし',
      distance: 30,
      hit: false,
      expectedTapCount: 0,
      expectedThrowCount: 0,
    },
  ])(
    'ポインター操作の終了後に開始情報が削除される： $operation',
    ({ distance, hit, expectedTapCount, expectedThrowCount }) => {
      // 準備：テスト用コンポーネントをマウント
      const { canvas, onHit, onTap, onThrow } = mountPointer();

      // 当たり判定の結果を設定
      onHit.mockReturnValue(hit);

      // 操作開始時刻を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      // Canvasの表示位置を取得
      const rect = canvas.getBoundingClientRect();

      // 操作座標とポインターIDを設定
      const startX = 100;
      const startY = 80;
      const endX = startX + distance;
      const endY = startY;
      const pointerId = 1;

      // ポインター操作を開始
      dispatchPointer(
        canvas,
        'pointerdown',
        rect.left + startX,
        rect.top + startY,
        pointerId
      );

      // 100ms経過した状態を再現
      nowMock.mockReturnValue(1100);

      // タップ時のランダムな座標補正を無効化
      const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

      // 実行：1回目のポインター終了
      dispatchPointer(
        canvas,
        'pointerup',
        rect.left + endX,
        rect.top + endY,
        pointerId
      );

      // 検証：1回目の操作が正常に処理されること
      expect(onHit).toHaveBeenCalledTimes(1);
      expect(onHit).toHaveBeenCalledWith(endX, endY);
      expect(onTap).toHaveBeenCalledTimes(expectedTapCount);
      expect(onThrow).toHaveBeenCalledTimes(expectedThrowCount);
      expect(randomMock).toHaveBeenCalledTimes(expectedTapCount * 2);

      // さらに100ms経過した状態を再現
      nowMock.mockReturnValue(1200);

      // 実行：開始イベントを発生させずに
      // 同じポインターIDで再び操作を終了
      dispatchPointer(
        canvas,
        'pointerup',
        rect.left + endX,
        rect.top + endY,
        pointerId
      );

      // 検証：当たり判定が再実行されないこと
      expect(onHit).toHaveBeenCalledTimes(1);

      // 検証：生成・発射処理が再実行されないこと
      expect(onTap).toHaveBeenCalledTimes(expectedTapCount);
      expect(onThrow).toHaveBeenCalledTimes(expectedThrowCount);

      // 検証：ランダム値が追加取得されないこと
      expect(randomMock).toHaveBeenCalledTimes(expectedTapCount * 2);
    }
  );
  it('ポインター操作をキャンセルすると開始情報が削除され再操作できる', () => {
    // 準備：テスト用コンポーネントをマウント
    const { canvas, onHit, onTap, onThrow } = mountPointer();

    // 操作開始時刻を固定
    const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

    // Canvasの表示位置を取得
    const rect = canvas.getBoundingClientRect();

    // ポインターIDを設定
    const pointerId = 1;

    // ポインター操作を開始
    dispatchPointer(
      canvas,
      'pointerdown',
      rect.left + 100,
      rect.top + 80,
      pointerId
    );

    // 50ms経過した状態を再現
    nowMock.mockReturnValue(1050);

    // タップ時のランダムな座標補正を無効化
    const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

    // 実行：ポインター操作をキャンセル
    dispatchPointer(
      canvas,
      'pointercancel',
      rect.left + 100,
      rect.top + 80,
      pointerId
    );

    // 検証：キャンセル時に各処理が呼び出されないこと
    expect(onHit).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
    expect(onThrow).not.toHaveBeenCalled();
    expect(randomMock).not.toHaveBeenCalled();

    // キャンセル後にさらに50ms経過
    nowMock.mockReturnValue(1100);

    // 実行：キャンセル済みのポインター操作を終了
    dispatchPointer(
      canvas,
      'pointerup',
      rect.left + 100,
      rect.top + 80,
      pointerId
    );

    // 検証：キャンセル済みの操作が無視されること
    expect(onHit).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
    expect(onThrow).not.toHaveBeenCalled();
    expect(randomMock).not.toHaveBeenCalled();

    // 新しい操作の開始時刻を設定
    nowMock.mockReturnValue(2000);

    // 実行：同じポインターIDで別の座標から操作を開始
    dispatchPointer(
      canvas,
      'pointerdown',
      rect.left + 200,
      rect.top + 120,
      pointerId
    );

    // 新しい操作の開始から100ms経過
    nowMock.mockReturnValue(2100);

    // 実行：新しいポインター操作を終了
    dispatchPointer(
      canvas,
      'pointerup',
      rect.left + 200,
      rect.top + 120,
      pointerId
    );

    // 検証：新しい座標で当たり判定が行われること
    expect(onHit).toHaveBeenCalledTimes(1);
    expect(onHit).toHaveBeenCalledWith(200, 120);

    // 検証：新しいタップ操作が正常に処理されること
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onTap).toHaveBeenCalledWith(200, 120);

    // 検証：フリック処理が呼び出されないこと
    expect(onThrow).not.toHaveBeenCalled();

    // 検証：新しいタップ操作でのみ座標補正が行われること
    expect(randomMock).toHaveBeenCalledTimes(2);
  });
  it.each([
    {
      operation: 'フリック',
      firstEndX: 160,
      cancel: false,
      expectedHitCount: 1,
      expectedThrowCount: 1,
    },
    {
      operation: '長押し',
      firstEndX: 105,
      cancel: false,
      expectedHitCount: 1,
      expectedThrowCount: 0,
    },
    {
      operation: 'キャンセル',
      firstEndX: 100,
      cancel: true,
      expectedHitCount: 0,
      expectedThrowCount: 0,
    },
  ])(
    '複数の指の操作状態が独立して管理される： $operation',
    ({ firstEndX, cancel, expectedHitCount, expectedThrowCount }) => {
      // 準備：テスト用コンポーネントをマウント
      const { canvas, onHit, onTap, onThrow } = mountPointer();

      // 操作開始時刻を固定
      const nowMock = vi.spyOn(Date, 'now').mockReturnValue(1000);

      // タップ時のランダムな座標補正を無効化
      const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0.5);

      // Canvasの表示位置を取得
      const rect = canvas.getBoundingClientRect();

      // 1本目の指で操作を開始
      dispatchPointer(
        canvas,
        'pointerdown',
        rect.left + 100,
        rect.top + 80,
        1,
        'touch'
      );

      // 250ms経過した状態を再現
      nowMock.mockReturnValue(1250);

      // 2本目の指で別の座標から操作を開始
      dispatchPointer(
        canvas,
        'pointerdown',
        rect.left + 200,
        rect.top + 120,
        2,
        'touch'
      );

      // 登録されていないポインターIDの終了時刻を設定
      nowMock.mockReturnValue(1260);

      // 実行：開始情報が存在しない3本目の指の操作を終了
      dispatchPointer(
        canvas,
        'pointerup',
        rect.left + 250,
        rect.top + 150,
        3,
        'touch'
      );

      // 検証：未登録のポインターIDが無視されること
      expect(onHit).not.toHaveBeenCalled();
      expect(onTap).not.toHaveBeenCalled();
      expect(onThrow).not.toHaveBeenCalled();

      // 1本目の指の開始から320ms経過
      nowMock.mockReturnValue(1320);

      // 実行：1本目の指の操作を終了またはキャンセル
      dispatchPointer(
        canvas,
        cancel ? 'pointercancel' : 'pointerup',
        rect.left + firstEndX,
        rect.top + 80,
        1,
        'touch'
      );

      // 検証：1本目の指の当たり判定が正しいこと
      expect(onHit).toHaveBeenCalledTimes(expectedHitCount);

      if (!cancel) {
        expect(onHit).toHaveBeenCalledWith(firstEndX, 80);
      }

      // 検証：1本目の指のフリック判定が正しいこと
      expect(onThrow).toHaveBeenCalledTimes(expectedThrowCount);

      if (expectedThrowCount === 1) {
        expect(onThrow).toHaveBeenCalledWith(100, 80, 60, 0);
      }

      // 検証：1本目の指ではタップが成立しないこと
      expect(onTap).not.toHaveBeenCalled();
      expect(randomMock).not.toHaveBeenCalled();

      // 2本目の指の開始から200ms経過
      nowMock.mockReturnValue(1450);

      // 実行：2本目の指の操作を終了
      dispatchPointer(
        canvas,
        'pointerup',
        rect.left + 205,
        rect.top + 123,
        2,
        'touch'
      );

      // 検証：2本目の指の当たり判定が行われること
      expect(onHit).toHaveBeenCalledTimes(expectedHitCount + 1);
      expect(onHit).toHaveBeenLastCalledWith(205, 123);

      // 検証：2本目の指のタップが正常に処理されること
      expect(onTap).toHaveBeenCalledTimes(1);
      expect(onTap).toHaveBeenCalledWith(205, 123);

      // 検証：余計なフリック処理が行われないこと
      expect(onThrow).toHaveBeenCalledTimes(expectedThrowCount);

      // 検証：2本目の指のタップ時だけ座標補正が行われること
      expect(randomMock).toHaveBeenCalledTimes(2);
    }
  );
  it('Canvasが存在しない場合は描画コンテキストの取得や操作処理が行われない', () => {
    // 準備：ポインター操作時のコールバックをモック
    const onHit = vi.fn().mockReturnValue(false);
    const onTap = vi.fn();
    const onThrow = vi.fn();

    // 描画コンテキストの取得処理を監視
    const contextMock = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');

    // マウント先のDOM要素を作成
    const host = document.createElement('div');
    document.body.appendChild(host);

    // Canvasを持たないテスト用コンポーネントを定義
    const TestComponent = defineComponent({
      setup() {
        const canvasRef = ref<HTMLCanvasElement | null>(null);

        usePointer(canvasRef, {
          onHit,
          onTap,
          onThrow,
        });

        // Canvasを描画しない
        return () => h('div');
      },
    });

    // 実行：テスト用コンポーネントをマウント
    const app = createApp(TestComponent);
    app.mount(host);

    // テスト終了時の破棄処理を登録
    cleanup = () => {
      app.unmount();
      host.remove();
    };

    // 検証：Canvasが存在しないこと
    expect(host.querySelector('canvas')).toBeNull();

    // 検証：描画コンテキストの取得が行われないこと
    expect(contextMock).not.toHaveBeenCalled();

    // 検証：各操作処理が呼び出されないこと
    expect(onHit).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
    expect(onThrow).not.toHaveBeenCalled();
  });

  it('描画コンテキストが取得できない場合はポインター操作が行われない', () => {
    // 準備：描画コンテキストを取得できない状態を再現
    const contextMock = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null);

    // テスト用コンポーネントをマウント
    const { canvas, onHit, onTap, onThrow } = mountPointer();

    // 検証：Canvasが存在すること
    expect(canvas).toBeInstanceOf(HTMLCanvasElement);

    // 検証：2D描画コンテキストの取得が試みられること
    expect(contextMock).toHaveBeenCalledTimes(1);
    expect(contextMock).toHaveBeenCalledWith('2d');

    // Canvasの表示位置を取得
    const rect = canvas.getBoundingClientRect();

    // 実行：ポインター操作を開始
    dispatchPointer(canvas, 'pointerdown', rect.left + 100, rect.top + 80);

    // 実行：ポインター操作を終了
    dispatchPointer(canvas, 'pointerup', rect.left + 100, rect.top + 80);

    // 実行：ポインター操作をキャンセル
    dispatchPointer(canvas, 'pointercancel', rect.left + 100, rect.top + 80);

    // 検証：ボールの当たり判定が行われないこと
    expect(onHit).not.toHaveBeenCalled();

    // 検証：ボールの生成処理が呼び出されないこと
    expect(onTap).not.toHaveBeenCalled();

    // 検証：ボールの発射処理が呼び出されないこと
    expect(onThrow).not.toHaveBeenCalled();
  });
  it('アンマウント時にイベントリスナーとすべての操作状態が解除される', () => {
    // 準備：ポインター操作時のコールバックをモック
    const onHit = vi.fn().mockReturnValue(false);
    const onTap = vi.fn();
    const onThrow = vi.fn();

    // マウント先のDOM要素を作成
    const host = document.createElement('div');
    const mountHost = document.createElement('div');
    document.body.appendChild(host);
    host.appendChild(mountHost);

    // Vueのテンプレートとは独立したCanvasを作成
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 200;
    host.appendChild(canvas);

    const canvasRef = ref<HTMLCanvasElement | null>(canvas);

    // イベントの登録・解除処理を監視
    const addListenerMock = vi.spyOn(canvas, 'addEventListener');

    const removeListenerMock = vi.spyOn(canvas, 'removeEventListener');

    // テスト用コンポーネントを定義
    const TestComponent = defineComponent({
      setup() {
        usePointer(canvasRef, {
          onHit,
          onTap,
          onThrow,
        });

        return () => h('div');
      },
    });

    // テスト用コンポーネントをマウント
    const app = createApp(TestComponent);
    app.mount(mountHost);

    // テスト終了時の破棄処理を登録
    cleanup = () => {
      app.unmount();
      host.remove();
    };

    // 検証：3種類のイベントが登録されること
    expect(addListenerMock).toHaveBeenCalledTimes(3);

    // 登録されたイベントとリスナー関数を取得
    const registeredListeners = [...addListenerMock.mock.calls];

    // 登録されたポインター終了リスナーを取得
    const endListener = registeredListeners.find(
      ([type]) => type === 'pointerup'
    )?.[1];

    if (typeof endListener !== 'function') {
      throw new Error('ポインター終了リスナーが見つかりません');
    }

    // Canvasの表示位置を取得
    const rect = canvas.getBoundingClientRect();

    // 1本目の指で操作を開始
    dispatchPointer(
      canvas,
      'pointerdown',
      rect.left + 100,
      rect.top + 80,
      1,
      'touch'
    );

    // 2本目の指で操作を開始
    dispatchPointer(
      canvas,
      'pointerdown',
      rect.left + 200,
      rect.top + 120,
      2,
      'touch'
    );

    // 検証：操作開始時点では各処理が呼び出されないこと
    expect(onHit).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
    expect(onThrow).not.toHaveBeenCalled();

    // 実行：2本の指が操作途中の状態でアンマウント
    cleanup?.();
    cleanup = undefined;

    // 検証：3種類のイベントが解除されること
    expect(removeListenerMock).toHaveBeenCalledTimes(3);

    // 検証：登録時と同じリスナー関数が解除されること
    for (const [type, listener] of registeredListeners) {
      expect(removeListenerMock).toHaveBeenCalledWith(type, listener);
    }

    // 検証：テスト用のCanvas参照が維持されていること
    expect(canvasRef.value).toBe(canvas);

    // 実行：保存しておいた終了リスナーを直接呼び出し
    // アンマウント前の2本の指の操作を終了
    for (const pointerId of [1, 2]) {
      endListener.call(
        canvas,
        new PointerEvent('pointerup', {
          clientX: 100,
          clientY: 80,
          pointerId,
          pointerType: 'touch',
        })
      );
    }

    // 検証：すべての開始情報が削除されていること
    expect(onHit).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
    expect(onThrow).not.toHaveBeenCalled();

    // 実行：アンマウント後のCanvasで新しい操作を開始
    dispatchPointer(canvas, 'pointerdown', 100, 80, 3);

    // 実行：アンマウント後の操作を終了
    dispatchPointer(canvas, 'pointerup', 100, 80, 3);

    // 実行：アンマウント後の操作をキャンセル
    dispatchPointer(canvas, 'pointercancel', 100, 80, 3);

    // 検証：アンマウント後は各処理が呼び出されないこと
    expect(onHit).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
    expect(onThrow).not.toHaveBeenCalled();
  });
});
