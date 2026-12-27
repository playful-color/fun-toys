import { ref, onBeforeUnmount, type Ref } from 'vue';
import eraserCursor from '@/assets/images/painter/eraser-cursor.png';

type UseEraserOptions = {
  canvasRef: Ref<HTMLCanvasElement | null>;
  ctx: Ref<CanvasRenderingContext2D | null>;
  width: Ref<number>;
  height: Ref<number>;
  isMobile: Ref<boolean>;
  onFinish?: () => void;
};

type Point = {
  x: number;
  y: number;
  t: number;
};

// マウス・タッチ操作で共通して使用する入力座標
type ErasePosition = {
  clientX: number;
  clientY: number;
};

type Brush = {
  radius: number;
  swayAngle: number;
  sway: number;
  x: number;
  y: number;
};

// 自動消去の対象となる位置
type AutoEraseTarget = {
  x: number;
  y: number;
};

type AutoEraseGrid = {
  w: number;
  h: number;
  size: number;
  columns: number;
  rows: number;
};

// 薄い消し残しを透明化した範囲
type DirtyBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

// ==================================================
// 消しゴムの設定
// ==================================================

// 消しゴムの基準サイズとスマホの縮小倍率
const BRUSH_RADIUS = 160;
const MOBILE_ERASE_SCALE = 0.35;

// 自動消去の往復幅・往復速度・消去の強さ
const BRUSH_SWAY = 40;
const AUTO_ERASE_SWAY_STEP = 0.6;
const AUTO_ERASE_ALPHA = 0.3;

