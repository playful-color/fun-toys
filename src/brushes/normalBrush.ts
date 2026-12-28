/**
 * 【通常ブラシ・消しゴム描画】
 * ストロークの座標・色・サイズに基づいて、
 * 通常ブラシおよび消しゴムの描画を行う。
 *
 * NOTE:
 * - 各描画座標に円を描くことでストロークを表現する。
 * - 通常ブラシはsource-over、消しゴムはdestination-outで合成する。
 * - save / restoreにより、Canvasの描画設定が他の処理に影響しないようにする。
 */

import type { BrushAction } from '@/types/painter';
import { rgbaToString } from '@/utils/colorUtils';

export function drawNormalBrush(
  ctx: CanvasRenderingContext2D,
  action: BrushAction
) {
  ctx.save();

  const c = action.color ?? { r: 0, g: 0, b: 0, a: 1 };

  ctx.globalCompositeOperation = action.isEraser
    ? 'destination-out'
    : 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = rgbaToString(c);

  for (const p of action.points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, action.size * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
