/**
 * 【ポインター操作管理 Composable】
 * マウス・タッチなどのポインター入力を一元管理し、
 * ボールへの当たり判定、タップ・フリック操作を制御する。
 *
 * NOTE:
 * - Pointer Eventsを使用し、入力デバイスによる処理の分岐を抑える。
 * - pointerIdごとに操作状態を保持し、複数の同時操作に対応する。
 * - 操作終了時はボールの当たり判定を優先する。
 * - コールバックを通じて操作結果を通知し、ボール管理との責務を分離する。
 * - 操作キャンセル時やアンマウント時に不要な操作状態を削除する。
 */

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
// ポインターごとの操作状態とタップ・フリックの判定を一元管理する。
// 操作判定と描画処理の責務を分離し、
// 操作キャンセル時やアンマウント時に不要な操作状態が残ることを防ぐ。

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

    // ポインターごとに開始位置と開始時刻を保持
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

    // 操作が終了したポインターの状態を削除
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
