<template>
  <Header />

  <Loading v-if="isLoading" @finished="onLoadingFinished" />

  <main class="app-main">
    <router-view />

    <div class="flex-center" v-if="!isLoading && route.path === '/'">
      <!-- トップページだけ再生ボタン表示 -->
      <button class="loading_btn btn" @click="loadingPlayback">
        もういちどたいけんする
      </button>
      <!-- about に遷移するボタン -->
      <router-link to="/about" class="about_btn btn">
        ボールであそぶ
      </router-link>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Header from '@/components/Common/Header.vue';
import Loading from '@/components/Common/Loading.vue';
// ローディング体験済みの状態を保存するキー
const LOADING_PLAYED_KEY = 'loadingPlayed';

// ローディング状態
const isLoading = ref<boolean>(false);

// ローディング再生時のアニメーションID
let playbackAnimId: number | null = null;

// ルート情報
const route = useRoute();
const router = useRouter();

// コンポーネントの破棄状態
let isUnmounted = false;

// ローディングをトップページでだけ表示する処理
onMounted(async () => {
  // WHY:
  // 初期ルーティング完了前はroute.pathが
  // '/'になっている場合があるため、完了を待って判定する。
  await router.isReady();

  if (isUnmounted) return;

  const hasPlayed = localStorage.getItem(LOADING_PLAYED_KEY);
  if (!hasPlayed && route.path === '/') {
    isLoading.value = true;
  }
});

onBeforeUnmount(() => {
  isUnmounted = true;

  // WHY:
  // コンポーネント破棄後にローディングの
  // 再生処理が実行されることを防ぐ。
  if (playbackAnimId !== null) {
    cancelAnimationFrame(playbackAnimId);
    playbackAnimId = null;
  }
});

// ローディングが終わったことを localStorage に保存
function onLoadingFinished(): void {
  isLoading.value = false;
  localStorage.setItem(LOADING_PLAYED_KEY, 'true');
}

// もう一度体験する
function loadingPlayback(): void {
  // 再生処理の重複予約を防ぐ
  if (playbackAnimId !== null) return;

  isLoading.value = false;

  playbackAnimId = requestAnimationFrame(() => {
    // 予約された処理は実行済みのため、IDをリセットする
    playbackAnimId = null;

    isLoading.value = true;
  });
}
onBeforeUnmount(() => {
  // WHY:
  // コンポーネント破棄後にローディングの
  // 再生処理が実行されることを防ぐ。
  if (playbackAnimId !== null) {
    cancelAnimationFrame(playbackAnimId);
    playbackAnimId = null;
  }
});
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as vars;
@use '@/assets/styles/mixins' as *;
.app-main {
  flex-direction: column;
}

.flex-center {
  width: 1200px;
  margin: 0 auto;
  @include flex-center;
  justify-content: flex-end;
  gap: 20px;
  padding-top: 10px;

  .btn {
    font-family: vars.$yomogi;
    font-weight: bold;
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
  }

  @include sp {
    width: 100%;
    justify-content: flex-end;
    gap: vw(50);
    padding-top: 0;
    .btn {
      padding: 2vw;
      font-size: vw(14);
    }
  }
}
</style>
