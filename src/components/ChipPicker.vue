<script setup>
import { computed, ref } from 'vue'

// Single-choice chips. Options are strings or { value, label }. Tapping the selected chip clears it.
const props = defineProps({
  options: { type: Array, required: true },
  allowCustom: { type: Boolean, default: false },
  required: { type: Boolean, default: false },
  // Show this many at first, with the rest behind More.
  limit: { type: Number, default: Infinity },
})
const model = defineModel({ type: String, default: '' })

const items = computed(() => {
  const list = props.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
  if (model.value && !list.some((o) => o.value === model.value)) {
    list.push({ value: model.value, label: model.value })
  }
  return list
})

const showAll = ref(false)
const shown = computed(() =>
  showAll.value
    ? items.value
    : items.value.filter((o, i) => i < props.limit || o.value === model.value),
)

const adding = ref(false)
const custom = ref('')

function pick(value) {
  model.value = model.value === value && !props.required ? '' : value
}

function addCustom() {
  if (custom.value.trim()) model.value = custom.value.trim()
  custom.value = ''
  adding.value = false
}
</script>

<template>
  <div class="chips">
    <button
      v-for="item in shown"
      :key="item.value"
      type="button"
      class="chip"
      :aria-pressed="model === item.value"
      @click="pick(item.value)"
    >
      {{ item.label }}
    </button>
    <button
      v-if="shown.length < items.length"
      type="button"
      class="chip ghost"
      @click="showAll = true"
    >
      More…
    </button>
    <template v-if="allowCustom">
      <input
        v-if="adding"
        v-model="custom"
        class="chip-input"
        placeholder="Type, then Enter"
        enterkeyhint="done"
        @keydown.enter.prevent="addCustom"
        @blur="addCustom"
      />
      <button v-else type="button" class="chip ghost" @click="adding = true">+ Other</button>
    </template>
  </div>
</template>
