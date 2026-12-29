import { MAX_TAGS } from './limits'

// Parses a journal kept as a Gmail draft: "Month Day:" headers (newest first), "-" bullets for moments,
// and any other lines under a day as that day's reflection. Pure function, no Firebase.

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

// "October 19:", "Oct 19", "Mon, Oct 19:", "October 19th, 2026:"
const HEADER =
  /^\s*(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\s*:?\s*$/i
const BULLET = /^\s*[-–—•*]\s*(.*)$/
const WHOLE_QUOTE = /^["“'‘](.+)["”'’]$/
const INNER_QUOTE = /["“]([^"”]{2,})["”]/

const TIME_WORDS = [
  ['morning', /\bmorning\b/i],
  ['lunch', /\blunch\b/i],
  ['afternoon', /\bafternoon\b/i],
  // "Pauwi" is Filipino for "on the way home".
  ['pauwi', /\b(pauwi|uwian|going home|walk(?:ing|ed)? home)\b/i],
  // "Gabi" is Filipino for "night", and "kagabi" for "last night".
  ['evening', /\b(evening|night|tonight|dinner|gabi|kagabi)\b/i],
]
// "chat" alone is ambiguous (an in-person chat), so only clearly remote words count.
const CHAT_WORDS =
  /\b(messaged|texted|text(?:ed)? me|via chat|on chat|over chat|messenger|viber|teams|dm(?:ed)?|video call|called)\b/i

function monthIndex(word) {
  const w = word.toLowerCase()
  return MONTHS.findIndex((m) => m.startsWith(w) && w.length >= 3)
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function findKnown(text, values) {
  return values.find((v) => new RegExp(`\\b${escapeRegExp(v)}\\b`, 'i').test(text)) ?? ''
}

function isoDate(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function parseBullet(text, known) {
  const whole = WHOLE_QUOTE.exec(text)
  const inner = whole ? null : INNER_QUOTE.exec(text)
  return {
    description: whole ? '' : text,
    quote: whole ? whole[1].trim() : (inner?.[1].trim() ?? ''),
    channel: CHAT_WORDS.test(text) ? 'chat' : 'in-person',
    timeOfDay: TIME_WORDS.find(([, re]) => re.test(text))?.[0] ?? '',
    place: findKnown(text, known.places),
    tags: known.tags
      .filter((t) => new RegExp(`\\b${escapeRegExp(t)}\\b`, 'i').test(text))
      .slice(0, MAX_TAGS),
  }
}

/**
 * @param {string} text the pasted draft
 * @param {object} options
 * @param {number} options.newestYear year of the first (newest) header without an explicit year
 * @param {string[]} [options.places] known places to recognise, e.g. ['Coffee shop', 'Park']
 * @param {string[]} [options.tags] known tags, e.g. ['coffee', 'long walk']
 * @returns {{ days: object[], skipped: string[], warnings: string[] }}
 */
export function parseGmailLog(text, { newestYear, places = [], tags = [] }) {
  const known = { places, tags }
  const days = []
  const skipped = []
  const warnings = []
  let year = newestYear
  let prevMonth = null
  let current = null

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue

    const header = HEADER.exec(line)
    const month = header ? monthIndex(header[1]) : -1
    if (header && month !== -1) {
      const day = Number(header[2])
      if (header[3]) {
        year = Number(header[3])
      } else if (prevMonth !== null && month > prevMonth) {
        // Newest first: going from January back to December means the previous year.
        year--
      }
      prevMonth = month

      const date = isoDate(year, month, day)
      const check = new Date(year, month, day)
      if (check.getMonth() !== month || day < 1) {
        warnings.push(`“${line}” isn’t a real date, so it was skipped.`)
        current = null
        continue
      }
      current = days.find((d) => d.date === date)
      if (!current) {
        current = { date, header: line, moments: [], reflection: '' }
        days.push(current)
      }
      continue
    }

    if (!current) {
      skipped.push(line)
      continue
    }

    const bullet = BULLET.exec(line)
    if (bullet) {
      const content = bullet[1].trim()
      if (content) current.moments.push(parseBullet(content, known))
    } else {
      current.reflection = current.reflection ? `${current.reflection}\n${line}` : line
    }
  }

  for (let i = 1; i < days.length; i++) {
    if (days[i].date > days[i - 1].date) {
      warnings.push(
        `${days[i].header} comes after ${days[i - 1].header} but is a later date. Check the year.`,
      )
    }
  }

  return { days, skipped, warnings }
}
