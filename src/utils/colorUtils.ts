/**
 * 【カラー変換ユーティリティ】
 * HEX・RGBAの相互変換と、
 * CSS・Canvas用のRGBA文字列の生成を担当する。
 *
 * NOTE:
 * - カラー情報は共通のColor型を使用する。
 * - HEXは#付きの6桁形式を使用する。
 * - HEXへの変換時はAlpha値を含めない。
 * - HEXからRGBAへの変換時はAlpha値を個別に指定できる。
 * - 不正なHEX値はnullを返す。
 * - 変換元のカラー情報は変更しない。
 */

import type { Color } from '@/types/painter';

// --- RGBA → HEX -------------------------------------
export function rgbaToHex(color: Color): string {
  const { r, g, b } = color;

  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// --- HEX → RGBA -------------------------------------
export function hexToRgba(hex: string, alpha: number = 1): Color | null {
  // WHY:
  // - 不正なHEX値によって選択色が破損するのを防ぐ。
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return null;

  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
    a: alpha,
  };
}

// --- RGBA → CSS文字列 -------------------------------
export function rgbaToString(color: Color): string {
  const { r, g, b, a } = color;

  return `rgba(${r},${g},${b},${a})`;
}
