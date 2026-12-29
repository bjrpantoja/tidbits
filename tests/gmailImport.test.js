import { expect, test } from 'vitest'
import { parseGmailLog } from '@/lib/gmailImport'

const parse = (text, options) => parseGmailLog(text, { newestYear: 2026, ...options })
const firstMoment = (line, options) => parse(`Oct 19:\n- ${line}`, options).days[0].moments[0]

test('reads days, moments and reflections, stepping the year back', () => {
  const { days, skipped, warnings } = parse(
    'stray line\nJan 2:\n- coffee\nA slow day\nDecember 30:\n- long walk',
  )
  expect(days.map((d) => d.date)).toEqual(['2026-01-02', '2025-12-30'])
  expect(days[0]).toMatchObject({ reflection: 'A slow day', moments: [{ description: 'coffee' }] })
  expect(skipped).toEqual(['stray line'])
  expect(warnings).toEqual([])
})

test('skips dates that do not exist', () => {
  const { days, warnings } = parse('Feb 30:\n- nope')
  expect(days).toEqual([])
  expect(warnings).toHaveLength(1)
})

test('detects quotes, channel, place and tags', () => {
  expect(firstMoment('“see you tomorrow”')).toMatchObject({
    description: '',
    quote: 'see you tomorrow',
  })
  expect(
    firstMoment('texted me from the park about coffee', { places: ['Park'], tags: ['coffee'] }),
  ).toMatchObject({ channel: 'chat', place: 'Park', tags: ['coffee'] })
})

test.each([
  ['dinner by the bay', 'evening'],
  ['call last night', 'evening'],
  ['kwentuhan kagabi', 'evening'],
  ['walked home in the evening', 'pauwi'],
  ['lunch at the office', 'lunch'],
  ['a knight in the play', ''],
])('time of day of "%s" is "%s"', (line, expected) => {
  expect(firstMoment(line).timeOfDay).toBe(expected)
})
