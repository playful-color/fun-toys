import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import type { SavedPainter } from '@/utils/painterPersistence';

describe('描画データの保存・復元', () => {
  beforeEach(() => {
    // 保存処理の内部状態を初期化する
    vi.resetModules();

    // テストごとに新しいIndexedDBを用意する
    vi.stubGlobal('indexedDB', new IDBFactory());

    // テスト用のlocalStorageを用意する
    const storage = new Map<string, string>();

    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    });
  });

  afterEach(() => {
    // テスト用に置き換えたグローバル変数を元に戻す
    vi.unstubAllGlobals();
  });

  // テスト用の保存データを生成する
  function createState(x = 10): SavedPainter {
    return {
      actions: [
        {
          type: 'bucket',
          startPoint: { x, y: 10 },
          fillColor: { r: 255, g: 0, b: 0, a: 1 },
        },
      ],
      actionIndex: 0,
      base: null,
      scene: {
        key: 'test-character',
        width: 800,
        height: 600,
      },
    };
  }

  it('保存データがない場合はnullを返す', async () => {
    const { loadPainter } = await import('@/utils/painterPersistence');

    expect(await loadPainter()).toBeNull();
  });

  it('保存した描画データを正しく復元できる', async () => {
    const { queuePainterSave, loadPainter } =
      await import('@/utils/painterPersistence');

    const state = createState();

    queuePainterSave(state);

    // 保存完了を待つ
    await loadPainter();

    // モジュールを再読み込みして内部状態を初期化する
    vi.resetModules();

    const persistence = await import('@/utils/painterPersistence');

    expect(await persistence.loadPainter()).toEqual(state);
  });

  it('連続保存しても最新の状態を取得できる', async () => {
    const { queuePainterSave, loadPainter } =
      await import('@/utils/painterPersistence');

    queuePainterSave(createState(10));
    queuePainterSave(createState(20));
    queuePainterSave(createState(30));

    expect(await loadPainter()).toEqual(createState(30));
  });

  it('localStorageの旧描画データを引き継げる', async () => {
    const { queuePainterSave, loadPainter } =
      await import('@/utils/painterPersistence');

    const state = createState();

    localStorage.setItem(
      'painterActions',
      JSON.stringify({
        actions: state.actions,
        actionIndex: state.actionIndex,
      })
    );

    const restored = await loadPainter();

    expect(restored).toEqual({
      actions: state.actions,
      actionIndex: state.actionIndex,
      base: null,
    });

    // IndexedDBへの保存が完了するまでは旧データを保持
    expect(localStorage.getItem('painterActions')).not.toBeNull();

    queuePainterSave(state);

    expect(await loadPainter()).toEqual(state);

    // 移行完了後は旧データを削除
    expect(localStorage.getItem('painterActions')).toBeNull();
  });

  it('新旧のブラシ描画を混在した状態で保存・復元できる', async () => {
    const { queuePainterSave, loadPainter } =
      await import('@/utils/painterPersistence');

    const state: SavedPainter = {
      ...createState(),
      actions: [
        {
          type: 'brush',
          points: [
            { x: 10, y: 10 },
            { x: 20, y: 20 },
          ],
          color: { r: 255, g: 0, b: 0, a: 0.5 },
          size: 20,
          isEraser: false,
          brushType: 'normal',
        },
        {
          type: 'brush',
          points: [
            { x: 30, y: 30 },
            { x: 40, y: 40 },
          ],
          color: { r: 0, g: 0, b: 255, a: 0.5 },
          size: 20,
          isEraser: false,
          brushType: 'normal',
          renderVersion: 2,
        },
      ],
      actionIndex: 1,
    };

    queuePainterSave(state);

    await loadPainter();

    vi.resetModules();

    const persistence = await import('@/utils/painterPersistence');

    expect(await persistence.loadPainter()).toEqual(state);
  });
});
