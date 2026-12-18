/**
 * 【ボール・エフェクト管理 Composable】
 * ボールの生成・発射・移動・反射・衝突判定・削除と、
 * エフェクトの生成・更新・削除を管理する。
 *
 * NOTE:
 * - 通常ボール追加時に個数上限を適用し、古いボールから削除する。
 * - デモボールの移動や演出状態の管理はuseDemoに委譲する。
 * - ボールの移動量はframeScaleによって補正する。
 * - エフェクトは生成時刻からの経過時間に基づいて管理する。
 * - 描画処理はuseCanvasに委譲し、状態管理と描画の責務を分離する。
 */

import { ref, type Ref } from 'vue';
import type { Ball, Effect } from '@/types/ballPlay';
import {
  BALL_SIZE,
  COLORS,
  BASE_FRAME_TIME,
  BALL_MIN_SPEED,
  BALL_SPEED_RANGE,
} from '@/config/balls';

export function useBalls(
  balls: Ref<Ball[]>,
  playSound: () => void,
  playPon: () => void,
  onDemoBallRemoved: (ball: Ball) => void
) {
  const effects: Ref<Effect[]> = ref([]);

  // ==================================================
  // ボール関連の設定
  // ==================================================
  // 動作調整に使用する設定値を一箇所で管理する。

  // 通常ボール追加時の個数上限
  const MAX_BALLS = 20;

  // フリック時の発射速度の補正係数
  const THROW_SPEED_FACTOR = 0.08;

  // ヒット済みボールの最大寿命（60fps換算）
  const HIT_LIFE_LIMIT = 15;

  // ID管理
  let id = 0;

  // ==================================================
  // ボール生成
  // ==================================================

  const addBall = (x: number, y: number) => {
    playSound();

    while (balls.value.length >= MAX_BALLS) balls.value.shift();

    // ランダムな移動方向と速度
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * BALL_SPEED_RANGE + BALL_MIN_SPEED;

    balls.value.push({
      id: id++,
      type: 'target',
      x: x - BALL_SIZE / 2,
      y: y - BALL_SIZE / 2,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      scale: 1,
      hit: false,
    });
  };

  // ==================================================
  // ボール発射
  // ==================================================
  const throwBall = (x: number, y: number, dx: number, dy: number) => {
    balls.value.push({
      id: id++,
      type: 'shot',
      x: x - BALL_SIZE / 2,
      y: y - BALL_SIZE / 2,
      color: '#ffffff',
      vx: dx * THROW_SPEED_FACTOR,
      vy: dy * THROW_SPEED_FACTOR,
      scale: 1,
      hit: false,
    });
  };

  // ==================================================
  // エフェクト管理
  // ==================================================
  // エフェクトの生成・更新・削除を一元管理し、描画処理と状態管理の責務を分離する。
  // タイマーに依存せず生成時刻からの経過時間で管理することで、
  // フレームレートによる演出速度の差を抑える。

  // エフェクトの最大表示時間（ms）
  const EFFECT_DURATION = 300;

  // 基準フレームごとの半径の拡大量
  const EFFECT_RADIUS_STEP = 2;

  // 基準フレームごとの不透明度の減少量
  const EFFECT_ALPHA_STEP = 0.05;

  // エフェクト生成
  const spawnEffect = (x: number, y: number) => {
    effects.value.push({
      id: id++,
      x,
      y,
      radius: 0,
      alpha: 1,
      color: '#ffffff',
      createdAt: performance.now(),
    });
  };

  // エフェクトの更新・削除
  const updateEffects = (): void => {
    // エフェクトが存在しない場合は処理を省略
    if (effects.value.length === 0) return;

    const now = performance.now();

    effects.value = effects.value.filter((eff) => {
      // 生成からの経過時間を取得
      const elapsed = now - eff.createdAt;

      // 表示時間を過ぎたエフェクトを削除
      if (elapsed >= EFFECT_DURATION) return false;

      // balls.ts の共通設定を使用
      const elapsedFrames = elapsed / BASE_FRAME_TIME;

      // 経過時間に応じて半径を拡大
      eff.radius = EFFECT_RADIUS_STEP * elapsedFrames;

      // 経過時間に応じて不透明度を減少
      eff.alpha = Math.max(0, 1 - EFFECT_ALPHA_STEP * elapsedFrames);

      return eff.alpha > 0;
    });
  };

  // ==================================================
  // ボール削除
  // ==================================================
  // ボール削除とデモ演出の責務を分離するため、デモボール削除時の状態更新はuseDemoに委譲する。

  const removeBall = (ballId: number | string) => {
    const removedBall = balls.value.find((b) => b.id === ballId);
    if (!removedBall || removedBall.hit) return;

    removedBall.hit = true;

    spawnEffect(removedBall.x + BALL_SIZE / 2, removedBall.y + BALL_SIZE / 2);

    playPon();

    balls.value = balls.value.filter((b) => b.id !== ballId);

    // デモボールの削除を useDemo に通知
    if (removedBall.isDemo) {
      onDemoBallRemoved(removedBall);
    }
  };

  // ==================================================
  // メイン更新
  // ==================================================
  // フレーム間の経過時間に応じて移動量を補正し、端末による移動速度の差を抑える。

  const updateBalls = (frameScale: number): void => {
    balls.value.forEach((b) => {
      // デモボールの移動は useDemo で管理するため除外
      if (b.isDemo) return;

      // 経過時間に応じたボールの位置更新
      b.x += b.vx * frameScale;
      b.y += b.vy * frameScale;

      // 投げたボールとターゲットの衝突判定
      if (b.type === 'shot') {
        balls.value.forEach((target) => {
          // ここで isDemo ボールは無視
          if (
            target.type === 'target' &&
            !target.hit &&
            !target.isDemo &&
            hitTest(b, target)
          ) {
            playPon();

            // 衝突した2つのボールの中心間の中点にエフェクトを生成
            const midX = (b.x + target.x) / 2 + BALL_SIZE / 2;
            const midY = (b.y + target.y) / 2 + BALL_SIZE / 2;
            spawnEffect(midX, midY);

            target.hit = true;
            b.hit = true;

            // ボール削除
            balls.value = balls.value.filter(
              (ball) => ball.id !== target.id && ball.id !== b.id
            );
          }
        });
      }

      // 壁で反射（ターゲットボールのみ、デモボールは除外）
      if (b.type === 'target' && !b.isDemo) {
        if (b.x < 0) {
          b.x = 0;
          b.vx = Math.abs(b.vx);
        } else if (b.x + BALL_SIZE > window.innerWidth) {
          b.x = window.innerWidth - BALL_SIZE;
          b.vx = -Math.abs(b.vx);
        }

        if (b.y < 0) {
          b.y = 0;
          b.vy = Math.abs(b.vy);
        } else if (b.y + BALL_SIZE > window.innerHeight) {
          b.y = window.innerHeight - BALL_SIZE;
          b.vy = -Math.abs(b.vy);
        }
      }
    });

    // 寿命を超えたヒット済みボールと画面外の発射ボールを削除
    balls.value = balls.value.filter((b) => {
      if (b.hit) {
        // 経過時間に応じて寿命を更新
        b.life = (b.life ?? 0) + frameScale;
        return b.life <= HIT_LIFE_LIMIT;
      }
      if (b.type === 'shot') {
        if (
          b.x + BALL_SIZE < 0 ||
          b.x - BALL_SIZE > window.innerWidth ||
          b.y + BALL_SIZE < 0 ||
          b.y - BALL_SIZE > window.innerHeight
        )
          return false;
      }

      return true;
    });
  };

  const hitTest = (a: Ball, b: Ball) => {
    const ax = a.x + BALL_SIZE / 2;
    const ay = a.y + BALL_SIZE / 2;
    const bx = b.x + BALL_SIZE / 2;
    const by = b.y + BALL_SIZE / 2;
    return Math.hypot(ax - bx, ay - by) < BALL_SIZE;
  };

  // ==================================================
  // ボールのタップ判定
  // ==================================================
  // 当たり判定と削除処理を一元管理し、効果音やエフェクトの重複発生を防ぐ。

  const removeBallsAt = (x: number, y: number): boolean => {
    let hitBall = false;

    balls.value.forEach((ball) => {
      const cx = ball.x + BALL_SIZE / 2;
      const cy = ball.y + BALL_SIZE / 2;

      if (Math.hypot(cx - x, cy - y) < BALL_SIZE / 2) {
        removeBall(ball.id);
        hitBall = true;
      }
    });

    return hitBall;
  };

  // ==================================================
  // 戻り値
  // ==================================================
  return {
    balls,
    effects,
    addBall,
    throwBall,
    removeBall,
    removeBallsAt,
    updateBalls,
    spawnEffect,
    updateEffects,
    hitTest,
  };
}
