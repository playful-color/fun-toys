/**
 * 【ボール遊び・型定義】
 * ボールの物理状態・ライフサイクル・種別と、
 * エフェクトの状態を表す共通データモデルを定義する。
 *
 * NOTE:
 * - BallBaseでボールの共通属性を定義する。
 * - typeを判別子とするUnion型によって、通常ボールと発射ボールを区別する。
 * - デモ演出や終了判定に使用する属性はオプショナルプロパティとして管理する。
 * - Effectは描画に必要な属性と、経過時間の算出に使用する生成時刻を保持する。
 */

// すべてのボール（標的・発射弾）のベースとなる共通の物理・ライフサイクル状態モデル
export type BallBase = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  hit: boolean;
  life?: number;
  isDemo?: boolean;
  isFirst?: boolean;
  exitTime?: number;
};

// 的（ターゲット）モデル：ゲーム内の標的オブジェクトとして識別される個別のボール属性
export type TargetBall = BallBase & {
  type: 'target';
  color: string;
};

// 発射弾（ショット）モデル：ユーザーが操作やフリックで撃ち出した弾オブジェクトとして識別される個別のボール属性
export type ShotBall = BallBase & {
  type: 'shot';
  color: string;
};

// 物理演算や描画ループで一括管理するための、すべてのボールオブジェクト（標的 / 発射弾）を包括する統合Union型
export type Ball = TargetBall | ShotBall;

// ボール削除・衝突時に生成される円形エフェクトの状態モデル
export interface Effect {
  id: number;
  x: number;
  y: number;
  radius: number;
  alpha: number;
  color: string;
  createdAt: number; // エフェクトの生成時刻
}
