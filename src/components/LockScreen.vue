<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useLockStore } from '@/stores/lock'

// mode 'unlock' asks for the PIN; mode 'set' asks for a new one twice and emits `done`.
const props = defineProps({ mode: { type: String, default: 'unlock' } })
const emit = defineEmits(['done', 'cancel'])

const auth = useAuthStore()
const lock = useLockStore()

const pin = ref('')
const firstEntry = ref('')
const error = ref('')
const busy = ref(false)
const shake = ref(false)
const now = ref(Date.now())

const title = computed(() => {
  if (props.mode === 'unlock') return 'Enter your PIN'
  return firstEntry.value ? 'Enter it again' : 'Choose a PIN'
})
const coolingDown = computed(() => now.value < lock.cooldownUntil)
const cooldownSeconds = computed(() => Math.ceil((lock.cooldownUntil - now.value) / 1000))

const tick = setInterval(() => (now.value = Date.now()), 1000)

function fail(message) {
  error.value = message
  pin.value = ''
  shake.value = true
  setTimeout(() => (shake.value = false), 400)
}

async function submit() {
  busy.value = true
  try {
    if (props.mode === 'unlock') {
      if (!(await lock.unlock(pin.value))) {
        now.value = Date.now()
        fail(coolingDown.value ? '' : 'Wrong PIN')
      }
    } else if (!firstEntry.value) {
      firstEntry.value = pin.value
      pin.value = ''
      error.value = ''
    } else if (pin.value === firstEntry.value) {
      await lock.setPin(pin.value)
      emit('done')
    } else {
      firstEntry.value = ''
      fail('Those didn’t match. Try again.')
    }
  } finally {
    busy.value = false
  }
}

function press(key) {
  if (busy.value || coolingDown.value) return
  if (key === 'back') {
    pin.value = pin.value.slice(0, -1)
    return
  }
  if (pin.value.length >= lock.PIN_LENGTH) return
  pin.value += key
  if (pin.value.length === lock.PIN_LENGTH) submit()
}

function onKeydown(e) {
  if (/^\d$/.test(e.key)) press(e.key)
  else if (e.key === 'Backspace') press('back')
  else if (e.key === 'Escape' && props.mode === 'set') emit('cancel')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  clearInterval(tick)
})

async function forgot() {
  if (
    !confirm('Sign out to reset your PIN? You’ll sign back in with Google and can set a new one.')
  )
    return
  lock.disable()
  await auth.signOut()
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back']
</script>

<template>
  <div class="lock" role="dialog" aria-modal="true" :aria-label="title">
    <div class="moon" aria-hidden="true"></div>
    <h1>{{ title }}</h1>

    <div class="dots" :class="{ shake }" aria-hidden="true">
      <span
        v-for="i in lock.PIN_LENGTH"
        :key="i"
        class="dot"
        :class="{ filled: i <= pin.length }"
      />
    </div>
    <p class="status" role="status">
      <template v-if="coolingDown">Too many tries. Wait {{ cooldownSeconds }}s.</template>
      <template v-else-if="error">{{ error }}</template>
    </p>

    <div class="keypad">
      <template v-for="key in KEYS" :key="key">
        <span v-if="!key" />
        <button
          v-else-if="key === 'back'"
          type="button"
          class="key back"
          aria-label="Delete"
          :disabled="!pin.length"
          @click="press('back')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4" />
          </svg>
        </button>
        <button v-else type="button" class="key" :disabled="coolingDown" @click="press(key)">
          {{ key }}
        </button>
      </template>
    </div>

    <button v-if="mode === 'unlock'" type="button" class="btn link small" @click="forgot">
      Forgot PIN?
    </button>
    <button v-else type="button" class="btn link small" @click="emit('cancel')">Cancel</button>
  </div>
</template>

<style scoped>
.lock {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: calc(24px + env(safe-area-inset-top)) 24px calc(24px + env(safe-area-inset-bottom));
  background: var(--bg);
  text-align: center;
}
.moon {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  box-shadow: inset -11px -5px 0 0 var(--accent);
  transform: rotate(-20deg);
}
h1 {
  margin: 12px 0 8px;
  font-size: 1.4rem;
  font-weight: 600;
}
.dots {
  display: flex;
  gap: 16px;
  margin: 8px 0;
}
.dots.shake {
  animation: shake 0.4s;
}
.dot {
  width: 14px;
  height: 14px;
  border: 2px solid var(--muted);
  border-radius: 50%;
  transition: background 0.1s;
}
.dot.filled {
  border-color: var(--accent);
  background: var(--accent);
}
.status {
  min-height: 1.4em;
  margin: 0 0 16px;
  color: var(--danger);
  font-size: 0.9rem;
}
.keypad {
  display: grid;
  grid-template-columns: repeat(3, 72px);
  gap: 16px 24px;
  margin-bottom: 20px;
}
.key {
  width: 72px;
  height: 72px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 1.6rem;
  cursor: pointer;
  transition:
    background 0.1s,
    transform 0.1s;
}
.key:active:not(:disabled) {
  background: var(--accent-soft);
  transform: scale(0.95);
}
.key:disabled {
  opacity: 0.4;
  cursor: default;
}
.key.back {
  display: grid;
  place-items: center;
  border-color: transparent;
  background: none;
}
.key.back svg {
  width: 26px;
  height: 26px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@keyframes shake {
  20%,
  60% {
    transform: translateX(-8px);
  }
  40%,
  80% {
    transform: translateX(8px);
  }
}
</style>
