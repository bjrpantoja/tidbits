import { ref, watch } from 'vue'

// Light, dark, or whatever the device uses. Remembered per device. index.html applies the choice
// before the first paint, so the wrong theme never flashes; keep the two in step.
const KEY = 'tidbits-theme'
export const THEMES = [
  { value: 'system', label: 'Same as device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const deviceDark = window.matchMedia('(prefers-color-scheme: dark)')

function read() {
  try {
    const saved = localStorage.getItem(KEY)
    return ['light', 'dark'].includes(saved) ? saved : 'system'
  } catch {
    return 'system'
  }
}

export const theme = ref(read())

function apply() {
  const dark = theme.value === 'dark' || (theme.value === 'system' && deviceDark.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]').content = dark ? '#17151a' : '#f6f1e9'
}

deviceDark.addEventListener('change', apply)
watch(
  theme,
  (value) => {
    if (value === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, value)
    apply()
  },
  { flush: 'sync' },
)
