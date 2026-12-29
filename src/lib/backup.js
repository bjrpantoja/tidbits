// Reading and writing the JSON backup. No Firebase imports, so all of it can be tested on its own.
import { MAX_LINES, MAX_PHOTOS, MAX_TAGS } from './limits'
import { isTagColor } from './tagColors'

export const BACKUP_VERSION = 1

const ID = /^[\w-]{1,128}$/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const MAX_ATTACHMENT_BYTES = 1_000_000

const isId = (value) => typeof value === 'string' && ID.test(value)
const isTimestamp = (value) => typeof value?.toDate === 'function'

// Firestore Timestamps and Dates become ISO strings so the export is plain JSON.
export function toPlain(value) {
  if (isTimestamp(value)) return value.toDate().toISOString()
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(toPlain)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toPlain(v)]))
  }
  return value
}

export function toBase64(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

export function fromBase64(text) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
}

const asList = (value) => (Array.isArray(value) ? value : [])
const asText = (value) => (typeof value === 'string' ? value : '')

function asDate(value) {
  const date = new Date(typeof value === 'string' ? value : NaN)
  return Number.isNaN(date.getTime()) ? null : date
}

function isPhoto(photo) {
  return (
    isId(photo?.id) &&
    Number.isInteger(photo.parts) &&
    photo.parts > 0 &&
    // Never an address on the web: opening the journal shouldn't contact anyone.
    asText(photo.thumb).startsWith('data:image/')
  )
}

// One moment as it will be written, or null when firestore.rules would reject it. A rejected write
// takes the rest of its batch down with it, so bad ones are left out here.
function readMoment(raw, exportedAt) {
  if (!isId(raw?.id) || !ISO_DATE.test(raw.date)) return null
  // `context` was already merged into `tags` when the backup was made.
  const { context: _context, pending: _pending, loggedAt, createdAt, updatedAt, ...rest } = raw
  const moment = {
    ...rest,
    description: asText(raw.description),
    quote: asText(raw.quote),
    tags: asList(raw.tags).filter((tag) => tag && typeof tag === 'string'),
    photos: asList(raw.photos).filter(isPhoto),
    conversation: asList(raw.conversation)
      .filter((line) => asText(line?.text))
      .map((line) => ({ from: line.from === 'me' ? 'me' : 'them', text: line.text })),
    // Not yet synced when exported: the export itself is the best date there is.
    updatedAt: asDate(updatedAt) ?? exportedAt,
  }
  if ('favorite' in raw) moment.favorite = raw.favorite === true
  if (asDate(loggedAt)) moment.loggedAt = asDate(loggedAt)
  if (asDate(createdAt)) moment.createdAt = asDate(createdAt)

  const hasContent =
    moment.description || moment.quote || moment.photos.length || moment.conversation.length
  const fits =
    moment.tags.length <= MAX_TAGS &&
    moment.photos.length <= MAX_PHOTOS &&
    moment.conversation.length <= MAX_LINES
  return hasContent && fits ? moment : null
}

function isAttachment(a) {
  return (
    isId(a?.photoId) &&
    Number.isInteger(a.part) &&
    a.id === `${a.photoId}_${a.part}` &&
    ['image/webp', 'image/jpeg'].includes(a.mime) &&
    typeof a.momentId === 'string' &&
    typeof a.base64 === 'string' &&
    a.base64.length % 4 === 0 &&
    a.base64.length * 0.75 <= MAX_ATTACHMENT_BYTES + 2 &&
    BASE64.test(a.base64)
  )
}

// Turns the text of a backup file into clean data, or throws with a message to show.
export function readBackup(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This file isn’t a Tidbits backup, or it’s damaged.')
  }
  if (data?.app !== 'tidbits' || !Array.isArray(data.moments)) {
    throw new Error('This file isn’t a Tidbits backup.')
  }
  if (data.version !== BACKUP_VERSION) {
    throw new Error('This backup was made by a different version of Tidbits. Update the app first.')
  }

  const exportedAt = asDate(data.exportedAt) ?? new Date(0)
  const moments = data.moments.map((m) => readMoment(m, exportedAt)).filter(Boolean)
  const rawAttachments = asList(data.attachments)
  const attachments = rawAttachments.filter(isAttachment)

  const partCounts = new Map()
  for (const a of attachments) partCounts.set(a.photoId, (partCounts.get(a.photoId) ?? 0) + 1)
  const photos = moments.flatMap((m) => m.photos)

  return {
    exportedAt,
    moments,
    reflections: asList(data.entries)
      .filter((e) => ISO_DATE.test(e?.date) && asText(e.reflection).trim())
      .map((e) => ({
        date: e.date,
        reflection: e.reflection,
        updatedAt: asDate(e.updatedAt) ?? exportedAt,
      })),
    tags: asList(data.tags).filter((tag) => tag && typeof tag === 'string'),
    // Backups made before tags had colors don't have this.
    tagColors: Object.fromEntries(
      Object.entries(data.tagColors ?? {}).filter(([, color]) => isTagColor(color)),
    ),
    attachments,
    unreadable: data.moments.length - moments.length + (rawAttachments.length - attachments.length),
    photos: photos.length,
    photosWithoutImage: photos.filter((p) => (partCounts.get(p.id) ?? 0) < p.parts).length,
  }
}

// A missing time means the edit hasn't reached the server yet, so nothing is newer.
function editedAt(value) {
  if (isTimestamp(value)) return value.toDate().getTime()
  if (value instanceof Date) return value.getTime()
  return Infinity
}

// Compares a backup with what the account holds now. Moments keep their IDs, which is what makes
// restoring the same file twice safe.
//   current: { moments, entries (keyed by ID), tags }; entryId: date => entry ID
export function planRestore(backup, current, entryId) {
  const live = new Map(current.moments.map((m) => [m.id, m]))
  const plan = { add: [], update: [], keep: [], reflections: [], keptReflections: 0, tags: [] }

  for (const moment of backup.moments) {
    const existing = live.get(moment.id)
    if (!existing) plan.add.push(moment)
    else if (moment.updatedAt.getTime() > editedAt(existing.updatedAt)) plan.update.push(moment)
    else plan.keep.push(existing)
  }

  for (const entry of backup.reflections) {
    const existing = current.entries[entryId(entry.date)]
    // An entry's date also moves when a moment is saved that day, so it can't tell which
    // reflection is newer. What's written now always wins, including one cleared on purpose.
    const cleared =
      existing?.reflection === '' && editedAt(existing.updatedAt) >= entry.updatedAt.getTime()
    if (!existing?.reflection && !cleared) plan.reflections.push(entry)
    else if (existing.reflection !== entry.reflection) plan.keptReflections++
  }

  const known = new Set(current.tags)
  plan.tags = [...new Set(backup.tags)].filter((tag) => !known.has(tag))
  return plan
}
