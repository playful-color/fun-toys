import {
  createRouter,
  createWebHashHistory,
  type RouteRecordRaw,
} from 'vue-router';

import Painter from '@/pages/Painter.vue';
import BallPlay from '@/pages/BallPlay.vue';
import Contact from '@/pages/Contact.vue';

// ルート定義
const routes: RouteRecordRaw[] = [
  { path: '/', component: Painter },
  { path: '/ball-play', component: BallPlay },
  { path: '/about', redirect: '/ball-play' },
  { path: '/contact', component: Contact },
];

// ルーター作成
const router = createRouter({
  history: createWebHashHistory('/fun-toys/'),
  routes,
});

export default router;
