/**
 * 【ブラシ境界描画ユーティリティ】
 * バケツ塗りの領域判定に使用するブラシの境界を生成する。
 *
 * NOTE:
 * - 実際の描画とは独立した境界判定用Canvasに描画する。
 * - ふつうブラシのみ境界として扱う。
 * - 不透明度が0より大きい描画は不透明な境界として扱う。
 * - 完全に透明な描画とまほうブラシは境界に含めない。
 * - 消しゴムによる操作は境界にも反映する。
 * - 既存のブラシ描画処理を再利用し、描画形状を維持する。
 * - 描画方式のバージョンに応じた新旧の描画形状に対応する。
 */

import type { BrushAction } from '@/types/painter';
import { drawNormalBrush } from '@/brushes/normalBrush';

/** ブラシの描画操作を境界判定用Canvasに反映する。 */
export function drawBrushBoundary(
  ctx: CanvasRenderingContext2D,
  action: BrushAction
): void {
  // 消しゴム以外はふつうブラシのみを対象とする。
  if (!action.isEraser) {
    if (action.brushType !== 'normal') return;
    if (action.color.a <= 0) return;
  }

  // 実際の描画情報は変更せず、境界判定用の色で描画する。
  drawNormalBrush(ctx, {
    ...action,
    color: { r: 0, g: 0, b: 0, a: 1 },
  });
}
