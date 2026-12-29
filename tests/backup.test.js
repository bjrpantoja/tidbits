import { expect, test } from 'vitest'
import { fromBase64, planRestore, readBackup, toBase64, toPlain } from '@/lib/backup'

const entryId = (date) => `default_${date}`
const empty = { moments: [], entries: {}, tags: [] }
const photo = { id: 'p1', parts: 1, width: 1, height: 1, thumb: 'data:image/webp;base64,AAAA' }

function moment(overrides) {
  return {
    id: 'm1',
    date: '2026-10-19',
    description: 'coffee',
    quote: '',
    tags: ['treat'],
    photos: [photo],
    loggedAt: new Date('2026-10-19T04:00:00Z'),
    createdAt: new Date('2026-10-19T04:00:00Z'),
    updatedAt: new Date('2026-10-20T04:00:00Z'),
    ...overrides,
  }
}

function file(overrides) {
  return JSON.stringify(
    toPlain({
      app: 'tidbits',
      version: 1,
      exportedAt: new Date('2026-10-21T00:00:00Z'),
      moments: [moment()],
      entries: [
        {
          id: 'default_2026-10-19',
          date: '2026-10-19',
          reflection: 'slow',
          updatedAt: new Date(0),
        },
      ],
      tags: ['treat'],
      attachments: [
        {
          id: 'p1_0',
          photoId: 'p1',
          part: 0,
          parts: 1,
          momentId: 'm1',
          mime: 'image/webp',
          base64: 'AQID',
        },
      ],
      ...overrides,
    }),
  )
}

// What the account holds after a restore, as Firestore would hand it back.
function restoredInto(backup) {
  return {
    moments: backup.moments.map((m) => ({ ...m, updatedAt: { toDate: () => m.updatedAt } })),
    entries: Object.fromEntries(backup.reflections.map((r) => [entryId(r.date), r])),
    tags: backup.tags,
  }
}

test('image bytes survive the round trip', () => {
  const bytes = Uint8Array.from({ length: 70_000 }, (_, i) => i % 256)
  expect(fromBase64(toBase64(bytes))).toEqual(bytes)
})

test('restores everything into an empty account', () => {
  const backup = readBackup(file())
  expect(backup).toMatchObject({ unreadable: 0, photos: 1, photosWithoutImage: 0 })
  expect(backup.moments[0]).toEqual({ ...moment(), conversation: [] })
  const plan = planRestore(backup, empty, entryId)
  expect(plan.add).toHaveLength(1)
  expect(plan.reflections).toMatchObject([{ date: '2026-10-19', reflection: 'slow' }])
  expect(plan.tags).toEqual(['treat'])
})

test('restoring twice changes nothing', () => {
  const backup = readBackup(file())
  const plan = planRestore(backup, restoredInto(backup), entryId)
  expect(plan).toMatchObject({ add: [], update: [], reflections: [], keptReflections: 0, tags: [] })
})

test('never overwrites a newer or unsynced edit, but updates an older one', () => {
  const backup = readBackup(file())
  const planWith = (updatedAt) =>
    planRestore(backup, { ...empty, moments: [moment({ updatedAt })] }, entryId)
  expect(planWith(new Date('2026-10-22')).keep).toHaveLength(1)
  expect(planWith(null).keep).toHaveLength(1)
  expect(planWith(new Date('2026-10-01')).update).toHaveLength(1)
})

test('keeps the reflection that is there, including one cleared since', () => {
  const backup = readBackup(file())
  const planWith = (entry) =>
    planRestore(backup, { ...empty, entries: { 'default_2026-10-19': entry } }, entryId)
  expect(planWith({ reflection: 'mine' })).toMatchObject({ reflections: [], keptReflections: 1 })
  expect(planWith({ reflection: '', updatedAt: new Date() }).reflections).toEqual([])
  expect(planWith({ updatedAt: new Date() }).reflections).toHaveLength(1)
})

test('leaves out what the database would reject', () => {
  const backup = readBackup(
    file({
      moments: [
        moment(),
        moment({ id: undefined }),
        moment({ id: 'a/b' }),
        moment({ id: 'm2', date: 'yesterday' }),
        moment({ id: 'm3', tags: Array.from({ length: 31 }, (_, i) => `t${i}`) }),
        moment({
          id: 'm4',
          description: '',
          photos: [{ ...photo, thumb: 'https://x.test/a.png' }],
        }),
      ],
      attachments: [{ id: 'p1_0', photoId: 'p1', part: 0, mime: 'image/svg+xml', base64: 'AQID' }],
    }),
  )
  expect(backup.moments.map((m) => m.id)).toEqual(['m1'])
  expect(backup).toMatchObject({ unreadable: 6, photosWithoutImage: 1 })
})

test.each(['not json', '{}', '[]', 'null', file({ version: 2 })])('refuses other files', (text) => {
  expect(() => readBackup(text)).toThrow()
})

test('keeps favorites and tag colors, and older backups without them still work', () => {
  const backup = readBackup(
    file({
      moments: [
        moment({ favorite: true }),
        moment({ id: 'm2', favorite: 'yes' }),
        moment({ id: 'm3' }),
      ],
      tagColors: { treat: 'rose', walk: 'url(x)' },
    }),
  )
  expect(backup.moments.map((m) => m.favorite)).toEqual([true, false, undefined])
  expect(backup.tagColors).toEqual({ treat: 'rose' })
  expect(readBackup(file()).tagColors).toEqual({})
})
