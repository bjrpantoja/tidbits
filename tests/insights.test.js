import { expect, test } from 'vitest'
import { pickLookBack } from '@/lib/lookBack'
import { monthRecap } from '@/lib/recap'
import { suggestPlaces, suggestTags } from '@/lib/suggest'

const m = (id, date, more) => ({ id, date, tags: [], ...more })

test('looks back a year, then a month, then further', () => {
  const year = m('y', '2025-12-29')
  const month = m('m', '2026-11-29')
  const old = m('o', '2026-03-03')
  const recent = m('r', '2026-12-20')
  const pick = (...list) => pickLookBack(list, '2026-12-29')
  expect(pick(recent, old, month, year)).toEqual({ moment: year, label: 'A year ago today' })
  expect(pick(recent, old, month)).toEqual({ moment: month, label: 'A month ago today' })
  expect(pick(recent, old).moment).toBe(old)
  expect(pick(recent)).toBeNull()
  expect(pick()).toBeNull()
  expect(pick(m('z', '2023-12-29')).label).toBe('3 years ago today')
})

test('a month ago works in and after short months', () => {
  // 28 days, but still a month ago today.
  expect(pickLookBack([m('a', '2026-02-10')], '2026-03-10').label).toBe('A month ago today')
  expect(pickLookBack([m('a', '2026-03-03')], '2026-03-31')).toBeNull()
})

test('the look back pick is the same all day', () => {
  const list = Array.from({ length: 20 }, (_, i) => m(`${i}`, `2026-01-${10 + (i % 9)}`))
  expect(pickLookBack(list, '2026-12-29')).toEqual(pickLookBack([...list].reverse(), '2026-12-29'))
})

test('recaps only the month asked for', () => {
  const list = [
    m('a', '2026-10-01', {
      tags: ['coffee', 'walk'],
      place: 'Park',
      channel: 'chat',
      quote: 'one',
    }),
    m('b', '2026-10-09', { tags: ['coffee'], place: 'Park', channel: 'in-person', quote: 'two' }),
    m('c', '2026-11-01', { tags: ['other'], place: 'School' }),
  ]
  expect(monthRecap(list, '2026-10')).toMatchObject({
    tags: [
      { name: 'coffee', count: 2 },
      { name: 'walk', count: 1 },
    ],
    place: { name: 'Park', count: 2 },
    chat: 1,
    inPerson: 1,
    quote: { id: 'b' },
  })
  expect(monthRecap([{ ...list[0], favorite: true }, list[1]], '2026-10').quote.id).toBe('a')
  expect(monthRecap(list, '2026-09')).toBeNull()
})

test('suggests the last-used place first and the most-used tags first', () => {
  const list = [
    m('a', '2026-10-01', { place: 'Park', tags: ['walk'] }),
    m('b', '2026-10-02', { place: 'Park', tags: ['walk', 'sun'] }),
    m('c', '2026-10-03', { place: 'Office', tags: ['coffee'] }),
  ]
  expect(suggestPlaces(list, ['Office', 'Park', 'School'])).toEqual(['Office', 'Park', 'School'])
  expect(suggestTags(list, ['coffee', 'sun', 'unused', 'walk'])).toEqual([
    'walk',
    'coffee',
    'sun',
    'unused',
  ])
  expect(suggestPlaces([], ['School'])).toEqual(['School'])
})
