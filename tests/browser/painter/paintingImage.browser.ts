import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { usePainter } from '@/composables/painter/usePainter';
import { usePainterStore } from '@/stores/usePainterStore';
import { useSparkEffect } from '@/effects/useSparkEffect';
import { loadPainter, queuePainterSave } from '@/utils/painterPersistence';
import type { BrushAction, BrushType, Color } from '@/types/painter';
import { useColorStore } from '@/stores/useColorStore';

// 描画と履歴圧縮は実処理を使い、IndexedDBへの保存だけを分離する。
vi.mock('@/utils/painterPersistence', () => ({
  loadPainter: vi.fn(async () => null),
  queuePainterSave: vi.fn(),
}));

const WIDTH = 640;
const HEIGHT = 320;
const RED: Color = { r: 255, g: 0, b: 0, a: 1 };
const BLUE: Color = { r: 0, g: 0, b: 255, a: 1 };
const WHITE = [255, 255, 255, 255];

function createCanvas(width = WIDTH, height = HEIGHT) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvasの生成に失敗しました');
  return { canvas, ctx };
}

async function loadImage(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

async function decodePainting(src: string | null) {
  if (!src || src === 'data:,') throw new Error('画像生成に失敗しました');
  const img = await loadImage(src);
  const { canvas, ctx } = createCanvas(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, 0, 0);
  return { canvas, ctx };
}

function getPixel(ctx: CanvasRenderingContext2D, x: number, y: number) {
  return Array.from(ctx.getImageData(x, y, 1, 1).data);
}

function brush(x: number, overrides: Partial<BrushAction> = {}): BrushAction {
  return {
    type: 'brush',
    points: [
      { x: x - 10, y: 80 },
      { x, y: 80 },
      { x: x + 10, y: 80 },
    ],
    color: RED,
    size: 20,
    isEraser: false,
    brushType: 'normal',
    ...overrides,
  };
}

describe('サムネイル・保存画像の生成', () => {
  let cleanup: (() => void) | undefined;

  // 左右の領域を分ける固定の線画で検証する。毎月のイラスト差し替えに依存しない。
  async function mountPainter(withClosedLine = false) {
    const { canvas, ctx } = createCanvas();
    const line = createCanvas();
    line.ctx.fillStyle = '#000';
    line.ctx.fillRect(316, 0, 8, HEIGHT);
    // 線画の内側に対するバケツ操作の検証用。
    if (withClosedLine) {
      line.ctx.fillRect(400, 100, 80, 80);
      line.ctx.clearRect(404, 104, 72, 72);
    }
    const img = await loadImage(line.canvas.toDataURL('image/png'));
    const paintCanvas = ref<HTMLCanvasElement | null>(canvas);
    const scale = ref(1);
    const panX = ref(0);
    const panY = ref(0);
    const pinia = createPinia();
    setActivePinia(pinia);
    const host = document.createElement('div');
    document.body.appendChild(host);
    let painter!: ReturnType<typeof usePainter>;

    const app = createApp({
      setup() {
        setActivePinia(pinia);
        painter = usePainter({
          paintCanvas,
          characters: [{ img, x: 0, y: 0, width: WIDTH, height: HEIGHT }],
          isEraser: ref(false),
          brushType: ref<BrushType>('normal'),
          brushSize: ref(20),
          eraserSize: ref(30),
          selectedColor: ref<Color>(RED),
          scale,
          panX,
          panY,
          cursorPos: ref({ x: 0, y: 0 }),
          isMobile: ref(false),
        });
        return () => h('div');
      },
    });
    app.use(pinia);
    app.mount(host);
    cleanup = () => {
      app.unmount();
      host.remove();
    };
    await painter.ready;
    painter.prepareDocument('pc:test', WIDTH, HEIGHT);
    painter.refreshScene();
    return {
      painter,
      store: usePainterStore(pinia),
      canvas,
      ctx,
      scale,
      panX,
      panY,
    };
  }

  // バケツ操作用のテスト環境を生成する。
  async function mountBucketPainter(withClosedLine = false) {
    const mounted = await mountPainter(withClosedLine);

    const { painter, canvas } = mounted;
    const colorStore = useColorStore();

    // CanvasのCSS表示サイズと基準サイズを一致させる。
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, WIDTH, HEIGHT)
    );

    function fillAt(x: number, y: number, color: Color = BLUE) {
      colorStore.setSelectedColor(color);

      painter.fillBucketAt({
        clientX: x,
        clientY: y,
      });
    }

    return { ...mounted, fillAt };
  }

  // 線画の外側に閉じた四角形を描く。
  function closedBrush(overrides: Partial<BrushAction> = {}): BrushAction {
    return brush(60, {
      points: [
        { x: 60, y: 100 },
        { x: 120, y: 100 },
        { x: 120, y: 160 },
        { x: 60, y: 160 },
        { x: 60, y: 100 },
      ],
      renderVersion: 2,
      ...overrides,
    });
  }

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    vi.clearAllMocks();
  });

  it('ズーム・パンに関係なく同じ全体画像を生成し画面と履歴を変更しない', async () => {
    const { painter, store, canvas, scale, panX, panY } = await mountPainter();
    store.addAction(brush(60));
    painter.refreshScene();
    const original = painter.createSaveImage();
    const thumbnail = painter.createThumbnail();
    const full = await decodePainting(original);
    const small = await decodePainting(thumbnail);

    expect([full.canvas.width, full.canvas.height]).toEqual([640, 320]);
    expect([small.canvas.width, small.canvas.height]).toEqual([480, 240]);
    expect(getPixel(full.ctx, 60, 80)).toEqual([255, 0, 0, 255]);
    expect(getPixel(full.ctx, 320, 80)).toEqual([0, 0, 0, 255]);
    expect(getPixel(full.ctx, 600, 200)).toEqual(WHITE);
    expect(getPixel(small.ctx, 45, 60)).toEqual([255, 0, 0, 255]);

    scale.value = 2;
    panX.value = -100;
    panY.value = -60;
    await nextTick();
    const displayed = canvas.toDataURL();
    const actions = store.actions;
    const index = store.actionIndex;
    const base = store.getBaseSnapshot();
    vi.mocked(queuePainterSave).mockClear();

    expect(painter.createSaveImage()).toBe(original);
    expect(painter.createThumbnail()).toBe(thumbnail);
    expect(canvas.toDataURL()).toBe(displayed);
    expect([scale.value, panX.value, panY.value]).toEqual([2, -100, -60]);
    expect(store.actions).toBe(actions);
    expect(store.actionIndex).toBe(index);
    expect(store.getBaseSnapshot()).toBe(base);
    expect(queuePainterSave).not.toHaveBeenCalled();
  });

  it('ブラシ・バケツ・消しゴムを反映しUndo・Redo後も正しい画像を生成する', async () => {
    const { painter, store } = await mountPainter();
    store.addAction(brush(60));
    store.addAction(brush(150, { brushType: 'marker' }));
    store.addAction({
      type: 'bucket',
      startPoint: { x: 500, y: 80 },
      fillColor: BLUE,
    });
    store.addAction(brush(60, { isEraser: true }));

    let result = await decodePainting(painter.createSaveImage());
    expect(getPixel(result.ctx, 60, 80)).toEqual(WHITE);
    expect(getPixel(result.ctx, 500, 80)).toEqual([0, 0, 255, 255]);
    const marker = getPixel(result.ctx, 150, 80);
    expect(marker[0]).toBe(255);
    expect(marker[1]).toBeGreaterThan(0);
    expect(marker[1]).toBeLessThan(255);
    expect(marker[2]).toBe(marker[1]);
    expect(marker[3]).toBe(255);

    painter.undo();
    result = await decodePainting(painter.createSaveImage());
    expect(getPixel(result.ctx, 60, 80)).toEqual([255, 0, 0, 255]);
    painter.undo();
    result = await decodePainting(painter.createSaveImage());
    expect(getPixel(result.ctx, 500, 80)).toEqual(WHITE);
    painter.redo();
    result = await decodePainting(painter.createSaveImage());
    expect(getPixel(result.ctx, 500, 80)).toEqual([0, 0, 255, 255]);
    painter.redo();
    result = await decodePainting(painter.createSaveImage());
    expect(getPixel(result.ctx, 60, 80)).toEqual(WHITE);
  });

  it('一時的なキラキラ演出を保存画像・サムネイルに含めない', async () => {
    const { painter, store, canvas, ctx } = await mountPainter();
    store.addAction(brush(60, { brushType: 'marker' }));
    painter.refreshScene();
    const full = painter.createSaveImage();
    const small = painter.createThumbnail();
    const before = canvas.toDataURL();
    const spark = useSparkEffect();
    spark.addSpark({
      x: 250,
      y: 180,
      vx: 0,
      vy: 0,
      life: 1,
      size: 20,
      color: BLUE,
      type: 'star',
      rot: 0,
    });
    spark.updateAndRender(ctx);

    // 実際の表示Canvasに演出が描かれていても履歴から生成する画像には含めない。
    expect(canvas.toDataURL()).not.toBe(before);
    expect(painter.createSaveImage()).toBe(full);
    expect(painter.createThumbnail()).toBe(small);
    spark.reset();
  });

  it('101件以上の描画を圧縮しても確定画像と現在の履歴を出力できる', async () => {
    const { painter, store } = await mountPainter();
    store.addAction(brush(60));
    for (let i = 0; i < 100; i++) store.addAction(brush(150, { color: BLUE }));

    expect(store.actions).toHaveLength(100);
    expect(store.getBaseSnapshot()).not.toBeNull();
    let result = await decodePainting(painter.createSaveImage());
    expect(getPixel(result.ctx, 60, 80)).toEqual([255, 0, 0, 255]);
    expect(getPixel(result.ctx, 150, 80)).toEqual([0, 0, 255, 255]);

    for (let i = 0; i < 100; i++) store.undo();
    expect(store.actionIndex).toBe(-1);
    result = await decodePainting(painter.createSaveImage());
    const small = await decodePainting(painter.createThumbnail());
    expect(getPixel(result.ctx, 60, 80)).toEqual([255, 0, 0, 255]);
    expect(getPixel(result.ctx, 150, 80)).toEqual(WHITE);
    expect(getPixel(small.ctx, 45, 60)).toEqual([255, 0, 0, 255]);
    expect(getPixel(small.ctx, 112, 60)).toEqual(WHITE);

    store.redo();
    result = await decodePainting(painter.createSaveImage());
    expect(getPixel(result.ctx, 150, 80)).toEqual([0, 0, 255, 255]);
  });

  it('未初期化・描画中には画像を生成しない', async () => {
    const { painter } = await mountPainter();
    painter.isPainting.value = true;
    expect(painter.createSaveImage()).toBeNull();
    expect(painter.createThumbnail()).toBeNull();
    painter.isPainting.value = false;
    painter.resetPaint();
    expect(painter.createSaveImage()).toBeNull();
    expect(painter.createThumbnail()).toBeNull();
  });

  it('自由描画の内側と背景を別々に塗りつぶせる', async () => {
    const { store, ctx, fillAt } = await mountBucketPainter();

    store.addAction(closedBrush());

    // 自由描画の内側
    fillAt(90, 130);

    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 0, 0]);
    expect(getPixel(ctx, 60, 130)).toEqual([255, 0, 0, 255]);

    const action = store.actions[store.actionIndex];

    expect(action.type).toBe('bucket');

    if (action.type === 'bucket') {
      expect(action.fillArea).toBeDefined();
    }

    // 背景を別の色で塗る
    fillAt(200, 200, { r: 0, g: 255, b: 0, a: 1 });

    expect(getPixel(ctx, 200, 200)).toEqual([0, 255, 0, 255]);

    // 自由描画の内側と境界は維持する
    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 60, 130)).toEqual([255, 0, 0, 255]);
  });

  it('同じ色でも異なる領域には履歴を登録する', async () => {
    const { store, ctx, fillAt } = await mountBucketPainter();

    store.addAction(closedBrush());

    fillAt(90, 130);

    expect(store.actions).toHaveLength(2);

    // 同一領域・同一色は重複登録しない
    fillAt(95, 135);

    expect(store.actions).toHaveLength(2);

    // 同じ色でも背景は別の領域として扱う
    fillAt(200, 200);

    expect(store.actions).toHaveLength(3);
    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 255, 255]);

    // 背景内の別座標でも重複登録しない
    fillAt(210, 210);

    expect(store.actions).toHaveLength(3);
  });

  it('線画の内側では従来どおりブラシの境界を考慮しない', async () => {
    const { store, ctx, fillAt } = await mountBucketPainter(true);

    // 線画の内側をブラシで左右に分割する
    store.addAction(
      closedBrush({
        points: [
          { x: 440, y: 104 },
          { x: 440, y: 176 },
        ],
      })
    );

    fillAt(420, 140);

    // ブラシの線を含めて線画の領域全体を塗る
    expect(getPixel(ctx, 420, 140)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 440, 140)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 460, 140)).toEqual([0, 0, 255, 255]);

    // 線画の外側には影響しない
    expect(getPixel(ctx, 500, 140)).toEqual([0, 0, 0, 0]);

    const action = store.actions[store.actionIndex];

    expect(action.type).toBe('bucket');

    if (action.type === 'bucket') {
      expect(action.fillArea).toBeUndefined();
    }
  });

  it('ブラシの境界上ではバケツ操作を行わない', async () => {
    const { store, fillAt } = await mountBucketPainter();

    store.addAction(closedBrush());

    fillAt(60, 130);

    // バケツの履歴を追加しない
    expect(store.actions).toHaveLength(1);
    expect(store.actionIndex).toBe(0);
  });

  it('Undo後の履歴位置に応じて塗りつぶし範囲を判定する', async () => {
    const { painter, store, ctx, fillAt } = await mountBucketPainter();

    store.addAction(closedBrush());

    // 消しゴムで閉じた境界を開く
    store.addAction(
      closedBrush({
        isEraser: true,
        size: 50,
        points: [{ x: 60, y: 130 }],
      })
    );

    // 消しゴム操作を取り消して閉じた境界に戻す
    painter.undo();

    expect(store.actionIndex).toBe(0);

    fillAt(90, 130);

    // Undoで取り消された消しゴム操作を境界判定に含めない
    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 0, 0]);
    expect(getPixel(ctx, 60, 130)).toEqual([255, 0, 0, 255]);

    // 新しいバケツ操作によってRedo履歴が破棄される
    expect(store.actions).toHaveLength(2);
    expect(store.actions[1].type).toBe('bucket');

    // バケツ操作自体もUndo・Redoできる
    painter.undo();

    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 0, 0]);

    painter.redo();

    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 0, 0]);
  });

  it('履歴圧縮されたブラシも自由描画の境界として認識する', async () => {
    const { painter, store, ctx, fillAt } = await mountBucketPainter();

    const first = closedBrush();

    store.addAction(first);

    // 別の領域に100件の描画を追加し、閉じた図形を確定画像に移す。
    for (let i = 0; i < 100; i++) {
      store.addAction(brush(500));
    }

    expect(store.actions).toHaveLength(100);
    expect(store.actions).not.toContainEqual(first);

    expect(store.getBaseSnapshot()).not.toBeNull();
    expect(store.getBaseBoundarySnapshot()).not.toBeNull();
    expect(store.getBaseBrushColorSnapshot()).not.toBeNull();

    // 圧縮済みのブラシの境界上では操作しない。
    const actionsBefore = store.actions;

    fillAt(60, 130);

    expect(store.actions).toBe(actionsBefore);

    // 圧縮済みの図形の内側を塗りつぶす。
    fillAt(90, 130);

    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 60, 130)).toEqual([255, 0, 0, 255]);
    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 0, 0]);

    // バケツ操作のUndoでも圧縮済みのブラシは保持する。
    painter.undo();

    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 0, 0]);
    expect(getPixel(ctx, 60, 130)).toEqual([255, 0, 0, 255]);

    painter.redo();

    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 0, 0]);

    // 保存画像にも確定画像とバケツ操作を反映する。
    const result = await decodePainting(painter.createSaveImage());

    expect(getPixel(result.ctx, 90, 130)).toEqual([0, 0, 255, 255]);
    expect(getPixel(result.ctx, 60, 130)).toEqual([255, 0, 0, 255]);
    expect(getPixel(result.ctx, 200, 200)).toEqual(WHITE);
  });

  it('ブラシとバケツを履歴圧縮しても半透明の縁を正しく塗り直せる', async () => {
    const { store, ctx, fillAt } = await mountBucketPainter();

    const color: Color = {
      r: 255,
      g: 0,
      b: 0,
      a: 0.5,
    };

    // 小数座標を使用し、アンチエイリアスのある境界を生成する。
    const first = closedBrush({
      color,
      points: [
        { x: 60.25, y: 100.25 },
        { x: 120.25, y: 100.25 },
        { x: 120.25, y: 160.25 },
        { x: 60.25, y: 160.25 },
        { x: 60.25, y: 100.25 },
      ],
    });

    store.addAction(first);

    // 最初は異なる半透明色で塗りつぶす。
    fillAt(90, 130, {
      r: 0,
      g: 0,
      b: 255,
      a: 0.5,
    });

    const original = store.actions[store.actionIndex];

    if (original.type !== 'bucket' || !original.fillArea) {
      throw new Error('塗りつぶし範囲の取得に失敗しました');
    }

    expect(original.fillArea.fringeSpans?.length).toBeGreaterThan(0);

    // ブラシと最初のバケツ操作を両方とも確定画像へ移す。
    for (let i = 0; i < 100; i++) {
      store.addAction(brush(500));
    }

    expect(store.actions).toHaveLength(100);
    expect(store.actions.every((action) => action.type === 'brush')).toBe(true);
    expect(store.actions).not.toContainEqual(first);

    // 元のブラシと同じ半透明色で塗り直す。
    fillAt(90, 130, color);

    const current = store.actions[store.actionIndex];

    if (current.type !== 'bucket' || !current.fillArea) {
      throw new Error('塗りつぶし範囲の取得に失敗しました');
    }

    // 圧縮前と同じ境界・ブラシ色・被覆率を取得できる。
    expect(current.fillArea).toEqual(original.fillArea);

    const fillPixel = getPixel(ctx, 90, 130);

    expect(fillPixel).toEqual([255, 0, 0, 128]);

    // すべての縁補完ピクセルを確認する。
    for (const span of current.fillArea.fringeSpans ?? []) {
      for (let i = 0; i < span.width; i++) {
        const [r, g, b, a] = getPixel(ctx, span.x + i, span.y);

        // 以前の青色が残らないことを確認する。
        expect(r).toBe(255);
        expect(g).toBe(0);
        expect(b).toBe(0);

        // 半透明の境目が濃くならないことを確認する。
        expect(Math.abs(a - fillPixel[3])).toBeLessThanOrEqual(2);
      }
    }

    // 背景には色が漏れない。
    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 0, 0]);
  });

  it('圧縮済みのブラシの境界にも消しゴム操作を反映する', async () => {
    const { painter, store, ctx, fillAt } = await mountBucketPainter();

    store.addAction(closedBrush());

    // 閉じた図形を確定画像へ移す。
    for (let i = 0; i < 100; i++) {
      store.addAction(brush(500));
    }

    expect(store.actions).toHaveLength(100);
    expect(store.getBaseBoundarySnapshot()).not.toBeNull();

    // 圧縮済みの図形の左側を消して境界を開く。
    store.addAction(
      closedBrush({
        isEraser: true,
        size: 50,
        points: [{ x: 60, y: 130 }],
      })
    );

    painter.refreshScene();

    expect(getPixel(ctx, 60, 130)).toEqual([0, 0, 0, 0]);

    // Undoで圧縮済みの境界が復元される。
    painter.undo();

    expect(getPixel(ctx, 60, 130)).toEqual([255, 0, 0, 255]);

    // Redoで再び境界が開く。
    painter.redo();

    expect(getPixel(ctx, 60, 130)).toEqual([0, 0, 0, 0]);

    fillAt(90, 130);

    // 境界が開いているため背景にも塗りつぶしが広がる。
    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 60, 130)).toEqual([0, 0, 255, 255]);
    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 255, 255]);

    // 消していないブラシは維持する。
    expect(getPixel(ctx, 120, 130)).toEqual([255, 0, 0, 255]);

    // 線画で区切られた別の領域には影響しない。
    expect(getPixel(ctx, 600, 200)).toEqual([0, 0, 0, 0]);
  });

  it('圧縮済みの描画をIndexedDBから復元しても半透明の縁を正しく塗り直せる', async () => {
    // このテストだけ実際の永続化処理を利用する。
    const persistence = await vi.importActual<
      typeof import('@/utils/painterPersistence')
    >('@/utils/painterPersistence');

    // 他のテストと保存先が重ならないようにする。
    const open = indexedDB.open.bind(indexedDB);

    const openSpy = vi
      .spyOn(indexedDB, 'open')
      .mockImplementation((name, version) =>
        open(`${name}-restore-browser-test`, version)
      );

    try {
      const { painter, store, ctx, fillAt } = await mountBucketPainter();

      const color: Color = {
        r: 255,
        g: 0,
        b: 0,
        a: 0.5,
      };

      store.addAction(
        closedBrush({
          color,
          points: [
            { x: 60.25, y: 100.25 },
            { x: 120.25, y: 100.25 },
            { x: 120.25, y: 160.25 },
            { x: 60.25, y: 160.25 },
            { x: 60.25, y: 100.25 },
          ],
        })
      );

      // 異なる半透明色で塗りつぶす。
      fillAt(90, 130, {
        r: 0,
        g: 0,
        b: 255,
        a: 0.5,
      });

      const original = store.actions[store.actionIndex];

      if (original.type !== 'bucket' || !original.fillArea) {
        throw new Error('塗りつぶし範囲の取得に失敗しました');
      }

      expect(original.fillArea.fringeSpans?.length).toBeGreaterThan(0);

      // ブラシとバケツ操作を両方とも確定画像へ移す。
      for (let i = 0; i < 100; i++) {
        store.addAction(brush(500));
      }

      expect(store.actions).toHaveLength(100);
      expect(store.actions.every((action) => action.type === 'brush')).toBe(
        true
      );

      painter.refreshScene();

      const before = ctx.getImageData(0, 0, WIDTH, HEIGHT).data;

      // Storeが保存処理へ渡したデータを取得する。
      store.save();

      const state = vi.mocked(queuePainterSave).mock.lastCall?.[0];

      if (!state) {
        throw new Error('保存データの取得に失敗しました');
      }

      // 実際のIndexedDBへ保存する。
      persistence.queuePainterSave(state);

      const saved = await persistence.loadPainter();

      expect(saved).not.toBeNull();

      // 実際のImageDataとして復元されることを確認する。
      expect(saved?.base).toBeInstanceOf(ImageData);
      expect(saved?.baseBoundary).toBeInstanceOf(ImageData);
      expect(saved?.baseBrushColor).toBeInstanceOf(ImageData);

      expect(saved?.base?.data).toEqual(state.base?.data);
      expect(saved?.baseBoundary?.data).toEqual(state.baseBoundary?.data);
      expect(saved?.baseBrushColor?.data).toEqual(state.baseBrushColor?.data);

      // 現在のアプリを破棄する。
      cleanup?.();
      cleanup = undefined;

      // 新しいStoreの初期化時に実際の保存データを読み込む。
      vi.mocked(loadPainter).mockImplementationOnce(persistence.loadPainter);

      const restored = await mountBucketPainter();

      expect(restored.store).not.toBe(store);
      expect(restored.store.actions).toHaveLength(100);
      expect(restored.store.actionIndex).toBe(99);

      // 復元直後の描画内容が保存前と一致する。
      expect(restored.ctx.getImageData(0, 0, WIDTH, HEIGHT).data).toEqual(
        before
      );

      // 元のブラシと同じ半透明色で塗り直す。
      restored.fillAt(90, 130, color);

      const current = restored.store.actions[restored.store.actionIndex];

      if (current.type !== 'bucket' || !current.fillArea) {
        throw new Error('塗りつぶし範囲の取得に失敗しました');
      }

      // 復元後も元の境界・ブラシ色・被覆率を維持する。
      expect(current.fillArea).toEqual(original.fillArea);

      expect(getPixel(restored.ctx, 90, 130)).toEqual([255, 0, 0, 128]);

      // 半透明の縁が濃くならず、以前の青色も残らない。
      for (const span of current.fillArea.fringeSpans ?? []) {
        for (let i = 0; i < span.width; i++) {
          const [r, g, b, a] = getPixel(restored.ctx, span.x + i, span.y);

          expect(r).toBe(255);
          expect(g).toBe(0);
          expect(b).toBe(0);
          expect(Math.abs(a - 128)).toBeLessThanOrEqual(2);
        }
      }

      expect(getPixel(restored.ctx, 200, 200)).toEqual([0, 0, 0, 0]);

      // 塗り直しをUndoすると圧縮済みのバケツ色に戻る。
      restored.painter.undo();

      expect(getPixel(restored.ctx, 90, 130)).toEqual([0, 0, 255, 128]);

      restored.painter.redo();

      expect(getPixel(restored.ctx, 90, 130)).toEqual([255, 0, 0, 128]);
    } finally {
      // テスト用の保存データを初期化する。
      persistence.queuePainterSave({
        actions: [],
        actionIndex: -1,
        base: null,
        baseBoundary: null,
        baseBrushColor: null,
        scene: null,
      });

      await persistence.loadPainter();

      openSpy.mockRestore();
    }
  });

  it.each(['旧保存形式', '画像サイズ不一致'])(
    '%sでも既存の確定画像を維持して自由描画を利用できる',
    async (format) => {
      const { ctx: baseCtx } = createCanvas();

      baseCtx.fillStyle = '#ff0000';
      baseCtx.fillRect(240, 240, 20, 20);

      const base = baseCtx.getImageData(0, 0, WIDTH, HEIGHT);

      vi.mocked(loadPainter).mockResolvedValueOnce({
        actions: [],
        actionIndex: -1,
        base,
        scene: {
          key: 'pc:test',
          width: WIDTH,
          height: HEIGHT,
        },
        ...(format === '画像サイズ不一致'
          ? {
              baseBoundary: new ImageData(1, 1),
              baseBrushColor: new ImageData(WIDTH, HEIGHT),
            }
          : {}),
      });

      const { store, ctx, fillAt } = await mountBucketPainter();

      // 既存の確定画像は維持する。
      expect(store.getBaseSnapshot()).toBe(base);

      expect(getPixel(ctx, 250, 250)).toEqual([255, 0, 0, 255]);

      // 不足・不整合のあるブラシ関連データは使用しない。
      expect(store.getBaseBoundarySnapshot()).toBeNull();
      expect(store.getBaseBrushColorSnapshot()).toBeNull();

      // 復元後に描いたブラシは境界として利用できる。
      store.addAction(closedBrush());

      fillAt(90, 130);

      expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);

      expect(getPixel(ctx, 60, 130)).toEqual([255, 0, 0, 255]);

      expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 0, 0]);

      // 新しいバケツ操作で既存画像が失われない。
      expect(getPixel(ctx, 250, 250)).toEqual([255, 0, 0, 255]);
    }
  );

  it('ズーム・パン・CSS表示倍率が変わっても自由描画の同じ領域を塗れる', async () => {
    const { painter, store, canvas, ctx, scale, panX, panY, fillAt } =
      await mountBucketPainter();

    store.addAction(closedBrush());

    scale.value = 2;
    panX.value = -100;
    panY.value = -60;

    await nextTick();

    // CSS上では基準Canvasの半分のサイズで表示する。
    vi.mocked(canvas.getBoundingClientRect).mockReturnValue(
      new DOMRect(10, 20, WIDTH / 2, HEIGHT / 2)
    );

    // 基準座標 (90, 130)
    // → Canvas表示座標 (80, 200)
    // → イベント座標 (50, 120)
    fillAt(50, 120);

    const action = store.actions[store.actionIndex];

    if (action.type !== 'bucket' || !action.fillArea) {
      throw new Error('塗りつぶし範囲の取得に失敗しました');
    }

    expect(action.startPoint).toEqual({ x: 90, y: 130 });

    expect(getPixel(ctx, 80, 200)).toEqual([0, 0, 255, 255]);

    // 基準座標に戻しても正しい領域に描画される。
    scale.value = 1;
    panX.value = 0;
    panY.value = 0;

    vi.mocked(canvas.getBoundingClientRect).mockReturnValue(
      new DOMRect(0, 0, WIDTH, HEIGHT)
    );

    await nextTick();

    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);

    expect(getPixel(ctx, 60, 130)).toEqual([255, 0, 0, 255]);

    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 0, 0]);

    // 表示状態が変わっても同一領域・同一色は重複登録しない。
    fillAt(95, 135);

    expect(store.actions).toHaveLength(2);

    // 保存画像も基準座標で生成される。
    const result = await decodePainting(painter.createSaveImage());

    expect(getPixel(result.ctx, 90, 130)).toEqual([0, 0, 255, 255]);

    expect(getPixel(result.ctx, 200, 200)).toEqual(WHITE);
  });

  it('まほうブラシと完全透明なブラシで閉じた図形を描いても境界にはならない', async () => {
    const { store, ctx, fillAt } = await mountBucketPainter();

    // まほうブラシで閉じた図形を描く。
    store.addAction(
      closedBrush({
        brushType: 'marker',
      })
    );

    // 完全透明なブラシで別の閉じた図形を描く。
    const transparentBrush = closedBrush();

    store.addAction({
      ...transparentBrush,
      color: { r: 255, g: 0, b: 0, a: 0 },
      points: transparentBrush.points.map((point) => ({
        x: point.x + 130,
        y: point.y,
      })),
    });

    // まほうブラシで描いた図形の内側から塗る。
    fillAt(90, 130);

    // まほうブラシは境界にならない。
    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);

    expect(getPixel(ctx, 60, 130)).toEqual([0, 0, 255, 255]);

    // 完全透明なブラシも境界にならない。
    expect(getPixel(ctx, 220, 130)).toEqual([0, 0, 255, 255]);

    // 背景まで同じ領域として塗りつぶされる。
    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 255, 255]);

    // 線画で区切られた別の領域には影響しない。
    expect(getPixel(ctx, 600, 200)).toEqual([0, 0, 0, 0]);

    expect(store.actions).toHaveLength(3);
  });

  it('履歴圧縮後にリセットしても以前のブラシの境界が残らない', async () => {
    const { painter, store, ctx, fillAt } = await mountBucketPainter();

    store.addAction(closedBrush());

    // 閉じた図形を確定画像に移す。
    for (let i = 0; i < 100; i++) {
      store.addAction(brush(500));
    }

    expect(store.actions).toHaveLength(100);
    expect(store.getBaseSnapshot()).not.toBeNull();
    expect(store.getBaseBoundarySnapshot()).not.toBeNull();
    expect(store.getBaseBrushColorSnapshot()).not.toBeNull();

    painter.refreshScene();

    // リセット前には閉じたブラシの境界が存在する。
    expect(getPixel(ctx, 60, 130)).toEqual([255, 0, 0, 255]);

    painter.resetPaint();

    expect(store.actions).toEqual([]);
    expect(store.actionIndex).toBe(-1);

    expect(store.getBaseSnapshot()).toBeNull();
    expect(store.getBaseBoundarySnapshot()).toBeNull();
    expect(store.getBaseBrushColorSnapshot()).toBeNull();

    expect(getPixel(ctx, 60, 130)).toEqual([0, 0, 0, 0]);

    // リセット後に描画シーンを再初期化する。
    painter.prepareDocument('pc:test', WIDTH, HEIGHT);
    painter.refreshScene();

    // 以前の閉じた図形の内側だった位置から塗る。
    fillAt(90, 130);

    // 古い境界が残っていないため背景まで塗れる。
    expect(getPixel(ctx, 90, 130)).toEqual([0, 0, 255, 255]);

    expect(getPixel(ctx, 60, 130)).toEqual([0, 0, 255, 255]);

    expect(getPixel(ctx, 200, 200)).toEqual([0, 0, 255, 255]);

    expect(getPixel(ctx, 600, 200)).toEqual([0, 0, 0, 0]);

    expect(store.actions).toHaveLength(1);
  });
});
