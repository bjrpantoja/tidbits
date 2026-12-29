<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { useLogStore } from '@/stores/log'

const MAX_ZOOM = 4
const TAP_ZOOM = 2.5
const DOUBLE_TAP_MS = 250

const log = useLogStore()
const dialog = ref(null)
const track = ref(null)
// One per photo: { photo, urls, error, zoom }. `urls` stays null until it has loaded.
const slides = ref([])
const current = ref(0)
const zoomed = computed(() => slides.value[current.value]?.zoom > 1)

let tapTimer = null
let pinch = null

function reset() {
  clearTimeout(tapTimer)
  pinch = null
  for (const slide of slides.value) slide.urls?.forEach((url) => URL.revokeObjectURL(url))
  slides.value = []
}

// Swiping is ordinary sideways scrolling that snaps to each photo.
async function open(photos, index = 0) {
  reset()
  slides.value = photos.map((photo) => ({ photo, urls: null, error: '', zoom: 1 }))
  current.value = index
  dialog.value.showModal()
  await nextTick()
  track.value.scrollLeft = index * track.value.clientWidth
  loadNearby()
}

function loadNearby() {
  for (const i of [current.value, current.value + 1, current.value - 1]) load(slides.value[i])
}

async function load(slide) {
  if (!slide || slide.urls || slide.loading) return
  slide.loading = true
  slide.error = ''
  try {
    const urls = await log.loadPhoto(slide.photo)
    // Closed, or showing something else, while this one was loading.
    if (slides.value.includes(slide)) slide.urls = urls
    else urls.forEach((url) => URL.revokeObjectURL(url))
  } catch (e) {
    console.error(e)
    slide.error = navigator.onLine
      ? e.message
      : 'This photo isn’t saved on this device yet. Connect to the internet to load it.'
  } finally {
    slide.loading = false
  }
}

function onScroll() {
  const index = Math.round(track.value.scrollLeft / track.value.clientWidth)
  if (index === current.value || !slides.value[index]) return
  slides.value[current.value].zoom = 1
  current.value = index
  loadNearby()
}

function show(index) {
  if (!slides.value[index]) return
  track.value.scrollTo({ left: index * track.value.clientWidth, behavior: 'smooth' })
}

function imageWidth({ photo, zoom }) {
  return `min(100%, ${Math.min(photo.width || 1080, 1080) * zoom}px)`
}

// Zooming makes the photo wider inside its own scroll area, so moving around it is plain scrolling
// too. The point under the fingers stays where it is.
async function zoomTo(slide, el, zoom, x, y) {
  const next = Math.min(MAX_ZOOM, Math.max(1, zoom))
  const box = el.getBoundingClientRect()
  const content = el.firstElementChild
  const fx = (x - box.left + el.scrollLeft) / content.offsetWidth
  const fy = (y - box.top + el.scrollTop) / content.offsetHeight
  slide.zoom = next
  await nextTick()
  el.scrollLeft = fx * content.offsetWidth - (x - box.left)
  el.scrollTop = fy * content.offsetHeight - (y - box.top)
}

function fingers([a, b]) {
  return {
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
  }
}

function onTouchStart(e, slide) {
  if (e.touches.length === 2) {
    pinch = { slide, zoom: slide.zoom, distance: fingers(e.touches).distance }
  }
}

function onTouchMove(e) {
  if (!pinch || e.touches.length !== 2) return
  if (e.cancelable) e.preventDefault()
  const { distance, x, y } = fingers(e.touches)
  zoomTo(pinch.slide, e.currentTarget, (pinch.zoom * distance) / pinch.distance, x, y)
}

function onTouchEnd(e) {
  if (e.touches.length < 2) pinch = null
}

