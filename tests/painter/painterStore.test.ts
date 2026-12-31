import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { usePainterStore } from '@/stores/usePainterStore';
import type { BucketAction, BrushAction } from '@/types/painter';

// IndexedDBへの保存・復元処理をモック化する
vi.mock('@/utils/painterPersistence', () => ({
  loadPainter: vi.fn(async () => null),
  queuePainterSave: vi.fn(),
}));

describe('描画履歴の管理', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  // テスト用の描画アクションを生成する
  function createAction(x: number): BucketAction {
    return {
      type: 'bucket',
      startPoint: { x, y: 10 },
      fillColor: { r: 255, g: 0, b: 0, a: 1 },
    };
  }

  it('描画履歴を正しく追加できる', () => {
    const store = usePainterStore();
    const action = createAction(10);

    store.addAction(action);

    expect(store.actions).toEqual([action]);
    expect(store.actionIndex).toBe(0);
  });

  it('Undoで1つ前の操作に戻れる', () => {
    const store = usePainterStore();

    store.addAction(createAction(10));
    store.addAction(createAction(20));

    store.undo();

    expect(store.actionIndex).toBe(0);
    expect(store.actions).toHaveLength(2);
  });

  it('Redoで取り消した操作を復元できる', () => {
    const store = usePainterStore();

    store.addAction(createAction(10));
    store.addAction(createAction(20));

    store.undo();
    store.redo();

    expect(store.actionIndex).toBe(1);
  });

  it('Undo・Redoで履歴の範囲を超えない', () => {
    const store = usePainterStore();

    store.addAction(createAction(10));

    store.undo();
    store.undo();

    expect(store.actionIndex).toBe(-1);

    store.redo();
    store.redo();

    expect(store.actionIndex).toBe(0);
  });

  it('Undo後に描画すると古いRedo対象が削除される', () => {
    const store = usePainterStore();

    const first = createAction(10);
    const second = createAction(20);
    const third = createAction(30);

    store.addAction(first);
    store.addAction(second);

    store.undo();
    store.addAction(third);

    expect(store.actions).toEqual([first, third]);
    expect(store.actionIndex).toBe(1);

    store.redo();

    expect(store.actionIndex).toBe(1);
  });

  // テスト用の確定画像データを生成する
  function createSnapshot(): ImageData {
    return {
      width: 1,
      height: 1,
      data: new Uint8ClampedArray(4),
      colorSpace: 'srgb',
    } as ImageData;
  }

  // 3種類の確定画像データを生成する。
  function createSnapshots() {
    return {
      base: createSnapshot(),
      baseBoundary: createSnapshot(),
      baseBrushColor: createSnapshot(),
    };
  }

  it('100件までは確定画像への変換を行わない', () => {
    const store = usePainterStore();
    const compactor = vi.fn(() => createSnapshots());

    store.setCompactor(compactor);

    for (let i = 0; i < 100; i++) {
      store.addAction(createAction(i));
    }

    expect(store.actions).toHaveLength(100);
    expect(store.actionIndex).toBe(99);
    expect(compactor).not.toHaveBeenCalled();

    expect(store.getBaseSnapshot()).toBeNull();
    expect(store.getBaseBoundarySnapshot()).toBeNull();
    expect(store.getBaseBrushColorSnapshot()).toBeNull();
  });

  it('101件目の描画で最も古い操作を確定画像に移す', () => {
    const store = usePainterStore();
    const snapshots = createSnapshots();
    const compactor = vi.fn(() => snapshots);

    store.setCompactor(compactor);

    for (let i = 0; i < 101; i++) {
      store.addAction(createAction(i));
    }

    expect(compactor).toHaveBeenCalledTimes(1);

    expect(compactor).toHaveBeenCalledWith(
      {
        base: null,
        baseBoundary: null,
        baseBrushColor: null,
      },
      [createAction(0)]
    );

    expect(store.actions).toHaveLength(100);
    expect(store.actions[0]).toEqual(createAction(1));
    expect(store.actionIndex).toBe(99);

    expect(store.getBaseSnapshot()).toBe(snapshots.base);
    expect(store.getBaseBoundarySnapshot()).toBe(snapshots.baseBoundary);
    expect(store.getBaseBrushColorSnapshot()).toBe(snapshots.baseBrushColor);

    // すべてUndoしても3種類の確定画像は保持される。
    for (let i = 0; i < 100; i++) {
      store.undo();
    }

    expect(store.actionIndex).toBe(-1);

    expect(store.getBaseSnapshot()).toBe(snapshots.base);
    expect(store.getBaseBoundarySnapshot()).toBe(snapshots.baseBoundary);
    expect(store.getBaseBrushColorSnapshot()).toBe(snapshots.baseBrushColor);
  });

  it('確定画像を引き継いで古い描画を追加できる', () => {
    const store = usePainterStore();

    const firstSnapshots = createSnapshots();
    const secondSnapshots = createSnapshots();

    const compactor = vi
      .fn()
      .mockReturnValueOnce(firstSnapshots)
      .mockReturnValueOnce(secondSnapshots);

    store.setCompactor(compactor);

    for (let i = 0; i < 102; i++) {
      store.addAction(createAction(i));
    }

    expect(compactor).toHaveBeenCalledTimes(2);

    expect(compactor).toHaveBeenLastCalledWith(firstSnapshots, [
      createAction(1),
    ]);

    expect(store.actions).toHaveLength(100);
    expect(store.actions[0]).toEqual(createAction(2));

    expect(store.getBaseSnapshot()).toBe(secondSnapshots.base);
    expect(store.getBaseBoundarySnapshot()).toBe(secondSnapshots.baseBoundary);
    expect(store.getBaseBrushColorSnapshot()).toBe(
      secondSnapshots.baseBrushColor
    );
  });

  it('確定画像の生成に失敗しても描画履歴を保持する', () => {
    const store = usePainterStore();
    const compactor = vi.fn(() => null);

    store.setCompactor(compactor);

    for (let i = 0; i < 101; i++) {
      store.addAction(createAction(i));
    }

    expect(store.actions).toHaveLength(101);
    expect(store.actionIndex).toBe(100);
    expect(store.actions[0]).toEqual(createAction(0));
    expect(store.getBaseSnapshot()).toBeNull();
    expect(store.getBaseBoundarySnapshot()).toBeNull();
    expect(store.getBaseBrushColorSnapshot()).toBeNull();
  });

  it('Undo・Redoで新旧のブラシ描画情報が維持される', () => {
    const store = usePainterStore();

    const legacyAction: BrushAction = {
      type: 'brush',
      points: [
        { x: 10, y: 10 },
        { x: 20, y: 20 },
      ],
      color: { r: 255, g: 0, b: 0, a: 0.5 },
      size: 20,
      isEraser: false,
      brushType: 'normal',
    };

    const smoothAction: BrushAction = {
      ...legacyAction,
      points: [
        { x: 30, y: 30 },
        { x: 40, y: 40 },
      ],
      renderVersion: 2,
    };

    store.addAction(legacyAction);
    store.addAction(smoothAction);

    store.undo();

    expect(store.actionIndex).toBe(0);
    expect(store.actions).toEqual([legacyAction, smoothAction]);

    store.redo();

    expect(store.actionIndex).toBe(1);
    expect(store.actions).toEqual([legacyAction, smoothAction]);
  });

  it('画像データのサイズが一致しない場合は既存画像と履歴を保持する', () => {
    const store = usePainterStore();

    const firstSnapshots = createSnapshots();

    const invalidSnapshots = {
      ...createSnapshots(),
      baseBoundary: {
        ...createSnapshot(),
        width: 2,
        data: new Uint8ClampedArray(8),
      } as ImageData,
    };

    const compactor = vi
      .fn()
      .mockReturnValueOnce(firstSnapshots)
      .mockReturnValueOnce(invalidSnapshots);

    store.setCompactor(compactor);

    for (let i = 0; i < 102; i++) {
      store.addAction(createAction(i));
    }

    expect(compactor).toHaveBeenCalledTimes(2);

    // 2回目の圧縮に失敗しても履歴を削除しない。
    expect(store.actions).toHaveLength(101);
    expect(store.actions[0]).toEqual(createAction(1));
    expect(store.actionIndex).toBe(100);

    // 1回目に確定した画像データをすべて保持する。
    expect(store.getBaseSnapshot()).toBe(firstSnapshots.base);
    expect(store.getBaseBoundarySnapshot()).toBe(firstSnapshots.baseBoundary);
    expect(store.getBaseBrushColorSnapshot()).toBe(
      firstSnapshots.baseBrushColor
    );
  });

  it('リセット時に3種類の確定画像と描画履歴を削除する', () => {
    const store = usePainterStore();
    const snapshots = createSnapshots();

    store.setCompactor(() => snapshots);

    for (let i = 0; i < 101; i++) {
      store.addAction(createAction(i));
    }

    expect(store.getBaseSnapshot()).not.toBeNull();
    expect(store.getBaseBoundarySnapshot()).not.toBeNull();
    expect(store.getBaseBrushColorSnapshot()).not.toBeNull();

    store.clear();

    expect(store.getBaseSnapshot()).toBeNull();
    expect(store.getBaseBoundarySnapshot()).toBeNull();
    expect(store.getBaseBrushColorSnapshot()).toBeNull();

    expect(store.actions).toEqual([]);
    expect(store.actionIndex).toBe(-1);
    expect(store.currentAction).toBeNull();
    expect(store.isPainting).toBe(false);
  });
});
