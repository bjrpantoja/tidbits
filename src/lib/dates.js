// Dates are stored as local "YYYY-MM-DD" strings so a moment logged at 11pm
// never lands on the next day the way UTC (toISOString) would.

export function toISODate(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function formatDay(iso) {
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (iso === toISODate(today)) return 'Today'
  if (iso === toISODate(yesterday)) return 'Yesterday'

  const date = parseISODate(iso)
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  })
}

// "Pauwi" is Filipino for "on the way home".
export const TIMES_OF_DAY = [
  { value: 'morning', label: 'Morning' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'pauwi', label: 'Pauwi' },
  { value: 'evening', label: 'Evening' },
]

export function guessTimeOfDay(date = new Date()) {
  const hour = date.getHours()
  if (hour < 11) return 'morning'
  if (hour < 13) return 'lunch'
  if (hour < 17) return 'afternoon'
  return 'pauwi'
}
