<script setup lang="ts">
import { useGamesStore } from '@/stores/games'
import BaseDropzone from '@/components/common/BaseDropzone.vue'
import { isRecording } from '@/lib/files'
import BaseAlert from '@/components/common/BaseAlert.vue'

const gamesStore = useGamesStore()

function onFiles(files: File[]) {
  gamesStore.clearSkippedFiles()
  for (const file of files) {
    if (isRecording(file.name)) {
      gamesStore.addRec(file)
    } else {
      gamesStore.expandArchive(file)
    }
  }
}
</script>

<template>
  <BaseDropzone @files="onFiles" />
  <BaseAlert v-if="gamesStore.skippedDuplicates.length > 0">
    WARNING: Skipped files that were already added:
    {{ gamesStore.skippedDuplicates.join(', ') }}
  </BaseAlert>
  <BaseAlert v-if="gamesStore.filesWithoutRecordings.length > 0">
    WARNING: Found no recordings in: {{ gamesStore.filesWithoutRecordings.join(', ') }}
  </BaseAlert>
</template>
