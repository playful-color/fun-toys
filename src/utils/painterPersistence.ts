/**
 * 【描画データ永続化ユーティリティ】
 * IndexedDBを使用して描画履歴・確定画像・描画シーンの
 * 保存および復元を行う。
 *
 * NOTE:
 * - 描画履歴・確定画像・ブラシ関連の画像データを
 *   同じトランザクションで保存し、整合性を維持する。
 * - 自由描画の境界判定用データとブラシ色データを保持する。
 * - ブラシ関連の画像データが存在しない旧保存形式にも対応する。
 * - 連続した保存要求は最新の状態に集約し、保存順序の逆転を防ぐ。
 * - 確定画像に変更がない場合は書き込みを省略する。
 * - 旧localStorage形式からのデータ移行に対応する。
 * - 保存に失敗した場合も、画面上の描画履歴と確定画像は保持する。
 */

import type { PaintAction, PaintingScene } from '@/types/painter';

export interface SavedPainter {
  actions: PaintAction[];
  actionIndex: number;
  base: ImageData | null;

  // 確定済みのブラシ境界判定用データ。
  baseBoundary?: ImageData | null;

  // 確定済みのブラシ本来の色と不透明度。
  baseBrushColor?: ImageData | null;

  scene?: PaintingScene | null;
}
const LEGACY_KEY = 'painterActions';
const DB_NAME = 'fun-toys-painter-v2';
let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('painting');
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Painter database blocked'));
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

// 連続操作は最新の状態に集約し、保存順序が逆転しないようにする。
let pending: SavedPainter | null = null;
let writing: Promise<void> | null = null;
let lastSavedBase: ImageData | null | undefined;
let lastSavedBaseBoundary: ImageData | null | undefined;
let lastSavedBaseBrushColor: ImageData | null | undefined;

async function writeState(state: SavedPainter): Promise<void> {
  const db = await openDb();

  const baseBoundary = state.baseBoundary ?? null;
  const baseBrushColor = state.baseBrushColor ?? null;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('painting', 'readwrite');
    const store = tx.objectStore('painting');

    tx.oncomplete = () => resolve();

    tx.onabort = tx.onerror = () =>
      reject(tx.error ?? new Error('Painter save failed'));

    store.put(
      {
        actions: state.actions,
        actionIndex: state.actionIndex,
        scene: state.scene ?? null,
      },
      'history'
    );

    // 確定画像。
    if (lastSavedBase !== state.base) {
      if (state.base) store.put(state.base, 'base');
      else store.delete('base');
    }

    // 確定済みの境界判定用データ。
    if (lastSavedBaseBoundary !== baseBoundary) {
      if (baseBoundary) {
        store.put(baseBoundary, 'baseBoundary');
      } else {
        store.delete('baseBoundary');
      }
    }

    // 確定済みのブラシ色データ。
    if (lastSavedBaseBrushColor !== baseBrushColor) {
      if (baseBrushColor) {
        store.put(baseBrushColor, 'baseBrushColor');
      } else {
        store.delete('baseBrushColor');
      }
    }
  });

  // トランザクションが成功した後だけ保存済み状態を更新する。
  lastSavedBase = state.base;
  lastSavedBaseBoundary = baseBoundary;
  lastSavedBaseBrushColor = baseBrushColor;

  // 旧形式は移行が完了した後だけ削除する。
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function queuePainterSave(state: SavedPainter): void {
  // Vue Proxy を IndexedDB に渡さず、操作時点の履歴を固定する。
  pending = { ...state, actions: JSON.parse(JSON.stringify(state.actions)) };
  drain();
}

function drain(): void {
  if (writing) return;
  writing = (async () => {
    while (pending) {
      const next = pending;
      pending = null;
      try {
        await writeState(next);
      } catch (error) {
        lastSavedBase = undefined;
        lastSavedBaseBoundary = undefined;
        lastSavedBaseBrushColor = undefined;

        console.error('描画履歴の保存に失敗しました', error);

        // 画面上の確定画像・履歴は保持。次の操作で再度保存を試みる。
      }
    }
  })().finally(() => {
    writing = null;
    if (pending) drain();
  });
}

export async function loadPainter(): Promise<SavedPainter | null> {
  while (writing) await writing;

  try {
    const db = await openDb();

    const result = await new Promise<SavedPainter | null>((resolve, reject) => {
      const tx = db.transaction('painting', 'readonly');
      const store = tx.objectStore('painting');

      const history = store.get('history');
      const base = store.get('base');
      const baseBoundary = store.get('baseBoundary');
      const baseBrushColor = store.get('baseBrushColor');

      tx.oncomplete = () =>
        resolve(
          history.result
            ? {
                ...history.result,
                base: base.result ?? null,
                baseBoundary: baseBoundary.result ?? null,
                baseBrushColor: baseBrushColor.result ?? null,
              }
            : null
        );

      tx.onabort = tx.onerror = () =>
        reject(tx.error ?? new Error('Painter load failed'));
    });

    if (result) {
      lastSavedBase = result.base;
      lastSavedBaseBoundary = result.baseBoundary ?? null;
      lastSavedBaseBrushColor = result.baseBrushColor ?? null;

      return result;
    }
  } catch (error) {
    console.error('描画履歴の読み込みに失敗しました', error);
  }

  try {
    const raw = localStorage.getItem(LEGACY_KEY);

    if (!raw) return null;

    const data = JSON.parse(raw);

    return {
      actions: data.actions ?? [],
      actionIndex: data.actionIndex ?? (data.actions?.length ?? 0) - 1,
      base: null,
      baseBoundary: null,
      baseBrushColor: null,
    };
  } catch (error) {
    console.error('旧描画履歴の読み込みに失敗しました', error);
    return null;
  }
}
