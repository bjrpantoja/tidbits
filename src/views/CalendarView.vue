<script setup>
import { computed } from 'vue'
import { monthRecap } from '@/lib/recap'
import { useRoute, useRouter } from 'vue-router'
import { toISODate } from '@/lib/dates'
import { useLogStore } from '@/stores/log'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

const log = useLogStore()
const route = useRoute()
const router = useRouter()

// The shown month lives in the URL (?month=2026-10) so Back returns to it.
const month = computed(() => {
  const match = /^(\d{4})-(\d{2})$/.exec(route.query.month ?? '')
  const now = new Date()
  return match
    ? new Date(+match[1], +match[2] - 1, 1)
    : new Date(now.getFullYear(), now.getMonth(), 1)
})

const monthLabel = computed(() =>
  month.value.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
)

function shiftMonth(delta) {
  const d = new Date(month.value.getFullYear(), month.value.getMonth() + delta, 1)
  router.replace({ query: { month: toISODate(d).slice(0, 7) } })
}

const loggedDays = computed(() => new Map(log.days.map((day) => [day.date, day])))

function level(count) {
  if (!count) return 0
  if (count === 1) return 1
  if (count === 2) return 2
  if (count <= 4) return 3
  return 4
}

const cells = computed(() => {
  const year = month.value.getFullYear()
  const m = month.value.getMonth()
  const blanks = Array.from({ length: month.value.getDay() }, (_, i) => ({ key: `blank-${i}` }))
  const daysInMonth = new Date(year, m + 1, 0).getDate()
  const today = toISODate()
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const date = toISODate(new Date(year, m, i + 1))
    const logged = loggedDays.value.get(date)
    const count = logged?.moments.length ?? 0
    return {
      key: date,
      date,
      day: i + 1,
      count,
      // A day with only a reflection gets its own mark and isn't counted.
      reflectionOnly: !count && !!logged?.reflection,
      level: level(count),
      today: date === today,
      future: date > today,
    }
  })
  return [...blanks, ...days]
})

const stats = computed(() => {
  const days = cells.value.filter((c) => c.count)
  return { days: days.length, moments: days.reduce((n, c) => n + c.count, 0) }
})

const recap = computed(() =>
  monthRecap(
    log.days.flatMap((day) => day.moments),
    toISODate(month.value).slice(0, 7),
  ),
)

function describe(cell) {
  if (cell.reflectionOnly) return `${cell.date}: reflection only`
  return `${cell.date}: ${cell.count} ${cell.count === 1 ? 'moment' : 'moments'}`
}

// Empty days open too, so a reflection can be added.
function openDay(cell) {
  if (cell.count || !cell.future) router.push({ name: 'timeline', query: { date: cell.date } })
}
</script>

<template>
  <main class="page">
    <div class="page-header month-header">
      <button type="button" class="btn nav-btn" aria-label="Previous month" @click="shiftMonth(-1)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
      </button>
      <h1 class="page-title">{{ monthLabel }}</h1>
      <button type="button" class="btn nav-btn" aria-label="Next month" @click="shiftMonth(1)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </button>
    </div>

    <p class="muted stats">
      {{ stats.days }} {{ stats.days === 1 ? 'day' : 'days' }} · {{ stats.moments }}
      {{ stats.moments === 1 ? 'moment' : 'moments' }}
    </p>

    <div class="card calendar">
      <div class="grid" role="grid">
        <span v-for="(d, i) in WEEKDAYS" :key="`wd-${i}`" class="weekday">{{ d }}</span>
        <template v-for="cell in cells" :key="cell.key">
          <span v-if="!cell.date" class="cell blank"></span>
          <button
            v-else
            type="button"
            class="cell"
            :class="[`level-${cell.level}`, { today: cell.today }]"
            :disabled="cell.future && !cell.count"
            :aria-label="describe(cell)"
            @click="openDay(cell)"
          >
            <span class="day">{{ cell.day }}</span>
            <span v-if="cell.count" class="count">{{ cell.count }}</span>
            <span v-else-if="cell.reflectionOnly" class="reflection-mark"></span>
          </button>
        </template>
      </div>

      <div class="legend muted" aria-hidden="true">
        <span class="reflection-key"><span class="reflection-mark"></span> Reflection only</span>
        Less
        <span v-for="l in 5" :key="l" class="swatch" :class="`level-${l - 1}`"></span>
        More
      </div>
    </div>

    <section v-if="recap" class="card recap" aria-labelledby="recap-title">
      <h2 id="recap-title">This month</h2>
      <dl>
        <template v-if="recap.tags.length">
          <dt>Top tags</dt>
          <dd class="tags">
            <RouterLink
              v-for="tag in recap.tags"
              :key="tag.name"
              :to="{ name: 'timeline', query: { tag: tag.name } }"
              class="tag"
              :data-tag-color="log.tagColors[tag.name]"
              >#{{ tag.name }}</RouterLink
            >
          </dd>
        </template>
        <template v-if="recap.place">
          <dt>Most often at</dt>
          <dd>{{ recap.place.name }}</dd>
        </template>
        <dt>How</dt>
        <dd>{{ recap.inPerson }} in person, {{ recap.chat }} by chat</dd>
      </dl>
      <RouterLink
        v-if="recap.quote"
        :to="{ name: 'timeline', query: { date: recap.quote.date } }"
        class="recap-quote quoted"
        >“{{ recap.quote.quote }}”</RouterLink
      >
    </section>
  </main>
</template>

<style scoped>
.month-header .page-title {
  flex: 1;
  text-align: center;
}
.nav-btn {
  display: grid;
  place-items: center;
  width: var(--control-h);
  height: var(--control-h);
  padding: 0;
  border-radius: 50%;
}
.nav-btn svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.stats {
  margin: -8px 0 16px;
  text-align: center;
  font-size: 0.875rem;
}
.calendar {
  padding: 14px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
}
.weekday {
  padding-bottom: 4px;
  text-align: center;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--muted);
}
.cell {
  position: relative;
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  padding: 0;
  border: none;
  border-radius: 10px;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
.cell:disabled {
  cursor: default;
}
.cell.blank {
  visibility: hidden;
}
.cell.today {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
.day {
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1;
}
.count {
  font-size: 0.65rem;
  line-height: 1;
  opacity: 0.8;
}
.level-0 {
  background: var(--chip);
}
.level-1 {
  background: color-mix(in srgb, var(--accent) 22%, var(--surface));
}
.level-2 {
  background: color-mix(in srgb, var(--accent) 42%, var(--surface));
}
.level-3 {
  background: color-mix(in srgb, var(--accent) 70%, var(--surface));
  color: var(--on-accent);
}
.level-4 {
  background: var(--accent);
  color: var(--on-accent);
}
.reflection-mark {
  width: 12px;
  height: 3px;
  border-radius: 2px;
  background: var(--accent);
}
.reflection-key {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-right: auto;
}
.recap {
  margin-top: 14px;
}
.recap h2 {
  margin: 0 0 12px;
  font-size: 1.05rem;
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px 16px;
  margin: 0;
  font-size: 0.9rem;
}
dt {
  color: var(--muted);
}
dd {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
}
.recap-quote {
  display: block;
  margin-top: 16px;
  color: var(--text);
  font-size: 1.4rem;
  text-decoration: none;
}
.legend {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 14px;
  font-size: 0.75rem;
}
.swatch {
  width: 14px;
  height: 14px;
  border-radius: 4px;
}
</style>
