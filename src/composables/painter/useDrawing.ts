/**
 * 【ブラシ描画制御 Composable】
 * ブラシ・消しゴムによるストローク描画と、
 * スパークエフェクトの生成・再生を管理する。
 *
 * NOTE:
 * - 確定済みの描画キャッシュに未確定のストロークを重ねて描画する。
 * - requestAnimationFrameを利用して描画頻度を制御する。
 * - モバイルでは補正済みのカーソル座標を描画に使用する。
 * - マーカーブラシの描画時にスパークエフェクトを生成する。
 * - スパークは描画履歴に含めず、寿命に応じて消滅させる。
 * - リセット・コンポーネント破棄時にアニメーションを停止する。
 * - 新規の通常ブラシには描画方式のバージョンを記録し、旧保存データとの互換性を維持する。
 *
 * TODO:
 * - 未確定ストロークの差分描画による負荷軽減。
 * - 入力処理と描画処理のさらなる責務分離。
 */

import { ref, Ref } from 'vue';
import type {
  BrushAction,
  Color,
  Point,
  PainterStore,
  BrushType,
} from '@/types/painter';
import { drawAction } from '@/utils/drawAction';
import { useSparkEffect } from '@/effects/useSparkEffect';

/** 色選択機能の管理：現在選択されている色と、最近使用したカラー履歴（最大数管理）を制御 */
interface ColorStore {
  selectedColor: Color;
  recentColors: Color[];
  pushRecentColor(color: Color): void;
}

/** 描画エンジン（useDrawing）への入力：Canvas状態、ブラシ属性、および外部座標変換API */
interface UseDrawingProps {
  paintCanvas: Ref<HTMLCanvasElement | null>;
  isEraser: Ref<boolean>;
  brushType: Ref<BrushType>;
  brushSize: Ref<number>;
  eraserSize: Ref<number>;
  scale: Ref<number>;
  panX: Ref<number>;
  panY: Ref<number>;
  colorStore: ColorStore;
  painterStore: PainterStore;
  cursorPos: Ref<Point>;
  isMobile: Ref<boolean>;

  // WHY: 座標変換ロジックを外部責務（useCoordinate等）として切り離し、純粋な描画責務に集中させるため
  getEventPos: (e: MouseEvent | TouchEvent) => Point;

  // 確定済みの描画を共通キャッシュから復元する。
  renderConfirmed: () => void;
}

// WHY: パーティクルを描画履歴や確定画像に含めず、非永続の演出として管理するため
const sparkEffect = useSparkEffect();

