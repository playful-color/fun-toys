import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useColorStore } from '@/stores/useColorStore';

describe('カラー履歴の管理', () => {
  // 各テストの実行前にStoreを初期化する
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('カラー履歴は最大6件まで保持する', () => {
    const store = useColorStore();

    for (let i = 0; i < 7; i++) {
      store.pushRecentColor({
        r: i * 30,
        g: 100,
        b: 100,
        a: 1,
      });
    }

    expect(store.recentColors).toHaveLength(6);
  });

  it('同じ色を登録しても重複しない', () => {
    const store = useColorStore();
    const red = { r: 255, g: 0, b: 0, a: 1 };

    store.pushRecentColor(red);
    store.pushRecentColor({ ...red });

    expect(store.recentColors).toHaveLength(1);
  });

  it('最後に使った色が先頭に来る', () => {
    const store = useColorStore();
    const red = { r: 255, g: 0, b: 0, a: 1 };
    const blue = { r: 0, g: 0, b: 255, a: 1 };

    store.pushRecentColor(red);
    store.pushRecentColor(blue);
    store.pushRecentColor(red);

    expect(store.recentColors).toEqual([red, blue]);
  });

  it('7色目を登録すると一番古い色が削除される', () => {
    const store = useColorStore();
    const colors = Array.from({ length: 7 }, (_, i) => ({
      r: i * 30,
      g: 100,
      b: 100,
      a: 1,
    }));

    colors.forEach((color) => {
      store.pushRecentColor(color);
    });

    expect(store.recentColors).not.toContainEqual(colors[0]);
    expect(store.recentColors).toEqual(colors.slice(1).reverse());
  });
});
