<script>
// The app lock unmounts everything, so a sheet that's open when the app locks parks its unsaved
// state here, photos included, and reopens with it after unlocking. The words are also kept as a
// draft on the device, for when the app closes altogether.
let parked = null
let nextLineKey = 0
</script>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import ChipPicker from '@/components/ChipPicker.vue'
import TagInput from '@/components/TagInput.vue'
import { TIMES_OF_DAY, guessTimeOfDay, toISODate } from '@/lib/dates'
import { prepareImage } from '@/lib/images'
import { MAX_LINES, MAX_PHOTOS, MAX_TAGS } from '@/lib/limits'
import { useAuthStore } from '@/stores/auth'
import { useDrafts } from '@/stores/drafts'
import { useLogStore } from '@/stores/log'

const emit = defineEmits(['saved'])

const CHANNELS = [
  { value: 'in-person', label: 'In person' },
  { value: 'chat', label: 'Chat' },
]
const SPEAKERS = { me: 'Me', them: 'Them' }

const log = useLogStore()
const auth = useAuthStore()
const drafts = useDrafts()
const session = auth.session
// Left over from before a sign-out: it may be someone else's.
if (parked?.session !== session) parked = null

const dialog = ref(null)
const descriptionInput = ref(null)
const editingId = ref(null)
const fileInput = ref(null)
// "What happened" is written either as a note or as conversation lines.
const style = ref('note')
// How, When, Where and Tags stay folded into one line until they're needed.
const showDetails = ref(false)

// Image bytes for photos added in this session, kept out of reactive state (photoId → parts).
let newPhotoParts = new Map()
let originalPhotos = []
const preparing = ref(0)
const photoError = ref('')

// Photos still being prepared when the app locks land in the parked form, so it's reused as is.
const form = parked?.form ?? reactive(blankForm())
// What the form looked like when opened, to tell whether there's anything to lose.
let openedAs = ''
const snapshot = () => JSON.stringify([style.value, form])

function blankForm() {
  return {
    description: '',
    quote: '',
    conversation: [],
    channel: 'in-person',
    timeOfDay: guessTimeOfDay(),
    place: '',
    tags: [],
    photos: [],
    date: toISODate(),
  }
}

const hasConversation = computed(() => form.conversation.some((line) => line.text.trim()))

const canSave = computed(
  () =>
    !preparing.value &&
    form.tags.length <= MAX_TAGS &&
    ((style.value === 'note' ? form.description.trim() : hasConversation.value) ||
      form.quote.trim() ||
      form.photos.length),
)

const linesFull = computed(() => form.conversation.length >= MAX_LINES)
const photosLeft = computed(() => MAX_PHOTOS - form.photos.length - preparing.value)

const details = computed(() =>
  [
    CHANNELS.find((c) => c.value === form.channel)?.label,
    TIMES_OF_DAY.find((t) => t.value === form.timeOfDay)?.label,
    form.place,
  ]
    .filter(Boolean)
    .join(' · '),
)

function newLine(from) {
  return { key: nextLineKey++, from, text: '' }
}

// open() for a new moment (date and time of day auto-filled); open(moment) to edit one.
async function open(moment = null) {
  // Already showing a draft that came back: don't replace it.
  if (dialog.value.open) return
  editingId.value = moment?.id ?? null
  newPhotoParts = new Map()
  originalPhotos = moment?.photos ?? []
  photoError.value = ''
  Object.assign(form, blankForm())
  if (moment) {
    for (const key of Object.keys(form)) {
      form[key] = Array.isArray(moment[key]) ? [...moment[key]] : (moment[key] ?? form[key])
    }
    // Copy each line so typing doesn't change the saved moment before Save.
    form.conversation = form.conversation.map((line) => ({ ...line, key: nextLineKey++ }))
  }
  style.value = form.conversation.length ? 'conversation' : 'note'
  showDetails.value = !!moment
  openedAs = snapshot()
  dialog.value.showModal()
  await nextTick()
  focusWhatHappened()
}

// Keep the words on the device while there's something to lose. New photos are too big for that.
watch(snapshot, (now) => {
  if (!dialog.value?.open) return
  if (now === openedAs) return drafts.clear('moment')
  drafts.write('moment', {
    form: { ...form, photos: form.photos.filter((p) => !newPhotoParts.has(p.id)) },
    style: style.value,
    editingId: editingId.value,
    originalPhotos,
    lostPhotos: newPhotoParts.size > 0,
  })
})