export function useDrawing({
  paintCanvas,
  isEraser,
  brushType,
  brushSize,
  eraserSize,
  scale,
  panX,
  panY,
  colorStore,
  painterStore,
  cursorPos,
  isMobile,
  getEventPos,
  renderConfirmed,
}: UseDrawingProps) {
  const isPainting = ref(false);
  const currentAction = ref<BrushAction | null>(null);
  const isDrawing = ref(false);
  const strokeStart = ref<Point | null>(null);

  let lastDrawTime = 0;
  const drawInterval = 16;

  let isDrawingFrame = false;
  let isSparkAnimating = false;
  let rafId: number | null = null;
  let drawRafId: number | null = null;

  // --- コア描画処理 ----------------------------------
  function paint(pos: Point): void {
    const now = Date.now();
    if (now - lastDrawTime < drawInterval) return;
    lastDrawTime = now;

    const action = currentAction.value;
    if (!action) return;

    const baseSize = isEraser.value ? eraserSize.value : brushSize.value;
    const radius = baseSize * 0.3;

    const color: Color = isEraser.value
      ? { r: 0, g: 0, b: 0, a: 1 }
      : { ...colorStore.selectedColor };

    const points = action.points;
    const last = points[points.length - 1];

    const distance = last ? Math.hypot(pos.x - last.x, pos.y - last.y) : 0;

    const stepSize = radius * 0.5;
    const steps = last ? Math.ceil(distance / stepSize) : 1;

    for (let i = 0; i < steps; i++) {
      const t = last ? i / steps : 1;

      const ix = last ? last.x + (pos.x - last.x) * t : pos.x;
      const iy = last ? last.y + (pos.y - last.y) * t : pos.y;

      if (last) {
        const dx = ix - last.x;
        const dy = iy - last.y;
        if (Math.hypot(dx, dy) < 2) continue;
      }

      points.push({ x: ix, y: iy });

      // WHY: marker時のみ粒子エフェクトを発生させる
      if (!isEraser.value && brushType.value === 'marker') {
        const spread = baseSize * 0.12;
        const minSparkSize = baseSize < 20 ? 5 : 3;
        const sparkChance = Math.min(0.08, 0.02 + baseSize * 0.002);

        if (Math.random() < sparkChance) {
          const angle = Math.random() * Math.PI * 2;
          const offset = 12;

          sparkEffect.addSpark({
            x: ix + Math.cos(angle) * offset,
            y: iy + Math.sin(angle) * offset,
            vx: last
              ? (pos.x - last.x) * 0.15 + (Math.random() - 0.5) * spread
              : (Math.random() - 0.5) * spread,
            vy: last
              ? (pos.y - last.y) * 0.15 + (Math.random() - 0.5) * spread
              : (Math.random() - 0.5) * spread,
            life: 1,
            size: Math.max(
              minSparkSize,
              baseSize * (Math.random() * 0.35 + 0.2)
            ),
            color: { ...colorStore.selectedColor },
            type: Math.random() < 0.5 ? 'star' : 'heart',
            rot: Math.random() * Math.PI * 2,
          });

          startSparkAnimation();
        }
      }
    }

    action.size = baseSize;
    action.isEraser = isEraser.value;
    action.color = color;
  }

  // --- 再描画（キャッシュ合成方式） -------------------
  function redrawPaint() {
    const canvas = paintCanvas.value;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderConfirmed();
    if (currentAction.value) drawAction(ctx, currentAction.value);

    sparkEffect.updateAndRender(ctx);
  }

  // --- 描画開始 --------------------------------------
  function startDrawing(e: MouseEvent | TouchEvent) {
    if (isDrawing.value || (e instanceof MouseEvent && e.buttons !== 1)) return;

    const pos = getEventPos(e);

    strokeStart.value = pos;
    isDrawing.value = true;
    isPainting.value = true;
    painterStore.isPainting = true;

    sparkEffect.reset();

    if (!isEraser.value) {
      colorStore.pushRecentColor(colorStore.selectedColor);
    }

    currentAction.value = {
      type: 'brush',
      points: [],
      size: isEraser.value ? eraserSize.value : brushSize.value,
      isEraser: isEraser.value,
      color: isEraser.value
        ? { r: 0, g: 0, b: 0, a: 1 }
        : { ...colorStore.selectedColor },
      brushType: brushType.value,
    };

    // 新規の通常ブラシのみ新しい描画方式を使用する
    if (!isEraser.value && brushType.value === 'normal') {
      currentAction.value.renderVersion = 2;
    }
  }

  // --- 描画ループ ------------------------------------
  function draw(e: MouseEvent | TouchEvent) {
    if (!isDrawing.value) return;

    if (!isDrawingFrame) {
      isDrawingFrame = true;

      drawRafId = requestAnimationFrame(() => {
        drawRafId = null;
        if (!isDrawing.value) {
          isDrawingFrame = false;
          return;
        }
        const pos: Point =
          isMobile.value && 'touches' in e
            ? { ...cursorPos.value }
            : getEventPos(e);

        paint(pos);
        redrawPaint();

        isDrawingFrame = false;
      });
    }
  }

  // --- sparkアニメーション ----------------------------
  function startSparkAnimation() {
    if (isSparkAnimating) return;

    isSparkAnimating = true;

    const loop = () => {
      rafId = null;
      redrawPaint();

      if (sparkEffect.hasSparks()) {
        rafId = requestAnimationFrame(loop);
      } else {
        isSparkAnimating = false;
      }
    };

    rafId = requestAnimationFrame(loop);
  }

  function stopSparkAnimation(): void {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    isSparkAnimating = false;
  }

  // --- 描画終了 --------------------------------------
  function stopDrawing() {
    // 通常の描画終了後も残ったキラキラは消えるまで再生する。
    if (!isDrawing.value) return;
    if (drawRafId !== null) cancelAnimationFrame(drawRafId);
    drawRafId = null;
    isDrawingFrame = false;

    isDrawing.value = false;
    isPainting.value = false;
    painterStore.isPainting = false;

    if (!currentAction.value || currentAction.value.points.length < 2) {
      currentAction.value = null;
      strokeStart.value = null;
      redrawPaint();
      return;
    }

    painterStore.addAction({
      ...currentAction.value,
      points: [...currentAction.value.points],
    });

    currentAction.value = null;

    redrawPaint();
  }

  function resetDrawing(): void {
    stopSparkAnimation();
    if (drawRafId !== null) cancelAnimationFrame(drawRafId);
    drawRafId = null;
    isDrawingFrame = false;
    isDrawing.value = false;
    isPainting.value = false;
    painterStore.isPainting = false;
    currentAction.value = null;
    strokeStart.value = null;
    sparkEffect.reset();
  }

  return {
    resetDrawing,
    isPainting,
    startDrawing,
    draw,
    stopDrawing,
    redrawPaint,
  };
}
