// Sums up one month's moments for the calendar. Null when there are none.
export function monthRecap(moments, month) {
  const list = moments.filter((m) => m.date.startsWith(`${month}-`))
  if (!list.length) return null

  function mostUsed(values) {
    const counts = new Map()
    for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
    return [...counts]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  }

  // A favorite if there is one, otherwise the latest.
  const quoted = list.filter((m) => m.quote).sort((a, b) => b.date.localeCompare(a.date))
  const chat = list.filter((m) => m.channel === 'chat').length
  return {
    tags: mostUsed(list.flatMap((m) => m.tags ?? [])).slice(0, 3),
    place: mostUsed(list.map((m) => m.place))[0] ?? null,
    chat,
    inPerson: list.length - chat,
    quote: quoted.find((m) => m.favorite) ?? quoted[0] ?? null,
  }
}