function openDraft(draft) {
  Object.assign(form, blankForm(), draft.form)
  form.conversation = form.conversation.map((line) => ({ ...line, key: nextLineKey++ }))
  style.value = draft.style
  editingId.value = draft.editingId
  originalPhotos = draft.originalPhotos
  if (draft.lostPhotos) {
    photoError.value = 'Tidbits closed before this was saved. Add your new photos again.'
  }
  showDetails.value = !!(draft.editingId || form.place || form.tags.length)
  // Matches nothing, so closing always asks first.
  openedAs = ''
  dialog.value.showModal()
}

onBeforeUnmount(() => {
  if (!dialog.value.open || auth.session !== session) return
  parked = {
    session,
    showDetails: showDetails.value,
    form,
    style: style.value,
    editingId: editingId.value,
    newPhotoParts,
    originalPhotos,
    openedAs,
  }
})

onMounted(() => {
  if (!parked) {
    const draft = drafts.read('moment')
    if (draft) openDraft(draft)
    return
  }
  ;({ newPhotoParts, originalPhotos, openedAs } = parked)
  style.value = parked.style
  showDetails.value = parked.showDetails
  editingId.value = parked.editingId
  parked = null
  dialog.value.showModal()
})

function focusLine(index) {
  const inputs = dialog.value.querySelectorAll('.convo-editor input')
  inputs[Math.min(index, inputs.length - 1)]?.focus()
}

function focusWhatHappened() {
  if (style.value === 'note') descriptionInput.value.focus()
  else focusLine(Infinity)
}

// Switching keeps what was typed in the other style until the sheet closes; only the chosen
// style is saved.
async function setStyle(value) {
  style.value = value
  if (value === 'conversation' && !form.conversation.length) {
    form.conversation.push(newLine('them'), newLine('me'))
  }
  await nextTick()
  if (value === 'conversation') focusLine(0)
  else descriptionInput.value.focus()
}

function toggleSpeaker(line) {
  line.from = line.from === 'me' ? 'them' : 'me'
}

// Enter starts the next line, said by the other person.
async function addLine(index) {
  if (linesFull.value) return
  const from = form.conversation[index]?.from === 'me' ? 'them' : 'me'
  form.conversation.splice(index + 1, 0, newLine(from))
  await nextTick()
  focusLine(index + 1)
}

// Backspace on an empty line removes it and moves up to the line above.
async function removeLine(index, e) {
  if (form.conversation[index].text || form.conversation.length === 1) return
  e.preventDefault()
  form.conversation.splice(index, 1)
  await nextTick()
  focusLine(Math.max(index - 1, 0))
}

function close() {
  dialog.value.close()
  drafts.clear('moment')
}

async function addPhotos(e) {
  const picked = [...e.target.files]
  const files = picked.slice(0, Math.max(photosLeft.value, 0))
  e.target.value = ''
  photoError.value =
    files.length < picked.length
      ? `A moment can hold ${MAX_PHOTOS} photos, so ${picked.length - files.length} weren’t added.`
      : ''
  preparing.value += files.length
  for (const file of files) {
    try {
      const { parts, ...photo } = await prepareImage(file)
      photo.id = log.newPhotoId()
      photo.parts = parts.length
      newPhotoParts.set(photo.id, parts)
      form.photos.push(photo)
    } catch (err) {
      console.error(err)
      photoError.value = err.message || `Couldn't add ${file.name}.`
    } finally {
      preparing.value--
    }
  }
}

function removePhoto(photo) {
  form.photos = form.photos.filter((p) => p.id !== photo.id)
  newPhotoParts.delete(photo.id)
}

function save() {
  if (!canSave.value) return
  const kept = new Set(form.photos.map((p) => p.id))
  const fields =
    style.value === 'note' ? { ...form, conversation: [] } : { ...form, description: '' }
  // A draft may be for a moment that was deleted meanwhile; then it's saved as a new one.
  const exists = log.moments.some((m) => m.id === editingId.value)
  log.saveMoment(fields, exists ? editingId.value : null, {
    newPhotoParts,
    removedPhotos: originalPhotos.filter((p) => !kept.has(p.id)),
  })
  emit('saved', fields.date)
  close()
}

function remove() {
  log.deleteMoment(editingId.value)
  close()
}

