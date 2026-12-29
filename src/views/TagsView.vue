<script setup>
import { nextTick, ref, watch } from 'vue'
import { TAG_COLORS } from '@/lib/tagColors'
import { useDrafts } from '@/stores/drafts'
import { useLogStore } from '@/stores/log'

const log = useLogStore()
const drafts = useDrafts()
const list = ref(null)

const kept = drafts.read('tag')
const editing = ref(kept?.editing ?? '')
const newName = ref(kept?.newName ?? '')

watch([editing, newName], () => {
  if (editing.value) drafts.write('tag', { editing: editing.value, newName: newName.value })
  else drafts.clear('tag')
})

const coloring = ref('')

function pickColor(tag, color) {
  log.setTagColor(tag.name, color)
  coloring.value = ''
}

const plural = (n) => `${n} ${n === 1 ? 'moment' : 'moments'}`

async function startRename(tag) {
  editing.value = tag.name
  newName.value = tag.name
  await nextTick()
  list.value.querySelector('input')?.select()
}

function rename(tag) {
  // Commas separate tags everywhere else, so a name can't contain one.
  const name = newName.value.replaceAll(',', ' ').replace(/\s+/g, ' ').trim().toLowerCase()
  if (!name) return
  if (name !== tag.name) {
    const target = log.tagCounts.find((t) => t.name === name)
    if (
      target &&
      !confirm(
        `Merge “${tag.name}” into “${name}”? ${plural(tag.count)} will change. This can’t be undone.`,
      )
    )
      return
    log.replaceTag(tag.name, name)
  }
  editing.value = ''
}

function remove(tag) {
  const effect = tag.count
    ? `It will be removed from ${plural(tag.count)}. The moments themselves stay.`
    : 'No moment uses it.'
  if (confirm(`Delete the tag “${tag.name}”? ${effect}`)) log.replaceTag(tag.name)
}
</script>

<template>
  <main class="page">
    <RouterLink :to="{ name: 'more' }" class="btn link small back">‹ More</RouterLink>
    <div class="page-header sub-header">
      <h1 class="page-title">Tags</h1>
    </div>

    <p v-if="log.loading" class="muted">Loading…</p>
    <p v-else-if="!log.tagCounts.length" class="muted">
      No tags yet. Add some under Details when you log a moment.
    </p>
    <template v-else>
      <p class="muted">To merge two tags, rename one to match the other.</p>
      <ul ref="list" class="card">
        <li v-for="tag in log.tagCounts" :key="tag.name">
          <form v-if="editing === tag.name" @submit.prevent="rename(tag)">
            <input
              v-model="newName"
              :aria-label="`New name for ${tag.name}`"
              autocapitalize="off"
              enterkeyhint="done"
              @keydown.esc="editing = ''"
            />
            <button type="submit" class="btn primary small" :disabled="!newName.trim()">
              Save
            </button>
            <button type="button" class="btn link small" @click="editing = ''">Cancel</button>
          </form>
          <template v-else>
            <button
              type="button"
              class="swatch"
              :class="{ none: !log.tagColors[tag.name] }"
              :data-tag-color="log.tagColors[tag.name]"
              :aria-label="`Color of ${tag.name}`"
              :aria-expanded="coloring === tag.name"
              @click="coloring = coloring === tag.name ? '' : tag.name"
            ></button>
            <div class="info">
              <RouterLink
                v-if="tag.count"
                :to="{ name: 'timeline', query: { tag: tag.name } }"
                class="name tag"
                :data-tag-color="log.tagColors[tag.name]"
                >#{{ tag.name }}</RouterLink
              >
              <span v-else class="name tag" :data-tag-color="log.tagColors[tag.name]"
                >#{{ tag.name }}</span
              >
              <span class="muted count">{{ tag.count ? plural(tag.count) : 'Not used' }}</span>
            </div>
            <button
              type="button"
              class="btn link small"
              :aria-label="`Rename ${tag.name}`"
              @click="startRename(tag)"
            >
              Rename
            </button>
            <button
              type="button"
              class="btn link small delete"
              :aria-label="`Delete ${tag.name}`"
              @click="remove(tag)"
            >
              Delete
            </button>
            <div v-if="coloring === tag.name" class="palette" role="group" aria-label="Color">
              <button
                v-for="color in TAG_COLORS"
                :key="color.value"
                type="button"
                class="swatch"
                :data-tag-color="color.value"
                :aria-label="color.label"
                :aria-pressed="log.tagColors[tag.name] === color.value"
                @click="pickColor(tag, color.value)"
              ></button>
              <button type="button" class="btn link small" @click="pickColor(tag, '')">
                No color
              </button>
            </div>
          </template>
        </li>
      </ul>
    </template>
  </main>
</template>

<style scoped>
.back {
  margin-top: 16px;
}
.sub-header {
  margin-top: 4px;
}
p {
  margin: 0 0 16px;
  font-size: 0.9rem;
}
ul {
  margin: 0;
  padding: 4px 18px;
  list-style: none;
}
li,
form {
  display: flex;
  align-items: center;
  gap: 16px;
}
li {
  flex-wrap: wrap;
  padding: 10px 0;
}
li + li {
  border-top: 1px solid var(--border);
}
form {
  width: 100%;
}
form input {
  flex: 1;
  min-width: 0;
}
.info {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
}
.name {
  overflow-wrap: anywhere;
}
.swatch {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 2px solid var(--tag-text);
  border-radius: 50%;
  background: var(--tag-bg);
  cursor: pointer;
}
.swatch.none {
  border: 2px dashed var(--border);
  background: none;
}
.swatch[aria-pressed='true'] {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}
.palette {
  display: flex;
  flex-basis: 100%;
  align-items: center;
  gap: 16px;
}
.count {
  font-size: 0.8rem;
}
.btn.delete {
  color: var(--danger);
}
</style>
