<script setup>
import { ref } from 'vue'
import LockScreen from '@/components/LockScreen.vue'
import { toISODate } from '@/lib/dates'
import { downloadJSON } from '@/lib/download'
import { THEMES, theme } from '@/lib/theme'
import { installPrompt, installed, promptInstall } from '@/lib/install'
import { useAuthStore } from '@/stores/auth'
import { LOCK_AFTER_OPTIONS, useLockStore } from '@/stores/lock'
import { useLogStore } from '@/stores/log'

const auth = useAuthStore()
const lock = useLockStore()
const log = useLogStore()

const builtAt = new Date(__BUILD_TIME__).toLocaleString(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

const settingPin = ref(false)

function turnOffLock() {
  if (confirm('Turn off the app lock?')) lock.disable()
}

const includePhotos = ref(false)
const exporting = ref(false)
const exportError = ref('')

async function exportJSON() {
  exporting.value = true
  exportError.value = ''
  try {
    const data = await log.exportData({ includePhotos: includePhotos.value })
    downloadJSON(`tidbits-backup-${toISODate()}.json`, data)
  } catch (e) {
    console.error(e)
    exportError.value = navigator.onLine
      ? e.message
      : 'Some photos aren’t saved on this phone. Connect to the internet, or export without photos.'
  } finally {
    exporting.value = false
  }
}

async function signOut() {
  if (confirm('Sign out?')) await auth.signOut()
}
</script>

<template>
  <main class="page">
    <div class="page-header">
      <h1 class="page-title">More</h1>
    </div>

    <section v-if="installPrompt && !installed" class="card">
      <h2>Install</h2>
      <p class="muted">Add Tidbits to your home screen. It opens like an app and works offline.</p>
      <button type="button" class="btn primary" @click="promptInstall">Install app</button>
    </section>

    <section class="card">
      <h2>Back up</h2>
      <p class="muted">
        Download everything as a JSON file: {{ log.moments.length }}
        {{ log.moments.length === 1 ? 'moment' : 'moments' }}, reflections and tags.
      </p>
      <label class="check">
        <input v-model="includePhotos" type="checkbox" />
        Include photos (makes the file much bigger)
      </label>
      <button type="button" class="btn" :disabled="exporting" @click="exportJSON">
        {{ exporting ? 'Preparing…' : 'Export to JSON' }}
      </button>
      <p v-if="exportError" class="error">{{ exportError }}</p>
    </section>

    <section class="card">
      <h2>Bring in</h2>
      <p class="muted">
        Restore a Tidbits backup, or bring over a journal you kept as a Gmail draft.
      </p>
      <div class="row">
        <RouterLink :to="{ name: 'restore' }" class="btn">Restore a backup</RouterLink>
        <RouterLink :to="{ name: 'import' }" class="btn">Import from Gmail draft</RouterLink>
      </div>
    </section>

    <section class="card">
      <h2>Theme</h2>
      <select v-model="theme" aria-label="Theme">
        <option v-for="opt in THEMES" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
      </select>
    </section>

    <section class="card">
      <h2>Tags</h2>
      <p class="muted">Rename, merge, color or delete the tags on your moments.</p>
      <RouterLink :to="{ name: 'tags' }" class="btn">Manage tags</RouterLink>
    </section>

    <section class="card">
      <h2>App lock</h2>
      <p class="muted">
        Ask for a PIN when Tidbits opens on this device. It keeps prying eyes out; it doesn’t
        encrypt your data.
      </p>
      <template v-if="lock.enabled">
        <label class="field">
          Lock
          <select :value="lock.lockAfter" @change="lock.setLockAfter(Number($event.target.value))">
            <option v-for="opt in LOCK_AFTER_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label.toLowerCase() }} in the background
            </option>
          </select>
        </label>
        <div class="row">
          <button type="button" class="btn" @click="settingPin = true">Change PIN</button>
          <button type="button" class="btn" @click="turnOffLock">Turn off</button>
        </div>
      </template>
      <button v-else type="button" class="btn" @click="settingPin = true">Set a PIN</button>
    </section>

    <section class="card">
      <h2>Account</h2>
      <p class="muted">Signed in as {{ auth.user?.email }}</p>
      <button type="button" class="btn" @click="signOut">Sign out</button>
    </section>

    <p class="muted version">Tidbits · built {{ builtAt }}</p>
  </main>

  <LockScreen
    v-if="settingPin"
    mode="set"
    @done="settingPin = false"
    @cancel="settingPin = false"
  />
</template>

<style scoped>
.card {
  margin-bottom: 12px;
}
h2 {
  margin: 0 0 4px;
  font-size: 1.05rem;
}
p {
  margin: 0 0 14px;
  font-size: 0.9rem;
}
.check {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 14px;
  font-size: 0.9rem;
  cursor: pointer;
}
.check input {
  flex-shrink: 0;
  margin-top: 2px;
}
.field {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
  font-size: 0.9rem;
}
.field select {
  flex: 1;
  min-width: 0;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.version {
  margin: 20px 0 0;
  font-size: 0.8rem;
  text-align: center;
}
.error {
  margin: 12px 0 0;
  color: var(--danger);
}
</style>
