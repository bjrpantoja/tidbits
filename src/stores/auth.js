import { ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import { auth, googleProvider } from '@/firebase'
import { clearAllDrafts } from '@/lib/drafts'

export const useAuthStore = defineStore('auth', () => {
  // shallowRef: the Firebase User object shouldn't be wrapped in a deep reactive proxy.
  const user = shallowRef(null)
  const ready = ref(false)
  // Goes up at each sign-out, so text held in memory never reappears in a later session.
  const session = ref(0)
  let readyPromise = null

  // Resolves once Firebase has restored the session. Read `user` for the current value.
  function init() {
    if (!readyPromise) {
      readyPromise = new Promise((resolve) => {
        onAuthStateChanged(auth, (u) => {
          if (user.value && user.value.uid !== u?.uid) {
            clearAllDrafts(user.value.uid)
            session.value++
          }
          user.value = u
          ready.value = true
          resolve(u)
        })
      })
      getRedirectResult(auth).catch((e) => console.error('Redirect sign-in failed', e))
    }
    return readyPromise
  }

  async function signIn() {
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (e) {
      // Some installed-PWA and in-app browsers block popups; fall back to a full redirect.
      if (
        e.code === 'auth/popup-blocked' ||
        e.code === 'auth/operation-not-supported-in-this-environment'
      ) {
        await signInWithRedirect(auth, googleProvider)
      } else {
        throw e
      }
    }
  }

  async function signOut() {
    await firebaseSignOut(auth)
  }

  return { user, ready, session, init, signIn, signOut }
})
