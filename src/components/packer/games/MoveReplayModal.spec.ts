import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import MoveReplayModal from './MoveReplayModal.vue'
import { makeRecording, makeReplay } from '@/entities/__tests__/recordings'

function mountModal() {
  return mount(MoveReplayModal, {
    props: { show: false, currentGame: 1, totalGames: 3, replay: makeReplay(makeRecording()) },
    global: { stubs: { teleport: true } }
  })
}

describe('MoveReplayModal', () => {
  it('moves to a new game by default each time it opens', async () => {
    const wrapper = mountModal()
    await wrapper.setProps({ show: true })
    await wrapper.find('select').setValue(2)
    await wrapper.setProps({ show: false })
    await wrapper.setProps({ show: true })
    await wrapper.findAll('button').at(-1)!.trigger('click')
    expect(wrapper.emitted('move')).toEqual([[-1]])
  })
})
