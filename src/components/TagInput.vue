<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  suggestions: { type: Array, default: () => [] },
  // Tag name → color, for the tags that have one.
  colors: { type: Object, default: () => ({}) },
  // Suggest this many at first, with the rest behind More.
  limit: { type: Number, default: Infinity },
  max: { type: Number, default: Infinity },
})
const model = defineModel({ type: Array, default: () => [] })

const text = ref('')
const full = computed(() => model.value.length >= props.max)

const unused = computed(() => props.suggestions.filter((t) => !model.value.includes(t)))

const showAll = ref(false)
const shown = computed(() => (showAll.value ? unused.value : unused.value.slice(0, props.limit)))

// Adds them in one go: the model only catches up after a tick, so adding one by one loses some.
function add(...names) {
  const tags = names.map((name) => name.trim().toLowerCase()).filter(Boolean)
  const all = [...new Set([...model.value, ...tags])]
  if (!full.value && all.length > model.value.length) model.value = all.slice(0, props.max)
}

function remove(tag) {
  model.value = model.value.filter((t) => t !== tag)
}

function commitText() {
  add(...text.value.split(','))
  text.value = ''
}

function onKeydown(e) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault()
    commitText()
  } else if (e.key === 'Backspace' && !text.value && model.value.length) {
    remove(model.value.at(-1))
  }
}
</script>

<template>
  <div class="chips">
    <button
      v-for="tag in model"
      :key="tag"
      type="button"
      class="chip"
      aria-pressed="true"
      :data-tag-color="colors[tag]"
      :aria-label="`Remove ${tag}`"
      @click="remove(tag)"
    >
      {{ tag }} ×
    </button>
    <input
      v-if="!full"
      v-model="text"
      class="chip-input"
      placeholder="Add tag"
      enterkeyhint="done"
      autocapitalize="off"
      @keydown="onKeydown"
      @blur="commitText"
    />
  </div>
  <p v-if="full" class="limit" role="status">
    That’s the most tags a moment can have ({{ max }}). Remove one to add another.
  </p>
  <div v-else-if="unused.length" class="chips suggestions">
    <button
      v-for="tag in shown"
      :key="tag"
      type="button"
      class="chip ghost"
      :data-tag-color="colors[tag]"
      @click="add(tag)"
    >
      + {{ tag }}
    </button>
    <button
      v-if="shown.length < unused.length"
      type="button"
      class="chip ghost"
      @click="showAll = true"
    >
      More…
    </button>
  </div>
</template>

<style scoped>
.suggestions,
.limit {
  margin: 8px 0 0;
}
.limit {
  color: var(--muted);
  font-size: 0.85rem;
}
</style>
