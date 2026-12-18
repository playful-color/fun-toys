/**
 * 【Canvas座標変換 Composable】
 * マウス・タッチイベントの座標をCanvas上の
 * ワールド座標へ変換する。
 *
 * NOTE:
 * - CanvasのCSS表示倍率・ズーム倍率・パンを考慮する。
 * - ブラシ描画とバケツ塗りで共通の座標変換処理を使用する。
 * - バケツ塗りではCanvasの表示範囲外の入力を除外する。
 * - getTransformedPosはパンを考慮しない補助的な座標変換API。
 *
 * TODO:
 * - 座標変換APIの統合。
 * - PointerEventへの統一による入力処理の簡素化。
 * - 画面座標とワールド座標の相互変換の共通化。
 */

import type { Ref } from 'vue';
import type { Point } from '@/types/painter';

type Position = Point;

/** 各種画面イベントの座標を、ズーム・パン（scale / pan）を考慮したワールド座標へ変換するための入力パラメータ */
interface UseCoordinateParams {
  paintCanvas: Ref<HTMLCanvasElement | null>;
  scale: Ref<number>;
  panX: Ref<number>;
  panY: Ref<number>;
}

export function useCoordinate({
  paintCanvas,
  scale,
  panX,
  panY,
}: UseCoordinateParams) {
  // --- 基本座標変換（描画基準座標） --------------------
  function getEventPos(e: MouseEvent | TouchEvent): Position {
    const input = 'touches' in e ? (e.touches[0] ?? e.changedTouches[0]) : e;
    return input ? (toWorld(input, false) ?? { x: 0, y: 0 }) : { x: 0, y: 0 };
  }

  // --- 代替座標変換（簡易版） -------------------------
  function getTransformedPos(e: MouseEvent | TouchEvent): Position {
    if (!paintCanvas.value) return { x: 0, y: 0 };

    const rect = paintCanvas.value.getBoundingClientRect();
    const s = scale?.value || 1;
    const fx = rect.width ? paintCanvas.value.width / rect.width : 1;
    const fy = rect.height ? paintCanvas.value.height / rect.height : 1;

    // touch優先
    if ('touches' in e && e.touches.length > 0) {
      return {
        x: ((e.touches[0].clientX - rect.left) * fx) / s,
        y: ((e.touches[0].clientY - rect.top) * fy) / s,
      };
    }

    const offsetX =
      'offsetX' in e
        ? e.offsetX
        : e instanceof MouseEvent
          ? e.clientX - rect.left
          : 0;

    const offsetY =
      'offsetY' in e
        ? e.offsetY
        : e instanceof MouseEvent
          ? e.clientY - rect.top
          : 0;

    return {
      x: (offsetX * fx) / s,
      y: (offsetY * fy) / s,
    };
  }

  // ブラシとバケツでCSS表示倍率とズーム・パンの逆変換を共用。
  function toWorld(
    input: { clientX: number; clientY: number },
    restrict: boolean
  ): Point | null {
    const canvas = paintCanvas.value;
    if (!canvas || scale.value <= 0) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((input.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((input.clientY - rect.top) * canvas.height) / rect.height;
    if (restrict && (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height))
      return null;
    return {
      x: (x - panX.value) / scale.value,
      y: (y - panY.value) / scale.value,
    };
  }

  function getBucketPoint(input: {
    clientX: number;
    clientY: number;
  }): Point | null {
    return toWorld(input, true);
  }

  return {
    getBucketPoint,
    getEventPos,
    getTransformedPos,
  };
}
