import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { dayParts, formatDay, guessTimeOfDay, parseISODate, toISODate } from '@/lib/dates'

beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 0, 1, 23, 30) }))
afterEach(() => vi.useRealTimers())

test('dates stay on the local day, even late at night', () => {
  expect(toISODate()).toBe('2026-01-01')
  expect(toISODate(parseISODate('2026-03-09'))).toBe('2026-03-09')
})

test('names today and yesterday, across a new year', () => {
  expect(formatDay('2026-01-01')).toBe('Today')
  expect(formatDay('2025-12-31')).toBe('Yesterday')
  expect(dayParts('2025-12-31')).toMatchObject({ day: 31, title: 'Yesterday' })
  expect(dayParts('2025-12-30').title).not.toBe('Yesterday')
})

describe('time of day', () => {
  test.each([
    [10, 59, 'morning'],
    [12, 59, 'lunch'],
    [16, 59, 'afternoon'],
    [17, 30, 'pauwi'],
    [18, 59, 'pauwi'],
    [19, 0, 'evening'],
    [20, 0, 'evening'],
  ])('%i:%i is %s', (h, m, expected) => {
    expect(guessTimeOfDay(new Date(2026, 0, 1, h, m))).toBe(expected)
  })
})
