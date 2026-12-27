import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useCharacterImage } from '@/composables/painter/useCharacterImage';
import { pcImages, spImages } from '@/data/characterImages';
import type { Character } from '@/types/painter';

const PC_KEY = 'currentCharacterSrc_pc';
const SP_KEY = 'currentCharacterSrc_sp';

describe('ぬり絵の切り替え候補管理', () => {
  const previous = new Map<string, string | null>();

  beforeEach(() => {
    for (const key of [PC_KEY, SP_KEY]) {
      previous.set(key, localStorage.getItem(key));
      localStorage.removeItem(key);
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const [key, value] of previous) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
    previous.clear();
  });

  // ==================================================
  // 候補選択・読み込み
  // ==================================================
  it.each([false, true])(
    '端末に合う別の線画を選び、保存内容を変更しない（isMobile=%s）',
    (mobile) => {
      const images = mobile ? spImages : pcImages;
      const key = mobile ? SP_KEY : PC_KEY;
      expect(images.length).toBeGreaterThan(1);
      localStorage.setItem(PC_KEY, pcImages[0]);
      localStorage.setItem(SP_KEY, spImages[0]);

      // 最初は現在の画像、次は異なる画像を抽選する。
      const random = vi
        .spyOn(Math, 'random')
        .mockReturnValueOnce(0)
        .mockReturnValueOnce(1.5 / images.length);

      const result = useCharacterImage(ref(mobile)).selectNextCharacterSrc();

      expect(result).toBe(images[1]);
      expect(random).toHaveBeenCalledTimes(2);
      expect(localStorage.getItem(key)).toBe(images[0]);
      expect(localStorage.getItem(PC_KEY)).toBe(pcImages[0]);
      expect(localStorage.getItem(SP_KEY)).toBe(spImages[0]);
    }
  );

  it('候補を読み込んでも確定するまで線画の保存情報を変更しない', async () => {
    localStorage.setItem(PC_KEY, pcImages[0]);
    const manager = useCharacterImage(ref(false));

    const candidate = await manager.loadCharacterImage(pcImages[1]);

    expect(candidate.src).toBe(pcImages[1]);
    expect(candidate.img.complete).toBe(true);
    expect(candidate.img.naturalWidth).toBeGreaterThan(0);
    expect(localStorage.getItem(PC_KEY)).toBe(pcImages[0]);
  });

  it('画像読み込み失敗時は保存内容を維持する', async () => {
    localStorage.setItem(PC_KEY, pcImages[0]);
    const manager = useCharacterImage(ref(false));

    await expect(
      manager.loadCharacterImage('data:image/png;base64,AAAA')
    ).rejects.toThrow('画像の読み込みに失敗しました');

    expect(localStorage.getItem(PC_KEY)).toBe(pcImages[0]);
  });

  // ==================================================
  // 切り替え確定
  // ==================================================
  it('確定時は再抽選せず候補画像を保存して描画をリセットする', async () => {
    localStorage.setItem(PC_KEY, pcImages[0]);
    localStorage.setItem(SP_KEY, spImages[0]);
    const manager = useCharacterImage(ref(false));
    const original = await manager.loadCharacterImage(pcImages[0]);
    const candidate = await manager.loadCharacterImage(pcImages[1]);
    const characters: Character[] = [
      { img: original.img, x: 0, y: 0, width: 100, height: 100 },
    ];
    const resetPaint = vi.fn();
    const onAfterChange = vi.fn();
    const random = vi.spyOn(Math, 'random');

    expect(
      manager.changeCharacter(candidate, {
        characters,
        resetPaint,
        onAfterChange,
      })
    ).toBe(true);
    expect(random).not.toHaveBeenCalled();
    expect(resetPaint).toHaveBeenCalledTimes(1);
    expect(onAfterChange).toHaveBeenCalledTimes(1);
    expect(characters).toHaveLength(1);
    expect(characters[0].img).toBe(candidate.img);
    expect(localStorage.getItem(PC_KEY)).toBe(candidate.src);
    expect(localStorage.getItem(SP_KEY)).toBe(spImages[0]);
  });

  it('読み込み開始後に端末区分が変わった候補は確定しない', async () => {
    const mobile = ref(false);
    const manager = useCharacterImage(mobile);
    localStorage.setItem(PC_KEY, pcImages[0]);
    localStorage.setItem(SP_KEY, spImages[0]);
    const loading = manager.loadCharacterImage(pcImages[1]);
    mobile.value = true;
    const candidate = await loading;
    const resetPaint = vi.fn();
    const onAfterChange = vi.fn();
    const characters: Character[] = [];

    expect(candidate.isMobile).toBe(false);
    expect(
      manager.changeCharacter(candidate, {
        characters,
        resetPaint,
        onAfterChange,
      })
    ).toBe(false);
    expect(resetPaint).not.toHaveBeenCalled();
    expect(onAfterChange).not.toHaveBeenCalled();
    expect(characters).toHaveLength(0);
    expect(localStorage.getItem(PC_KEY)).toBe(pcImages[0]);
    expect(localStorage.getItem(SP_KEY)).toBe(spImages[0]);
  });

  it('読み込めていない画像は確定しない', () => {
    localStorage.setItem(PC_KEY, pcImages[0]);
    const manager = useCharacterImage(ref(false));
    const resetPaint = vi.fn();

    expect(
      manager.changeCharacter(
        { src: pcImages[1], img: new Image(), isMobile: false },
        { resetPaint }
      )
    ).toBe(false);
    expect(resetPaint).not.toHaveBeenCalled();
    expect(localStorage.getItem(PC_KEY)).toBe(pcImages[0]);
  });
});
