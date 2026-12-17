import { beforeEach, describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import { Archive } from 'libarchive.js'
import { extractRecordings } from './archive'

vi.mock('libarchive.js', () => ({ Archive: { init: vi.fn(), open: vi.fn() } }))
const openMock = vi.mocked(Archive.open)

const DATE = new Date('2025-06-01T12:00:00Z')

async function zipFile(files: Record<string, string>, name = 'replays.zip') {
  const zip = new JSZip()
  for (const [path, content] of Object.entries(files)) {
    zip.file(path, content, { date: DATE })
  }
  return new File([await zip.generateAsync({ type: 'blob' })], name)
}

describe('extractRecordings', () => {
  beforeEach(() => {
    openMock.mockReset()
    openMock.mockResolvedValue({ getFilesArray: async () => [] } as never)
  })

  it('reads the recordings of a zip, including subfolders, sorted by name', async () => {
    const archive = await zipFile({
      'b.aoe2record': 'b',
      'set/a.AOE2RECORD': 'a',
      'notes.txt': 'not a recording'
    })
    const files = await extractRecordings(archive)
    expect(files.map((file) => file.name)).toEqual(['a.AOE2RECORD', 'b.aoe2record'])
    expect(await files[0]!.text()).toBe('a')
    expect(files[0]!.lastModified).toBe(DATE.getTime())
    expect(openMock).not.toHaveBeenCalled()
  })

  it('reads a zip that jszip cannot read with libarchive', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await extractRecordings(new File(['not a zip'], 'broken.zip'))
    expect(openMock).toHaveBeenCalled()
  })

  it('reads other archives with libarchive', async () => {
    await extractRecordings(new File(['7z'], 'replays.7z'))
    expect(openMock).toHaveBeenCalled()
  })
})
