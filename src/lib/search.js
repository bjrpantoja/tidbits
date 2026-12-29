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
// how, where or favorite) is on too. Asking for just a date shows that whole day.
export function filterDays(
  days,
  { q = '', tag = '', channel = '', place = '', date = '', favorite = false } = {},
) {
  const words = toWords(q)
  const wholeDay = !tag && !channel && !place && !favorite
  const reflectionsCount = wholeDay && (words.length > 0 || !!date)

  return days
    .filter((day) => !date || day.date === date)
    .map((day) => ({
      ...day,
      moments: day.moments.filter(
        (m) =>
          (!tag || m.tags?.includes(tag)) &&
          (!channel || m.channel === channel) &&
          (!place || m.place === place) &&
          (!favorite || !!m.favorite) &&
          hasWords(words, momentParts(m)),
      ),
      reflectionMatches: reflectionsCount && !!day.reflection && hasWords(words, [day.reflection]),
    }))
    .filter((day) => day.moments.length || day.reflectionMatches)
}
