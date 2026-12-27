/**
 * 【ブラシカーソル制御 Composable】
 * PC・モバイルそれぞれのブラシおよび消しゴムの
 * カーソル生成・表示・座標補正を管理する。
 *
 * NOTE:
 * - PCではCanvasからCSSカーソル画像を動的に生成する。
 * - モバイルではタッチ位置を補正し、DOMカーソルを表示する。
 * - ズーム倍率・パン・CanvasのCSS表示倍率を考慮して座標を変換する。
 *
 * TODO:
 * - カーソル画像のキャッシュによる生成負荷の軽減。
 * - 座標変換処理の共通化。
 * - 座標の境界条件および端末ごとの挙動の検証。
 */

import { ref, watch, computed, Ref } from 'vue';
import type { Color, Point } from '@/types/painter';
import type { CSSProperties } from 'vue';
import type { CanvasDisplayLayout } from '@/composables/painter/useCanvas';

type Position = Point;

/** Canvasの表示領域情報：タッチ座標やカーソル位置計算の基準として使用 */
interface CanvasRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function useBrushCursor({
  isEraser,
  brushSize,
  eraserSize,
  selectedColor,
  isMobile,
  panX,
  panY,
  scale,
  isPinching,
  displayLayout,
}: {
  isEraser: Ref<boolean>;
  brushSize: Ref<number>;
  eraserSize: Ref<number>;
  selectedColor: Ref<Color>;
  isMobile: Ref<boolean>;
  canvasRect: Ref<CanvasRect>;
  panX: Ref<number>;
  panY: Ref<number>;
  scale: Ref<number>;
  isPinching: Ref<boolean | null>;
  displayLayout?: Ref<CanvasDisplayLayout>;
}) {
  const brushCursor = ref<string>('crosshair');
  const cursorPos = ref<Position>({ x: 0, y: 0 });
  const cursorVisible = ref<boolean>(false);

  // --- PCカーソル生成 ---------------------------------
  function createCircleCursor(
    size: number,
    options: { color?: string; dashed?: boolean } = {}
  ): string {
    const { color = 'rgba(0,0,0,0.6)', dashed = false } = options;

    const radius = Math.max(2, Math.round(size * 0.3));
    const diameter = radius * 2;

    const canvas = document.createElement('canvas');
    canvas.width = diameter;
    canvas.height = diameter;

    const ctx = canvas.getContext('2d');

    if (ctx) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash(dashed ? [4, 4] : []);
      ctx.beginPath();
      ctx.arc(radius, radius, radius - 1, 0, Math.PI * 2);
      ctx.stroke();
    }

    return `url(${canvas.toDataURL()}) ${radius} ${radius}, auto`;
  }

  // --- モバイルカーソル更新 ---------------------------
  function updateCursorPosition(
    touchEvent: TouchEvent,
    {
      canvasRect: rect,
      panX: pan,
      panY: panYVal,
      scale: s,
    }: {
      canvasRect: CanvasRect;
      panX: number;
      panY: number;
      scale: number;
    }
  ) {
    // WHY:
    // - ピンチ中は描画・カーソル更新の競合を防ぐため停止する
    if (!isMobile.value || touchEvent.touches.length === 0 || isPinching?.value)
      return;

    const fit = displayLayout?.value.fit ?? 1;
    const baseSize = isEraser.value ? eraserSize.value : brushSize.value;
    const brushRadius = baseSize * 0.3;

    let offsetY = -Math.max(brushRadius * 2, 25);

    // WHY:
    // - ズーム倍率による視覚ズレを補正するためスケールを反映
    offsetY *= Math.max(0.5, s) * fit;

    const clientY = touchEvent.touches[0].clientY;
    const screenHeight = window.innerHeight;

    // WHY:
    // - 画面外へのカーソル描画を防ぐUX補正
    if (clientY + offsetY < 0) offsetY = -clientY + 10;
    if (clientY + offsetY > screenHeight) offsetY = screenHeight - clientY - 10;

    // WHY:
    // - Canvas座標系をワールド座標へ変換（pan / scale補正）
    cursorPos.value = {
      x: ((touchEvent.touches[0].clientX - rect.left) / fit - pan) / s,
      y:
        ((touchEvent.touches[0].clientY - rect.top + offsetY) / fit - panYVal) /
        s,
    };

    cursorVisible.value = true;
  }

  // --- DOMカーソルStyle ------------------------------
  const cursorStyle = computed<CSSProperties>(() => {
    const baseSize = isEraser.value ? eraserSize.value : brushSize.value;
    const layout = displayLayout?.value ?? { fit: 1, left: 0, top: 0 };
    const size = baseSize * 0.6 * layout.fit;

    const borderWidth = 0.2;

    const color = isEraser.value
      ? 'rgba(80,80,80,0.8)'
      : `rgba(${selectedColor.value.r},${selectedColor.value.g},${selectedColor.value.b},${selectedColor.value.a})`;

    const border = isEraser.value
      ? `${borderWidth}px dashed ${color}`
      : `${borderWidth}px solid ${color}`;

    const shadow = isEraser.value
      ? `0 0 0 ${borderWidth * 1.5}px rgba(0,0,0,0.5)`
      : `0 0 0 ${borderWidth}px rgba(0,0,0,0.5)`;

    return {
      position: 'absolute',
      left: `${layout.left + (cursorPos.value.x * scale.value + panX.value) * layout.fit}px`,
      top: `${layout.top + (cursorPos.value.y * scale.value + panY.value) * layout.fit}px`,
      width: `${size}px`,
      height: `${size}px`,
      border,
      boxShadow: shadow,
      borderRadius: '50%',
      pointerEvents: 'none',
      transform: 'translate(-50%, -50%)',
      display: cursorVisible.value ? 'block' : 'none',
    };
  });

  // --- PCカーソル更新 ---------------------------------
  function updateBrushCursor() {
    const size = isEraser.value ? eraserSize.value : brushSize.value;
    const { r, g, b, a } = selectedColor.value;

    // WHY:
    // - ブラシ状態やCanvasの表示サイズの変更時にカーソルを再生成し、毎フレームの生成を防ぐ。
    brushCursor.value = createCircleCursor(
      Math.max(5, size * (displayLayout?.value.fit ?? 1)),
      {
        color: isEraser.value
          ? 'rgba(80,80,80,0.8)'
          : `rgba(${r},${g},${b},${a})`,
        dashed: isEraser.value,
      }
    );
  }

  // --- カーソル非表示 ---------------------------------
  function hideCursor() {
    cursorVisible.value = false;
  }

  // --- 状態監視 --------------------------------------
  watch([isEraser, brushSize, eraserSize, selectedColor], updateBrushCursor, {
    immediate: true,
  });

  return {
    brushCursor,
    cursorPos,
    cursorVisible,
    updateBrushCursor,
    updateCursorPosition,
    hideCursor,
    cursorStyle,
  };
}
