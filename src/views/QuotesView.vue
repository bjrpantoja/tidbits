<script setup>
import { computed } from 'vue'
import { formatDay } from '@/lib/dates'
import { useLogStore } from '@/stores/log'

const log = useLogStore()

// Every remembered line, newest first.
const quotes = computed(() =>
  log.days.flatMap((day) =>
    day.moments
      .filter((m) => m.quote)
      .reverse()
      .map((m) => ({ ...m, context: m.place })),
  ),
)
</script>

<template>
  <main class="page">
    <div class="page-header">
      <h1 class="page-title">Quotes</h1>
    </div>
    <p v-if="log.loading" class="muted">Loading…</p>
    <p v-else-if="!quotes.length" class="muted">
      No quotes yet. Add one in the “A line worth keeping” field when you log a moment.
    </p>
    <ul v-else class="wall">
      <li v-for="q in quotes" :key="q.id">
        <RouterLink :to="{ name: 'timeline', query: { date: q.date } }" class="card">
          <blockquote class="quoted" :class="{ long: q.quote.length > 140 }">
            {{ q.quote }}
          </blockquote>
          <p class="meta">
            {{ formatDay(q.date) }}<template v-if="q.context"> · {{ q.context }}</template>
          </p>
        </RouterLink>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.wall {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.card {
  position: relative;
  display: block;
  padding: 52px 22px 18px;
  color: inherit;
  text-decoration: none;
}
.card::before {
  content: '“';
  position: absolute;
  top: 12px;
  left: 20px;
  color: var(--accent);
  font-size: 4rem;
  line-height: 1;
}
blockquote {
  margin: 0;
  font-size: 1.75rem;
}
blockquote.long {
  font-size: 1.35rem;
}
.meta {
  margin: 10px 0 0;
  font-size: 0.8rem;
  color: var(--muted);
}
</style>
