import { beforeEach, describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import JSZip from 'jszip'
import { saveAs } from 'file-saver'
import SpoilerDownload from './SpoilerDownload.vue'
import { useSpoilerStore } from '@/stores/spoiler'

vi.mock('file-saver', () => ({ saveAs: vi.fn() }))

describe('SpoilerDownload', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(saveAs).mockReset()
  })

  it('keeps one of the recordings with the same name in the zip', async () => {
    useSpoilerStore().recordings = [
      new File(['first'], 'game.aoe2record'),
      new File(['second'], 'game.aoe2record')
    ]
    const wrapper = mount(SpoilerDownload)
    await wrapper.find('button').trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(saveAs).toHaveBeenCalled())
    const blob = vi.mocked(saveAs).mock.calls[0]![0] as Blob
    const zip = await JSZip.loadAsync(await blob.arrayBuffer())
    expect(Object.keys(zip.files)).toEqual(['game_padded.aoe2record'])
  })
})
