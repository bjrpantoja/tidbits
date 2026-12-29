<script setup>
import { computed, ref, watch } from 'vue'
import { formatDay } from '@/lib/dates'
import { parseGmailLog } from '@/lib/gmailImport'
import { useDrafts } from '@/stores/drafts'
import { useLogStore } from '@/stores/log'

const PREVIEW_DAYS = 10

const log = useLogStore()
const drafts = useDrafts()
const draft = drafts.read('import')
const text = ref(draft?.text ?? '')
const newestYear = ref(draft?.newestYear ?? new Date().getFullYear())
const showAll = ref(false)
const result = ref(null)

watch([text, newestYear], () => {
  if (text.value.trim()) {
    drafts.write('import', { text: text.value, newestYear: newestYear.value })
  } else {
    drafts.clear('import')
  }
})

const parsed = computed(() =>
  text.value.trim()
    ? parseGmailLog(text.value, {
        newestYear: Number(newestYear.value) || new Date().getFullYear(),
        places: log.places,
        tags: log.tags,
      })
    : null,
)

const totals = computed(() => {
  const days = parsed.value?.days ?? []
  return {
    days: days.length,
    moments: days.reduce((n, d) => n + d.moments.length, 0),
    reflections: days.filter((d) => d.reflection).length,
    range: days.length ? `${days.at(-1).date} to ${days[0].date}` : '',
  }
})

const shownDays = computed(() =>
  showAll.value ? parsed.value.days : parsed.value.days.slice(0, PREVIEW_DAYS),
)

function details(moment) {
  return [moment.timeOfDay, moment.channel === 'chat' ? 'Chat' : '', moment.place].filter(Boolean)
}

function runImport() {
  const { moments, days } = totals.value
  if (!confirm(`Import ${moments} moments across ${days} days?`)) return
  result.value = log.importDays(structuredClone(parsed.value.days))
  drafts.clear('import')
}
</script>

<template>
  <main class="page">
    <RouterLink :to="{ name: 'more' }" class="btn link small back">‹ More</RouterLink>
    <div class="page-header import-header">
      <h1 class="page-title">Import from Gmail draft</h1>
    </div>

    <div v-if="result" class="card done">
      <p>
        Imported {{ result.added }} {{ result.added === 1 ? 'moment' : 'moments'
        }}<template v-if="result.reflections">
          and {{ result.reflections }}
          {{ result.reflections === 1 ? 'reflection' : 'reflections' }}</template
        >.
      </p>
      <p v-if="result.duplicates" class="muted">
        Skipped {{ result.duplicates }} already in your log.
      </p>
      <RouterLink :to="{ name: 'timeline' }" class="btn primary">See timeline</RouterLink>
    </div>

    <template v-else>
      <ol class="muted steps">
        <li>Open the draft in Gmail, select all the text, and copy it.</li>
        <li>Paste it below and check the preview.</li>
      </ol>

      <textarea
        v-model="text"
        rows="8"
        placeholder="October 19:&#10;- coffee at the park&#10;- “see you tomorrow?”&#10;a slow, good day"
      ></textarea>

      <label class="field year">
        <span class="field-label">Year of the newest entry</span>
        <input v-model="newestYear" type="number" inputmode="numeric" min="2000" max="2100" />
      </label>
      <p class="muted hint">
        Headers like “October 19:” have no year. Going down the draft, the year steps back each time
        the months wrap from January to December.
      </p>

      <template v-if="parsed">
        <div class="card summary">
          <p>
            <strong>{{ totals.moments }}</strong> moments · <strong>{{ totals.days }}</strong> days
            · {{ totals.reflections }}
            {{ totals.reflections === 1 ? 'reflection' : 'reflections' }}
          </p>
          <p v-if="totals.range" class="muted">{{ totals.range }}</p>
          <button
            type="button"
            class="btn primary"
            :disabled="!totals.moments && !totals.reflections"
            @click="runImport"
          >
            Import
          </button>
        </div>

        <div v-if="parsed.warnings.length" class="card warn">
          <p v-for="w in parsed.warnings" :key="w">{{ w }}</p>
        </div>
        <details v-if="parsed.skipped.length" class="card">
          <summary>
            {{ parsed.skipped.length }} {{ parsed.skipped.length === 1 ? 'line' : 'lines' }} outside
            any day (not imported)
          </summary>
          <p v-for="(line, i) in parsed.skipped" :key="i" class="muted">{{ line }}</p>
        </details>

        <section v-for="day in shownDays" :key="day.date" class="preview-day">
          <h2>
            {{ formatDay(day.date) }} <span class="muted">{{ day.date }}</span>
          </h2>
          <ul>
            <li v-for="(m, i) in day.moments" :key="i">
              <span v-if="m.description">{{ m.description }}</span>
              <em v-if="m.quote" class="quote">“{{ m.quote }}”</em>
              <span v-if="details(m).length || m.tags.length" class="details">
                {{ details(m).join(' · ') }}
                <template v-for="t in m.tags" :key="t">
                  {{ ' ' }}<span class="tag" :data-tag-color="log.tagColors[t]">#{{ t }}</span>
                </template>
              </span>
            </li>
          </ul>
          <p v-if="day.reflection" class="reflection">{{ day.reflection }}</p>
        </section>
        <button
          v-if="parsed.days.length > PREVIEW_DAYS && !showAll"
          type="button"
          class="btn link show-all"
          @click="showAll = true"
        >
          Show all {{ parsed.days.length }} days
        </button>
      </template>
    </template>
  </main>
</template>

<style scoped>
.back {
  margin-top: 16px;
}
.import-header {
  margin-top: 4px;
}
.steps {
  margin: 0 0 16px;
  padding-left: 20px;
  font-size: 0.9rem;
}
.steps li + li {
  margin-top: 4px;
}
.field {
  display: block;
  margin-top: 20px;
}
.year input {
  width: 8em;
}
.hint {
  margin: 8px 0 20px;
  font-size: 0.8rem;
}
.card {
  margin-bottom: 12px;
}
.card p {
  margin: 0 0 10px;
}
.summary .btn {
  margin-top: 4px;
}
.warn {
  border-color: var(--warning);
  font-size: 0.85rem;
}
details p {
  margin: 8px 0 0;
  font-size: 0.85rem;
}
summary {
  cursor: pointer;
  font-size: 0.9rem;
}
.preview-day {
  padding: 14px 0;
  border-bottom: 1px solid var(--border);
}
.preview-day h2 {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 1rem;
}
.preview-day h2 .muted {
  font-weight: normal;
  font-size: 0.8rem;
}
.preview-day ul {
  margin: 0;
  padding-left: 18px;
}
.preview-day li {
  margin-bottom: 6px;
}
.preview-day li > * {
  display: block;
}
.quote {
  color: var(--accent-text);
}
.details {
  font-size: 0.75rem;
  color: var(--muted);
}
.reflection {
  margin: 8px 0 0;
  font-style: italic;
  color: var(--muted);
}
.show-all {
  margin-top: 8px;
}
</style>
