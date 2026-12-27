/**
 * 【デモ演出管理 Composable】
 * 初回・通常デモボールの生成と移動、メッセージ表示、
 * ボールの放射状散布など、遊び方を伝える導入演出を管理する。
 *
 * NOTE:
 * - PCでは横方向、スマートフォンでは縦方向のデモ演出を行う。
 * - 初回デモボールの移動に合わせてメッセージの表示・透過を制御する。
 * - 最初にデモボールが削除されたときだけ8個のボールを散布する。
 * - 表示中のボールがなくなってから一定時間経過すると通常デモを開始する。
 * - 従来の移動量と演出タイミングを維持しながらフレーム補正を適用する。
 *
 * TODO:
 * - ボールのID生成方法を統一し、IDの重複を防止する。
 * - 画面サイズ変更時の端末判定とデモ演出の整合性を確保する。
 */

import { ref, type Ref } from 'vue';
import type { Ball } from '@/types/ballPlay';
import {
  BALL_SIZE,
  COLORS,
  BALL_MIN_SPEED,
  BALL_SPEED_RANGE,
} from '@/config/balls';

export function useDemo(messageVisible: Ref<boolean>, balls: Ref<Ball[]>) {
  // ==================================================
  // デモ関連の設定
  // ==================================================
  // デモ演出の速度・待機時間・散布数などの調整値を一元管理する。

  // PC・スマホの判定基準
  const MOBILE_BREAKPOINT = 768;

  // ボールがなくなってからデモが出現するまでの時間（ms）
  const EMPTY_DELAY = 3000;

  // デモボールの終了判定時間（ms）
  const DEMO_EXIT_TIMEOUT = 500;

  // 初回デモの移動速度
  const FIRST_DEMO_PC_SPEED = 6;
  const FIRST_DEMO_MOBILE_SPEED = 3;

  // メッセージ付近での減速時の速度
  const FIRST_DEMO_SLOW_SPEED = 1;

  // 通常デモボールの基準速度
  const NORMAL_DEMO_SPEED = 2;

  // 従来の2回分の移動量を維持する補正倍率
  const NORMAL_DEMO_MOVE_FACTOR = 2;

  // 初回の散布ボール数
  const DEMO_SCATTER_COUNT = 8;

  // デモの状態管理
  const demoPlayed = ref(false);
  let emptySince: number | null = null;
  let firstDemoBall: Ball | null = null;

  const isPC = window.innerWidth > MOBILE_BREAKPOINT;

  // ==================================================
  // 初回デモボール生成
  // ==================================================
  const spawnFirstDemoBall = () => {
    const messageEl = document.querySelector('.message');
    if (!messageEl) return;
    const rect = messageEl.getBoundingClientRect();

    const y = isPC
      ? rect.top + rect.height / 2 - BALL_SIZE / 2
      : window.innerHeight - BALL_SIZE;
    const x = isPC ? -BALL_SIZE : window.innerWidth / 2 - BALL_SIZE / 2;

    const ball: Ball = {
      id: Date.now(),
      x,
      y,
      vx: 0,
      vy: 0,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      scale: 1,
      hit: false,
      isDemo: true,
      isFirst: true,
      type: 'target',
    };

    firstDemoBall = ball;
    balls.value.push(ball);
  };

  // ==================================================
  // メッセージ透過
  // ==================================================
  const setMessageTransparency = (isTransparent: boolean) => {
    const messageEl = document.querySelector('.message');
    if (!messageEl) return;
    if (isTransparent) messageEl.classList.add('transparent');
    else messageEl.classList.remove('transparent');
  };

  setMessageTransparency(true);

  // ==================================================
  // デモボール削除時の処理
  // ==================================================
  // 初回デモボールが途中で削除された場合も、メッセージを表示して初回演出を終了する。
  // ボールの散布は、最初にデモボールが削除されたときだけ行う。

  const handleDemoBallRemoved = (ball: Ball) => {
    if (!ball.isDemo) return;

    // 初回デモボールが削除された場合は管理状態を解除
    if (firstDemoBall?.id === ball.id) {
      firstDemoBall = null;

      // メッセージが表示されないままになることを防止
      messageVisible.value = true;
      setMessageTransparency(true);
    }

    // 最初にデモボールを消したときだけ四方散布
    if (!demoPlayed.value) {
      demoPlayed.value = true;
      spawnDemoScatter(ball.x, ball.y);
    }
  };

  // ==================================================
  // 初回デモボール更新
  // ==================================================
  // WHY: 従来の移動量と演出タイミングを維持するため、
  // 速度変更前の移動量を考慮してメッセージとの重なりを判定し、
  // 速度変更後の移動量を加えた最終座標を反映する。

  const updateFirstDemoBall = (frameScale: number) => {
    if (!firstDemoBall) return;

    const b = firstDemoBall;

    // 経過時間に応じた移動量を計算
    const isOnStage = balls.value.some((ball) => ball.id === b.id);

    let x = b.x + (isOnStage ? b.vx * frameScale : 0);
    let y = b.y + (isOnStage ? b.vy * frameScale : 0);

    const messageEl = document.querySelector('.message');

    if (!messageEl) {
      b.x = x;
      b.y = y;
      return;
    }

    const rect = messageEl.getBoundingClientRect();
    const left = rect.left;
    const right = rect.right;
    const top = rect.top + window.scrollY;
    const bottom = rect.bottom + window.scrollY;

    // メッセージとの重なり判定
    let isInsideMessage = false;

    const isMobile = window.innerWidth <= MOBILE_BREAKPOINT;

    if (!isMobile) {
      // PC：横方向に移動
      y = window.innerHeight / 2 - BALL_SIZE / 2;

      if (
        x + BALL_SIZE >= left &&
        x <= right &&
        y + BALL_SIZE >= top &&
        y <= bottom
      ) {
        isInsideMessage = true;
        messageVisible.value = true;
      }

      // ボールの右端がメッセージの右端を越えたら透過
      if (x + BALL_SIZE > right) {
        messageEl.classList.add('transparent');
      }

      // メッセージ付近で減速
      b.vx = isInsideMessage ? FIRST_DEMO_SLOW_SPEED : FIRST_DEMO_PC_SPEED;

      b.vy = 0;
    } else {
      // スマホ：縦方向に移動
      x = window.innerWidth / 2 - BALL_SIZE / 2;

      if (y + BALL_SIZE >= top && y <= top + BALL_SIZE) {
        isInsideMessage = true;
        messageVisible.value = true;
      }

      // メッセージ通過後に透過
      if (y + BALL_SIZE < top - BALL_SIZE) {
        messageEl.classList.add('transparent');
      }

      // メッセージ付近で減速
      b.vy = isInsideMessage
        ? -FIRST_DEMO_SLOW_SPEED
        : -FIRST_DEMO_MOBILE_SPEED;

      b.vx = 0;
    }

    // 速度変更後の移動量にもフレーム補正を適用
    updateBallPosition(
      b,
      isMobile,
      x + b.vx * frameScale,
      y + b.vy * frameScale
    );

    // 画面外に出たボールの終了判定
    if (
      b.x + BALL_SIZE < 0 ||
      b.x > window.innerWidth ||
      b.y + BALL_SIZE < 0 ||
      b.y > window.innerHeight
    ) {
      if (!b.exitTime) b.exitTime = Date.now();

      if (b.exitTime && Date.now() - b.exitTime > DEMO_EXIT_TIMEOUT) {
        b.hit = true;
        firstDemoBall = null;
        emptySince = Date.now();
      }
    }
  };

  // ==================================================
  // 四方散布
  // ==================================================
  const spawnDemoScatter = (x: number, y: number) => {
    for (let i = 0; i < DEMO_SCATTER_COUNT; i++) {
      // 散布するボールの移動方向を等角度間隔で設定
      const angle = ((Math.PI * 2) / DEMO_SCATTER_COUNT) * i;

      // 通常のカラーボールと共通の速度設定
      const speed = Math.random() * BALL_SPEED_RANGE + BALL_MIN_SPEED;
      const newBall: Ball = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        type: 'target',
        x,
        y,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        scale: 1,
        hit: false,
      };
      balls.value.push(newBall);
    }
  };

  // ==================================================
  // 通常デモボール生成
  // ==================================================
  const spawnNormalDemoBall = () => {
    const y = isPC
      ? window.innerHeight / 2 - BALL_SIZE / 2
      : window.innerHeight - BALL_SIZE;
    const x = isPC ? -BALL_SIZE : window.innerWidth / 2 - BALL_SIZE / 2;

    // PCは横方向、スマホは縦方向に移動
    const vx = isPC ? NORMAL_DEMO_SPEED : 0;
    const vy = isPC ? 0 : -NORMAL_DEMO_SPEED;

    const ball: Ball = {
      id: Date.now(),
      x,
      y,
      vx,
      vy,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      scale: 1,
      hit: false,
      isDemo: true,
      isFirst: false,
      type: 'target',
    };

    balls.value.push(ball);
  };

  // ==================================================
  // デモボールの位置更新
  // ==================================================
  // 計算済みの移動先を反映し、終了判定に使用する時刻の記録を共通化する。

  const updateBallPosition = (
    b: Ball,
    isMobile: boolean,
    nextX: number,
    nextY: number
  ) => {
    // 移動先の座標を反映
    b.x = nextX;
    b.y = nextY;

    // PCでは画面右端、スマホでは画面上端への到達時刻を記録
    if (!isMobile) {
      if (b.x >= window.innerWidth && !b.exitTime) b.exitTime = Date.now();
    } else {
      if (b.y <= 0 && !b.exitTime) b.exitTime = Date.now();
    }
  };

  // ==================================================
  // 通常デモボール更新
  // ==================================================
  // フレーム間の経過時間に応じて移動量を補正し、デモ演出速度の差を抑える。

  const updateNormalDemoBalls = (frameScale: number) => {
    const isMobile = window.innerWidth <= MOBILE_BREAKPOINT;

    balls.value.forEach((b) => {
      if (!b.isDemo || b.isFirst) return;

      // 従来の移動量を維持しつつフレーム補正を適用
      updateBallPosition(
        b,
        isMobile,
        b.x + b.vx * NORMAL_DEMO_MOVE_FACTOR * frameScale,
        b.y + b.vy * NORMAL_DEMO_MOVE_FACTOR * frameScale
      );

      // 終了判定用の時刻を記録してから一定時間が経過したら終了
      if (b.exitTime) {
        if (Date.now() - b.exitTime > DEMO_EXIT_TIMEOUT) {
          b.hit = true;
        }
      }
    });

    balls.value = balls.value.filter((b) => !b.hit);
  };

  const checkAndSpawnNormalDemoBall = () => {
    if (!firstDemoBall) {
      const hasVisible = balls.value.some((b) => !b.hit);
      if (!hasVisible) {
        if (!emptySince) emptySince = Date.now();
        else if (Date.now() - emptySince >= EMPTY_DELAY) {
          spawnNormalDemoBall();
          emptySince = null;
        }
      } else emptySince = null;
    }
  };

  // ==================================================
  // 戻り値
  // ==================================================
  return {
    demoPlayed,
    spawnFirstDemoBall,
    handleDemoBallRemoved,
    updateFirstDemoBall,
    spawnDemoScatter,
    spawnNormalDemoBall,
    updateNormalDemoBalls,
    checkAndSpawnNormalDemoBall,
  };
}
