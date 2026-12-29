<script setup>
import { computed, ref, watch } from 'vue'
import MomentItem from '@/components/MomentItem.vue'
import { dayParts } from '@/lib/dates'
import { useDrafts } from '@/stores/drafts'
import { useLogStore } from '@/stores/log'

const props = defineProps({
  day: { type: Object, required: true },
  initiallyOpen: { type: Boolean, default: false },
})
defineEmits(['edit', 'view-photo'])

const log = useLogStore()
const drafts = useDrafts()
const draftName = `reflection:${props.day.date}`
// Left unsaved when the app locked or closed.
const kept = drafts.read(draftName)

const open = ref(props.initiallyOpen || kept !== null)
const editingReflection = ref(kept !== null)
const reflectionDraft = ref(kept ?? '')
const parts = computed(() => dayParts(props.day.date))

watch(reflectionDraft, (text) => {
  if (!editingReflection.value) return
  if (text.trim() === props.day.reflection) drafts.clear(draftName)
  else drafts.write(draftName, text)
})

function startReflection() {
  reflectionDraft.value = props.day.reflection
  editingReflection.value = true
}

function stopReflection() {
  editingReflection.value = false
  drafts.clear(draftName)
}

function saveReflection() {
  if (reflectionDraft.value.trim() !== props.day.reflection) {
    log.saveReflection(props.day.date, reflectionDraft.value)
  }
  stopReflection()
}
</script>

<template>
  <section class="day" :class="{ open }">
    <button type="button" class="day-header" :aria-expanded="open" @click="open = !open">
      <span class="numeral" aria-hidden="true">{{ parts.day }}</span>
      <span class="date">
        <h2>{{ parts.title }}</h2>
        <span class="subtitle">
          {{ parts.subtitle }}<span class="sr-only"> {{ parts.day }}</span>
        </span>
      </span>
      <span v-if="day.moments.length" class="count">
        {{ day.moments.length }} {{ day.moments.length === 1 ? 'moment' : 'moments' }}
      </span>
      <svg class="chevron" :class="{ open }" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </button>

    <div v-if="open" class="day-body">
      <ul v-if="day.moments.length">
        <MomentItem
          v-for="moment in day.moments"
          :key="moment.id"
          :moment="moment"
          @edit="$emit('edit', $event)"
          @view-photo="$emit('view-photo', $event)"
        />
      </ul>

      <div v-if="editingReflection" class="reflection-edit">
        <textarea
          v-model="reflectionDraft"
          rows="3"
          aria-label="Reflection"
          placeholder="How did the day feel?"
          @keydown.enter.exact.prevent="saveReflection"
        ></textarea>
        <div class="reflection-actions">
          <button type="button" class="btn link small" @click="stopReflection">Cancel</button>
          <button type="button" class="btn primary small" @click="saveReflection">Done</button>
        </div>
      </div>
      <button
        v-else-if="day.reflection"
        type="button"
        class="reflection"
        aria-label="Edit reflection"
        @click="startReflection"
      >
        {{ day.reflection }}
      </button>
      <button v-else type="button" class="btn link small add-reflection" @click="startReflection">
        + Reflection
      </button>
    </div>
  </section>
</template>

<style scoped>
/* The numeral, the thread and its dots all hang off one left column. */
.day {
  --gutter: 48px;
  margin-bottom: 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  overflow: hidden;
}
.day-header {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 72px;
  padding: 8px 16px;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.numeral {
  flex-shrink: 0;
  width: var(--gutter);
  color: var(--accent-text);
  font-size: 2.1rem;
  font-weight: 500;
  font-variant-numeric: lining-nums tabular-nums;
  letter-spacing: -0.03em;
  line-height: 1;
}
.date {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
}
h2 {
  margin: 0;
  font-size: 1.2rem;
  line-height: 1.2;
}
.subtitle,
.count {
  color: var(--muted);
  font-size: 0.8rem;
}
.count {
  margin-left: 12px;
  white-space: nowrap;
}
.chevron {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  margin-left: 8px;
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
.day-body {
  padding: 0 16px 16px;
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
ul :deep(li) {
  position: relative;
  padding-left: var(--gutter);
}
/* The thread runs from each moment's dot to the next one, and stops at the last. */
ul :deep(li:not(:last-child))::before {
  content: '';
  position: absolute;
  top: 23px;
  bottom: -23px;
  left: 14px;
  width: 1px;
  background: color-mix(in srgb, var(--accent) 45%, var(--border));
}
ul :deep(li)::after {
  content: '';
  position: absolute;
  top: 19px;
  left: 10px;
  width: 9px;
  height: 9px;
  border: 2px solid var(--accent);
  border-radius: 50%;
  background: var(--surface);
}
/* The closing note: its own strip across the foot of the page. */
.reflection,
.reflection-edit {
  width: calc(100% + 32px);
  margin: 10px -16px -16px;
  padding: 16px 20px 18px;
  border: none;
  border-top: 1px solid var(--border);
  background: color-mix(in srgb, var(--chip) 55%, var(--surface));
}
.reflection {
  display: block;
  color: var(--text);
  font: inherit;
  font-size: 1.05rem;
  font-style: italic;
  line-height: 1.5;
  text-align: center;
  text-wrap: balance;
  white-space: pre-line;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.reflection-actions {
  display: flex;
  justify-content: flex-end;
  gap: 16px;
  margin-top: 10px;
}
.add-reflection {
  margin-left: var(--gutter);
}
</style>
