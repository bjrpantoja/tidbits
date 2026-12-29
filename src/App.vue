<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import LockScreen from '@/components/LockScreen.vue'
import { useAuthStore } from '@/stores/auth'
import { useLockStore } from '@/stores/lock'
import { useLogStore } from '@/stores/log'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const lock = useLockStore()

const signedIn = computed(() => route.meta.requiresAuth && auth.user)
// While locked nothing else is rendered, so the journal isn't in the page behind the PIN screen.
const showLock = computed(() => signedIn.value && lock.locked)
watch(() => auth.user?.uid, lock.load, { immediate: true })
// Only create the log store (and its Firestore listeners) once someone is signed in.
const log = computed(() => (signedIn.value ? useLogStore() : null))

const TABS = [
  { name: 'timeline', label: 'Timeline', icon: 'M4 6h16M4 12h16M4 18h10' },
  { name: 'quotes', label: 'Quotes', icon: 'M7 7h4v4c0 3-2 5-4 6M15 7h4v4c0 3-2 5-4 6' },
  { name: 'calendar', label: 'Calendar', icon: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4' },
  { name: 'more', label: 'More', icon: 'M5 12h.01M12 12h.01M19 12h.01' },
]

const online = ref(navigator.onLine)
const setOnline = () => (online.value = navigator.onLine)
window.addEventListener('online', setOnline)
window.addEventListener('offline', setOnline)
onBeforeUnmount(() => {
  window.removeEventListener('online', setOnline)
  window.removeEventListener('offline', setOnline)
})

const syncStatus = computed(() => {
  if (!online.value) return { label: 'Offline · saved on this phone', tone: 'warning' }
  if (log.value?.hasPendingWrites) return { label: 'Syncing…', tone: 'warning' }
  return { label: 'Synced', tone: 'ok' }
})

// The service worker caches the app for offline use; when a new version is deployed it waits
// until the user taps Reload. An installed app is usually resumed rather than relaunched, which
// never checks for a new version on its own, so check each time it comes back to the front.
const { needRefresh, updateServiceWorker } = useRegisterSW({
  onRegisteredSW(_url, registration) {
    if (!registration) return
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && navigator.onLine) registration.update()
    })
  },
})

// Follow sign-in and sign-out wherever they happen (popup, redirect, another tab).
watch(
  () => auth.user,
  (user) => {
    if (!auth.ready) return
    if (user && route.name === 'sign-in') router.replace({ name: 'timeline' })
    if (!user && route.meta.requiresAuth) router.replace({ name: 'sign-in' })
  },
)
</script>

<template>
  <LockScreen v-if="showLock" />
  <template v-else>
    <header v-if="signedIn" class="app-header">
      <div class="app-header-inner">
        <span class="brand wordmark"
          ><span class="brand-moon" aria-hidden="true"></span>Tidbits</span
        >
        <span class="sync" :class="syncStatus.tone">{{ syncStatus.label }}</span>
      </div>
    </header>

    <p v-if="needRefresh" class="banner info" role="status">
      A new version is ready.
      <button type="button" class="btn link small" @click="updateServiceWorker()">Reload</button>
    </p>
    <p v-if="log?.error" class="banner" role="alert">
      {{ log.error }}
      <button type="button" class="btn link small" @click="log.error = ''">Dismiss</button>
    </p>

    <RouterView />

    <div class="toast-area" role="status">
      <p v-if="log?.deleted" class="toast">
        Moment deleted
        <button type="button" class="btn link small" @click="log.undoDelete()">Undo</button>
      </p>
    </div>

    <nav v-if="signedIn" class="tabs" aria-label="Main">
      <RouterLink v-for="tab in TABS" :key="tab.name" :to="{ name: tab.name }" class="tab">
        <span class="tab-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path :d="tab.icon" />
          </svg>
        </span>
        {{ tab.label }}
      </RouterLink>
    </nav>
  </template>
</template>

<style scoped>
.app-header {
  position: sticky;
  top: 0;
  z-index: 10;
  background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}
.app-header-inner {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 640px;
  margin: 0 auto;
  padding: calc(12px + env(safe-area-inset-top)) 20px 12px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 1.3rem;
  line-height: 1;
}
.brand-moon {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  box-shadow: inset -5px -2px 0 0 var(--accent);
  transform: rotate(-20deg);
}
.sync {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--chip);
  color: var(--muted);
  font-size: 0.75rem;
  line-height: 1;
}
.sync::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}
.sync.ok::before {
  background: var(--ok);
}
.sync.warning::before {
  background: var(--warning);
}
.banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 600px;
  margin: 12px auto 0;
  padding: 6px 8px 6px 16px;
  border-radius: var(--radius);
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 0.85rem;
}
@media (max-width: 640px) {
  .banner {
    margin-inline: 20px;
  }
}
.banner.info {
  background: var(--chip);
  color: var(--text);
}
/* Beside the + button, which stays usable. */
.toast-area {
  position: fixed;
  left: max(20px, calc(50% - 300px));
  right: calc(max(20px, calc(50% - 300px)) + 70px);
  bottom: calc(var(--nav-height) + 22px + env(safe-area-inset-bottom));
  z-index: 10;
  pointer-events: none;
}
.toast {
  display: inline-flex;
  align-items: center;
  gap: 16px;
  min-height: 50px;
  margin: 0;
  padding: 6px 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  font-size: 0.9rem;
  pointer-events: auto;
}
.tabs {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  display: flex;
  justify-content: center;
  height: calc(var(--nav-height) + env(safe-area-inset-bottom));
  padding: 0 8px env(safe-area-inset-bottom);
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-top: 1px solid var(--border);
}
.tab {
  display: flex;
  flex: 1;
  max-width: 150px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  color: var(--muted);
  font-size: 0.7rem;
  font-weight: 500;
  text-decoration: none;
}
.tab-icon {
  display: grid;
  place-items: center;
  width: 52px;
  height: 28px;
  border-radius: 999px;
  transition: background 0.15s;
}
.tab svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tab.router-link-exact-active {
  color: var(--accent-text);
  font-weight: 700;
}
.tab.router-link-exact-active .tab-icon {
  background: var(--accent-soft);
}
</style>
