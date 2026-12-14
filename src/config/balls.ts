export const BALL_SIZE = 60 as const;

// ==================================================
// 共通設定
// ==================================================
// 修正内容：
// 複数のファイルで使用している設定を定数化。
//
// 改善効果：
// ・設定値の重複を解消
// ・速度調整や設定変更時の修正漏れを防止
//
// 既存機能への影響：
// 設定値は従来と同じため、動作に変更なし。
// ==================================================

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
