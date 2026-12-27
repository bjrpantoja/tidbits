<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  suggestions: { type: Array, default: () => [] },
})
const model = defineModel({ type: Array, default: () => [] })

const text = ref('')

const unused = computed(() => props.suggestions.filter((t) => !model.value.includes(t)))

function add(name) {
  const tag = name.trim().toLowerCase()
  if (tag && !model.value.includes(tag)) model.value = [...model.value, tag]
}

function remove(tag) {
  model.value = model.value.filter((t) => t !== tag)
}

function commitText() {
  text.value.split(',').forEach(add)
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
      :aria-label="`Remove ${tag}`"
      @click="remove(tag)"
    >
      {{ tag }} ×
    </button>
    <input
      v-model="text"
      class="chip-input"
      placeholder="Add tag"
      enterkeyhint="done"
      autocapitalize="off"
      @keydown="onKeydown"
      @blur="commitText"
    />
  </div>
  <div v-if="unused.length" class="chips suggestions">
    <button v-for="tag in unused" :key="tag" type="button" class="chip ghost" @click="add(tag)">
      + {{ tag }}
    </button>
  </div>
</template>

<style scoped>
.suggestions {
  margin-top: 8px;
}
</style>
