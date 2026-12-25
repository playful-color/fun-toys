<template>
  <dialog
    ref="dialogRef"
    class="character-switch-dialog"
    aria-labelledby="character-switch-message"
    @cancel.prevent="emit('cancel')"
    @touchstart="guardMultiTouch"
    @touchmove="guardMultiTouch"
    @touchend="guardMultiTouch"
    @touchcancel="guardMultiTouch"
  >
    <p id="character-switch-message" class="message" tabindex="-1" autofocus>
      いまぬってるぬりえがきえちゃうよ？<br />
      あたらしいぬりえにする？
    </p>

    <div class="choices">
      <button
        type="button"
        class="choice cancel-choice"
        @click="emit('cancel')"
      >
        <img :src="currentThumbnail" alt="" />
        <span>やっぱやめる</span>
      </button>

      <button
        type="button"
        class="choice confirm-choice"
        @click="emit('confirm')"
      >
        <img :src="nextThumbnail" alt="" />
        <span>する</span>
      </button>
    </div>
  </dialog>
</template>

<script setup lang="ts">
/**
 * 【ぬり絵切り替え確認ダイアログ】
 * 現在のぬり絵と次のぬり絵のサムネイルを表示し、
 * 切り替えの確認・キャンセル操作を受け付ける。
 *
 * NOTE:
 * - サムネイルとラベルを一つのボタンとして扱う。
 * - ダイアログ外側のタップでは閉じない。
 * - 線画の選択・描画履歴・保存処理は親側に委譲する。
 * - 親側でコンポーネントの表示・非表示を管理する。
 * - 複数指での同時操作による誤った選択を防止する。
 */

import { ref, onMounted, onBeforeUnmount } from 'vue';

defineProps<{
  currentThumbnail: string;
  nextThumbnail: string;
}>();

const emit = defineEmits<{
  (e: 'cancel'): void;
  (e: 'confirm'): void;
}>();

const dialogRef = ref<HTMLDialogElement | null>(null);

// --- 複数指による誤操作の防止 -----------------------

let multiTouchSequence = false;

// WHY:
// - 複数の指で左右の選択肢に同時に触れた場合、
//   すべての指を離すまで選択操作を成立させない。
const guardMultiTouch = (e: TouchEvent): void => {
  if (e.touches.length > 1) {
    multiTouchSequence = true;
  }

  if (!multiTouchSequence) return;

  if (e.cancelable) {
    e.preventDefault();
  }

  if (e.touches.length === 0) {
    multiTouchSequence = false;
  }
};

onMounted(() => {
  dialogRef.value?.showModal();
});

onBeforeUnmount(() => {
  dialogRef.value?.close();
});
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as vars;

.character-switch-dialog {
  box-sizing: border-box;
  position: fixed;
  inset: 0;
  width: calc(100% - 24px);
  max-width: 540px;
  max-height: calc(100vh - 24px);
  max-height: calc(100dvh - 24px);
  margin: auto;
  padding: clamp(12px, 4vw, 24px);
  overflow: auto;
  border: none;
  border-radius: 20px;
  background: #fff;
  color: #444;
  font-family: vars.$yomogi;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.15);

  &::backdrop {
    background: rgba(0, 0, 0, 0.35);
  }
}

.message {
  margin: 0 0 20px;
  text-align: center;
  font-size: clamp(14px, 3.8vw, 20px);
  font-weight: bold;
  line-height: 1.7;

  &:focus {
    outline: none;
  }
}

.choices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(8px, 3vw, 16px);
}

.choice {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  min-width: 0;
  padding: 10px;
  border: 2px solid;
  border-radius: 14px;
  color: #444;
  font-family: inherit;
  font-size: clamp(14px, 3.8vw, 18px);
  font-weight: bold;
  cursor: pointer;
  touch-action: manipulation;

  img {
    display: block;
    width: 100%;
    height: clamp(84px, 32vh, 210px);
    border-radius: 8px;
    background: #fff;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
  }

  span {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    padding: 4px;
    border-radius: 8px;
    text-align: center;
  }

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 3px solid #666;
    outline-offset: 3px;
  }
}

.cancel-choice {
  border-color: #a6d8c9;
  background: #f2f8f5;

  span {
    background: #d7ebdf;
  }
}

.confirm-choice {
  border-color: #a7c4f2;
  background: #f1f5fc;

  span {
    background: #dce7fa;
  }
}

@media (max-height: 480px) {
  .message {
    margin-bottom: 10px;
  }
}
</style>
