import { ref, onBeforeUnmount, type Ref } from 'vue';
import { svgPaths } from '@/utils/svgPaths';

// ==================================================
// 文字描画設定
// ==================================================
const STROKE_COLOR = 'rgba(209,179,138,0.9)';
const STROKE_WIDTH = 6;
const MOBILE_TEXT_WIDTH_RATIO = 0.65;
const DESKTOP_TEXT_WIDTH_RATIO = 0.5;
const MOBILE_LINE_GAP_RATIO = 0.7;
const PATH_INTERVAL_MS = 60;

type UseSvgDrawOptions = {
  canvasRef: Ref<HTMLCanvasElement | null>;
  ctx: Ref<CanvasRenderingContext2D | null>;
  width: Ref<number>;
  height: Ref<number>;
  isMobile: Ref<boolean>;
};

type DrawPoint = {
  x: number;
  y: number;
};

type SvgPathItem = {
  svgPath: SVGPathElement;
  length: number;
  progress: number;
  speed: number;
};

type Offset = {
  x: number;
  y: number;
};

export function useSvgDraw({
  canvasRef,
  ctx,
  width,
  height,
  isMobile,
}: UseSvgDrawOptions) {
  const lastDrawPos = ref<DrawPoint>({ x: 0, y: 0 });

  // SVG描画のアニメーション・タイマー管理
  // コンポーネント破棄時に予約済みの処理を停止できるよう、
  // requestAnimationFrameとsetTimeoutのIDを保持する
  let drawAnimId: number | null = null;
  let drawTimerId: number | null = null;
  // 描画開始時の座標系
  // リサイズ後も同じ描画位置から続けるために保持する
  let drawWidth = 1;
  let drawHeight = 1;

  // ==================================================
  // Pathデータの処理
  // ==================================================
  const processPaths = (): SvgPathItem[] => {
    return svgPaths.map((d: string) => {
      const p = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path'
      ) as SVGPathElement;

      p.setAttribute('d', d);

      const length = p.getTotalLength();

      return {
        svgPath: p,
        length,
        progress: 0,
        speed: 12 + Math.min(length / 60, 30),
      };
    });
  };

  // ==================================================
  // モバイル対応: 描画行を分ける
  // ==================================================
  const splitPathsForMobile = (
    paths: SvgPathItem[]
  ): { line1: SvgPathItem[]; line2: SvgPathItem[] } => {
    if (!isMobile.value) {
      return { line1: paths, line2: [] };
    }

    const mid = Math.ceil(paths.length / 2);

    return {
      line1: paths.slice(0, mid),
      line2: paths.slice(mid),
    };
  };

  // ==================================================
  // SVGのBBox計算
  // ==================================================
  const getBBoxForPaths = (pathList: SvgPathItem[]): DOMRect => {
    const svg = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'svg'
    ) as SVGSVGElement;

    pathList.forEach((p) => {
      const el = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path'
      ) as SVGPathElement;

      el.setAttribute('d', p.svgPath.getAttribute('d') || '');
      svg.appendChild(el);
    });

    document.body.appendChild(svg);
    const box = svg.getBBox();
    document.body.removeChild(svg);

    return box;
  };

  // ==================================================
  // 描画スタイル設定
  // ==================================================
  const setDrawingStyle = (): void => {
    if (!ctx.value) return;

    ctx.value.strokeStyle = STROKE_COLOR;
    ctx.value.lineWidth = STROKE_WIDTH;
    ctx.value.lineCap = 'round';
  };

  // ==================================================
  // 描画処理
  // ==================================================
  const drawSegment = (
    target: SvgPathItem,
    scale: number,
    offsetLine1: Offset,
    offsetLine2: Offset | null,
    isMobileLayout: boolean,
    paths: SvgPathItem[],
    current: number,
    line1: SvgPathItem[],
    onFinish?: (pos: DrawPoint) => void
  ): void => {
    if (!ctx.value) return;

    // WHY:
    // 背景と描画済みの文字はリサイズ時に拡縮されるため、
    // 残りの文字も描画開始時の座標系から同じ倍率で描画する。
    const scaleX = width.value / drawWidth;
    const scaleY = height.value / drawHeight;
    const hasResized = scaleX !== 1 || scaleY !== 1;

    if (hasResized) {
      ctx.value.save();
      ctx.value.scale(scaleX, scaleY);
    }

    ctx.value.beginPath();

    const step = 20;
    const offset =
      isMobileLayout && current >= line1.length && offsetLine2
        ? offsetLine2
        : offsetLine1;

    for (
      let i = Math.max(0, target.progress - 60);
      i <= target.progress;
      i += step
    ) {
      const pt = target.svgPath.getPointAtLength(i);
      const x = pt.x * scale + offset.x;
      const y = pt.y * scale + offset.y;

      if (i === 0) ctx.value.moveTo(x, y);
      else ctx.value.lineTo(x, y);

      lastDrawPos.value = {
        x: x * scaleX,
        y: y * scaleY,
      };
    }

    ctx.value.stroke();

    // NOTE:
    // 拡縮設定を消去処理に引き継がないようにする。
    if (hasResized) ctx.value.restore();

    target.progress += target.speed;

    if (target.progress < target.length) {
      // 現在のPathの描画が完了していない場合は、
      // 次のフレームで続きを描画する
      drawAnimId = requestAnimationFrame(() => {
        // 予約された処理は実行済みのため、IDをリセットする
        drawAnimId = null;

        drawSegment(
          target,
          scale,
          offsetLine1,
          offsetLine2,
          isMobileLayout,
          paths,
          current,
          line1,
          onFinish
        );
      });
    } else {
      // 現在のPathの描画が完了したため、次のPathへ進む
      current++;

      if (current < paths.length) {
        // Path間に短い間隔を設けることで、
        // 手書きのような描画演出を維持する
        drawTimerId = window.setTimeout(() => {
          // タイマーの処理は実行済みのため、IDをリセットする
          drawTimerId = null;

          drawAnimId = requestAnimationFrame(() => {
            drawAnimId = null;

            drawSegment(
              paths[current],
              scale,
              offsetLine1,
              offsetLine2,
              isMobileLayout,
              paths,
              current,
              line1,
              onFinish
            );
          });
        }, PATH_INTERVAL_MS);
      } else {
        // すべてのPathの描画が完了したら、
        // 最後に描画した座標を渡して次の演出へ進む
        onFinish?.(lastDrawPos.value);
      }
    }
  };

  // ==================================================
  // 描画開始
  // ==================================================
  function drawNext(onFinish?: (pos: DrawPoint) => void): void {
    if (!canvasRef.value || !ctx.value) return;

    // 文字描画開始時の画面サイズを保持する
    drawWidth = width.value;
    drawHeight = height.value;

    const paths = processPaths();
    if (!paths.length) return;

    const { line1, line2 } = splitPathsForMobile(paths);

    const box1 = getBBoxForPaths(line1);
    const box2 = line2.length ? getBBoxForPaths(line2) : null;

    const isMobileLayout = isMobile.value;

    const scale = isMobileLayout
      ? MOBILE_TEXT_WIDTH_RATIO * (width.value / box1.width)
      : DESKTOP_TEXT_WIDTH_RATIO * (width.value / box1.width);

    const centerX = width.value / 2;
    const lineGap = isMobileLayout
      ? box1.height * scale * MOBILE_LINE_GAP_RATIO
      : 0;

    const offsetLine1: Offset = {
      x: centerX - (box1.x + box1.width / 2) * scale,
      y: height.value / 2 - (box1.y + box1.height / 2) * scale - lineGap,
    };

    const offsetLine2: Offset | null = box2
      ? {
          x: centerX - (box2.x + box2.width / 2) * scale,
          y: height.value / 2 - (box2.y + box2.height / 2) * scale + lineGap,
        }
      : null;

    setDrawingStyle();

    drawSegment(
      paths[0],
      scale,
      offsetLine1,
      offsetLine2,
      isMobileLayout,
      paths,
      0,
      line1,
      onFinish
    );
  }

  // ==================================================
  // アニメーション停止処理
  // ==================================================

  function stopDraw(): void {
    // 次のフレームに予約されている描画処理を停止する
    if (drawAnimId !== null) {
      cancelAnimationFrame(drawAnimId);
      drawAnimId = null;
    }

    // 次のPathへ進むための待機タイマーを解除する
    if (drawTimerId !== null) {
      clearTimeout(drawTimerId);
      drawTimerId = null;
    }
  }

  // ==================================================
  // ライフサイクル処理
  // ==================================================

  onBeforeUnmount(() => {
    // WHY:
    // 描画途中で画面遷移などが発生した場合に、
    // コンポーネント破棄後も描画処理が実行されることを防ぐ。
    // 不要な処理の継続や、破棄されたCanvasへのアクセスを防止する。
    stopDraw();
  });

  return {
    drawNext,
    lastDrawPos,
  };
}
