// Text search and filtering for the timeline. Works on the days already in memory, so it needs no
// connection.

// Ignores case and accents, so "cafe" finds "Café".
function normalize(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function toWords(query) {
  return normalize(query).split(/\s+/).filter(Boolean)
}

function hasWords(words, parts) {
  const text = normalize(parts.filter(Boolean).join('\n'))
  return words.every((word) => text.includes(word))
}

function momentParts(moment) {
  return [
    moment.description,
    moment.quote,
    moment.place,
    ...(moment.tags ?? []).map((tag) => `#${tag}`),
    ...(moment.conversation ?? []).map((line) => line.text),
  ]
}

// Keeps the moments that match every filter, and the days that still have something to show. A day
// also stays when only its reflection has the words, unless a filter that describes a moment (tag,
// how or where) is on too.
export function filterDays(days, { q = '', tag = '', channel = '', place = '', date = '' } = {}) {
  const words = toWords(q)
  const reflectionsCount = words.length > 0 && !tag && !channel && !place

  return days
    .filter((day) => !date || day.date === date)
    .map((day) => ({
      ...day,
      moments: day.moments.filter(
        (m) =>
          (!tag || m.tags?.includes(tag)) &&
          (!channel || m.channel === channel) &&
          (!place || m.place === place) &&
          hasWords(words, momentParts(m)),
      ),
      reflectionMatches: reflectionsCount && hasWords(words, [day.reflection]),
    }))
    .filter((day) => day.moments.length || day.reflectionMatches)
}
