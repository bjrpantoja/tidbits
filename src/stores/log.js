import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  Bytes,
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/firebase'
import { BACKUP_VERSION, fromBase64, planRestore, toBase64, toPlain } from '@/lib/backup'
import { suggestPlaces, suggestTags } from '@/lib/suggest'
import { useAuthStore } from '@/stores/auth'

// The people collection exists from day one but is hidden in the UI; the app logs for one person.
const DEFAULT_PERSON_ID = 'default'

const DEFAULT_PLACES = ['Coffee shop', 'Office', 'School', 'Park']

// How long Undo is offered after deleting a moment. Its photos are only erased a little later, so
// a last-second Undo still finds them.
const UNDO_MS = 6_000
const ERASE_AFTER_MS = 8_000

// Tag names become document IDs, which can't contain "/".
export function tagId(name) {
  return (
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '') || 'tag'
  )
}

function momentKey(date, moment) {
  const text =
    moment.description || moment.quote || moment.conversation?.map((l) => l.text).join(' ') || ''
  return `${date}|${text.trim().toLowerCase()}`
}

function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

export const useLogStore = defineStore('log', () => {
  const auth = useAuthStore()

  const people = shallowRef([])
  const moments = shallowRef([])
  const entries = shallowRef({})
  const tags = shallowRef([])
  // Only the tags that were given a color: name → color.
  const tagColors = shallowRef({})
  const loading = ref(true)
  const hasPendingWrites = ref(false)
  const error = ref('')
  // Whether the moments and reflections shown are known to match the server.
  const momentsCurrent = ref(false)
  const entriesCurrent = ref(false)
  const upToDate = computed(() => momentsCurrent.value && entriesCurrent.value)
  // The moment that can still be brought back, just after it was deleted.
  const deleted = shallowRef(null)

  let undoTimer = null
  let eraseTimer = null
  let unsubscribers = []

  function col(name) {
    return collection(db, 'users', auth.user.uid, name)
  }

  function onError(e) {
    console.error(e)
    error.value = e.message
    loading.value = false
  }

  // Writes are applied to the local cache immediately; the returned promise only settles once
  // the server confirms, which never happens while offline. So callers don't await it.
  function commitInBackground(promise) {
    promise.catch(onError)
  }

  // Collects any number of writes into batches, since Firestore allows 500 per batch.
  function batchWriter() {
    let batch = writeBatch(db)
    let ops = 0
    function commit() {
      if (ops) commitInBackground(batch.commit())
      batch = writeBatch(db)
      ops = 0
    }
    function write(apply) {
      apply(batch)
      if (++ops >= 450) commit()
    }
    return { write, commit }
  }

  function start() {
    loading.value = true
    erasePhotos()

    unsubscribers.push(
      onSnapshot(
        col('people'),
        (snap) => {
          people.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          // Only create the default person once the server confirms there are none,
          // so a cold offline start can't overwrite an existing record.
          if (snap.empty && !snap.metadata.fromCache) {
            commitInBackground(
              setDoc(doc(col('people'), DEFAULT_PERSON_ID), {
                name: 'Default',
                createdAt: serverTimestamp(),
              }),
            )
          }
        },
        onError,
      ),

      onSnapshot(
        query(col('moments'), orderBy('date', 'desc')),
        { includeMetadataChanges: true },
        (snap) => {
          moments.value = snap.docs.map((d) => {
            const data = d.data()
            return {
              id: d.id,
              ...data,
              // Older moments kept a separate "About" topic; it now reads as one more tag.
              tags: [...new Set([...(data.tags ?? []), data.context?.trim().toLowerCase()])].filter(
                Boolean,
              ),
              loggedAt: data.loggedAt?.toDate() ?? null,
              pending: d.metadata.hasPendingWrites,
            }
          })
          hasPendingWrites.value = snap.metadata.hasPendingWrites
          momentsCurrent.value = !snap.metadata.fromCache
          loading.value = false
        },
        onError,
      ),

      onSnapshot(
        col('entries'),
        { includeMetadataChanges: true },
        (snap) => {
          entries.value = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))
          entriesCurrent.value = !snap.metadata.fromCache
        },
        onError,
      ),

      onSnapshot(
        query(col('tags'), orderBy('name')),
        (snap) => {
          const list = snap.docs.map((d) => d.data())
          tags.value = list.map((tag) => tag.name)
          tagColors.value = Object.fromEntries(
            list.filter((tag) => tag.color).map((tag) => [tag.name, tag.color]),
          )
        },
        onError,
      ),
    )
  }

  function stop() {
    unsubscribers.forEach((unsubscribe) => unsubscribe())
    unsubscribers = []
    people.value = []
    moments.value = []
    entries.value = {}
    tags.value = []
    tagColors.value = {}
    hasPendingWrites.value = false
    momentsCurrent.value = false
    entriesCurrent.value = false
    clearTimeout(undoTimer)
    clearTimeout(eraseTimer)
    deleted.value = null
  }

  watch(
    () => auth.user?.uid,
    (uid) => {
      stop()
      if (uid) start()
    },
    { immediate: true },
  )

  const personId = computed(() => people.value[0]?.id ?? DEFAULT_PERSON_ID)

  function entryId(date) {
    return `${personId.value}_${date}`
  }

  // Timeline: one group per day, newest day first, moments within a day in logged order.
  const days = computed(() => {
    const byDate = new Map()
    for (const moment of moments.value) {
      if (moment.personId !== personId.value) continue
      if (!byDate.has(moment.date)) byDate.set(moment.date, [])
      byDate.get(moment.date).push(moment)
    }
    for (const entry of Object.values(entries.value)) {
      if (entry.personId === personId.value && entry.reflection && !byDate.has(entry.date)) {
        byDate.set(entry.date, [])
      }
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, list]) => ({
        date,
        reflection: entries.value[entryId(date)]?.reflection ?? '',
        moments: list.sort((a, b) => (a.loggedAt ?? 0) - (b.loggedAt ?? 0)),
      }))
  })

  const places = computed(() =>
    uniqueSorted([...DEFAULT_PLACES, ...moments.value.map((m) => m.place)]),
  )

  // For the moment sheet: the likely ones first.
  const suggestedPlaces = computed(() => suggestPlaces(moments.value, places.value))
  const suggestedTags = computed(() => suggestTags(moments.value, tags.value))

  // Every tag with how many moments use it, most used first. Includes tags nothing uses any more.
  const tagCounts = computed(() => {
    const counts = new Map(tags.value.map((name) => [name, 0]))
    for (const m of moments.value) for (const t of m.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
    return [...counts]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  })

  function cleanForm(form) {
    return {
      description: form.description.trim(),
      quote: form.quote.trim(),
      // Back-and-forth lines, oldest first; each is said by 'me' or 'them'.
      conversation: (form.conversation ?? [])
        .map((line) => ({ from: line.from === 'me' ? 'me' : 'them', text: line.text.trim() }))
        .filter((line) => line.text),
      channel: form.channel,
      timeOfDay: form.timeOfDay,
      place: form.place.trim(),
      tags: [...new Set(form.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))],
      // Only the small metadata and thumbnail live on the moment; image bytes are attachments.
      photos: form.photos.map(({ id, parts, width, height, kind, mime, thumb }) => ({
        id,
        parts,
        width,
        height,
        kind,
        mime,
        thumb,
      })),
      date: form.date,
    }
  }

  function attachmentRef(photoId, part) {
    return doc(col('attachments'), `${photoId}_${part}`)
  }

  function newPhotoId() {
    return doc(col('attachments')).id
  }

  // Adds the moment, makes sure its day's entry exists, and registers any new tags,
  // all in one atomic write. New photo bytes (photoId → Uint8Array[]) are written first, one
  // batch per photo to stay well under Firestore's 10 MiB request limit; removed photos'
  // attachments are deleted with the moment write.
  function saveMoment(form, id = null, { newPhotoParts = new Map(), removedPhotos = [] } = {}) {
    const fields = cleanForm(form)
    const ref = id ? doc(col('moments'), id) : doc(col('moments'))

    for (const [photoId, parts] of newPhotoParts) {
      const photo = fields.photos.find((p) => p.id === photoId)
      if (!photo) continue
      const photoBatch = writeBatch(db)
      parts.forEach((bytes, part) => {
        photoBatch.set(attachmentRef(photoId, part), {
          momentId: ref.id,
          photoId,
          part,
          parts: parts.length,
          mime: photo.mime,
          bytes: Bytes.fromUint8Array(bytes),
          createdAt: serverTimestamp(),
        })
      })
      commitInBackground(photoBatch.commit())
    }

    const batch = writeBatch(db)
    for (const photo of removedPhotos) {
      for (let part = 0; part < photo.parts; part++) batch.delete(attachmentRef(photo.id, part))
    }
    const base = {
      ...fields,
      personId: personId.value,
      entryId: entryId(fields.date),
      updatedAt: serverTimestamp(),
    }

    if (id) {
      batch.update(ref, { ...base, context: deleteField() })
    } else {
      batch.set(ref, {
        ...base,
        loggedAt: Timestamp.now(),
        createdAt: serverTimestamp(),
      })
    }

    batch.set(
      doc(col('entries'), entryId(fields.date)),
      { personId: personId.value, date: fields.date, updatedAt: serverTimestamp() },
      { merge: true },
    )

    for (const name of fields.tags) {
      if (!tags.value.includes(name)) {
        batch.set(doc(col('tags'), tagId(name)), { name }, { merge: true })
      }
    }

    commitInBackground(batch.commit())
  }

  // Photos of deleted moments wait here until Undo has passed. The list is on the device, so they
  // are still erased if the app closes first.
  function eraseKey() {
    return `tidbits-erase:${auth.user.uid}`
  }

  function readEraseList() {
    try {
      return JSON.parse(localStorage.getItem(eraseKey())) ?? []
    } catch {
      return []
    }
  }

  function writeEraseList(list) {
    if (list.length) localStorage.setItem(eraseKey(), JSON.stringify(list))
    else localStorage.removeItem(eraseKey())
  }

  // Erases the photos that are due and comes back for the rest.
  function erasePhotos() {
    clearTimeout(eraseTimer)
    if (!auth.user) return
    const list = readEraseList()
    const waiting = list.filter((photo) => photo.due > Date.now())
    const { write, commit } = batchWriter()
    for (const { id, parts } of list.filter((photo) => !waiting.includes(photo))) {
      for (let part = 0; part < parts; part++) write((b) => b.delete(attachmentRef(id, part)))
    }
    commit()
    writeEraseList(waiting)
    if (waiting.length) {
      const next = Math.min(...waiting.map((photo) => photo.due))
      eraseTimer = setTimeout(erasePhotos, next - Date.now() + 50)
    }
  }

  function keepPhotos(photos) {
    const ids = new Set(photos.map((photo) => photo.id))
    writeEraseList(readEraseList().filter((photo) => !ids.has(photo.id)))
  }

  function deleteMoment(id) {
    const moment = moments.value.find((m) => m.id === id)
    if (!moment) return
    const due = Date.now() + ERASE_AFTER_MS
    const photos = (moment.photos ?? []).map(({ id, parts }) => ({ id, parts, due }))
    writeEraseList([...readEraseList(), ...photos])
    commitInBackground(deleteDoc(doc(col('moments'), id)))
    erasePhotos()

    clearTimeout(undoTimer)
    deleted.value = moment
    undoTimer = setTimeout(() => (deleted.value = null), UNDO_MS)
  }

  function undoDelete() {
    const moment = deleted.value
    if (!moment) return
    clearTimeout(undoTimer)
    deleted.value = null
    keepPhotos(moment.photos ?? [])
    const { id, pending: _pending, context: _context, ...fields } = moment
    commitInBackground(
      setDoc(doc(col('moments'), id), {
        ...fields,
        // Empty when the moment was deleted before it ever reached the server.
        createdAt: fields.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    )
  }

  // Renames a tag on every moment that has it, or removes it when there's no new name. Renaming to
  // a tag that already exists merges the two.
  function replaceTag(from, to = '') {
    const { write, commit } = batchWriter()
    // Before adding the new name: "long walk" and "long-walk" share a document ID.
    if (tags.value.includes(from)) write((b) => b.delete(doc(col('tags'), tagId(from))))
    if (to) {
      const tag = { name: to }
      const color = tagColors.value[to] ?? tagColors.value[from]
      if (color) tag.color = color
      write((b) => b.set(doc(col('tags'), tagId(to)), tag))
    }
    for (const moment of moments.value) {
      if (!moment.tags.includes(from)) continue
      const renamed = moment.tags.map((t) => (t === from ? to : t)).filter(Boolean)
      write((b) =>
        b.update(doc(col('moments'), moment.id), {
          tags: [...new Set(renamed)],
          context: deleteField(),
          updatedAt: serverTimestamp(),
        }),
      )
    }
    commit()
  }

  // An empty color takes it away.
  function setTagColor(name, color) {
    commitInBackground(
      setDoc(
        doc(col('tags'), tagId(name)),
        { name, color: color || deleteField() },
        { merge: true },
      ),
    )
  }

  function toggleFavorite(moment) {
    commitInBackground(
      updateDoc(doc(col('moments'), moment.id), {
        favorite: !moment.favorite,
        updatedAt: serverTimestamp(),
      }),
    )
  }

  // Loads a photo's full-size parts (from the offline cache when there's no connection) and
  // returns object URLs, top to bottom. The caller revokes them when done.
  async function loadPhoto(photo) {
    const snaps = await Promise.all(
      Array.from({ length: photo.parts }, (_, part) => getDoc(attachmentRef(photo.id, part))),
    )
    return snaps.map((snap) => {
      if (!snap.exists()) throw new Error('This photo hasn’t finished uploading from its device.')
      const { bytes, mime } = snap.data()
      return URL.createObjectURL(new Blob([bytes.toUint8Array()], { type: mime }))
    })
  }

  function saveReflection(date, reflection) {
    commitInBackground(
      setDoc(
        doc(col('entries'), entryId(date)),
        {
          personId: personId.value,
          date,
          reflection: reflection.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
    )
  }

  // A complete, independent copy of this account's data. Photos are optional because they
  // make the file much bigger.
  async function exportData({ includePhotos = false } = {}) {
    const data = {
      app: 'tidbits',
      version: BACKUP_VERSION,
      exportedAt: new Date(),
      account: auth.user.email,
      people: people.value,
      entries: Object.entries(entries.value).map(([id, entry]) => ({ id, ...entry })),
      tags: tags.value,
      tagColors: tagColors.value,
      moments: moments.value.map(({ pending: _pending, ...moment }) => moment),
    }
    if (includePhotos) {
      const snap = await getDocs(col('attachments'))
      data.attachments = snap.docs.map((d) => {
        const { bytes, ...rest } = d.data()
        return { id: d.id, ...rest, base64: toBase64(bytes.toUint8Array()) }
      })
    }
    return toPlain(data)
  }

  // What restoring this backup would change right now. See planRestore.
  function previewRestore(backup) {
    return planRestore(
      backup,
      { moments: moments.value, entries: entries.value, tags: tags.value },
      entryId,
    )
  }

  // Writes a backup read by readBackup. Only call this while upToDate: against a half-loaded
  // journal, newer edits would look missing and be overwritten.
  async function restoreBackup(backup) {
    const plan = previewRestore(backup)
    const restored = [...plan.add, ...plan.update]
    const images = new Map()
    for (const a of backup.attachments) {
      if (!images.has(a.photoId)) images.set(a.photoId, [])
      images.get(a.photoId).push(a)
    }

    // Moments that are already here may still lack their full-size photos, for example after
    // restoring a backup made without them.
    const maybeMissing = plan.keep.flatMap((m) => m.photos ?? []).filter((p) => images.has(p.id))
    const missing = await Promise.all(
      maybeMissing.map(async (photo) => {
        const snap = await getDoc(attachmentRef(photo.id, 0)).catch(() => null)
        return snap && !snap.exists() ? photo : null
      }),
    )

    const photos = [...restored.flatMap((m) => m.photos), ...missing.filter(Boolean)]
    keepPhotos(photos)
    for (const photo of photos) {
      for (const { id, base64, momentId, photoId, part, parts, mime } of images.get(photo.id) ??
        []) {
        commitInBackground(
          setDoc(doc(col('attachments'), id), {
            momentId,
            photoId,
            part,
            parts: parts ?? photo.parts,
            mime,
            bytes: Bytes.fromUint8Array(fromBase64(base64)),
            createdAt: serverTimestamp(),
          }),
        )
      }
    }

    const { write, commit } = batchWriter()
    const live = new Map(moments.value.map((m) => [m.id, m]))
    const dates = new Set()
    for (const { id, ...fields } of restored) {
      const kept = new Set(fields.photos.map((p) => p.id))
      for (const photo of live.get(id)?.photos ?? []) {
        if (kept.has(photo.id)) continue
        for (let part = 0; part < photo.parts; part++) {
          write((b) => b.delete(attachmentRef(photo.id, part)))
        }
      }
      dates.add(fields.date)
      write((b) =>
        b.set(doc(col('moments'), id), {
          ...fields,
          personId: personId.value,
          entryId: entryId(fields.date),
        }),
      )
    }

    const reflections = new Map(plan.reflections.map((r) => [r.date, r.reflection]))
    for (const date of new Set([...dates, ...reflections.keys()])) {
      const entry = { personId: personId.value, date, updatedAt: serverTimestamp() }
      if (reflections.has(date)) entry.reflection = reflections.get(date)
      write((b) => b.set(doc(col('entries'), entryId(date)), entry, { merge: true }))
    }
    for (const name of plan.tags) {
      const tag = { name }
      // Only for tags being added; one that's already here keeps the look it has now.
      if (backup.tagColors[name]) tag.color = backup.tagColors[name]
      write((b) => b.set(doc(col('tags'), tagId(name)), tag, { merge: true }))
    }
    commit()
    return { added: plan.add.length, updated: plan.update.length, reflections: reflections.size }
  }

  // Writes parsed Gmail-draft days. Moments already in the log (same date and text) are skipped,
  // so importing the same draft twice is safe; existing reflections are never overwritten.
  function importDays(days) {
    const existing = new Set(moments.value.map((m) => momentKey(m.date, m)))
    const newTags = new Set()
    const result = { added: 0, duplicates: 0, reflections: 0 }
    const { write, commit } = batchWriter()

    for (const day of days) {
      const id = entryId(day.date)
      const [y, m, d] = day.date.split('-').map(Number)
      let added = 0

      day.moments.forEach((moment, i) => {
        if (!moment.description.trim() && !moment.quote.trim()) return
        const key = momentKey(day.date, moment)
        if (existing.has(key)) {
          result.duplicates++
          return
        }
        existing.add(key)
        moment.tags.forEach((t) => !tags.value.includes(t) && newTags.add(t))
        write((b) =>
          b.set(doc(col('moments')), {
            ...moment,
            photos: [],
            personId: personId.value,
            entryId: id,
            date: day.date,
            // Keeps the draft's top-to-bottom order within the day.
            loggedAt: Timestamp.fromDate(new Date(y, m - 1, d, 12, 0, i)),
            source: 'gmail-import',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        )
        added++
      })
      result.added += added

      const entry = { personId: personId.value, date: day.date, updatedAt: serverTimestamp() }
      if (day.reflection && !entries.value[id]?.reflection) {
        entry.reflection = day.reflection
        result.reflections++
      }
      if (added || entry.reflection) {
        write((b) => b.set(doc(col('entries'), id), entry, { merge: true }))
      }
    }

    newTags.forEach((name) =>
      write((b) => b.set(doc(col('tags'), tagId(name)), { name }, { merge: true })),
    )
    commit()
    return result
  }

  return {
    moments,
    tags,
    tagCounts,
    tagColors,
    days,
    places,
    suggestedPlaces,
    suggestedTags,
    loading,
    hasPendingWrites,
    upToDate,
    error,
    deleted,
    newPhotoId,
    saveMoment,
    deleteMoment,
    undoDelete,
    replaceTag,
    setTagColor,
    toggleFavorite,
    loadPhoto,
    saveReflection,
    exportData,
    previewRestore,
    restoreBackup,
    importDays,
  }
})
