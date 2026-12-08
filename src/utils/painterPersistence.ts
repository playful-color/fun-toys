/** 描画履歴と確定画像を同じトランザクションで保存する。 */
import type { PaintAction, PaintingScene } from '@/types/painter';

export interface SavedPainter {
  actions: PaintAction[];
  actionIndex: number;
  base: ImageData | null;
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
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Painter database blocked'));
    }).catch(error => { dbPromise = null; throw error; });
  }
  return dbPromise;
}

// 連続操作は最新の状態に集約し、保存順序が逆転しないようにする。
let pending: SavedPainter | null = null;
let writing: Promise<void> | null = null;
let lastSavedBase: ImageData | null | undefined;

async function writeState(state: SavedPainter): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('painting', 'readwrite');
    const store = tx.objectStore('painting');
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Painter save failed'));
    store.put({ actions: state.actions, actionIndex: state.actionIndex, scene: state.scene ?? null }, 'history');
    if (lastSavedBase !== state.base) {
      if (state.base) store.put(state.base, 'base');
      else store.delete('base');
    }
  });
  lastSavedBase = state.base;
  // 旧形式は移行が完了した後だけ削除する。
  try { localStorage.removeItem(LEGACY_KEY); } catch { /* storage unavailable */ }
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
      try { await writeState(next); }
      catch (error) {
        lastSavedBase = undefined;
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
      tx.oncomplete = () => resolve(history.result ? {
        ...history.result, base: base.result ?? null,
      } : null);
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Painter load failed'));
    });
    if (result) { lastSavedBase = result.base; return result; }
  } catch (error) { console.error('描画履歴の読み込みに失敗しました', error); }
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return { actions: data.actions ?? [], actionIndex: data.actionIndex ?? (data.actions?.length ?? 0) - 1, base: null };
  } catch (error) { console.error('旧描画履歴の読み込みに失敗しました', error); return null; }
}