// Tapping the dimmed backdrop or pressing Esc closes the sheet, but asks first if that would
// throw away changes. Cancel is a deliberate tap, so it closes without asking.
function dismiss() {
  if (snapshot() === openedAs || confirm('Discard your changes?')) close()
}

function onDialogClick(e) {
  if (e.target === dialog.value) dismiss()
}

function onCancel(e) {
  e.preventDefault()
  dismiss()
}

defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" class="sheet" @click="onDialogClick" @cancel="onCancel">
    <form class="sheet-body" @submit.prevent="save">
      <header class="sheet-header">
        <button type="button" class="btn link" @click="close">Cancel</button>
        <h2>{{ editingId ? 'Edit moment' : 'New moment' }}</h2>
        <button type="submit" class="btn primary small" :disabled="!canSave">Save</button>
      </header>

      <div class="field">
        <div class="field-head">
          <label class="field-label" for="moment-description">What happened</label>
          <div class="segmented" role="group" aria-label="Write as">
            <button type="button" :aria-pressed="style === 'note'" @click="setStyle('note')">
              Note
            </button>
            <button
              type="button"
              :aria-pressed="style === 'conversation'"
              @click="setStyle('conversation')"
            >
              Conversation
            </button>
          </div>
        </div>
        <textarea
          v-if="style === 'note'"
          id="moment-description"
          ref="descriptionInput"
          v-model="form.description"
          rows="3"
          autofocus
          placeholder="Coffee after class, the long way home…"
          enterkeyhint="done"
          @keydown.enter.exact.prevent="save"
        ></textarea>
        <template v-else>
          <ol class="convo-editor">
            <li v-for="(line, i) in form.conversation" :key="line.key" :class="line.from">
              <button
                type="button"
                class="speaker"
                :aria-label="`Said by ${SPEAKERS[line.from]}. Tap to switch.`"
                @click="toggleSpeaker(line)"
              >
                {{ SPEAKERS[line.from] }}
              </button>
              <input
                v-model="line.text"
                :aria-label="`Line ${i + 1}, said by ${SPEAKERS[line.from]}`"
                :placeholder="line.from === 'me' ? 'What you said' : 'What they said'"
                enterkeyhint="next"
                @keydown.enter.prevent="addLine(i)"
                @keydown.backspace="removeLine(i, $event)"
              />
            </li>
          </ol>
          <button
            v-if="!linesFull"
            type="button"
            class="btn link small add-line"
            @click="addLine(form.conversation.length - 1)"
          >
            + Line
          </button>
          <p v-if="linesFull" class="hint" role="status">
            That’s the most lines a conversation can have ({{ MAX_LINES }}).
          </p>
          <p v-else class="hint muted">
            Tap Me / Them to switch who said it. Enter adds the next line.
          </p>
        </template>
      </div>
      <div class="details">
        <button
          type="button"
          class="details-toggle"
          :aria-expanded="showDetails"
          aria-controls="moment-details"
          @click="showDetails = !showDetails"
        >
          <span class="field-label">Details</span>
          <span class="details-summary">
            {{ details }}
            <template v-for="tag in form.tags" :key="tag">
              {{ ' ' }}<span class="tag" :data-tag-color="log.tagColors[tag]">#{{ tag }}</span>
            </template>
          </span>
          <svg
            class="chevron"
            :class="{ open: showDetails }"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
        <div v-if="showDetails" id="moment-details" class="details-body">
          <fieldset>
            <legend>How</legend>
            <ChipPicker v-model="form.channel" :options="CHANNELS" required />
          </fieldset>
          <fieldset>
            <legend>When</legend>
            <ChipPicker v-model="form.timeOfDay" :options="TIMES_OF_DAY" />
          </fieldset>
          <fieldset>
            <legend>Where</legend>
            <ChipPicker
              v-model="form.place"
              :options="log.suggestedPlaces"
              :limit="6"
              allow-custom
            />
          </fieldset>
          <fieldset>
            <legend>Tags</legend>
            <TagInput
              v-model="form.tags"
              :suggestions="log.suggestedTags"
              :colors="log.tagColors"
              :limit="8"
              :max="MAX_TAGS"
            />
          </fieldset>
        </div>
      </div>
      <div class="field">
        <label class="field-label" for="moment-quote">A line worth keeping</label>
        <input id="moment-quote" v-model="form.quote" class="quote-input" placeholder="Optional" />
      </div>

      <fieldset>
        <legend>Photos</legend>
        <div class="photos">
          <div v-for="photo in form.photos" :key="photo.id" class="photo">
            <img :src="photo.thumb" alt="" />
            <button
              type="button"
              class="remove"
              aria-label="Remove photo"
              @click="removePhoto(photo)"
            >
              ×
            </button>
          </div>
          <div v-for="n in preparing" :key="`preparing-${n}`" class="photo preparing">…</div>
          <button v-if="photosLeft > 0" type="button" class="photo add" @click="fileInput.click()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            Photo
          </button>
        </div>
        <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="addPhotos" />
        <p v-if="photosLeft <= 0 && !photoError" class="hint muted photo-limit" role="status">
          That’s the most photos a moment can have ({{ MAX_PHOTOS }}).
        </p>
        <p v-if="photoError" class="photo-error">{{ photoError }}</p>
      </fieldset>
      <div class="field">
        <label class="field-label" for="moment-date">Date</label>
        <input id="moment-date" v-model="form.date" type="date" required :max="toISODate()" />
      </div>

      <button v-if="editingId" type="button" class="btn danger block" @click="remove">
        Delete moment
      </button>
    </form>
  </dialog>
