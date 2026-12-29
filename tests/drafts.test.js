import { beforeEach, expect, test, vi } from 'vitest'
import { clearAllDrafts, clearDraft, readDraft, writeDraft } from '@/lib/drafts'

beforeEach(() => {
  const items = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => items.set(k, v),
    removeItem: (k) => items.delete(k),
    key: (i) => [...items.keys()][i] ?? null,
    get length() {
      return items.size
    },
  })
})

test('keeps drafts apart by account and name', () => {
  writeDraft('u1', 'import', { text: 'hello' })
  expect(readDraft('u1', 'import')).toEqual({ text: 'hello' })
  expect(readDraft('u2', 'import')).toBeNull()
  clearDraft('u1', 'import')
  expect(readDraft('u1', 'import')).toBeNull()
})

test('signing out clears every draft of that account and nothing else', () => {
  writeDraft('u1', 'moment', 1)
  writeDraft('u1', 'reflection:2026-10-19', 2)
  writeDraft('u2', 'moment', 3)
  localStorage.setItem('tidbits-lock:u1', 'pin')
  clearAllDrafts('u1')
  expect(readDraft('u1', 'moment')).toBeNull()
  expect(readDraft('u1', 'reflection:2026-10-19')).toBeNull()
  expect(readDraft('u2', 'moment')).toBe(3)
  expect(localStorage.getItem('tidbits-lock:u1')).toBe('pin')
})

test('full storage does not break typing', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  localStorage.setItem = () => {
    throw new Error('QuotaExceededError')
  }
  expect(() => writeDraft('u1', 'moment', 'text')).not.toThrow()
})
