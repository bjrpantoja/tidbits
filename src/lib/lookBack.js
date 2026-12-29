import { parseISODate, toISODate } from './dates'

// The same day of the month `months` ago, or null when that month is too short to have it.
function monthsBefore(date, months) {
  const then = new Date(date.getFullYear(), date.getMonth() - months, date.getDate())
  return then.getDate() === date.getDate() ? toISODate(then) : null
}

// Picks from a list the same way all day, but differently from one day to the next.
function pickForDay(list, today) {
  let hash = 0
  for (const char of today) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return list[hash % list.length]
}

// One past moment worth seeing today: from this day in an earlier year, else a month ago today,
// else any that is at least a month old. Null when there's nothing that old.
export function pickLookBack(moments, today = toISODate()) {
  const now = parseISODate(today)
  const monthAgo = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30))
  const old = moments
    .filter((m) => m.date <= monthAgo)
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
  const sameDay = old.filter((m) => m.date.slice(5) === today.slice(5) && m.date < today)
  if (sameDay.length) {
    const moment = sameDay.find((m) => m.date === sameDay[0].date && m.favorite) ?? sameDay[0]
    const years = now.getFullYear() - Number(moment.date.slice(0, 4))
    return { moment, label: years === 1 ? 'A year ago today' : `${years} years ago today` }
  }
  const lastMonth = moments.filter((m) => m.date === monthsBefore(now, 1))
  if (lastMonth.length) {
    return { moment: pickForDay(lastMonth, today), label: 'A month ago today' }
  }
  if (!old.length) return null
  return { moment: pickForDay(old, today), label: 'From a while back' }
}
