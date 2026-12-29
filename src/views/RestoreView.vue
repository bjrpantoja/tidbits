<script setup>
import { computed, ref, shallowRef } from 'vue'
import { readBackup } from '@/lib/backup'
import { useLogStore } from '@/stores/log'

const log = useLogStore()
const fileInput = ref(null)
const fileName = ref('')
const backup = shallowRef(null)
const error = ref('')
const busy = ref(false)
const result = ref(null)

async function choose(e) {
  const [file] = e.target.files
  e.target.value = ''
  if (!file) return
  error.value = ''
  backup.value = null
  fileName.value = file.name
  busy.value = true
  try {
    backup.value = readBackup(await file.text())
  } catch (err) {
    error.value = err.message
  } finally {
    busy.value = false
  }
}

const plan = computed(() =>
  backup.value && log.upToDate ? log.previewRestore(backup.value) : null,
)
const nothingToAdd = computed(
  () =>
    plan.value &&
    !plan.value.add.length &&
    !plan.value.update.length &&
    !plan.value.reflections.length &&
    !plan.value.tags.length,
)
// Photos can still be missing here when nothing else is, so restoring stays possible then.
const canRestore = computed(
  () => plan.value && (!nothingToAdd.value || backup.value.attachments.length > 0),
)

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const lines = computed(() => {
  const { add, update, keep, reflections, keptReflections } = plan.value
  return [
    add.length && `${plural(add.length, 'moment')} to add`,
    update.length && `${plural(update.length, 'moment')} to bring up to date`,
    reflections.length && `${plural(reflections.length, 'reflection')} to add`,
    plan.value.tags.length && `${plural(plan.value.tags.length, 'tag')} to add`,
    keep.length && `${plural(keep.length, 'moment')} already here, left as is`,
    keptReflections &&
      `${plural(keptReflections, 'different reflection')} already here, left as is`,
  ].filter(Boolean)
})

async function restore() {
  busy.value = true
  error.value = ''
  try {
    result.value = await log.restoreBackup(backup.value)
  } catch (err) {
    console.error(err)
    error.value = err.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="page">
    <RouterLink :to="{ name: 'more' }" class="btn link small back">‹ More</RouterLink>
    <div class="page-header sub-header">
      <h1 class="page-title">Restore a backup</h1>
    </div>

    <div v-if="result" class="card">
      <p>
        Restored. {{ plural(result.added, 'moment') }} added,
        {{ plural(result.updated, 'moment') }} updated and
        {{ plural(result.reflections, 'reflection') }} added.
      </p>
      <p class="muted">Keep the app open until the header says Synced.</p>
      <RouterLink :to="{ name: 'timeline' }" class="btn primary">See timeline</RouterLink>
    </div>

    <template v-else>
      <p class="muted">
        Choose a file you made with Export to JSON. You’ll see what it would change first. Anything
        you’ve edited since the backup stays as it is; moments you deleted since then come back.
      </p>
      <input
        ref="fileInput"
        type="file"
        accept=".json,application/json"
        aria-label="Backup file"
        hidden
        @change="choose"
      />
      <button type="button" class="btn" :disabled="busy" @click="fileInput.click()">
        {{ backup || error ? 'Choose another file' : 'Choose a file' }}
      </button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div v-if="backup" class="card preview">
        <h2>{{ fileName }}</h2>
        <p class="muted">
          Made {{ backup.exportedAt.toLocaleString(undefined, { dateStyle: 'medium' }) }}
        </p>
        <p v-if="!plan" class="warn">
          Waiting to compare this with your journal. Restoring needs a connection, so it can’t
          overwrite newer edits from another device.
        </p>
        <template v-else>
          <ul>
            <li v-for="line in lines" :key="line">{{ line }}</li>
          </ul>
          <p v-if="backup.photosWithoutImage" class="warn">
            {{ plural(backup.photosWithoutImage, 'photo') }} in this backup
            {{ backup.photosWithoutImage === 1 ? 'has' : 'have' }} only a small preview, because the
            full image wasn’t included.
          </p>
          <p v-if="backup.unreadable" class="warn">
            {{ plural(backup.unreadable, 'item') }} couldn’t be read and will be left out.
          </p>
          <p v-if="nothingToAdd">Everything in this backup is already here.</p>
          <button
            v-if="canRestore"
            type="button"
            class="btn"
            :class="{ primary: !nothingToAdd }"
            :disabled="busy"
            @click="restore"
          >
            {{ busy ? 'Restoring…' : nothingToAdd ? 'Check for missing photos' : 'Restore' }}
          </button>
        </template>
      </div>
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
.preview {
  margin-top: 20px;
}
h2 {
  margin: 0 0 4px;
  font-size: 1.05rem;
  overflow-wrap: anywhere;
}
ul {
  margin: 0 0 16px;
  padding-left: 20px;
}
.warn {
  padding-left: 12px;
  border-left: 3px solid var(--warning);
}
.error {
  margin: 12px 0 0;
  color: var(--danger);
}
</style>
