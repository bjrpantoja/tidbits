import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

// The app lock is a privacy screen for this device, not encryption: the PIN is never stored, only
// a salted PBKDF2 hash of it, kept in localStorage per signed-in account.
const PIN_LENGTH = 4
const ITERATIONS = 200_000
const MAX_ATTEMPTS = 5
const COOLDOWN_MS = 30_000
export const LOCK_AFTER_OPTIONS = [
  { value: 0, label: 'Immediately' },
  { value: 60_000, label: 'After 1 minute' },
  { value: 5 * 60_000, label: 'After 5 minutes' },
]

const storageKey = (uid) => `tidbits-lock:${uid}`
const triesKey = (uid) => `tidbits-lock-tries:${uid}`
const toHex = (bytes) =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (hex) => new Uint8Array(hex.match(/../g).map((h) => parseInt(h, 16)))

async function hashPin(pin, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  )
  return toHex(bits)
}

function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || null
  } catch {
    return null
  }
}

export const useLockStore = defineStore('lock', () => {
  const uid = ref(null)
  const config = ref(null)
  const locked = ref(false)
  const failedAttempts = ref(0)
  const cooldownUntil = ref(0)
  let hiddenAt = null

  const enabled = computed(() => !!config.value)
  const lockAfter = computed(() => config.value?.lockAfter ?? LOCK_AFTER_OPTIONS[1].value)

  function save() {
    if (config.value) localStorage.setItem(storageKey(uid.value), JSON.stringify(config.value))
    else localStorage.removeItem(storageKey(uid.value))
  }

  // Wrong tries are kept on the device too, so reloading doesn't skip the wait.
  function setTries(failed, until) {
    failedAttempts.value = failed
    cooldownUntil.value = until
    if (failed || until) {
      localStorage.setItem(triesKey(uid.value), JSON.stringify({ failed, until }))
    } else {
      localStorage.removeItem(triesKey(uid.value))
    }
  }

  // Called whenever the signed-in account changes. A fresh launch with a PIN set starts locked.
  function load(newUid) {
    uid.value = newUid
    config.value = newUid ? readJSON(storageKey(newUid)) : null
    locked.value = enabled.value
    const tries = newUid ? readJSON(triesKey(newUid)) : null
    failedAttempts.value = tries?.failed ?? 0
    // Never longer than one full wait, even if the device's clock has been changed since.
    cooldownUntil.value = Math.min(tries?.until ?? 0, Date.now() + COOLDOWN_MS)
  }

  async function setPin(pin) {
    const salt = crypto.getRandomValues(new Uint8Array(16))
    config.value = {
      salt: toHex(salt),
      hash: await hashPin(pin, salt, ITERATIONS),
      iterations: ITERATIONS,
      lockAfter: lockAfter.value,
    }
    save()
  }

  function setLockAfter(ms) {
    config.value = { ...config.value, lockAfter: ms }
    save()
  }

  function disable() {
    config.value = null
    locked.value = false
    save()
    setTries(0, 0)
  }

  // Returns true when the PIN matches. Repeated misses trigger a short cooldown.
  async function unlock(pin) {
    if (Date.now() < cooldownUntil.value) return false
    const { salt, hash, iterations } = config.value
    if ((await hashPin(pin, fromHex(salt), iterations)) === hash) {
      locked.value = false
      setTries(0, 0)
      return true
    }
    if (failedAttempts.value + 1 >= MAX_ATTEMPTS) setTries(0, Date.now() + COOLDOWN_MS)
    else setTries(failedAttempts.value + 1, 0)
    return false
  }

  // Lock again when the app comes back after being in the background for long enough.
  document.addEventListener('visibilitychange', () => {
    if (!enabled.value) return
    if (document.hidden) {
      hiddenAt = Date.now()
      if (lockAfter.value === 0) locked.value = true
    } else if (hiddenAt !== null && Date.now() - hiddenAt >= lockAfter.value) {
      locked.value = true
    }
  })

  return {
    PIN_LENGTH,
    enabled,
    locked,
    lockAfter,
    cooldownUntil,
    load,
    setPin,
    setLockAfter,
    disable,
    unlock,
  }
})
