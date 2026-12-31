/**
 * 【描画アクション実行ユーティリティ】
 * 描画アクションの種類に応じて、
 * ブラシ・消しゴム・バケツ塗りの描画処理を実行する。
 *
 * NOTE:
 * - ブラシの種類に応じてnormalBrushとmarkerBrushを使い分ける。
 * - 消しゴムはdestination-outによる合成で描画を消去する。
 * - バケツ塗りは外部から渡された描画関数に委譲する。
 * - save / restoreにより、ブラシ描画前後のCanvasの状態を保持する。
 *
 * TODO:
 * - 描画アクションの種類が増えた場合のストラテジーパターンへの移行を検討。
 */

import { drawNormalBrush } from '@/brushes/normalBrush';
import { drawMarkerBrush } from '@/brushes/markerBrush';

import type {
  PaintAction,
  BrushAction,
  BucketAction,
  BucketFillArea,
  Color,
} from '@/types/painter';
import { rgbaToString } from '@/utils/colorUtils';

export function drawAction(
  ctx: CanvasRenderingContext2D,
  action: PaintAction,
  bucketFill?: (
    x: number,
    y: number,
    color: Color,
    ctx: CanvasRenderingContext2D,
    fillArea?: BucketFillArea
  ) => void
) {
  switch (action.type) {
    // --- バケツアクション -----------------------
    case 'bucket': {
      if (!bucketFill) return;

      const bucketAction = action as BucketAction;

      bucketFill(
        bucketAction.startPoint.x,
        bucketAction.startPoint.y,
        bucketAction.fillColor,
        ctx,
        bucketAction.fillArea
      );
      return;
    }

    // --- ブラシ / 消しゴム ------------------------------
    case 'brush': {
      const brush = action as BrushAction;

      ctx.save();

      if (brush.isEraser) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = 1;
        drawNormalBrush(ctx, brush);
      } else {
        const c = brush.color ?? { r: 0, g: 0, b: 0, a: 1 };

        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = rgbaToString(c);
        ctx.globalAlpha = 1;

        if (brush.brushType === 'marker') {
          drawMarkerBrush(ctx, brush);
        } else {
          drawNormalBrush(ctx, brush);
        }
      }

      ctx.restore();
      return;
    }
  }
}
