import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  Bytes,
  Timestamp,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore'
import { db } from '@/firebase'
import { useAuthStore } from '@/stores/auth'

// The people collection exists from day one but is hidden in the UI; the app logs for one person.
const DEFAULT_PERSON_ID = 'default'

const DEFAULT_PLACES = ['Coffee shop', 'Office', 'School', 'Park']

// Tag names become document IDs, which can't contain "/".
export function tagId(name) {
  return (
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '') || 'tag'
  )
}

// Firestore Timestamps and Dates become ISO strings so the export is plain JSON.
function toPlain(value) {
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(toPlain)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toPlain(v)]))
  }
  return value
}

function toBase64(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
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
  const loading = ref(true)
  const hasPendingWrites = ref(false)
  const error = ref('')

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

  function start() {
    loading.value = true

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
          loading.value = false
        },
        onError,
      ),

      onSnapshot(
        col('entries'),
        (snap) => {
          entries.value = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]))
        },
        onError,
      ),

      onSnapshot(
        query(col('tags'), orderBy('name')),
        (snap) => {
          tags.value = snap.docs.map((d) => d.data().name)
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
    hasPendingWrites.value = false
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

  function deleteMoment(id) {
    const batch = writeBatch(db)
    const moment = moments.value.find((m) => m.id === id)
    for (const photo of moment?.photos ?? []) {
      for (let part = 0; part < photo.parts; part++) batch.delete(attachmentRef(photo.id, part))
    }
    batch.delete(doc(col('moments'), id))
    commitInBackground(batch.commit())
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
      version: 1,
      exportedAt: new Date(),
      account: auth.user.email,
      people: people.value,
      entries: Object.entries(entries.value).map(([id, entry]) => ({ id, ...entry })),
      tags: tags.value,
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

  // Writes parsed Gmail-draft days. Moments already in the log (same date and text) are skipped,
  // so importing the same draft twice is safe; existing reflections are never overwritten.
  function importDays(days) {
    const existing = new Set(moments.value.map((m) => momentKey(m.date, m)))
    const newTags = new Set()
    const result = { added: 0, duplicates: 0, reflections: 0 }
    let batch = writeBatch(db)
    let ops = 0

    // Firestore allows 500 writes per batch.
    function write(apply) {
      apply(batch)
      if (++ops >= 450) {
        commitInBackground(batch.commit())
        batch = writeBatch(db)
        ops = 0
      }
    }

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
    if (ops) commitInBackground(batch.commit())
    return result
  }

  return {
    moments,
    tags,
    days,
    places,
    loading,
    hasPendingWrites,
    error,
    newPhotoId,
    saveMoment,
    deleteMoment,
    loadPhoto,
    saveReflection,
    exportData,
    importDays,
  }
})
