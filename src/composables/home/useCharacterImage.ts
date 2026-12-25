/**
 * 【キャラクター画像管理 Composable】
 * 端末に応じたキャラクター画像の選択・読み込み・切り替えと、
 * 選択した画像の永続化を管理する。
 *
 * NOTE:
 * - PC・モバイルで異なる画像セットを使用する。
 * - 選択した画像はlocalStorageに保存し、次回起動時に復元する。
 * - ランダム切り替え時は直前と同じ画像を避ける。
 * - 画像の読み込み完了後に描画のリセットや再描画を行うための処理を呼び出す。
 * - キャラクターは単一画像を前提とする。
 *
 * TODO:
 * - 画像読み込み処理のPromise化。
 * - 画像のプリロードによる切り替え時の待ち時間の軽減。
 */

import { ref, Ref } from 'vue';
import type { Character } from '@/types/painter';
import { pcImages, spImages } from '@/data/characterImages';

/** キャラクター変更に連動する処理（描画リセットや後続の同期コールバック）の制御オプション */
interface ChangeRandomCharacterOptions {
  resetPaint?: () => void;
  characters?: Character[];
  onAfterChange?: () => void;
}

/** 切り替え確定前の読み込み済みキャラクター候補 */
interface CharacterCandidate {
  src: string;
  img: HTMLImageElement;
  isMobile: boolean;
}

export function useCharacterImage(isMobile: Ref<boolean>) {
  const currentImage: Ref<string | null> = ref(null);
  const getStorageKey = (): string =>
    isMobile.value ? 'currentCharacterSrc_sp' : 'currentCharacterSrc_pc';

  // --- ランダムキャラクター選択（重複回避） ------------
  const selectNextCharacterSrc = (): string => {
    const images = isMobile.value ? spImages : pcImages;
    const savedSrc = localStorage.getItem(getStorageKey());

    let newSrc: string;

    do {
      newSrc = images[Math.floor(Math.random() * images.length)];
    } while (newSrc === savedSrc && images.length > 1);

    return newSrc;
  };

  // --- ランダムキャラクター取得・保存 -----------------
  const getRandomCharacterSrc = (): string => {
    const newSrc = selectNextCharacterSrc();
    localStorage.setItem(getStorageKey(), newSrc);
    return newSrc;
  };

  // --- 初回キャラクター読み込み（永続化優先） -----------
  const loadRandomCharacterOnce = (): string => {
    const images = isMobile.value ? spImages : pcImages;
    const key = getStorageKey();
    const savedSrc = localStorage.getItem(key);

    if (savedSrc && images.includes(savedSrc)) return savedSrc;

    const randomSrc = images[Math.floor(Math.random() * images.length)];
    localStorage.setItem(key, randomSrc);
    return randomSrc;
  };

  // --- キャラクター候補画像の読み込み -----------------
  const loadCharacterImage = (src: string): Promise<CharacterCandidate> => {
    const mobile = isMobile.value;

    return new Promise((resolve, reject) => {
      const img = new Image();

      img.onload = () => {
        resolve({
          src,
          img,
          isMobile: mobile,
        });
      };

      img.onerror = () => {
        reject(new Error(`画像の読み込みに失敗しました: ${src}`));
      };

      img.src = src;
    });
  };

  // --- キャラクター差し替え ---------------------------
  const replaceCharacter = (
    img: HTMLImageElement,
    options: ChangeRandomCharacterOptions
  ): void => {
    const { resetPaint, characters, onAfterChange } = options;

    resetPaint?.();

    if (characters) {
      characters.splice(0, characters.length, {
        img,
        x: 0,
        y: 0,
        width: isMobile.value ? 400 : 1000,
        height:
          (isMobile.value ? 400 : 1000) *
          (img.naturalHeight / img.naturalWidth),
      });
    }

    onAfterChange?.();
  };

  // --- 指定されたキャラクターへの変更 -----------------
  const changeCharacter = (
    candidate: CharacterCandidate,
    options: ChangeRandomCharacterOptions = {}
  ): boolean => {
    // WHY:
    // - 候補の選択後に端末判定が変化した場合、
    //   異なる端末用の線画への切り替えを防ぐ。
    if (candidate.isMobile !== isMobile.value) return false;

    if (!candidate.img.complete || !candidate.img.naturalWidth) return false;

    localStorage.setItem(getStorageKey(), candidate.src);
    replaceCharacter(candidate.img, options);

    return true;
  };

  // --- ランダムキャラクター変更 -----------------------
  const changeRandomCharacter = (
    options: ChangeRandomCharacterOptions = {}
  ): void => {
    const newSrc = getRandomCharacterSrc();

    const img = new Image();

    img.onload = () => {
      replaceCharacter(img, options);
    };

    img.src = newSrc;
  };

  // --- 端末とキャラ整合性チェック ----------------------
  const ensureCharacterMatchesDevice = (
    characters: Character[] | undefined,
    changeFn: (options?: ChangeRandomCharacterOptions) => void
  ): void => {
    if (!characters?.length) return;

    const src = characters[0].img.src;

    const currentType = pcImages.includes(src)
      ? 'pc'
      : spImages.includes(src)
        ? 'sp'
        : null;

    const shouldBe = isMobile.value ? 'sp' : 'pc';

    if (currentType && currentType !== shouldBe) {
      changeFn({ characters });
    }
  };

  // --- 現在キャラクター種別取得 -----------------------
  const getCurrentImageType = (
    characters: Character[] | undefined
  ): 'pc' | 'sp' | null => {
    if (!characters?.length) return null;

    const src = characters[0].img.src;

    if (pcImages.includes(src)) return 'pc';
    if (spImages.includes(src)) return 'sp';

    return null;
  };

  return {
    currentImage,
    selectNextCharacterSrc,
    getRandomCharacterSrc,
    loadRandomCharacterOnce,
    loadCharacterImage,
    changeCharacter,
    changeRandomCharacter,
    ensureCharacterMatchesDevice,
    getCurrentImageType,
  };
}
