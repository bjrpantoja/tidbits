// Unsaved text, kept in localStorage per account so it survives the app locking or closing. Like
// the offline journal itself it isn't encrypted, but only screens behind the PIN ever read it.

const prefix = (uid) => `tidbits-draft:${uid}:`

export function readDraft(uid, name) {
  try {
    return JSON.parse(localStorage.getItem(prefix(uid) + name))
  } catch {
    return null
  }
}

export function writeDraft(uid, name, value) {
  try {
    localStorage.setItem(prefix(uid) + name, JSON.stringify(value))
  } catch (e) {
    // Storage is full or blocked. Typing should still work, so carry on without a kept draft.
    console.warn('Could not keep this draft', e)
  }
}

export function clearDraft(uid, name) {
  localStorage.removeItem(prefix(uid) + name)
}

export function draftNames(uid) {
  return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    .filter((key) => key?.startsWith(prefix(uid)))
    .map((key) => key.slice(prefix(uid).length))
}

export function clearAllDrafts(uid) {
  draftNames(uid).forEach((name) => clearDraft(uid, name))
}
