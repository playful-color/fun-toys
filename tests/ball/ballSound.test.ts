import { describe, it, expect, vi, afterEach } from 'vitest';
import { useSound } from '@/composables/ballPlay/useSound';
import doSoundSrc from '@/assets/sounds/do.mp3';
import reSoundSrc from '@/assets/sounds/re.mp3';
import miSoundSrc from '@/assets/sounds/mi.mp3';
import faSoundSrc from '@/assets/sounds/fa.mp3';
import soSoundSrc from '@/assets/sounds/so.mp3';
import ponSoundSrc from '@/assets/sounds/pon.mp3';

// Audioのモックを作成
const createAudioMock = () => {
  // 生成されたAudioインスタンスを管理
  const audioInstances: MockAudio[] = [];

  class MockAudio {
    src: string;
    currentTime = 0;

    play = vi.fn().mockResolvedValue(undefined);
    pause = vi.fn();

    constructor(src: string) {
      this.src = src;

      // 生成されたインスタンスを保存
      audioInstances.push(this);
    }
  }

  // ブラウザのAudioをモックに置き換える
  vi.stubGlobal('Audio', MockAudio);

  return audioInstances;
};

describe('効果音の管理処理', () => {
  // 各テスト終了後にモックとグローバル変数を元に戻す
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('初期状態では効果音がOFFで6個のAudioインスタンスが生成される', () => {
    // 準備：Audioをモック
    const audioInstances = createAudioMock();

    // 検証：初期化前はAudioが生成されていないこと
    expect(audioInstances).toHaveLength(0);

    // 実行：効果音の管理処理を初期化
    const { soundEnabled } = useSound();

    // 検証：効果音の初期状態がOFFであること
    expect(soundEnabled.value).toBe(false);

    // 検証：ドレミ音5個とポン音1個が生成されること
    expect(audioInstances).toHaveLength(6);

    // 検証：初期化時に再生や停止が行われないこと
    audioInstances.forEach((audio) => {
      expect(audio.play).not.toHaveBeenCalled();
      expect(audio.pause).not.toHaveBeenCalled();
    });
  });
  it('効果音がOFFの場合はドレミ音もポン音も再生されない', () => {
    // 準備：Audioをモック
    const audioInstances = createAudioMock();

    // ランダム値を固定
    const randomMock = vi.spyOn(Math, 'random').mockReturnValue(0);

    // 効果音の管理処理を初期化
    const { soundEnabled, playSound, playPon } = useSound();

    // 検証：効果音がOFFであること
    expect(soundEnabled.value).toBe(false);

    // 各Audioの再生位置を2秒に設定
    audioInstances.forEach((audio) => {
      audio.currentTime = 2;
    });

    // 準備段階のランダム値取得の呼び出し履歴をクリア
    randomMock.mockClear();

    // 実行：OFF状態でドレミ音の再生を試みる
    playSound();

    // 実行：OFF状態でポン音の再生を試みる
    playPon();

    // 検証：ランダムな音の選択処理が行われないこと
    expect(randomMock).not.toHaveBeenCalled();

    audioInstances.forEach((audio) => {
      // 検証：すべての効果音が再生されないこと
      expect(audio.play).not.toHaveBeenCalled();

      // 検証：不要な停止処理が呼び出されないこと
      expect(audio.pause).not.toHaveBeenCalled();

      // 検証：再生位置が変更されていないこと
      expect(audio.currentTime).toBe(2);
    });

    // 検証：効果音がOFFのままであること
    expect(soundEnabled.value).toBe(false);
  });
  it('効果音のONとOFFを繰り返し切り替えられる', () => {
    // 準備：Audioをモック
    const audioInstances = createAudioMock();

    // 効果音の管理処理を初期化
    const { soundEnabled, toggleSound } = useSound();

    // 検証：初期状態ではOFFであること
    expect(soundEnabled.value).toBe(false);

    // 実行：OFFからONに切り替え
    toggleSound();

    // 検証：効果音がONになること
    expect(soundEnabled.value).toBe(true);

    // 実行：ONからOFFに切り替え
    toggleSound();

    // 検証：効果音がOFFになること
    expect(soundEnabled.value).toBe(false);

    // 実行：再びOFFからONに切り替え
    toggleSound();

    // 検証：効果音が再びONになること
    expect(soundEnabled.value).toBe(true);

    // 検証：切り替えによってAudioが追加生成されないこと
    expect(audioInstances).toHaveLength(6);

    // 検証：切り替え操作だけでは効果音が再生されないこと
    audioInstances.forEach((audio) => {
      expect(audio.play).not.toHaveBeenCalled();
    });
  });
  it.each([
    { random: 0, note: 'ド', expectedSrc: doSoundSrc },
    { random: 0.199999, note: 'ド', expectedSrc: doSoundSrc },
    { random: 0.2, note: 'レ', expectedSrc: reSoundSrc },
    { random: 0.399999, note: 'レ', expectedSrc: reSoundSrc },
    { random: 0.4, note: 'ミ', expectedSrc: miSoundSrc },
    { random: 0.599999, note: 'ミ', expectedSrc: miSoundSrc },
    { random: 0.6, note: 'ファ', expectedSrc: faSoundSrc },
    { random: 0.799999, note: 'ファ', expectedSrc: faSoundSrc },
    { random: 0.8, note: 'ソ', expectedSrc: soSoundSrc },
    { random: 0.999999, note: 'ソ', expectedSrc: soSoundSrc },
  ])(
    'ランダム値に応じて正しいドレミ音が再生される： $random / $note',
    ({ random, expectedSrc }) => {
      // 準備：Audioをモック
      const audioInstances = createAudioMock();

      // ランダム値を固定
      const randomMock = vi.spyOn(Math, 'random').mockReturnValue(random);

      // 効果音の管理処理を初期化
      const { soundEnabled, toggleSound, playSound } = useSound();

      // 効果音をONに切り替え
      toggleSound();

      // 検証：効果音がONであること
      expect(soundEnabled.value).toBe(true);

      // 準備段階のランダム値取得の呼び出し履歴をクリア
      randomMock.mockClear();

      // 実行：ドレミ音を再生
      playSound();

      // 検証：ランダム値の取得が1回だけ行われること
      expect(randomMock).toHaveBeenCalledTimes(1);

      // 再生処理が呼び出されたAudioを取得
      const playedAudios = audioInstances.filter(
        (audio) => audio.play.mock.calls.length > 0
      );

      // 検証：再生された効果音が1種類だけであること
      expect(playedAudios).toHaveLength(1);

      // 検証：正しい音源が選択されていること
      expect(playedAudios[0].src).toBe(expectedSrc);

      // 検証：再生処理が1回だけ呼び出されること
      expect(playedAudios[0].play).toHaveBeenCalledTimes(1);

      // 検証：効果音の状態がONのままであること
      expect(soundEnabled.value).toBe(true);
    }
  );
  it('直前と同じドレミ音が選択された場合は異なる音になるまで再抽選される', () => {
    // 準備：Audioをモック
    const audioInstances = createAudioMock();

    // 効果音の管理処理を初期化
    const { toggleSound, playSound, soundEnabled } = useSound();

    // 効果音をONに切り替え
    toggleSound();

    // ランダム値を取得順に設定
    const randomMock = vi
      .spyOn(Math, 'random')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.2)
      .mockReturnValueOnce(0.3)
      .mockReturnValueOnce(0)
      .mockImplementation(() => {
        throw new Error('想定外のランダム値取得');
      });

    // 実行：1回目のドレミ音の再生
    playSound();

    // 検証：再抽選せずにドが選択されること
    expect(randomMock).toHaveBeenCalledTimes(1);

    audioInstances.forEach((audio) => {
      expect(audio.play).toHaveBeenCalledTimes(
        audio.src === doSoundSrc ? 1 : 0
      );
    });

    // 実行：2回目のドレミ音の再生
    playSound();

    // 検証：ドが2回除外され、レが選択されること
    expect(randomMock).toHaveBeenCalledTimes(4);

    audioInstances.forEach((audio) => {
      const expectedCount =
        audio.src === doSoundSrc || audio.src === reSoundSrc ? 1 : 0;

      expect(audio.play).toHaveBeenCalledTimes(expectedCount);
    });

    // 実行：3回目のドレミ音の再生
    playSound();

    // 検証：レが除外され、再びドが選択されること
    expect(randomMock).toHaveBeenCalledTimes(6);

    audioInstances.forEach((audio) => {
      const expectedCount =
        audio.src === doSoundSrc ? 2 : audio.src === reSoundSrc ? 1 : 0;

      expect(audio.play).toHaveBeenCalledTimes(expectedCount);
    });

    // 検証：効果音がONのままであること
    expect(soundEnabled.value).toBe(true);
  });
  it.each([
    {
      sound: 'ドレミ音',
      kind: 'note',
      expectedSrc: doSoundSrc,
    },
    {
      sound: 'ポン音',
      kind: 'pon',
      expectedSrc: ponSoundSrc,
    },
  ])(
    '効果音の再生前に再生位置が0秒にリセットされる： $sound',
    ({ kind, expectedSrc }) => {
      // 準備：Audioをモック
      const audioInstances = createAudioMock();

      // 効果音の管理処理を初期化
      const { toggleSound, playSound, playPon } = useSound();

      // 効果音をONに切り替え
      toggleSound();

      // ドの音が選択されるようにランダム値を固定
      vi.spyOn(Math, 'random').mockReturnValue(0);

      // 各Audioが再生途中である状態を再現
      audioInstances.forEach((audio) => {
        audio.currentTime = 0.5;

        // 再生処理が呼び出された瞬間の状態を検証
        audio.play.mockImplementation(() => {
          expect(audio.currentTime).toBe(0);

          return Promise.resolve(undefined);
        });
      });

      // 実行：対象の効果音を再生
      if (kind === 'note') {
        playSound();
      } else {
        playPon();
      }

      audioInstances.forEach((audio) => {
        if (audio.src === expectedSrc) {
          // 検証：対象の効果音の再生位置が
          // リセットされていること
          expect(audio.currentTime).toBe(0);

          // 検証：対象の効果音が1回再生されること
          expect(audio.play).toHaveBeenCalledTimes(1);
        } else {
          // 検証：対象外の効果音の再生位置が
          // 変化していないこと
          expect(audio.currentTime).toBe(0.5);

          // 検証：対象外の効果音が再生されないこと
          expect(audio.play).not.toHaveBeenCalled();
        }
      });

      // 検証：再生されたAudioが1個だけであること
      const playedAudios = audioInstances.filter(
        (audio) => audio.play.mock.calls.length > 0
      );

      expect(playedAudios).toHaveLength(1);
    }
  );
  it('ポン音とドレミ音が独立して管理される', () => {
    // 準備：Audioをモック
    const audioInstances = createAudioMock();

    // 効果音の管理処理を初期化
    const { toggleSound, playSound, playPon, soundEnabled } = useSound();

    // 効果音をONに切り替え
    toggleSound();

    // ランダム値を取得順に設定
    const randomMock = vi
      .spyOn(Math, 'random')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.1)
      .mockReturnValueOnce(0.2)
      .mockImplementation(() => {
        throw new Error('想定外のランダム値取得');
      });

    // 実行：1回目のドレミ音の再生
    playSound();

    // 検証：ドだけが再生されること
    expect(randomMock).toHaveBeenCalledTimes(1);

    audioInstances.forEach((audio) => {
      expect(audio.play).toHaveBeenCalledTimes(
        audio.src === doSoundSrc ? 1 : 0
      );
    });

    // 実行：ポン音を2回連続で再生
    playPon();
    playPon();

    // 検証：ポン音の再生ではランダム値を取得しないこと
    expect(randomMock).toHaveBeenCalledTimes(1);

    // 検証：ポン音が連続再生できること
    audioInstances.forEach((audio) => {
      const expectedCount =
        audio.src === ponSoundSrc ? 2 : audio.src === doSoundSrc ? 1 : 0;

      expect(audio.play).toHaveBeenCalledTimes(expectedCount);
    });

    // 実行：2回目のドレミ音の再生
    playSound();

    // 検証：ポン音を挟んでもドが除外され、
    // レが選択されること
    expect(randomMock).toHaveBeenCalledTimes(3);

    audioInstances.forEach((audio) => {
      const expectedCount =
        audio.src === ponSoundSrc
          ? 2
          : audio.src === doSoundSrc || audio.src === reSoundSrc
            ? 1
            : 0;

      expect(audio.play).toHaveBeenCalledTimes(expectedCount);
    });

    // 検証：効果音がONのままであること
    expect(soundEnabled.value).toBe(true);
  });
  it('効果音をOFFに切り替えるとすべてのAudioが停止する', () => {
    // 準備：Audioをモック
    const audioInstances = createAudioMock();

    // 効果音の管理処理を初期化
    const { soundEnabled, toggleSound, playSound, playPon } = useSound();

    // ドの音が選択されるようにランダム値を固定
    vi.spyOn(Math, 'random').mockReturnValue(0);

    // 実行：効果音をONに切り替え
    toggleSound();

    // 検証：ONに切り替えても停止処理は行われないこと
    expect(soundEnabled.value).toBe(true);

    audioInstances.forEach((audio) => {
      expect(audio.pause).not.toHaveBeenCalled();
    });

    // ドレミ音とポン音を再生
    playSound();
    playPon();

    // 検証：ドとポンだけが再生されていること
    audioInstances.forEach((audio) => {
      const expectedCount =
        audio.src === doSoundSrc || audio.src === ponSoundSrc ? 1 : 0;

      expect(audio.play).toHaveBeenCalledTimes(expectedCount);
    });

    // 各Audioの再生回数を保存
    const beforePlayCounts = audioInstances.map(
      (audio) => audio.play.mock.calls.length
    );

    // 実行：効果音をOFFに切り替え
    toggleSound();

    // 検証：効果音がOFFになること
    expect(soundEnabled.value).toBe(false);

    // 検証：6個すべてのAudioが停止されること
    expect(audioInstances).toHaveLength(6);

    audioInstances.forEach((audio) => {
      expect(audio.pause).toHaveBeenCalledTimes(1);
    });

    // 実行：再び効果音をONに切り替え
    toggleSound();

    // 検証：効果音がONになること
    expect(soundEnabled.value).toBe(true);

    // 検証：停止処理や自動再生が行われないこと
    audioInstances.forEach((audio, index) => {
      expect(audio.pause).toHaveBeenCalledTimes(1);

      expect(audio.play).toHaveBeenCalledTimes(beforePlayCounts[index]);
    });

    // 実行：再び効果音をOFFに切り替え
    toggleSound();

    // 検証：効果音がOFFになること
    expect(soundEnabled.value).toBe(false);

    // 検証：すべてのAudioで再度停止処理が行われること
    audioInstances.forEach((audio, index) => {
      expect(audio.pause).toHaveBeenCalledTimes(2);

      expect(audio.play).toHaveBeenCalledTimes(beforePlayCounts[index]);
    });
  });
  it.each([
    {
      sound: 'ドレミ音',
      kind: 'note',
      expectedSrc: doSoundSrc,
    },
    {
      sound: 'ポン音',
      kind: 'pon',
      expectedSrc: ponSoundSrc,
    },
  ])(
    '効果音の再生に失敗した場合はエラーが出力される： $sound',
    async ({ kind, expectedSrc }) => {
      // 準備：Audioをモック
      const audioInstances = createAudioMock();

      // 効果音の管理処理を初期化
      const { soundEnabled, toggleSound, playSound, playPon } = useSound();

      // 効果音をONに切り替え
      toggleSound();

      // ドの音が選択されるようにランダム値を固定
      vi.spyOn(Math, 'random').mockReturnValue(0);

      // コンソールへのエラー出力をモック
      const errorMock = vi.spyOn(console, 'error').mockImplementation(() => {});

      // 再生失敗時のエラーを用意
      const error = new Error('効果音の再生に失敗しました');

      // 再生対象のAudioを取得
      const targetAudio = audioInstances.find(
        (audio) => audio.src === expectedSrc
      );

      // 再生対象のAudioが存在することを確認
      if (!targetAudio) {
        throw new Error('対象のAudioが見つかりません');
      }

      // 対象のAudioの再生が失敗する状態を再現
      targetAudio.play.mockRejectedValueOnce(error);

      // 実行：対象の効果音を再生
      if (kind === 'note') {
        playSound();
      } else {
        playPon();
      }

      // Promiseのcatch処理が実行されるのを待つ
      await Promise.resolve();

      // 検証：エラー出力が1回だけ行われること
      expect(errorMock).toHaveBeenCalledTimes(1);

      // 検証：発生したエラーが正しく渡されること
      expect(errorMock).toHaveBeenCalledWith(error);

      // 検証：対象のAudioの再生処理が呼び出されること
      expect(targetAudio.play).toHaveBeenCalledTimes(1);

      // 検証：対象外の効果音が再生されないこと
      audioInstances.forEach((audio) => {
        if (audio.src !== expectedSrc) {
          expect(audio.play).not.toHaveBeenCalled();
        }

        // 検証：不要な停止処理が行われないこと
        expect(audio.pause).not.toHaveBeenCalled();
      });

      // 検証：再生に失敗しても効果音がONのままであること
      expect(soundEnabled.value).toBe(true);
    }
  );
});
