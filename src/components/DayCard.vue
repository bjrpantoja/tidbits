<script setup>
import { ref } from 'vue'
import MomentItem from '@/components/MomentItem.vue'
import { formatDay } from '@/lib/dates'
import { useLogStore } from '@/stores/log'

const props = defineProps({
  day: { type: Object, required: true },
  initiallyOpen: { type: Boolean, default: false },
})
defineEmits(['edit', 'view-photo'])

const log = useLogStore()
const open = ref(props.initiallyOpen)
const editingReflection = ref(false)
const reflectionDraft = ref('')

function startReflection() {
  reflectionDraft.value = props.day.reflection
  editingReflection.value = true
}

function saveReflection() {
  if (reflectionDraft.value.trim() !== props.day.reflection) {
    log.saveReflection(props.day.date, reflectionDraft.value)
  }
  editingReflection.value = false
}
</script>

<template>
  <section class="day">
    <button type="button" class="day-header" :aria-expanded="open" @click="open = !open">
      <h2>{{ formatDay(day.date) }}</h2>
      <span class="count">{{ day.moments.length }}</span>
      <svg class="chevron" :class="{ open }" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </button>

    <div v-if="open" class="day-body">
      <ul>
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
          rows="2"
          placeholder="How did today feel?"
          @keydown.enter.exact.prevent="saveReflection"
        ></textarea>
        <button type="button" class="btn primary small" @click="saveReflection">Done</button>
      </div>
      <button v-else-if="day.reflection" type="button" class="reflection" @click="startReflection">
        {{ day.reflection }}
      </button>
      <button v-else type="button" class="btn link small add-reflection" @click="startReflection">
        + Reflection
      </button>
    </div>
  </section>
</template>

<style scoped>
.day {
  margin-bottom: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  overflow: hidden;
}
.day-header {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 56px;
  padding: 0 18px;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
h2 {
  margin: 0;
  font-size: 1.05rem;
}
.count {
  display: inline-grid;
  place-items: center;
  min-width: 24px;
  height: 22px;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-text);
  font-size: 0.75rem;
  font-weight: 600;
}
.chevron {
  width: 18px;
  height: 18px;
  margin-left: auto;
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
  padding: 0 18px 14px;
  border-top: 1px solid var(--border);
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
ul :deep(li + li) {
  border-top: 1px dashed var(--border);
}
.reflection {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 10px 14px;
  border: none;
  border-left: 3px solid var(--accent);
  border-radius: 4px var(--radius) var(--radius) 4px;
  background: var(--chip);
  color: var(--text);
  font-style: italic;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
}
.reflection-edit {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  margin-top: 8px;
}
.add-reflection {
  margin-top: 2px;
}
</style>
