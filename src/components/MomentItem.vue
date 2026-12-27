<script setup>
import { computed } from 'vue'
import { TIMES_OF_DAY } from '@/lib/dates'

const props = defineProps({
  moment: { type: Object, required: true },
})
defineEmits(['edit', 'view-photo'])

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
      <blockquote v-if="moment.quote">“{{ moment.quote }}”</blockquote>
      <p class="meta">
        <span>{{ meta.join(' · ') }}</span>
        <span v-for="tag in moment.tags" :key="tag" class="tag">#{{ tag }}</span>
        <span v-if="moment.pending" class="pending" title="Saved on this device, not synced yet">
          ●
        </span>
      </p>
    </button>
    <div v-if="moment.photos?.length" class="thumbs">
      <button
        v-for="photo in moment.photos"
        :key="photo.id"
        type="button"
        class="thumb"
        :aria-label="photo.kind === 'screenshot' ? 'View screenshot' : 'View photo'"
        @click="$emit('view-photo', photo)"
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
  padding: 12px 0;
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
  margin: 6px 0 0;
  padding-left: 12px;
  border-left: 3px solid var(--accent);
  font-size: 1.05rem;
  font-style: italic;
  line-height: 1.4;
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
.tag {
  color: var(--accent-text);
  font-weight: 500;
}
.pending {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--warning);
  font-size: 0;
}
</style>
