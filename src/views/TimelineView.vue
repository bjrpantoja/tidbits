<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DayCard from '@/components/DayCard.vue'
import LookBack from '@/components/LookBack.vue'
import MomentSheet from '@/components/MomentSheet.vue'
import PhotoViewer from '@/components/PhotoViewer.vue'
import { formatDay, toISODate } from '@/lib/dates'
import { formatMonth, listMonths, pickMonth } from '@/lib/months'
import { filterDays } from '@/lib/search'
import { useDrafts } from '@/stores/drafts'
import { useLogStore } from '@/stores/log'

const CHANNEL_LABELS = { 'in-person': 'In person', chat: 'Chat' }

const log = useLogStore()
const route = useRoute()
const router = useRouter()
const sheet = ref(null)
const viewer = ref(null)
const showFilters = ref(false)

// Searching happens as you type; the URL follows a moment later, because browsers limit how often
// a page may change it.
const search = ref(route.query.q ?? '')
let searchTimer = null
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchTimer = null
    if (value.trim() !== (route.query.q ?? '')) setFilter('q', value.trim())
  }, 400)
})
watch(
  () => route.query.q ?? '',
  (q) => {
    if (!searchTimer && q !== search.value.trim()) search.value = q
  },
)
onBeforeUnmount(() => clearTimeout(searchTimer))

// Filters live in the URL (?tag=coffee&channel=chat) so other pages can link to them.
const filters = computed(() => ({
  q: search.value.trim(),
  tag: route.query.tag ?? '',
  channel: route.query.channel ?? '',
  place: route.query.place ?? '',
  date: route.query.date ?? '',
  favorite: route.query.favorite ?? '',
}))
const filtered = computed(() => Object.values(filters.value).some(Boolean))

function setFilter(key, value) {
  const query = { ...route.query, [key]: value || undefined }
  router.replace({ query })
}

function clearFilters() {
  search.value = ''
  router.replace({ query: { month: route.query.month } })
}

const emptyDay = (date) => ({ date, reflection: '', moments: [] })

// Empty days with a reflection that was being typed when the app locked or closed.
const draftDates = useDrafts()
  .names()
  .filter((name) => name.startsWith('reflection:'))
  .map((name) => name.slice('reflection:'.length))

const allDays = computed(() => {
  const missing = draftDates.filter((date) => !log.days.some((day) => day.date === date))
  if (!missing.length) return log.days
  return [...log.days, ...missing.map(emptyDay)].sort((a, b) => b.date.localeCompare(a.date))
})

// Browsing goes one month at a time (?month=2026-10); searching and filtering cover every month.
const months = computed(() => listMonths(allDays.value))
const month = computed(() => pickMonth(months.value, route.query.month))
const monthIndex = computed(() => months.value.indexOf(month.value))
const newerMonth = computed(() => months.value[monthIndex.value - 1])
const olderMonth = computed(() => months.value[monthIndex.value + 1])

function showMonth(value) {
  return router.replace({ query: { ...route.query, month: value } })
}

// From the foot of the list, so the next month starts at its top.
async function continueToOlder() {
  await showMonth(olderMonth.value)
  await nextTick()
  window.scrollTo(0, 0)
}

// A moment saved to another month would otherwise seem to vanish.
function showSaved(date) {
  if (!filtered.value && date.slice(0, 7) !== month.value) showMonth(date.slice(0, 7))
}

const days = computed(() => {
  if (!filtered.value) return allDays.value.filter((day) => day.date.startsWith(month.value))
  const found = filterDays(log.days, filters.value)
  // Asking for one empty day shows it anyway, ready for a reflection.
  const { date, ...others } = filters.value
  const onlyDate = !Object.values(others).some(Boolean)
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= toISODate()
  return !found.length && onlyDate && valid ? [emptyDay(date)] : found
})

const todayIsEmpty = computed(() => !log.days.some((day) => day.date === toISODate()))

// The app icon's "New moment" shortcut opens /?new=1. Behind the PIN this page doesn't exist yet,
// so the sheet waits until after unlocking.
async function openFromShortcut() {
  if (!route.query.new) return
  sheet.value.open()
  await router.replace({ query: { ...route.query, new: undefined } })
}
onMounted(openFromShortcut)
watch(() => route.query.new, openFromShortcut)

const matchSummary = computed(() => {
  const moments = days.value.reduce((n, day) => n + day.moments.length, 0)
  const reflections = days.value.filter((day) => day.reflectionMatches).length
  const parts = []
  if (moments || !reflections) parts.push(`${moments} ${moments === 1 ? 'moment' : 'moments'}`)
  if (reflections) {
    parts.push(`${reflections} ${reflections === 1 ? 'reflection' : 'reflections'}`)
  }
  return parts.join(' · ')
})

const usedTags = computed(() => log.tagCounts.filter((tag) => tag.count))

const activeChips = computed(() =>
  Object.entries(filters.value)
    .filter(([key, value]) => value && key !== 'q')
    .map(([key, value]) => ({
      key,
      label:
        key === 'tag'
          ? `#${value}`
          : key === 'channel'
            ? CHANNEL_LABELS[value]
            : key === 'favorite'
              ? '♥ Favorites'
              : key === 'date'
                ? formatDay(value)
                : value,
    })),
)
</script>

