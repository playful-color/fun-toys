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
  // 修正内容：
  // ボールの個数制限、発射速度、寿命の設定を定数化。
  //
  // 改善効果：
  // ・設定値の意味を明確化
  // ・今後の動作調整を容易にする
  //
  // 既存機能への影響：
  // 設定値および計算方法に変更なし。
  // ==================================================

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
  // 修正内容：
  // 速度設定を定数化し、不要な型アサーションを削除。
  //
  // 改善効果：
  // ・設定値の管理を容易にする
  // ・TypeScriptによる型チェックを有効に活用
  //
  // 既存機能への影響：
  // ボールの生成条件、速度、色、個数制限に変更なし。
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
  // 修正内容：
  // エフェクトの生成・更新・削除を useBalls に集約。
  // setTimeout による削除処理を廃止し、
  // 生成時刻からの経過時間で一元管理する。
  //
  // 改善効果：
  // ・エフェクトの削除処理の重複を解消
  // ・不要なタイマー処理を削減
  // ・配列処理中の要素削除による処理漏れを防止
  // ・フレームレートによる演出速度の差を軽減
  // ・描画処理と状態管理の責務を分離
  //
  // 既存機能への影響：
  // エフェクトの色・形・発生位置・発生条件は変更なし。
  // 表示時間は従来の300msを維持。
  // 拡大とフェードアウトも従来の60fps相当を基準とする。
  // 効果音とエフェクトの同時発生も維持。
  // ==================================================
  // エフェクトの最大表示時間（ms）
  const EFFECT_DURATION = 300;

  // 基準フレームごとの半径の拡大量
  const EFFECT_RADIUS_STEP = 2;

  // 基準フレームごとの透明度の減少量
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

      // 経過時間に応じて透明度を減少
      eff.alpha = Math.max(0, 1 - EFFECT_ALPHA_STEP * elapsedFrames);

      return eff.alpha > 0;
    });
  };

  // ==================================================
  // ボール削除
  // ==================================================
  // 修正内容：
  // デモボール削除時の処理を useDemo に委譲する。
  //
  // 改善効果：
  // ・デモの状態管理の重複を解消
  // ・削除済みデモボールの状態が残る問題を防止
  // ・ボール削除とデモ演出の責務を分離
  //
  // 既存機能への影響：
  // ボールの削除、効果音、エフェクトは従来どおり。
  // ==================================================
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
  // 修正内容：
  // ボールの移動量に frameScale を適用。
  //
  // 改善効果：
  // ・フレームレートによる移動速度の差を軽減
  // ・異なる端末でも移動速度を安定化
  //
  // 既存機能への影響：
  // 60fpsでの移動速度を維持。
  // 壁での反射や衝突判定の条件は変更なし。
  // ==================================================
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

            // 衝突地点の中間にエフェクトを出す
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

    // hit済みや画面外のボールを削除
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
  // 修正内容：
  // useCanvas にあったボールの当たり判定を
  // useBalls に移動。
  //
  // 改善効果：
  // ・描画処理とボール操作を分離
  // ・ボールの判定・削除処理を一元管理
  // ・効果音とエフェクトの重複処理を防止
  //
  // 既存機能への影響：
  // 当たり判定の範囲、削除条件、
  // 効果音とエフェクトの同時発生を維持。
  // ==================================================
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
