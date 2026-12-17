import webworker from 'libarchive.js/dist/worker-bundle.js?url'
import { isRecording } from './files'
import { loadZip } from './zip'

// TODO: file issues to add these to the lib
type CompressedFile = { name: string; extract: () => Promise<File> }
type ArchiveEntry = { file: CompressedFile; path: string }

// Includes recordings in subfolders. Zips are read with jszip, which the app loads anyway;
// other archives (and zips jszip cannot read) with libarchive, which is much larger.
export async function extractRecordings(archive: File): Promise<File[]> {
  if (archive.name.toLowerCase().endsWith('.zip')) {
    try {
      return await extractZip(archive)
    } catch (error) {
      console.warn('Failed to read', archive.name, 'with jszip, trying libarchive', error)
    }
  }
  return extractWithLibarchive(archive)
}

async function extractZip(archive: File): Promise<File[]> {
  const JSZip = await loadZip()
  const zip = await JSZip.loadAsync(archive)
  const entries = Object.values(zip.files)
    .filter((entry) => !entry.dir && isRecording(entry.name))
    .map((entry) => ({ entry, name: entry.name.split('/').pop()! }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return Promise.all(
    entries.map(
      async ({ entry, name }) =>
        new File([await entry.async('blob')], name, { lastModified: entry.date.getTime() })
    )
  )
}

async function extractWithLibarchive(archive: File): Promise<File[]> {
  const { Archive } = await import('libarchive.js')
  Archive.init({ workerUrl: webworker })
  const archiveData = await Archive.open(archive)

  const entries: ArchiveEntry[] = await archiveData.getFilesArray()
  return Promise.all(
    entries
      .filter((entry) => isRecording(entry.file.name))
      .sort((a, b) => a.file.name.localeCompare(b.file.name))
      .map((entry) => entry.file.extract())
  )
}
