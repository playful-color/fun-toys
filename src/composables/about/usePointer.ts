import { onMounted, onBeforeUnmount, type Ref } from 'vue';

// ポインターごとの操作開始位置・開始時刻
interface PointerState {
  startX: number;
  startY: number;
  startTime: number;
}

// ポインター操作時のコールバック
interface UsePointerOptions {
  onHit: (x: number, y: number) => boolean;
  onTap: (x: number, y: number) => void;
  onThrow: (x: number, y: number, dx: number, dy: number) => void;
}

// ==================================================
// ポインター操作管理
// ==================================================
// 修正内容：
// useCanvas と useBalls に分散していた操作処理を
// usePointer に集約。
//
// 改善効果：
// ・ポインター処理の重複を解消
// ・未使用のイベント処理を削減
// ・操作判定と描画処理の責務を分離
// ・画面遷移時にイベントと操作状態を解除
// ・操作キャンセル時の不要な状態保持を防止
//
// 既存機能への影響：
// タップ・フリックの判定条件、座標補正、
// マルチタッチ、ボールの削除条件を維持。
// ==================================================
export function usePointer(
  canvasRef: Ref<HTMLCanvasElement | null>,
  { onHit, onTap, onThrow }: UsePointerOptions
) {
  const pointerStates = new Map<number, PointerState>();

  const TAP_DISTANCE_THRESHOLD = 20;
  const TAP_TIME_THRESHOLD = 300;
  const THROW_DISTANCE_THRESHOLD = 40;
  const TAP_OFFSET = 80;

  // イベント解除用のCanvas要素
  let canvasEl: HTMLCanvasElement | null = null;

  // ==================================================
  // 座標取得
  // ==================================================
  const getPosition = (e: PointerEvent) => {
    const canvas = canvasRef.value;
    if (!canvas) return null;

    const rect = canvas.getBoundingClientRect();

    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  // ==================================================
  // 操作開始
  // ==================================================
  const startPointer = (e: PointerEvent): void => {
    const pos = getPosition(e);
    if (!pos) return;

    // 指ごとに開始位置と開始時刻を保持
    pointerStates.set(e.pointerId, {
      startX: pos.x,
      startY: pos.y,
      startTime: Date.now(),
    });
  };

  // ==================================================
  // 操作終了
  // ==================================================
  const endPointer = (e: PointerEvent): void => {
    const state = pointerStates.get(e.pointerId);
    if (!state) return;

    const pos = getPosition(e);
    if (!pos) return;

    const { x, y } = pos;

    const dx = x - state.startX;
    const dy = y - state.startY;
    const distance = Math.hypot(dx, dy);
    const time = Date.now() - state.startTime;

    // ボールの当たり判定を優先
    const hitBall = onHit(x, y);

    if (!hitBall) {
      // タップ判定
      if (distance < TAP_DISTANCE_THRESHOLD && time < TAP_TIME_THRESHOLD) {
        onTap(
          x + (Math.random() - 0.5) * TAP_OFFSET,
          y + (Math.random() - 0.5) * TAP_OFFSET
        );
      }
      // フリック判定
      else if (distance > THROW_DISTANCE_THRESHOLD) {
        onThrow(state.startX, state.startY, dx, dy);
      }
    }

    // 操作が終了した指の状態を削除
    pointerStates.delete(e.pointerId);
  };

  // ==================================================
  // 操作キャンセル
  // ==================================================
  const cancelPointer = (e: PointerEvent): void => {
    pointerStates.delete(e.pointerId);
  };

  // ==================================================
  // イベント登録
  // ==================================================
  onMounted(() => {
    canvasEl = canvasRef.value;
    if (!canvasEl || !canvasEl.getContext('2d')) return;

    canvasEl.addEventListener('pointerdown', startPointer);
    canvasEl.addEventListener('pointerup', endPointer);
    canvasEl.addEventListener('pointercancel', cancelPointer);
  });

  // ==================================================
  // イベント解除
  // ==================================================
  onBeforeUnmount(() => {
    if (canvasEl) {
      canvasEl.removeEventListener('pointerdown', startPointer);
      canvasEl.removeEventListener('pointerup', endPointer);
      canvasEl.removeEventListener('pointercancel', cancelPointer);

      canvasEl = null;
    }

    // 保持しているすべての操作状態を解除
    pointerStates.clear();
  });
}
