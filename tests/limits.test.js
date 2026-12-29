import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { TAG_COLORS } from '@/lib/tagColors'
import { MAX_LINES, MAX_PHOTOS, MAX_TAGS } from '@/lib/limits'

test('the form and firestore.rules agree on the limits', () => {
  const rules = readFileSync('firestore.rules', 'utf8')
  expect(rules).toContain(`tags.size() <= ${MAX_TAGS}`)
  expect(rules).toContain(`get('photos', []).size() <= ${MAX_PHOTOS}`)
  expect(rules).toContain(`get('conversation', []).size() <= ${MAX_LINES}`)
  expect(rules).toContain(`in [${TAG_COLORS.map((c) => `'${c.value}'`).join(', ')}]`)
})
