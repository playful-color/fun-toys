/**
 * 【ボール遊び・共通設定】
 * ボールサイズ・基準フレームレート・移動速度・カラーパレットなど、
 * ボール遊びで使用する共通設定値を管理する。
 *
 * NOTE:
 * - 複数のComposableで使用する設定値を一元管理し、調整時の不整合を防ぐ。
 * - BASE_FRAME_TIMEは移動量やエフェクトの時間補正に使用する。
 * - COLORSからBallColor型を導出し、設定値と型定義の整合性を維持する。
 */

export const BALL_SIZE = 60 as const;

// ==================================================
// 共通設定
// ==================================================
// 複数のComposableで使用する設定値を一元管理し、調整時の不整合を防ぐ。

// 基準フレームレート
export const BASE_FPS = 60;

// 基準フレーム時間（ms）
export const BASE_FRAME_TIME = 1000 / BASE_FPS;

// カラーボールの最低速度
export const BALL_MIN_SPEED = 0.5;

// カラーボールのランダム速度の変動幅
export const BALL_SPEED_RANGE = 1.5;

export const COLORS = [
  '#F2A5A0',
  '#F7C8A0',
  '#F5E29F',
  '#CDE6A6',
  '#A7C4F2',
  '#C7A7F2',
  '#E2A6C8',
  '#D1B38A',
  '#B7B7B7',
  '#A97B5B',
] as const;

export type BallColor = (typeof COLORS)[number];