<template>
  <main class="page">
    <div class="page-header">
      <h1 class="page-title">Timeline</h1>
      <button
        type="button"
        class="btn small"
        :class="{ active: showFilters }"
        :aria-expanded="showFilters"
        @click="showFilters = !showFilters"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
        {{ showFilters ? 'Hide filters' : 'Filter' }}
      </button>
    </div>

    <input
      v-model="search"
      type="search"
      class="search"
      aria-label="Search moments"
      placeholder="Search all your moments"
      enterkeyhint="search"
      @keydown.enter="$event.target.blur()"
    />

    <div v-if="activeChips.length" class="chips active-filters">
      <button
        v-for="chip in activeChips"
        :key="chip.key"
        type="button"
        class="chip"
        aria-pressed="true"
        :data-tag-color="chip.key === 'tag' ? log.tagColors[filters.tag] : undefined"
        :aria-label="`Remove filter ${chip.label}`"
        @click="setFilter(chip.key, '')"
      >
        {{ chip.label }} ×
      </button>
    </div>

    <div v-if="showFilters" class="filters card">
      <label>
        <span class="field-label">Tag</span>
        <select :value="filters.tag" @change="setFilter('tag', $event.target.value)">
          <option value="">Any</option>
          <option v-for="tag in usedTags" :key="tag.name" :value="tag.name">
            {{ tag.name }} ({{ tag.count }})
          </option>
        </select>
      </label>
      <label>
        <span class="field-label">How</span>
        <select :value="filters.channel" @change="setFilter('channel', $event.target.value)">
          <option value="">Any</option>
          <option v-for="(label, value) in CHANNEL_LABELS" :key="value" :value="value">
            {{ label }}
          </option>
        </select>
      </label>
      <label>
        <span class="field-label">Where</span>
        <select :value="filters.place" @change="setFilter('place', $event.target.value)">
          <option value="">Any</option>
          <option v-for="place in log.places" :key="place" :value="place">{{ place }}</option>
        </select>
      </label>
      <label class="favorites">
        <input
          type="checkbox"
          :checked="!!filters.favorite"
          @change="setFilter('favorite', $event.target.checked ? '1' : '')"
        />
        Favorites only
      </label>
    </div>

    <p v-if="filtered" class="muted summary">
      {{ matchSummary }}
      <button type="button" class="btn link small" @click="clearFilters">Clear filters</button>
    </p>

    <template v-if="!filtered && !log.loading">
      <div v-if="month" class="month-bar">
        <button
          type="button"
          class="btn nav-btn"
          aria-label="Earlier month"
          :disabled="!olderMonth"
          @click="showMonth(olderMonth)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
        </button>
        <select :value="month" aria-label="Month" @change="showMonth($event.target.value)">
          <option v-for="value in months" :key="value" :value="value">
            {{ formatMonth(value) }}
          </option>
        </select>
        <button
          type="button"
          class="btn nav-btn"
          aria-label="Later month"
          :disabled="!newerMonth"
          @click="showMonth(newerMonth)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
        </button>
      </div>
      <LookBack v-if="!newerMonth" />
      <RouterLink
        v-if="todayIsEmpty && !newerMonth"
        :to="{ query: { date: toISODate() } }"
        class="btn link small reflect-today"
        >+ Reflect on today</RouterLink
      >
    </template>

    <p v-if="log.loading" class="muted empty">Loading…</p>
    <div v-else-if="!days.length" class="empty">
      <template v-if="filtered">
        <p>Nothing matches.</p>
      </template>
      <template v-else>
        <p>No moments yet.</p>
        <p class="muted">Tap + to log the first one.</p>
      </template>
    </div>
    <DayCard
      v-for="(day, i) in days"
      :key="`${day.date}-${filtered}`"
      :day="day"
      :initially-open="filtered || i < 3"
      @edit="sheet.open($event)"
      @view-photo="viewer.open($event.photos, $event.index)"
    />
    <button
      v-if="!filtered && !log.loading && olderMonth"
      type="button"
      class="btn block older"
      @click="continueToOlder"
    >
      Continue to {{ formatMonth(olderMonth) }}
    </button>

    <button type="button" class="fab" aria-label="Add moment" @click="sheet.open()">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
    </button>
    <MomentSheet ref="sheet" @saved="showSaved" />
    <PhotoViewer ref="viewer" />
  </main>
</template>

<style scoped>
.page-header .btn svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}
.page-header .btn.active {
  border-color: var(--accent);
  color: var(--accent-text);
}
.search {
  margin-bottom: 16px;
}
.active-filters {
  margin-bottom: 12px;
}
.filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 12px;
  margin-bottom: 16px;
}
.filters .field-label {
  margin-bottom: 6px;
}
.favorites {
  display: flex;
  align-items: center;
  align-self: end;
  gap: 10px;
  min-height: var(--control-h);
  font-size: 0.9rem;
  cursor: pointer;
}
.reflect-today {
  margin-bottom: 12px;
}
.month-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}
.month-bar select {
  flex: 1;
  min-width: 0;
  padding-left: 36px;
  font-weight: 600;
  text-align: center;
  text-align-last: center;
}
/* Clear of the + button. */
.older {
  margin-bottom: 72px;
}
.summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 8px;
  font-size: 0.875rem;
}
.empty {
  margin-top: 72px;
  text-align: center;
}
.empty p {
  margin: 4px 0;
}
.empty p:first-child {
  font-size: 1.1rem;
  font-weight: 600;
}
.fab {
  position: fixed;
  right: max(20px, calc(50% - 300px));
  bottom: calc(var(--nav-height) + 18px + env(safe-area-inset-bottom));
  display: grid;
  place-items: center;
  width: 58px;
  height: 58px;
  border: none;
  border-radius: 20px;
  background: var(--accent);
  color: var(--on-accent);
  box-shadow:
    0 2px 4px rgb(0 0 0 / 0.12),
    0 10px 24px color-mix(in srgb, var(--accent) 40%, transparent);
  cursor: pointer;
  transition: transform 0.1s;
}
.fab:active {
  transform: scale(0.95);
}
.fab svg {
  width: 26px;
  height: 26px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
}
</style>
