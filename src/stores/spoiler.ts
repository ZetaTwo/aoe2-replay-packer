import { ref, type Ref } from 'vue'
import { defineStore } from 'pinia'
import { extractRecordings } from '@/lib/archive'

export const useSpoilerStore = defineStore('spoiler', () => {
  const recordings: Ref<File[]> = ref([])
  // Dropped files that are not recordings and have none in them, e.g. a corrupt zip
  const filesWithoutRecordings: Ref<string[]> = ref([])

  async function clearRecordings() {
    recordings.value = []
    filesWithoutRecordings.value = []
  }

  async function addRecording(file: File) {
    recordings.value.push(file)
  }

  async function expandArchive(file: File) {
    const extracted = await extractRecordings(file).catch((error) => {
      console.error('Failed to extract', file.name, error)
      return []
    })
    if (extracted.length == 0) {
      filesWithoutRecordings.value.push(file.name)
    }
    recordings.value.push(...extracted)
  }

  return {
    recordings,
    filesWithoutRecordings,
    addRecording,
    clearRecordings,
    expandArchive
  }
})
