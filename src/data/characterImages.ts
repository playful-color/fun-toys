/**
 * 【キャラクター画像データ】
 * ぬり絵で使用する線画画像を端末別に管理する。
 *
 * NOTE:
 * - PC用とモバイル用の画像をそれぞれ配列として定義する。
 * - 画像の選択・読み込み・切り替えはuseCharacterImage側で行う。
 *
 * TODO:
 * - 現在の年月に応じた線画画像セットの自動切り替え。
 */

import pcA from '@/assets/images/painter/12/2026_12a_pc.png';
import pcB from '@/assets/images/painter/12/2026_12b_pc.png';
import pcC from '@/assets/images/painter/12/2026_12c_pc.png';
import spA from '@/assets/images/painter/12/2026_12a_sp.png';
import spB from '@/assets/images/painter/12/2026_12b_sp.png';
import spC from '@/assets/images/painter/12/2026_12c_sp.png';

// 文字列配列として明示的に型注釈
export const pcImages: string[] = [pcA, pcB, pcC];
export const spImages: string[] = [spA, spB, spC];
