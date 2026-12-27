<script setup>
import { ref } from 'vue'
import { useLogStore } from '@/stores/log'

const log = useLogStore()
const dialog = ref(null)
const urls = ref([])
const loading = ref(false)
const error = ref('')

function revoke() {
  urls.value.forEach((url) => URL.revokeObjectURL(url))
  urls.value = []
}

// Long screenshots are stored in strips; they're stacked back together here.
async function open(photo) {
  revoke()
  error.value = ''
  loading.value = true
  dialog.value.showModal()
  try {
    urls.value = await log.loadPhoto(photo)
  } catch (e) {
    console.error(e)
    error.value = navigator.onLine
      ? e.message
      : 'This photo isn’t saved on this device yet. Connect to the internet to load it.'
  } finally {
    loading.value = false
  }
}

function close() {
  dialog.value.close()
}

defineExpose({ open })
</script>

<template>
  <dialog ref="dialog" class="viewer" @close="revoke" @click="close">
    <button type="button" class="close" aria-label="Close">×</button>
    <p v-if="loading" class="status">Loading…</p>
    <p v-else-if="error" class="status">{{ error }}</p>
    <div v-else class="strips">
      <img v-for="url in urls" :key="url" :src="url" alt="" />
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
  overflow-y: auto;
}
.viewer::backdrop {
  background: rgb(0 0 0 / 0.92);
}
.close {
  position: fixed;
  top: calc(12px + env(safe-area-inset-top));
  right: 12px;
  z-index: 1;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 50%;
  background: rgb(255 255 255 / 0.15);
  color: #fff;
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
}
.strips {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: 100%;
  justify-content: center;
}
.strips img {
  display: block;
  max-width: min(100%, 1080px);
  height: auto;
}
.status {
  margin: 45dvh 24px 0;
  text-align: center;
}
</style>
