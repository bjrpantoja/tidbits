import { expect, test } from 'vitest'
import { filterDays } from '@/lib/search'

const days = [
  {
    date: '2026-10-19',
    reflection: 'A slow, gentle day',
    moments: [
      { id: 'a', description: 'Coffee at the Café', tags: ['treat'], channel: 'in-person' },
      { id: 'b', conversation: [{ from: 'me', text: 'Good luck today' }], channel: 'chat' },
    ],
  },
  {
    date: '2026-10-18',
    reflection: '',
    moments: [{ id: 'c', quote: 'Take the long way', place: 'Park' }],
  },
]
const ids = (filters) => filterDays(days, filters).map((d) => d.moments.map((m) => m.id))

test.each([
  ['cafe', [['a']]],
  ['LUCK', [['b']]],
  ['long way', [['c']]],
  ['way long', [['c']]],
  ['park', [['c']]],
  ['#treat', [['a']]],
  ['coffee luck', []],
  ['(', []],
])('searching "%s"', (q, expected) => expect(ids({ q })).toEqual(expected))

test('a day stays when only its reflection matches', () => {
  const [day] = filterDays(days, { q: 'gentle' })
  expect(day).toMatchObject({ date: '2026-10-19', moments: [], reflectionMatches: true })
})

test('combines with the other filters', () => {
  expect(ids({ q: 'coffee', tag: 'treat' })).toEqual([['a']])
  expect(ids({ q: 'coffee', channel: 'chat' })).toEqual([])
  expect(ids({ q: 'gentle', tag: 'treat' })).toEqual([])
  expect(ids({ q: 'coffee', date: '2026-10-18' })).toEqual([])
  expect(ids({ date: '2026-10-19' })).toEqual([['a', 'b']])
})

test('favorites and whole days', () => {
  const list = [
    { date: '2026-10-19', reflection: 'calm', moments: [{ id: 'a', favorite: true }, { id: 'b' }] },
    { date: '2026-10-18', reflection: 'quiet', moments: [] },
  ]
  const found = (f) => filterDays(list, f).map((d) => [d.date, d.moments.map((m) => m.id)])
  expect(found({ favorite: '1' })).toEqual([['2026-10-19', ['a']]])
  expect(found({ date: '2026-10-18' })).toEqual([['2026-10-18', []]])
  expect(found({ date: '2026-10-18', favorite: '1' })).toEqual([])
})
