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
  // 修正内容：
  // デモの速度、待機時間、散布数などを定数化。
  //
  // 改善効果：
  // ・設定値の意味を明確化
  // ・デモ演出の調整を容易にする
  // ・同じ設定値の重複を解消
  //
  // 既存機能への影響：
  // デモの速度、生成条件、演出タイミングに変更なし。
  // ==================================================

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
  // 修正内容：
  // デモボール削除時の状態更新と四方散布を一元管理。
  //
  // 改善効果：
  // ・削除済みの初回デモボールの更新処理を防止
  // ・通常デモボールの自動生成を正常化
  // ・不要な requestAnimationFrame を削減
  //
  // 既存機能への影響：
  // 最初にデモボールを消した際の8個のボール散布は維持。
  // 初回デモボールを途中で消した場合は、
  // メッセージを表示して初回演出を終了する。
  // ==================================================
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
  // 修正内容：
  // 2回に分かれていた座標更新を useDemo 内で計算し、
  // 最終的な移動先の座標を反映する方式に変更。
  //
  // 改善効果：
  // ・移動処理の重複を解消
  // ・初回デモボールの移動管理を一元化
  // ・速度変更時の処理順序を維持
  //
  // 既存機能への影響：
  // 従来の移動量、減速、メッセージの表示判定を維持。
  // ==================================================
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

      // メッセージ通過後に透過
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
      // 散布するボールを等間隔の方向に配置
      const angle = ((Math.PI * 2) / DEMO_SCATTER_COUNT) * i;

      // 通常のカラーボールと共通の速度設定
      const speed = Math.random() * BALL_SPEED_RANGE + BALL_MIN_SPEED;
      const newBall: Ball = {
        id: Date.now() + Math.floor(Math.random() * 1000), // number にする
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
  // 修正内容：
  // デモボールの移動処理を useDemo に集約し、
  // 計算済みの移動先座標を反映する方式に変更。
  //
  // 改善効果：
  // ・移動処理の重複を解消
  // ・不要な座標更新を削減
  // ・デモボールの移動管理を一元化
  //
  // 既存機能への影響：
  // 従来の移動量を維持することで、
  // デモボールの速度や演出タイミングを維持する。
  // ==================================================
  const updateBallPosition = (
    b: Ball,
    isMobile: boolean,
    nextX: number,
    nextY: number
  ) => {
    // 移動先の座標を反映
    b.x = nextX;
    b.y = nextY;

    // 画面外への移動判定
    if (!isMobile) {
      if (b.x >= window.innerWidth && !b.exitTime) b.exitTime = Date.now();
    } else {
      if (b.y <= 0 && !b.exitTime) b.exitTime = Date.now();
    }
  };

  // ==================================================
  // 通常デモボール更新
  // ==================================================
  // 修正内容：
  // デモボールの移動量に frameScale を適用。
  //
  // 改善効果：
  // ・端末によるデモボールの移動速度の差を軽減
  // ・デモ演出の所要時間を安定化
  //
  // 既存機能への影響：
  // 60fpsでの従来の移動速度を維持。
  // デモの生成条件や終了条件は変更なし。
  // ==================================================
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

      // 画面外への移動後、一定時間が経過したら終了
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
