<script setup>
import { computed } from 'vue'
import { TIMES_OF_DAY } from '@/lib/dates'
import { useLogStore } from '@/stores/log'

const props = defineProps({
  moment: { type: Object, required: true },
})
defineEmits(['edit', 'view-photo'])

const log = useLogStore()

const meta = computed(() =>
  [
    TIMES_OF_DAY.find((t) => t.value === props.moment.timeOfDay)?.label,
    props.moment.channel === 'chat' ? 'Chat' : 'In person',
    props.moment.place,
  ].filter(Boolean),
)
</script>

<template>
  <li>
    <button type="button" class="moment" @click="$emit('edit', moment)">
      <p v-if="moment.description" class="description">{{ moment.description }}</p>
      <div v-if="moment.conversation?.length" class="convo">
        <p
          v-for="(line, i) in moment.conversation"
          :key="i"
          class="bubble"
          :class="[line.from, { first: moment.conversation[i - 1]?.from !== line.from }]"
        >
          {{ line.text }}
        </p>
      </div>
      <blockquote v-if="moment.quote" class="quoted">“{{ moment.quote }}”</blockquote>
      <p class="meta">
        <span>{{ meta.join(' · ') }}</span>
        <span v-for="tag in moment.tags" :key="tag" class="tag" :data-tag-color="log.tagColors[tag]"
          >#{{ tag }}</span
        >
        <span v-if="moment.pending" class="pending" title="Saved on this device, not synced yet">
          ●
        </span>
      </p>
    </button>
    <button
      type="button"
      class="heart"
      aria-label="Favorite"
      :aria-pressed="!!moment.favorite"
      @click="log.toggleFavorite(moment)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20z" />
      </svg>
    </button>
    <div v-if="moment.photos?.length" class="thumbs">
      <button
        v-for="(photo, i) in moment.photos"
        :key="photo.id"
        type="button"
        class="thumb"
        :aria-label="photo.kind === 'screenshot' ? 'View screenshot' : 'View photo'"
        @click="$emit('view-photo', { photos: moment.photos, index: i })"
      >
        <img :src="photo.thumb" alt="" />
      </button>
    </div>
  </li>
</template>

<style scoped>
.thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 12px;
}
.thumb {
  width: 64px;
  height: 64px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
  background: var(--chip);
  cursor: zoom-in;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.moment {
  display: block;
  width: 100%;
  padding: 12px 40px 12px 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
p {
  margin: 0;
}
.description {
  line-height: 1.45;
}
.convo {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.bubble {
  max-width: 82%;
  padding: 7px 12px;
  border-radius: 16px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
/* A gap whenever the speaker changes, like a chat thread. */
.bubble.first:not(:first-child) {
  margin-top: 5px;
}
.bubble.them {
  align-self: flex-start;
  border-bottom-left-radius: 5px;
  background: var(--chip);
}
.bubble.me {
  align-self: flex-end;
  border-bottom-right-radius: 5px;
  background: var(--accent-soft);
}
blockquote {
  margin: 8px 0 4px;
  font-size: 1.4rem;
}
.heart {
  position: absolute;
  top: 2px;
  right: -12px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}
.heart svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: var(--muted);
  stroke-width: 1.8;
  stroke-linejoin: round;
}
.heart[aria-pressed='true'] svg {
  fill: var(--accent);
  stroke: var(--accent);
}
.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin-top: 6px;
  font-size: 0.8rem;
  color: var(--muted);
}
.pending {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--warning);
  font-size: 0;
}
</style>
