import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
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

  it('labels its own game list', () => {
    const props = { show: true, currentGame: 1, totalGames: 3, replay: makeReplay() }
    const TwoModals = defineComponent(() => () => [
      h(MoveReplayModal, props),
      h(MoveReplayModal, props)
    ])
    const wrapper = mount(TwoModals, { global: { stubs: { teleport: true } } })
    const labels = wrapper.findAll('label').map((label) => label.attributes('for'))
    const selects = wrapper.findAll('select').map((select) => select.attributes('id'))
    expect(labels).toEqual(selects)
    expect(selects[0]).not.toBe(selects[1])
  })
})
