/**
 * 【マーカーブラシ描画】
 * ストロークの座標・色・サイズに基づいて、
 * 半透明のマーカーブラシを描画する。
 *
 * NOTE:
 * - 描画座標を連続したパスで結び、滑らかなストロークを表現する。
 * - 半透明の色とsource-overの合成により、重ね塗りを表現する。
 * - 線の端と接合部分を丸くすることで、自然な描画表現にする。
 * - save / restoreにより、Canvasの描画設定が他の処理に影響しないようにする。
 */

import type { BrushAction } from '@/types/painter';
import { rgbaToString } from '@/utils/colorUtils';

export function drawMarkerBrush(
  ctx: CanvasRenderingContext2D,
  action: BrushAction
) {
  if (!action.points.length) return;

  const color = action.color ?? { r: 255, g: 255, b: 0, a: 1 };

  ctx.save();

  ctx.globalCompositeOperation = 'source-over';

  ctx.strokeStyle = rgbaToString({ ...color, a: 0.25 });
  ctx.lineWidth = action.size * 1.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(action.points[0].x, action.points[0].y);

  for (let i = 1; i < action.points.length; i++) {
    ctx.lineTo(action.points[i].x, action.points[i].y);
  }

  ctx.stroke();

  ctx.restore();
}
