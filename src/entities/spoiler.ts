import { commonPrefix } from '@/lib/strings'
import { padBlob } from '@/lib/zip'
import { isRecording, RECORDING_EXTENSION } from '@/lib/files'

const TARGET_SIZE = Math.round(1024 * 1024 * 9.75)

export function paddedRecordName(name: string) {
  const baseName = isRecording(name)
    ? name.substring(0, name.length - RECORDING_EXTENSION.length)
    : name
  return `${baseName}_padded${RECORDING_EXTENSION}`
}

export function paddedSize(recordings: Blob[]) {
  if (recordings.length == 0) {
    return 0
  }
  return Math.max(...recordings.map((recording) => recording.size), TARGET_SIZE)
}

export function padRecording(recording: Blob, targetSize: number) {
  if (recording.size > targetSize) {
    return recording
  }
  return padBlob(recording, targetSize - recording.size, 'AOE2_PAD')
}

// Packer file names are <match>_G<n>.aoe2record, so the common prefix ends in "_G" and
// possibly some digits, e.g. "_G1" for games 1 and 10
export function spoilerZipName(names: string[]) {
  const zipName = (commonPrefix(names) || 'padded-recordings').replace(/_G\d*$/, '')
  return `${zipName}.zip`
}
