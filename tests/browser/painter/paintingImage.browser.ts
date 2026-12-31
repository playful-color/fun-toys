import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { usePainter } from '@/composables/painter/usePainter';
import { usePainterStore } from '@/stores/usePainterStore';
import { useSparkEffect } from '@/effects/useSparkEffect';
import { queuePainterSave } from '@/utils/painterPersistence';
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
});
