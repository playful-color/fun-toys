/**
 * 【Canvas描画管理 Composable】
 * ボールとエフェクトの描画、およびCanvasの解像度管理を担当する。
 *
 * NOTE:
 * - 更新済みのボール・エフェクトの状態を参照して描画する。
 * - 状態管理やポインター操作とは責務を分離する。
 * - フレームごとにCanvasをクリアし、現在の状態を再描画する。
 * - デバイスピクセル比（DPR）に応じて内部解像度と描画座標を補正する。
 */

import { ref, onMounted, type Ref } from 'vue';
import { BALL_SIZE } from '@/config/balls';
import type { Ball, Effect } from '@/types/ballPlay';

export function useCanvas(
  canvasRef: Ref<HTMLCanvasElement | null>,
  balls: Ref<Ball[]>,
  effects: Ref<Effect[]>
) {
  const ctx = ref<CanvasRenderingContext2D | null>(null);

  // ==================================================
  // 描画
  // ==================================================

  const drawCanvas = (): void => {
    const canvas = canvasRef.value;
    const c = ctx.value;
    if (!canvas || !c) return;

    c.clearRect(0, 0, canvas.width, canvas.height);

    // ボール描画
    balls.value.forEach((ball) => {
      if (ball.hit) return;

      const cx = ball.x + BALL_SIZE / 2;
      const cy = ball.y + BALL_SIZE / 2;
      const radius = BALL_SIZE / 2;

      const gradient = c.createRadialGradient(
        cx,
        cy,
        radius * 0.2,
        cx,
        cy,
        radius
      );

      gradient.addColorStop(0, 'rgba(255,255,255,0.4)');
      gradient.addColorStop(1, ball.color);

      c.fillStyle = gradient;
      c.beginPath();
      c.arc(cx, cy, radius, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = 'rgba(0,0,0,0.15)';
      c.lineWidth = 2;
      c.stroke();
    });

    // ==================================================
    // エフェクト描画
    // ==================================================
    // useBallsで更新されたエフェクトの状態をもとに描画のみを行う。
    effects.value.forEach((eff) => {
      c.fillStyle = `rgba(255,255,255,${eff.alpha})`;
      c.beginPath();
      c.arc(eff.x, eff.y, eff.radius, 0, Math.PI * 2);
      c.fill();
    });
  };

  // ==================================================
  // リサイズ
  // ==================================================

  const resizeCanvas = (): void => {
    const canvas = canvasRef.value;
    const c = ctx.value;
    if (!canvas || !c) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  // ==================================================
  // マウント
  // ==================================================
  onMounted(() => {
    const canvas = canvasRef.value;
    if (!canvas) return;

    const context = canvas.getContext('2d');
    if (!context) return;

    ctx.value = context;

    resizeCanvas();
  });

  return {
    drawCanvas,
    resizeCanvas,
  };
}
