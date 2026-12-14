import { ref, onMounted, type Ref } from 'vue';
import { BALL_SIZE } from '@/config/balls';
import type { Ball, Effect } from '@/types/ballPlay';

// ==================================================
// Canvas管理
// ==================================================
// 修正内容：
// ポインター操作を usePointer に移管し、
// ボールの操作関連の引数を削除。
//
// 改善効果：
// ・Canvasの描画と入力処理を分離
// ・不要な引数と操作状態を削減
// ・コードの保守性を向上
//
// 既存機能への影響：
// ボールやエフェクトの描画、リサイズ処理は変更なし。
// ==================================================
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
    // 修正内容：
    // エフェクトの更新・削除処理を useBalls に移管し、
    // Canvas側は描画のみを担当する。
    //
    // 改善効果：
    // ・描画処理と状態管理を分離
    // ・エフェクトの削除処理の重複を解消
    // ・配列処理中の要素削除による処理漏れを防止
    //
    // 既存機能への影響：
    // エフェクトの描画方法、色、形は変更なし。
    // ==================================================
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
