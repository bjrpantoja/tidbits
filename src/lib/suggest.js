// Orders places and tags for the moment sheet, so the likely ones come first.

// How often each value was used and when it was last used, from most to least used.
function usage(moments, valuesOf) {
  const stats = new Map()
  for (const moment of moments) {
    for (const value of valuesOf(moment)) {
      if (!value) continue
      const stat = stats.get(value) ?? { value, count: 0, last: '' }
      stat.count++
      const when = usedAt(moment)
      if (when > stat.last) stat.last = when
      stats.set(value, stat)
    }
  }
  return [...stats.values()].sort(
    (a, b) => b.count - a.count || b.last.localeCompare(a.last) || a.value.localeCompare(b.value),
  )
}

// The day first, then the time it was logged, as text that sorts in order.
function usedAt(moment) {
  return `${moment.date} ${moment.loggedAt?.toISOString() ?? ''}`
}

function withUnused(used, known) {
  const seen = new Set(used)
  return [...used, ...known.filter((value) => !seen.has(value))]
}

// The last-used place leads; the rest follow by how often they're used.
export function suggestPlaces(moments, known) {
  const used = usage(moments, (m) => [m.place])
  const latest = used.reduce((best, stat) => (!best || stat.last > best.last ? stat : best), null)
  const ordered = latest ? [latest, ...used.filter((stat) => stat !== latest)] : used
  return withUnused(
    ordered.map((stat) => stat.value),
    known,
  )
}

export function suggestTags(moments, known) {
  return withUnused(
    usage(moments, (m) => m.tags ?? []).map((stat) => stat.value),
    known,
  )
}