</template>

<style scoped>
.sheet {
  width: 100%;
  max-width: 560px;
  max-height: 92dvh;
  margin: auto auto 0;
  padding: 0;
  border: none;
  border-radius: 22px 22px 0 0;
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 -10px 40px rgb(0 0 0 / 0.15);
}
.sheet::backdrop {
  background: rgb(20 14 10 / 0.45);
  backdrop-filter: blur(2px);
}
@media (min-width: 600px) {
  .sheet {
    margin: auto;
    border-radius: 22px;
  }
}
.sheet-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 0 20px calc(24px + env(safe-area-inset-bottom));
}
/* Three equal columns keep the title centred whatever the button widths are. */
.sheet-header {
  position: sticky;
  top: 0;
  z-index: 1;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  margin: 0 -20px;
  padding: 12px 20px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}
.sheet-header > :first-child {
  justify-self: start;
}
.sheet-header > :last-child {
  justify-self: end;
}
h2 {
  margin: 0;
  font-size: 1.05rem;
}
.field {
  display: flex;
  flex-direction: column;
}
.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}
.field-head .field-label {
  margin: 0;
}
.segmented {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  background: var(--chip);
}
.segmented button {
  height: 28px;
  padding: 0 12px;
  border: none;
  border-radius: 999px;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}
.segmented button[aria-pressed='true'] {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.12);
}
.convo-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
/* Fixed-width speaker pill so every line's text box starts at the same x. */
.convo-editor li {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}
.speaker {
  height: var(--control-h);
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius);
  background: var(--chip);
  color: var(--text);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}
.me .speaker {
  background: var(--accent-soft);
  color: var(--accent-text);
}
.me input {
  border-color: color-mix(in srgb, var(--accent) 35%, var(--border));
}
.add-line {
  align-self: flex-start;
  margin-top: 4px;
}
.hint {
  margin: 0;
  font-size: 0.75rem;
}
textarea {
  font-size: 1.05rem;
}
.details {
  border: 1px solid var(--border);
  border-radius: var(--radius);
}
.details-toggle {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: var(--control-h);
  padding: 0 var(--control-px);
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.details-toggle .field-label {
  margin: 0;
}
.details-summary {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 0.9rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chevron {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  fill: none;
  stroke: var(--muted);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s;
}
.chevron.open {
  transform: rotate(90deg);
}
.details-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 10px var(--control-px) 16px;
}
.photo-limit {
  margin-top: 8px;
}
.quote-input {
  font-style: italic;
}
.photos {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.photo {
  position: relative;
  width: 76px;
  height: 76px;
  border-radius: var(--radius);
  overflow: hidden;
  background: var(--chip);
}
.photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.photo .remove {
  position: absolute;
  top: 4px;
  right: 4px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.6);
  color: #fff;
  font-size: 0.9rem;
  line-height: 1;
  cursor: pointer;
}
.photo.preparing {
  display: grid;
  place-items: center;
  color: var(--muted);
}
.photo.add {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border: 1px dashed var(--border);
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;
}
.photo.add svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}
.photo-error {
  margin: 8px 0 0;
  color: var(--danger);
  font-size: 0.85rem;
}
</style>
