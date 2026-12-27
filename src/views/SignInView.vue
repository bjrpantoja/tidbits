<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const busy = ref(false)
const error = ref('')

async function signIn() {
  busy.value = true
  error.value = ''
  try {
    await auth.signIn()
    router.replace({ name: 'timeline' })
  } catch (e) {
    if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
      error.value = e.message
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="center">
    <div class="moon" aria-hidden="true"></div>
    <h1 class="wordmark">Tidbits</h1>
    <p class="muted tagline">Little notes, kept safe.</p>
    <button class="btn primary" :disabled="busy" @click="signIn">
      {{ busy ? 'Signing in…' : 'Sign in with Google' }}
    </button>
    <p v-if="error" class="error">{{ error }}</p>
  </main>
</template>

<style scoped>
.center {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 24px;
  text-align: center;
}
h1 {
  margin: 12px 0 0;
  font-size: 2.75rem;
}
p {
  margin: 0 0 20px;
}
.tagline {
  font-size: 1.1rem;
  font-style: italic;
}
.btn {
  min-width: 240px;
}
.moon {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  box-shadow: inset -16px -7px 0 0 var(--accent);
  transform: rotate(-20deg);
}
.error {
  color: var(--danger);
  max-width: 320px;
}
</style>
