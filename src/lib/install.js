import { ref } from 'vue'

// Chrome on Android fires beforeinstallprompt once, early; keep it so the More page can offer
// an Install button later.
export const installPrompt = ref(null)
export const installed = ref(window.matchMedia('(display-mode: standalone)').matches)

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installPrompt.value = e
})

window.addEventListener('appinstalled', () => {
  installPrompt.value = null
  installed.value = true
})

export async function promptInstall() {
  const prompt = installPrompt.value
  if (!prompt) return
  prompt.prompt()
  await prompt.userChoice
  installPrompt.value = null
}