export function useEraser({
  canvasRef,
  ctx,
  width,
  height,
  isMobile,
  onFinish,
}: UseEraserOptions) {
  const isUserErasing = ref<boolean>(false);

  let brush: Brush = {
    radius: BRUSH_RADIUS,
    swayAngle: 0,
    sway: BRUSH_SWAY,
    x: 0,
    y: 0,
  };

  // ==================================================
  // イベント・アニメーション管理
  // ==================================================

  // マウス・タッチ操作で共通の消去処理を使用する
  let handleMouseMove: ((e: ErasePosition) => void) | null = null;

  // 自動消去のアニメーションID
  let eraseAnimId: number | null = null;

  // ==================================================
  // 消去率の計算間隔
  // ==================================================

  // WHY:
  // Canvas全体のピクセルデータを毎フレーム取得すると、
  // 特に画面サイズの大きいPCでは処理負荷が高くなる。
  // 消去率の計算頻度を抑えることで描画処理の負荷を軽減する。
  const ERASE_CHECK_INTERVAL = 100;

  // 前回、消去率を計算した時刻
  let lastEraseCheckTime = -Infinity;

  // ==================================================
  // PCの手動消去判定
  // ==================================================

  // WHY:
  // PCではクリックせずにマウスを動かして消去するため、
  // 最後の操作から一定時間が経過したかどうかで
  // 手動消去の終了を判断する。
  const MOUSE_ERASE_IDLE_MS = 300;

  // 最後にマウスを動かした時刻
  let lastMouseMoveTime = -Infinity;

  // ==================================================
  // 自動消去の対象位置管理
  // ==================================================

  // 現在、自動消去の対象となっている位置
  let autoEraseTarget: AutoEraseTarget | null = null;

  // 左上 → 右上 → 下中央の順で処理する（3で完了）
  let autoErasePhase = 0;
  let autoEraseCellIndex = 0;
  let autoEraseGrid: AutoEraseGrid | null = null;
  let autoEraseCenter: AutoEraseTarget | null = null;
  let wasManualErasing = false;

  // WHY:
  // 手動操作中の完了条件は維持しつつ、自動消去では
  // 薄く残ったピクセルを完全に透明にしてから次の範囲に進む。
  const AUTO_ERASE_CLEANUP_ALPHA = 24;

  // WHY:
  // イベントを登録したCanvasを保持することで、
  // コンポーネント破棄時に同じCanvasからイベントを解除できる。
  let eraseCanvas: HTMLCanvasElement | null = null;

  // ==================================================
  // 消しゴム関連処理
  // ==================================================

  function initEraseSettings(): void {
    if (!canvasRef.value || !ctx.value) return;

    const eraseScale = isMobile.value ? MOBILE_ERASE_SCALE : 1;

    brush.radius = BRUSH_RADIUS * eraseScale;
    brush.sway = BRUSH_SWAY * eraseScale;

    canvasRef.value.style.cursor = `url(${eraserCursor}) 16 16, auto`;
    ctx.value.globalCompositeOperation = 'destination-out';
  }
  // ==================================================
  // 自動消去の対象位置を更新する
  // ==================================================

  // 消去開始時やリサイズ時に自動消去の探索状態を初期化する
  function resetAutoErase(): void {
    autoEraseTarget = null;
    autoEraseCenter = null;
    autoErasePhase = 0;
    autoEraseCellIndex = 0;
    autoEraseGrid = null;
    brush.swayAngle = 0;
  }

  /**
   * 画面内の行ごとに、左上・右上・下中央の目安となる境界を求める。
   * WHY:
   * 上側の2エリアを斜め下に向けて狭め、残りを下中央にする。
   * 境界は対象探索にだけ使用し、ブラシの描画範囲は制限しない。
   * 隣のエリアにはみ出して消える自然な消し跡を維持する。
   */
  function getAutoEraseBounds(
    y: number,
    w: number,
    h: number,
    phase: number
  ): [number, number] {
    const ny = (y + 0.5) / h;

    const leftRatio =
      ny <= 0.52
        ? 0.535 + ((0.46 - 0.535) * ny) / 0.52
        : 0.46 * Math.max(0, (0.75 - ny) / 0.23);

    const rightRatio =
      ny <= 0.62
        ? 0.45 + ((0.46 - 0.45) * ny) / 0.62
        : 0.46 + 0.54 * Math.min(1, (ny - 0.62) / 0.26);

    const leftEnd = Math.round(w * leftRatio);
    const rightStart = Math.max(leftEnd, Math.round(w * rightRatio));

    if (phase === 0) return [0, leftEnd];
    if (phase === 1) return [rightStart, w];
    return [leftEnd, rightStart];
  }

  /**
   * 指定された区画の消し残しを調べ、次にこする位置を返す。
   * 薄いピクセルはImageData内で透明化し、変更範囲を記録する。
   */
  function inspectAutoEraseCell(
    image: ImageData,
    grid: AutoEraseGrid,
    cellIndex: number,
    phase: number,
    dirty: DirtyBounds
  ): AutoEraseTarget | null {
    const { data, width: w, height: h } = image;
    const { size, columns } = grid;

    const row = Math.floor(cellIndex / columns);
    const offset = cellIndex % columns;
    const col = row % 2 === 0 ? offset : columns - 1 - offset;
    const left = col * size;
    const top = row * size;
    const right = Math.min(w, left + size);
    const bottom = Math.min(h, top + size);

    let remainingLeft = w;
    let remainingTop = h;
    let remainingRight = -1;
    let remainingBottom = -1;

    for (let y = top; y < bottom; y++) {
      const [zoneLeft, zoneRight] = getAutoEraseBounds(y, w, h, phase);
      const startX = Math.max(left, zoneLeft);
      const endX = Math.min(right, zoneRight);

      for (let x = startX; x < endX; x++) {
        const index = (y * w + x) * 4;
        const alpha = data[index + 3];
        if (alpha === 0) continue;

        // WHY:
        // 中心1ピクセルだけで完了判定をすると周囲に薄い色が残る。
        // ごく薄いピクセルだけを完全に透明にし、濃い部分は
        // 共通ブラシで消す。手動操作中はこの処理を実行しない。
        if (alpha <= AUTO_ERASE_CLEANUP_ALPHA) {
          data[index] = 0;
          data[index + 1] = 0;
          data[index + 2] = 0;
          data[index + 3] = 0;
          dirty.left = Math.min(dirty.left, x);
          dirty.top = Math.min(dirty.top, y);
          dirty.right = Math.max(dirty.right, x + 1);
          dirty.bottom = Math.max(dirty.bottom, y + 1);
          continue;
        }

        remainingLeft = Math.min(remainingLeft, x);
        remainingTop = Math.min(remainingTop, y);
        remainingRight = Math.max(remainingRight, x);
        remainingBottom = Math.max(remainingBottom, y);
      }
    }

    if (remainingRight >= 0) {
      // 残っている部分を中心にこすり、完全に消えたら次へ進む。
      return {
        x: (remainingLeft + remainingRight) / 2,
        y: (remainingTop + remainingBottom) / 2,
      };
    }

    return null;
  }

  // 透明化した範囲だけCanvasに反映する。
  function applyAutoEraseCleanup(
    context: CanvasRenderingContext2D,
    image: ImageData,
    dirty: DirtyBounds
  ): void {
    if (dirty.right > dirty.left && dirty.bottom > dirty.top) {
      // NOTE:
      // putImageDataはglobalAlphaやdestination-outの影響を受けない。
      // 変更されたピクセルを含む範囲だけCanvasに反映する。
      context.putImageData(
        image,
        0,
        0,
        dirty.left,
        dirty.top,
        dirty.right - dirty.left,
        dirty.bottom - dirty.top
      );
    }
  }

  function updateAutoEraseTarget(image: ImageData): void {
    const context = ctx.value;
    if (!context) return;

    const { width: w, height: h } = image;
    if (!autoEraseGrid || autoEraseGrid.w !== w || autoEraseGrid.h !== h) {
      resetAutoErase();

      // ブラシより小さい区画を使い、近くの消し残しを順に探す。
      const size = Math.max(1, Math.floor(brush.radius * 0.8));
      autoEraseGrid = {
        w,
        h,
        size,
        columns: Math.ceil(w / size),
        rows: Math.ceil(h / size),
      };
    }

    const { columns, rows } = autoEraseGrid;
    const cellCount = columns * rows;

    // 薄い消し残しを修正した範囲（追加のgetImageDataは行わない）
    const dirty: DirtyBounds = {
      left: w,
      top: h,
      right: 0,
      bottom: 0,
    };

    // WHY:
    // 左右交互の順で、上から下に消去対象を探す。
    // 手動・自動ですでに透明になった区画は再度こすらない。
    while (autoErasePhase < 3) {
      if (autoEraseCellIndex >= cellCount) {
        // エリア全体の消去を確認してから次のエリアに移動する。
        autoErasePhase++;
        autoEraseCellIndex = 0;
        autoEraseTarget = null;
        autoEraseCenter = null;
        brush.swayAngle = 0;
        continue;
      }

      const target = inspectAutoEraseCell(
        image,
        autoEraseGrid,
        autoEraseCellIndex,
        autoErasePhase,
        dirty
      );

      if (target) {
        autoEraseTarget = target;
        break;
      }

      autoEraseTarget = null;
      autoEraseCellIndex++;
    }

    applyAutoEraseCleanup(context, image, dirty);
  }

  // ==================================================
  // 消去率の計算
  // ==================================================

  function getEraseProgress(isManualErasing: boolean): number {
    if (!ctx.value) return 0;

    const w = Math.floor(width.value);
    const h = Math.floor(height.value);

    if (w <= 0 || h <= 0) return 0;

    const image = ctx.value.getImageData(0, 0, w, h);
    const imgData = image.data;

    const total = imgData.length / 4 / 16;
    let count = 0;

    for (let i = 0; i < imgData.length; i += 4 * 16) {
      if (imgData[i + 3] < 50) count++;
    }

    // WHY:
    // 消去率の計算で取得したピクセルデータを再利用し、
    // 消去対象の判定による追加のgetImageDataを防ぐ。
    if (!isManualErasing) {
      updateAutoEraseTarget(image);
    }

    return count / total;
  }

  // ==================================================
  // 消去ブラシの共通描画処理
  // ==================================================

  /**
   * 指定された座標を中心に消去ブラシを描画する
   *
   * @param x 消去位置のX座標
   * @param y 消去位置のY座標
   * @param baseRadius 消去ブラシの基準半径
   *
   * WHY:
   * 手動消去と自動消去で同じ描画処理を使用するため、
   * 消去ブラシの表現を共通化して管理する。
   */
  function drawEraseBrush(x: number, y: number, baseRadius: number): void {
    const context = ctx.value;
    if (!context) return;

    // WHY:
    // 単純な円ではなく、形状や位置が異なる楕円を重ねることで、
    // 手でこすって消しているような自然な表現にする。
    for (let i = 0; i < 3; i++) {
      // 描画位置にランダムなずれを加える
      const offsetX = (Math.random() - 0.5) * 20;
      const offsetY = (Math.random() - 0.5) * 20;

      // 半径と縦横比をランダムに変化させる
      const radius = baseRadius * (0.7 + Math.random() * 0.6);
      const rx = radius * (0.8 + Math.random() * 0.4);
      const ry = radius * (0.6 + Math.random() * 0.5);

      const centerX = x + offsetX;
      const centerY = y + offsetY;

      // 中心から外側に向かって透明になるグラデーションを生成
      const grad = context.createRadialGradient(
        centerX,
        centerY,
        0,
        centerX,
        centerY,
        radius
      );

      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      // NOTE:
      // globalCompositeOperationにはdestination-outが
      // 設定されているため、描画した範囲が消去される。
      context.fillStyle = grad;
      context.beginPath();

      context.ellipse(centerX, centerY, rx, ry, 0, 0, Math.PI * 2);

      context.fill();
    }
  }

  // ==================================================
  // 手動消去処理
  // ==================================================

  function eraseDrawing(e: ErasePosition, lastMouse: Point): Point {
    if (!ctx.value) return lastMouse;

    // 前回の操作からの経過時間と移動距離を取得する
    const now = Date.now();
    const dt = now - lastMouse.t || 16;
    const dx = e.clientX - lastMouse.x;
    const dy = e.clientY - lastMouse.y;

    // 1ミリ秒あたりの移動距離を計算する
    const speed = Math.sqrt(dx * dx + dy * dy) / dt;

    // WHY:
    // ゆっくりこすると消去範囲が広がり、
    // 素早くこすると消去範囲が小さくなるようにする。
    const baseRadius = brush.radius + 30 * (1 - Math.min(speed * 10, 1));

    // 共通の消去ブラシを描画する
    drawEraseBrush(e.clientX, e.clientY, baseRadius);

    // 次回の移動速度の計算に使用する座標と時刻を返す
    return {
      x: e.clientX,
      y: e.clientY,
      t: now,
    };
  }

  // ==================================================
  // タッチイベント処理
  // ==================================================

  function handleTouchStart(e: TouchEvent): void {
    // スマホでは手動消去中に自動消去を停止する
    isUserErasing.value = true;
    e.preventDefault();
  }

  function handleTouchEnd(e: TouchEvent): void {
    // 指が離れたら自動消去を再開する
    isUserErasing.value = false;
    e.preventDefault();
  }

  function handleTouchEvent(e: TouchEvent): void {
    if (!handleMouseMove || e.touches.length === 0) return;

    // WHY:
    // マウス操作とタッチ操作で共通の消去処理を使用する。
    // 必要なのは座標情報のみのため、MouseEventへの型変換は不要。
    handleMouseMove({
      clientX: e.touches[0].clientX,
      clientY: e.touches[0].clientY,
    });

    // 消去操作中のブラウザ標準動作を防止する
    e.preventDefault();
  }

  // ==================================================
  // 自動消去処理
  // ==================================================

  function autoErase(): void {
    const context = ctx.value;
    if (!context || !autoEraseTarget) return;

    const { x, y } = autoEraseTarget;

    // WHY:
    // 近い消去対象へは連続的に移動し、ポンポンと消える見た目を防ぐ。
    // 大きく離れている場合は、消去済みの範囲を飛ばして再開する。
    if (!autoEraseCenter) {
      autoEraseCenter = { x, y };
    } else {
      const dx = x - autoEraseCenter.x;
      const dy = y - autoEraseCenter.y;
      const distance = Math.hypot(dx, dy);
      const step = brush.radius * 0.14;

      if (distance <= step || distance > brush.radius * 1.5) {
        autoEraseCenter = { x, y };
      } else {
        autoEraseCenter.x += (dx / distance) * step;
        autoEraseCenter.y += (dy / distance) * step;
      }
    }

    // ゴシゴシと往復する動きの進行
    brush.swayAngle += AUTO_ERASE_SWAY_STEP;

    // 消去対象の中心からの移動距離
    const sway = Math.sin(brush.swayAngle) * brush.sway;

    // WHY:
    // 左右の往復運動に小さな上下の揺れを加えることで、
    // 小さな子どもが自由にこすって消すような動きを表現する。
    const eraseX = autoEraseCenter.x + sway;
    const eraseY =
      autoEraseCenter.y + Math.sin(brush.swayAngle * 0.5) * brush.sway * 0.12;

    // 消去位置がCanvasの範囲外へ出ないように制限する
    brush.x = Math.max(0, Math.min(width.value, eraseX));
    brush.y = Math.max(0, Math.min(height.value, eraseY));

    // WHY:
    // 一度に消去する強さを抑え、何度もこすることで
    // 実際の消しゴムのように徐々に消える演出にする。
    context.save();

    context.globalAlpha = AUTO_ERASE_ALPHA;

    // 共通の消去ブラシを描画する
    drawEraseBrush(brush.x, brush.y, brush.radius);

    // NOTE:
    // 手動消去に透明度の設定が影響しないように
    // 描画前のCanvasの状態に戻す。
    context.restore();
  }

  // ==================================================
  // 消去アニメーションループ
  // ==================================================

  function eraseLoop(timestamp: number): void {
    // 予約されたフレームは実行済みのためIDをリセットする
    eraseAnimId = null;

    if (!canvasRef.value) {
      stopErase();
      return;
    }

    // PC：最後のマウス操作から一定時間以内かを判定する
    const isMouseErasing =
      !isMobile.value && timestamp - lastMouseMoveTime < MOUSE_ERASE_IDLE_MS;

    // スマホ：指が画面に触れているかを判定する
    const isTouchErasing = isMobile.value && isUserErasing.value;

    const isManualErasing = isMouseErasing || isTouchErasing;
    const isResumingAuto = wasManualErasing && !isManualErasing;

    // WHY:
    // リサイズ直後は古い座標で自動消去せず、
    // 現在のCanvasから消去対象を選び直す。
    const hasResized =
      !isManualErasing &&
      autoEraseGrid !== null &&
      (autoEraseGrid.w !== Math.floor(width.value) ||
        autoEraseGrid.h !== Math.floor(height.value));

    // WHY:
    // 消去率の計算はCanvas全体のピクセルデータを取得するため、
    // 毎フレームではなく一定間隔で実行して処理負荷を抑える。
    // 手動消去が終わった直後は、最新の状態で対象を選び直す。
    if (
      isResumingAuto ||
      hasResized ||
      timestamp - lastEraseCheckTime >= ERASE_CHECK_INTERVAL
    ) {
      lastEraseCheckTime = timestamp;

      if (isResumingAuto) {
        autoEraseCenter = null;
      }

      const progress = getEraseProgress(isManualErasing);

      // NOTE:
      // 手動消去中または操作終了直後は、消去率が90%以上で終了する。
      // それ以外の自動消去では、3エリアの消し残しがなくなってから終了する。
      if (
        ((isManualErasing || isResumingAuto) && progress >= 0.9) ||
        autoErasePhase >= 3
      ) {
        stopErase();
        onFinish?.();
        return;
      }
    }

    // WHY:
    // PC・スマホともにユーザーの操作を優先する。
    // 手動消去中は自動消去を停止し、操作終了後に再開する。
    if (!isManualErasing) {
      autoErase();
    }

    wasManualErasing = isManualErasing;

    // 次のフレームで消去処理を継続する
    eraseAnimId = requestAnimationFrame(eraseLoop);
  }

  // ==================================================
  // 消去開始処理
  // ==================================================

  function startErase(): void {
    const canvas = canvasRef.value;

    if (!canvas || !ctx.value) return;

    // WHY:
    // 消去処理が重複して開始されることを防ぎ、
    // イベントやアニメーションの二重登録を防止する。
    if (eraseCanvas !== null) return;

    eraseCanvas = canvas;

    initEraseSettings();
    resetAutoErase();
    wasManualErasing = false;

    // 手動消去時の移動速度を計算するための初期値
    let lastMouse: Point = {
      x: 0,
      y: 0,
      t: Date.now(),
    };

    handleMouseMove = (e: ErasePosition): void => {
      // PCでは最後にマウスを動かした時刻を記録する
      if (!isMobile.value) {
        lastMouseMoveTime = performance.now();
      }

      lastMouse = eraseDrawing(e, lastMouse);
    };

    // マウスによる消去イベントを登録する
    canvas.addEventListener('mousemove', handleMouseMove);

    if (isMobile.value) {
      // スマホ用のタッチイベントを登録する
      canvas.addEventListener('touchstart', handleTouchStart);
      canvas.addEventListener('touchend', handleTouchEnd);

      // NOTE:
      // preventDefault()でブラウザ標準動作を防ぐため、
      // passive: falseを指定する。
      canvas.addEventListener('touchmove', handleTouchEvent, {
        passive: false,
      });
    }

    // 消去開始時に計算時刻をリセットする
    // 初回フレームでは待機せずに消去率を計算する
    lastEraseCheckTime = -Infinity;

    // 自動消去アニメーションを開始する
    eraseAnimId = requestAnimationFrame(eraseLoop);
  }

  // ==================================================
  // 消去停止処理
  // ==================================================

  function stopErase(): void {
    // 予約されているアニメーション処理を停止する
    if (eraseAnimId !== null) {
      cancelAnimationFrame(eraseAnimId);
      eraseAnimId = null;
    }

    // WHY:
    // 開始時に登録したすべてのイベントを解除することで、
    // 不要なイベント処理や重複登録を防止する。
    if (eraseCanvas) {
      if (handleMouseMove) {
        eraseCanvas.removeEventListener('mousemove', handleMouseMove);
      }

      eraseCanvas.removeEventListener('touchstart', handleTouchStart);

      eraseCanvas.removeEventListener('touchend', handleTouchEnd);

      eraseCanvas.removeEventListener('touchmove', handleTouchEvent);
    }

    // 消去処理に使用した状態をリセットする
    handleMouseMove = null;
    eraseCanvas = null;
    isUserErasing.value = false;
    lastMouseMoveTime = -Infinity;
  }

  // ==================================================
  // ライフサイクル処理
  // ==================================================

  onBeforeUnmount(() => {
    // WHY:
    // 演出の途中でコンポーネントが破棄された場合でも、
    // イベントやアニメーションが残らないようにする。
    stopErase();
  });

  // ==================================================
  // 戻り値
  // ==================================================

  return {
    startErase,
    isUserErasing,
  };
}
