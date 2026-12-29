<script setup>
import { computed, ref } from 'vue'
import { formatDay, toISODate } from '@/lib/dates'
import { pickLookBack } from '@/lib/lookBack'
import { useAuthStore } from '@/stores/auth'
import { useLogStore } from '@/stores/log'

const log = useLogStore()
const key = `tidbits-lookback-hidden:${useAuthStore().user.uid}`
const today = toISODate()
const hidden = ref(localStorage.getItem(key) === today)

const pick = computed(() =>
  hidden.value
    ? null
    : pickLookBack(
        log.days.flatMap((day) => day.moments),
        today,
      ),
)
const text = computed(() => {
  const { description, quote, conversation, photos } = pick.value.moment
  if (description) return description
  if (quote) return `“${quote}”`
  if (conversation?.length) return conversation.map((line) => line.text).join(' / ')
  return photos?.length === 1 ? 'A photo' : 'Some photos'
})

function hide() {
  hidden.value = true
  localStorage.setItem(key, today)
}
</script>

<template>
  <aside v-if="pick" class="look-back" aria-label="Look back">
    <RouterLink :to="{ name: 'timeline', query: { date: pick.moment.date } }">
      <span class="label">{{ pick.label }}</span>
      <span class="text">{{ text }}</span>
      <span class="when">{{ formatDay(pick.moment.date) }}</span>
    </RouterLink>
    <button type="button" aria-label="Hide for today" @click="hide">×</button>
  </aside>
</template>

<style scoped>
.look-back {
  display: flex;
  align-items: flex-start;
  margin-bottom: 16px;
  border-radius: var(--radius-lg);
  background: var(--accent-soft);
}
a {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  padding: 14px 0 14px 18px;
  color: var(--text);
  text-decoration: none;
}
.label {
  color: var(--accent-text);
  font-size: 0.8rem;
  font-weight: 600;
}
.text {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.when {
  font-size: 0.8rem;
  opacity: 0.8;
}
button {
  width: 44px;
  height: 44px;
  border: none;
  background: none;
  color: var(--accent-text);
  font-size: 1.2rem;
  line-height: 1;
  cursor: pointer;
}
</style>