// One tap closes, as before; two zoom in or out. A tap on a zoomed photo does nothing.
function onTap(e, slide) {
  if (tapTimer) {
    clearTimeout(tapTimer)
    tapTimer = null
    if (slide.urls) {
      zoomTo(slide, e.currentTarget, slide.zoom > 1 ? 1 : TAP_ZOOM, e.clientX, e.clientY)
    }
    return
  }
  tapTimer = setTimeout(() => {
    tapTimer = null
    if (slide.zoom === 1) close()
  }, DOUBLE_TAP_MS)
}

function onKeydown(e) {
  if (e.key === 'ArrowLeft') show(current.value - 1)
  else if (e.key === 'ArrowRight') show(current.value + 1)
  else return
  e.preventDefault()
}

function close() {
  dialog.value.close()
}

onBeforeUnmount(reset)
defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" class="viewer" aria-label="Photo viewer" @close="reset" @keydown="onKeydown">
    <button type="button" class="control close" aria-label="Close" @click="close">×</button>
    <template v-if="slides.length > 1">
      <p class="position" role="status">{{ current + 1 }} of {{ slides.length }}</p>
      <button
        v-if="current > 0"
        type="button"
        class="control previous"
        aria-label="Previous photo"
        @click="show(current - 1)"
      >
        ‹
      </button>
      <button
        v-if="current < slides.length - 1"
        type="button"
        class="control next"
        aria-label="Next photo"
        @click="show(current + 1)"
      >
        ›
      </button>
    </template>

    <div ref="track" class="track" :class="{ zoomed }" @scroll="onScroll">
      <div
        v-for="slide in slides"
        :key="slide.photo.id"
        class="slide"
        @click="onTap($event, slide)"
        @touchstart.passive="onTouchStart($event, slide)"
        @touchmove="onTouchMove"
        @touchend="onTouchEnd"
        @touchcancel="onTouchEnd"
      >
        <!-- Long screenshots are stored in strips; they're stacked back together here. -->
        <div class="strips" :style="{ width: `${slide.zoom * 100}%` }">
          <p v-if="slide.error" class="status">{{ slide.error }}</p>
          <p v-else-if="!slide.urls" class="status">Loading…</p>
          <img
            v-for="url in slide.urls"
            v-else
            :key="url"
            :src="url"
            :style="{ width: imageWidth(slide) }"
            alt=""
          />
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.viewer {
  width: 100vw;
  max-width: 100vw;
  height: 100dvh;
  max-height: 100dvh;
  margin: 0;
  padding: 0;
  border: none;
  background: rgb(0 0 0 / 0.92);
  color: #fff;
  overflow: hidden;
}
.viewer::backdrop {
  background: rgb(0 0 0 / 0.92);
}
.track {
  display: flex;
  height: 100%;
  overflow: auto hidden;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}
/* While zoomed in, dragging moves around the photo instead of on to the next one. */
.track.zoomed {
  overflow: hidden;
}
/* Pinching is handled here, not by the browser, which would zoom the whole app. */
.slide {
  flex: 0 0 100%;
  height: 100%;
  overflow: auto;
  scroll-snap-align: start;
  scroll-snap-stop: always;
  touch-action: pan-x pan-y;
}
.strips {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100%;
}
.strips img {
  display: block;
  height: auto;
}
.status {
  margin: 0 24px;
  text-align: center;
}
.control {
  position: fixed;
  z-index: 1;
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 50%;
  background: rgb(60 60 60 / 0.7);
  color: #fff;
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
}
.close {
  top: calc(12px + env(safe-area-inset-top));
  right: 12px;
}
.previous,
.next {
  top: calc(50% - 22px);
}
.previous {
  left: 12px;
}
.next {
  right: 12px;
}
/* Fingers swipe; the arrows are for a mouse. */
@media (hover: none) {
  .previous,
  .next {
    display: none;
  }
}
.position {
  position: fixed;
  top: calc(20px + env(safe-area-inset-top));
  left: 16px;
  z-index: 1;
  margin: 0;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgb(60 60 60 / 0.7);
  font-size: 0.85rem;
}
</style>
