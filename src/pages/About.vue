<template>
  <div class="stage">
    <!-- ボールとエフェクトの描画領域 -->
    <canvas ref="canvasRef" class="stage-canvas"></canvas>

    <div class="message_block">
      <div ref="messageEl" class="message" :class="{ show: messageVisible }">
        <p>うごくと、たのしい</p>
        <p>
          そんな体験を作りたくて、<br
            class="sp"
          />このサイトは「遊べるUI」<br />をテーマにしています。
        </p>
        <p>いっぱい さわって あそんでね</p>
      </div>
    </div>

    <button
      class="sound-btn"
      :class="{ on: soundEnabled }"
      @touchstart.stop
      @touchend.stop
      @pointerdown.stop
      @click.stop="toggleSound"
      aria-label="sound toggle"
    >
      <span class="icon">
        <img :src="soundEnabled ? on : off" alt="sound toggle" />
      </span>
    </button>
    <router-link to="/" class="btn"> またぬりえする </router-link>
  </div>
</template>

<script setup lang="ts">
/**
 * 【ボール遊び・総合制御コンポーネント】
 * ボール管理・デモ演出・Canvas描画・ポインター操作・サウンドの
 * 各Composableを統合し、画面全体の状態とゲームループを統括する。
 *
 * NOTE:
 * - ボール配列を各Composableで共有し、状態管理を一元化する。
 * - ポインター操作とボール操作をコールバックで連携させる。
 * - 60fpsを基準に移動量を補正し、端末による移動速度の差を抑える。
 * - フレーム間の経過時間に上限を設け、処理再開時の急激な移動を防ぐ。
 * - アンマウント時にゲームループを停止し、リサイズイベントを解除する。
 */

import { ref, onMounted, onBeforeUnmount } from 'vue';
import { useSound } from '@/composables/about/useSound';
import { useDemo } from '@/composables/about/useDemo';
import { useBalls } from '@/composables/about/useBalls';
import { useCanvas } from '@/composables/about/useCanvas';
import { usePointer } from '@/composables/about/usePointer';
import type { Ball } from '@/types/ballPlay';
import { BASE_FRAME_TIME } from '@/config/balls';
import off from '@/assets/images/about/off.png';
import on from '@/assets/images/about/on.png';

// ==================================================
// リアクティブデータの定義
// ==================================================
// ボール配列を各Composableで共有し、状態管理を一元化する。

const messageVisible = ref<boolean>(false);
const balls = ref<Ball[]>([]);

const { soundEnabled, playSound, playPon, toggleSound } = useSound();

// ==================================================
// デモ関連の関数を取得
// ==================================================
const {
  spawnFirstDemoBall,
  updateFirstDemoBall,
  updateNormalDemoBalls,
  checkAndSpawnNormalDemoBall,
  handleDemoBallRemoved,
} = useDemo(messageVisible, balls);

// ==================================================
// ボール関連の関数を取得
// ==================================================
const {
  effects,
  addBall,
  throwBall,
  removeBallsAt,
  updateBalls,
  updateEffects,
} = useBalls(balls, playSound, playPon, handleDemoBallRemoved);

// ==================================================
// Canvas関連の設定
// ==================================================
const canvasRef = ref<HTMLCanvasElement | null>(null);

const { drawCanvas, resizeCanvas } = useCanvas(canvasRef, balls, effects);

// ==================================================
// ポインター関連の設定
// ==================================================
// ポインター操作とボール操作をコールバックで連携させ、入力処理と状態管理の責務を分離する。

usePointer(canvasRef, {
  onHit: removeBallsAt,
  onTap: addBall,
  onThrow: throwBall,
});

// ==================================================
// ライフサイクル処理
// ==================================================
// アンマウント時にゲームループを停止し、画面遷移後の不要な処理を防ぐためにIDを保持する。

let animationFrameId: number | null = null;

// ==================================================
// フレームレート補正
// ==================================================
// 60fpsを基準に移動量を補正し、端末のフレームレートによる移動速度の差を抑える。

// 基準フレーム時間は balls.ts の共通設定を使用
// 急激な移動を防ぐため、経過時間の上限を設定
const MAX_DELTA_TIME = 1000 / 30;

onMounted(() => {
  window.addEventListener('resize', resizeCanvas);

  // 初回デモボール
  spawnFirstDemoBall();

  // 前回のフレーム時刻
  let previousFrameTime: number | null = null;

  // ゲームループ
  const gameLoop = (currentTime: number) => {
    // 前回のフレームからの経過時間を取得
    const deltaTime =
      previousFrameTime === null
        ? BASE_FRAME_TIME
        : Math.min(currentTime - previousFrameTime, MAX_DELTA_TIME);

    previousFrameTime = currentTime;

    // 60fpsを基準とした移動量の補正倍率
    const frameScale = deltaTime / BASE_FRAME_TIME;

    // 経過時間に応じて各処理を更新
    updateBalls(frameScale);
    updateFirstDemoBall(frameScale);
    updateNormalDemoBalls(frameScale);
    checkAndSpawnNormalDemoBall();

    // エフェクトの状態を更新・削除
    updateEffects();

    // 更新済みのボールとエフェクトを描画
    drawCanvas();

    // 次のフレームを予約し、停止用のIDを保持
    animationFrameId = requestAnimationFrame(gameLoop);
  };

  // ゲームループを開始
  animationFrameId = requestAnimationFrame(gameLoop);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', resizeCanvas);

  // ゲームループの停止
  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
});
</script>
<style lang="scss" scoped>
@use '@/assets/styles/variables' as vars;
@use '@/assets/styles/mixins' as *;
.stage {
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
}
.stage-canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 1;
}
.message_block {
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  pointer-events: none;
  .message {
    font-size: 32px;
    line-height: 2;
    color: rgba(51, 51, 51, 1);
    opacity: 0;
    pointer-events: none;
    text-align: center;
    white-space: pre-line;
    transition: opacity 0.5s ease-in-out;
    &.show {
      opacity: 1;
    }
    &.transparent {
      opacity: 0.65;
      color: rgba(51, 51, 51, 0.75);
    }
  }
}

.sound-btn {
  position: fixed;
  top: 70px;
  right: 20px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: none;
  background: rgba(0, 0, 0, 0.05);
  cursor: pointer;
  z-index: 999;
  display: flex;
  align-items: center;
  justify-content: center;
  .icon {
    position: relative;
  }
  &:hover {
    background: rgba(0, 0, 0, 0.1);
  }
  &:active {
    transform: scale(0.9);
  }
}
@include sp {
  .message_block {
    width: 100%;
    height: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
    .message {
      font-size: vw(20);
      line-height: 2;
      color: #333;
      opacity: 0;
      transition: opacity 0.5s;
      pointer-events: none;
      text-align: center;
      white-space: pre-line;
    }
  }
}

@keyframes effectAnim {
  from {
    transform: scale(1);
    opacity: 1;
  }
  to {
    transform: scale(1.5);
    opacity: 0;
  }
}

.btn {
  position: absolute;
  bottom: 10px;
  left: 10px;
  font-size: 13px;
  line-height: 1;
  color: #5c4028;
  background: #d1b38a;
  padding: 5px 10px;
  border-radius: 20px;
  border: none;
  z-index: 999;
  cursor: pointer;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  &:hover {
    opacity: 0.7;
  }
  @include sp {
    padding: 2vw;
    bottom: 2vw;
    left: 2vw;
    font-size: vw(14);
  }
}
</style>
