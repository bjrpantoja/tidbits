import { clearDraft, draftNames, readDraft, writeDraft } from '@/lib/drafts'
import { useAuthStore } from '@/stores/auth'

// Drafts for the signed-in account. The auth store clears them all on sign-out.
export function useDrafts() {
  const auth = useAuthStore()
  return {
    names: () => (auth.user ? draftNames(auth.user.uid) : []),
    read: (name) => (auth.user ? readDraft(auth.user.uid, name) : null),
    write: (name, value) => auth.user && writeDraft(auth.user.uid, name, value),
    clear: (name) => auth.user && clearDraft(auth.user.uid, name),
  }
}
