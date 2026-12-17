import { beforeEach, describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import GameList from './GameList.vue'
import GameCard from './GameCard.vue'
import { Game } from '@/entities/game'
import { useGamesStore } from '@/stores/games'
import { ALICE, BOB, CAROL, DAVE, playedGame } from '@/entities/__tests__/recordings'

vi.mock('@/lib/recording', () => ({ loadRecParser: async () => {}, parseRecSummary: vi.fn() }))

const matchAB = () => playedGame(ALICE, BOB)
const matchCD = () => playedGame(CAROL, DAVE)

const ids = (games: Game[]) => games.map((game) => game.id)

function mountList(setLength = 0) {
  return mount(GameList, { props: { setLength }, global: { stubs: { teleport: true } } })
}

const removeButtons = (wrapper: ReturnType<typeof mountList>) =>
  wrapper.findAll('[title="Remove game"]')

describe('GameList', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('shows a message without games', () => {
    expect(mountList().text()).toContain('No games selected yet.')
  })

  it('shows a card per game, with placeholders', () => {
    const store = useGamesStore()
    store.games = [matchAB(), new Game()]
    const wrapper = mountList()
    const titles = wrapper.findAll('h3').map((title) => title.text())
    expect(titles.filter((title) => title.startsWith('Game'))).toEqual(['Game 1', 'Game 2'])
    expect(wrapper.text()).toContain('Placeholder game')
  })

  it('removes a game past the set length', async () => {
    const store = useGamesStore()
    const [ab, cd] = [matchAB(), matchCD()]
    store.games = [ab, cd]
    const wrapper = mountList(1)
    const cards = wrapper.findAllComponents(GameCard)
    expect(cards[0]!.find('[title="Remove game"]').exists()).toBe(false)
    await cards[1]!.find('[title="Remove game"]').trigger('click')
    expect(ids(store.games)).toEqual([ab.id])
  })

  it('hides removing games before the set length is known', () => {
    useGamesStore().games = [new Game(), new Game(), new Game()]
    expect(removeButtons(mountList(0))).toHaveLength(0)
  })

  it('hides removing games while there are no more games than the set length', () => {
    useGamesStore().games = [matchAB(), new Game()]
    expect(removeButtons(mountList(2))).toHaveLength(0)
  })

  it('removes a placeholder left over from more games than the set length', async () => {
    const store = useGamesStore()
    const [ab, cd] = [matchAB(), matchCD()]
    const placeholder = new Game()
    store.games = [ab, placeholder, cd]
    const wrapper = mountList(2)
    expect(removeButtons(wrapper)).toHaveLength(2)
    await removeButtons(wrapper)[0]!.trigger('click')
    expect(ids(store.games)).toEqual([ab.id, cd.id])
    expect(removeButtons(wrapper)).toHaveLength(0)
  })

  it('clears a game', async () => {
    const store = useGamesStore()
    const [ab, cd] = [matchAB(), matchCD()]
    store.games = [ab, cd]
    const wrapper = mountList()
    await wrapper.findAllComponents(GameCard)[0]!.find('[title="Clear info"]').trigger('click')
    expect(store.games[0]?.id).toBe(cd.id)
    expect(store.games[1]?.isDummy()).toBe(true)
  })

  it('moves a game down', async () => {
    const store = useGamesStore()
    const [ab, cd] = [matchAB(), matchCD()]
    store.games = [ab, cd]
    const wrapper = mountList()
    wrapper.findAllComponents(GameCard)[0]!.vm.$emit('move', 'down')
    expect(ids(store.games)).toEqual([cd.id, ab.id])
  })

  it('moves a replay into another game', async () => {
    const store = useGamesStore()
    const [ab, cd] = [matchAB(), matchCD()]
    store.games = [ab, cd]
    const replayId = ab.replays[0]!.id
    const wrapper = mountList()
    wrapper.findAllComponents(GameCard)[0]!.vm.$emit('moveReplay', replayId, 1)
    expect(store.games[0]?.replays.map((replay) => replay.id)).toContain(replayId)
    expect(store.games[0]?.replays).toHaveLength(2)
  })

  it('sets the outcome chosen in a card', async () => {
    const store = useGamesStore()
    store.games = [matchAB()]
    const wrapper = mountList()
    await wrapper.find('input[value="left"]').trigger('change')
    expect(store.games[0]?.outcome?.side).toBe('left')
  })
})
