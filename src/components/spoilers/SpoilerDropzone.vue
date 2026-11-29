<script setup lang="ts">
import { useSpoilerStore } from '@/stores/spoiler'
import BaseDropzone from '@/components/common/BaseDropzone.vue'
import { isRecording } from '@/lib/files'
import BaseAlert from '@/components/common/BaseAlert.vue'

const spoilerStore = useSpoilerStore()

function onFiles(files: File[]) {
  spoilerStore.clearRecordings()
  for (const file of files) {
    if (isRecording(file.name)) {
      spoilerStore.addRecording(file)
    } else {
      spoilerStore.expandArchive(file)
    }
  }
}
</script>

<template>
  <BaseDropzone
    description="One or multiple aoe2record savegames or a zip file containing them"
    @files="onFiles"
  />
  <BaseAlert v-if="spoilerStore.filesWithoutRecordings.length > 0">
    WARNING: Found no recordings in: {{ spoilerStore.filesWithoutRecordings.join(', ') }}
  </BaseAlert>
</template>
