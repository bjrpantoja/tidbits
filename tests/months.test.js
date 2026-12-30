import { expect, test } from 'vitest'
import { listMonths, pickMonth } from '@/lib/months'

const months = ['2026-12', '2026-10', '2025-12']

test('lists each month with something in it once, newest first', () => {
  const days = ['2026-12-29', '2026-12-01', '2026-10-31', '2025-12-29'].map((date) => ({ date }))
  expect(listMonths(days)).toEqual(months)
  expect(listMonths([])).toEqual([])
})

test.each([
  [undefined, '2026-12'],
  ['nonsense', '2026-12'],
  ['2026-10', '2026-10'],
  ['2026-11', '2026-10'],
  ['2027-03', '2026-12'],
  ['2020-01', '2025-12'],
])('asking for %s shows %s', (wanted, expected) => {
  expect(pickMonth(months, wanted)).toBe(expected)
})

test('an empty journal has no month to show', () => {
  expect(pickMonth([], '2026-10')).toBe('')
  expect(pickMonth([], undefined)).toBe('')
})
