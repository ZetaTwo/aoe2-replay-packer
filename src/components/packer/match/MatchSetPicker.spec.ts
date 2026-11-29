import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import MatchSetPicker from './MatchSetPicker.vue'
import { MatchSetType } from '@/entities/matchset'

function mountPicker(gamesCount = 0) {
  return mount(MatchSetPicker, { props: { gamesCount } })
}

const radio = (wrapper: ReturnType<typeof mountPicker>, id: string) =>
  wrapper.find<HTMLInputElement>(`#${id}`)

describe('MatchSetPicker', () => {
  it('emits the chosen set type', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'play-all').setValue()
    await radio(wrapper, 'best-of').setValue()
    expect(wrapper.emitted('setBoPa')).toEqual([[MatchSetType.PlayAll], [MatchSetType.BestOf]])
  })

  it('emits the chosen number of games', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'bo5').setValue()
    expect(wrapper.emitted('setGames')).toEqual([[5]])
  })

  it('emits the custom number of games', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'bo-custom').setValue()
    const input = wrapper.find('input[type="number"]')
    await input.setValue('11')
    await input.trigger('blur')
    expect(wrapper.emitted('setGames')).toEqual([[9], [11]])
  })

  it('applies a typed number of games when Enter is pressed', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'bo-custom').setValue()
    const input = wrapper.find('input[type="number"]')
    await input.setValue('11')
    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('setGames')).toEqual([[9], [11]])
  })

  it('waits until a typed number of games is finished', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'bo-custom').setValue()
    const input = wrapper.find('input[type="number"]')
    await input.setValue('1')
    await input.setValue('12')
    expect(wrapper.emitted('setGames')).toEqual([[9]])
    await input.trigger('blur')
    expect(wrapper.emitted('setGames')).toEqual([[9], [12]])
  })

  it('only emits a custom number of games while custom is chosen', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'bo3').setValue()
    const input = wrapper.find('input[type="number"]')
    await input.setValue('11')
    await input.trigger('blur')
    expect(wrapper.emitted('setGames')).toEqual([[3]])
  })

  it('limits the custom number of games to 1-99', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'bo-custom').setValue()
    const input = wrapper.find<HTMLInputElement>('input[type="number"]')
    await input.setValue('120')
    expect(input.element.value).toBe('99')
    await input.trigger('blur')
    await input.setValue('-5')
    expect(input.element.value).toBe('1')
    await input.trigger('blur')
    expect(wrapper.emitted('setGames')).toEqual([[9], [99], [1]])
  })

  it('waits while the custom number of games is cleared to type a new one', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'bo-custom').setValue()
    const input = wrapper.find<HTMLInputElement>('input[type="number"]')
    await input.setValue('')
    expect(input.element.value).toBe('')
    await input.setValue('2')
    await input.trigger('blur')
    expect(wrapper.emitted('setGames')).toEqual([[9], [2]])
  })

  it('restores the last custom number of games when left blank', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'bo-custom').setValue()
    const input = wrapper.find<HTMLInputElement>('input[type="number"]')
    await input.setValue('4')
    await input.trigger('blur')
    await input.setValue('')
    await input.trigger('blur')
    expect(input.element.value).toBe('4')
    expect(wrapper.emitted('setGames')).toEqual([[9], [4], [4]])
  })

  it('steps the custom number of games with the buttons', async () => {
    const wrapper = mountPicker()
    await radio(wrapper, 'bo-custom').setValue()
    await wrapper.find('[aria-label="More games"]').trigger('click')
    await wrapper.find('[aria-label="More games"]').trigger('click')
    await wrapper.find('[aria-label="Fewer games"]').trigger('click')
    expect(wrapper.find<HTMLInputElement>('input[type="number"]').element.value).toBe('10')
    expect(wrapper.emitted('setGames')).toEqual([[9], [10], [11], [10]])
  })

  it('disables the step buttons at the limits', async () => {
    const wrapper = mountPicker()
    const input = wrapper.find<HTMLInputElement>('input[type="number"]')
    await input.setValue('1')
    expect(wrapper.find('[aria-label="Fewer games"]').attributes('disabled')).toBeDefined()
    await input.setValue('99')
    expect(wrapper.find('[aria-label="More games"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[aria-label="Fewer games"]').attributes('disabled')).toBeUndefined()
  })

  it('selects a standard number of games set from outside', async () => {
    const wrapper = mountPicker()
    await wrapper.setProps({ gamesCount: 5 })
    expect(radio(wrapper, 'bo5').element.checked).toBe(true)
  })

  it('selects custom for any other number of games set from outside', async () => {
    const wrapper = mountPicker()
    await wrapper.setProps({ gamesCount: 9 })
    expect(radio(wrapper, 'bo-custom').element.checked).toBe(true)
    expect(wrapper.find<HTMLInputElement>('input[type="number"]').element.value).toBe('9')
  })
})
