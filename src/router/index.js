import { createRouter, createWebHistory } from 'vue-router'
import { isConfigured } from '@/firebase'
import { useAuthStore } from '@/stores/auth'
import TimelineView from '@/views/TimelineView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'timeline', component: TimelineView, meta: { requiresAuth: true } },
    {
      path: '/quotes',
      name: 'quotes',
      component: () => import('@/views/QuotesView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/calendar',
      name: 'calendar',
      component: () => import('@/views/CalendarView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/more',
      name: 'more',
      component: () => import('@/views/MoreView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/import',
      name: 'import',
      component: () => import('@/views/ImportView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/restore',
      name: 'restore',
      component: () => import('@/views/RestoreView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/tags',
      name: 'tags',
      component: () => import('@/views/TagsView.vue'),
      meta: { requiresAuth: true },
    },
    { path: '/sign-in', name: 'sign-in', component: () => import('@/views/SignInView.vue') },
    { path: '/setup', name: 'setup', component: () => import('@/views/SetupView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  if (!isConfigured) return to.name === 'setup' || { name: 'setup' }
  if (to.name === 'setup') return { name: 'timeline' }

  // init() only waits for Firebase to restore the session; read the current user afterwards,
  // since the value init() first resolved with goes stale once someone signs in.
  const auth = useAuthStore()
  await auth.init()
  if (to.meta.requiresAuth && !auth.user) return { name: 'sign-in' }
  if (to.name === 'sign-in' && auth.user) return { name: 'timeline' }
})

export default router
