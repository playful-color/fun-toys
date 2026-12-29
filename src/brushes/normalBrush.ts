/**
 * 【通常ブラシ・消しゴム描画】
 * ストロークの座標・色・サイズに基づいて、
 * 通常ブラシおよび消しゴムの描画を行う。
 *
 * NOTE:
 * - 旧描画方式および消しゴムは、各描画座標に円を描いてストロークを表現する。
 * - 新描画方式は座標を連続したパスで結び、ストローク内の不透明度を均一にする。
 * - 描画方式のバージョンに応じて処理を切り替え、既存の保存データとの互換性を維持する。
 * - 通常ブラシはsource-over、消しゴムはdestination-outで合成する。
 * - save / restoreにより、Canvasの描画設定が他の処理に影響しないようにする。
 */

import type { BrushAction } from '@/types/painter';
import { rgbaToString } from '@/utils/colorUtils';

export function drawNormalBrush(
  ctx: CanvasRenderingContext2D,
  action: BrushAction
) {
  if (!action.points.length) return;

  ctx.save();

  const c = action.color ?? { r: 0, g: 0, b: 0, a: 1 };

  ctx.globalCompositeOperation = action.isEraser
    ? 'destination-out'
    : 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = rgbaToString(c);

  // 新描画方式：通常ブラシを連続したパスで描画する
  if (!action.isEraser && action.renderVersion === 2) {
    if (action.points.length === 1) {
      const p = action.points[0];

      ctx.beginPath();
      ctx.arc(p.x, p.y, action.size * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = rgbaToString(c);
      ctx.lineWidth = action.size * 0.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(action.points[0].x, action.points[0].y);

      for (let i = 1; i < action.points.length; i++) {
        ctx.lineTo(action.points[i].x, action.points[i].y);
      }

      ctx.stroke();
    }
  } else {
    // 旧描画方式・消しゴム：既存の描画結果を維持する
    for (const p of action.points) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, action.size * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
