import { parseISODate } from '@/lib/dates'

// The months ("2026-12") that have something in them, newest first. Expects days newest first.
export function listMonths(days) {
  return [...new Set(days.map((day) => day.date.slice(0, 7)))]
}

// The month to show: the one asked for, or the closest earlier one when it has nothing in it (its
// last moment was just deleted, say). Without a valid request, the newest.
export function pickMonth(months, wanted) {
  if (!/^\d{4}-\d{2}$/.test(wanted ?? '')) return months[0] ?? ''
  return months.find((month) => month <= wanted) ?? months.at(-1) ?? ''
}

export function formatMonth(month) {
  return parseISODate(`${month}-01`).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
}
