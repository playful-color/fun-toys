import { describe, it, expect } from 'vitest';
import { rgbaToHex, hexToRgba, rgbaToString } from '@/utils/colorUtils';

describe('カラー変換ユーティリティ', () => {
  describe('rgbaToHex', () => {
    it('RGBAを6桁のHEXに変換できる', () => {
      expect(rgbaToHex({ r: 242, g: 165, b: 160, a: 1 })).toBe('#f2a5a0');
    });

    it('1桁の16進数をゼロ埋めできる', () => {
      expect(rgbaToHex({ r: 0, g: 5, b: 15, a: 1 })).toBe('#00050f');
    });

    it.each([
      { r: 0, g: 0, b: 0, a: 1, hex: '#000000' },
      { r: 255, g: 255, b: 255, a: 1, hex: '#ffffff' },
    ])('RGBの境界値を変換できる: $hex', ({ hex, ...color }) => {
      expect(rgbaToHex(color)).toBe(hex);
    });

    it.each([0, 0.5, 1])('HEXへの変換にAlpha値を含めない: %s', (a) => {
      expect(rgbaToHex({ r: 255, g: 0, b: 0, a })).toBe('#ff0000');
    });

    it('変換元のカラー情報を変更しない', () => {
      const color = { r: 242, g: 165, b: 160, a: 0.5 };
      const original = { ...color };

      rgbaToHex(color);

      expect(color).toEqual(original);
    });
  });

  describe('hexToRgba', () => {
    it('HEXをRGBAに変換できる', () => {
      expect(hexToRgba('#f2a5a0')).toEqual({
        r: 242,
        g: 165,
        b: 160,
        a: 1,
      });
    });

    it('大文字のHEXにも対応する', () => {
      expect(hexToRgba('#F2A5A0')).toEqual({
        r: 242,
        g: 165,
        b: 160,
        a: 1,
      });
    });

    it.each([0, 0.5, 1])('指定したAlpha値を保持する: %s', (a) => {
      expect(hexToRgba('#ff0000', a)).toEqual({
        r: 255,
        g: 0,
        b: 0,
        a,
      });
    });

    it.each([
      '',
      'ff0000',
      '#fff',
      '#fffffff',
      '#ff000080',
      '#gg0000',
      '#12345',
    ])('不正または非対応のHEXはnullを返す: "%s"', (hex) => {
      expect(hexToRgba(hex)).toBeNull();
    });
  });

  describe('rgbaToString', () => {
    it.each([0, 0.5, 1])('Alpha値を含むRGBA文字列を生成できる: %s', (a) => {
      expect(rgbaToString({ r: 255, g: 128, b: 0, a })).toBe(
        `rgba(255,128,0,${a})`
      );
    });

    it('変換元のカラー情報を変更しない', () => {
      const color = { r: 255, g: 128, b: 0, a: 0.5 };
      const original = { ...color };

      rgbaToString(color);

      expect(color).toEqual(original);
    });
  });

  describe('相互変換', () => {
    it('HEXを経由して元のRGBAに戻せる', () => {
      const color = { r: 242, g: 165, b: 160, a: 0.5 };

      const hex = rgbaToHex(color);

      expect(hexToRgba(hex, color.a)).toEqual(color);
    });
  });
});
