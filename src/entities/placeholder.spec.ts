import { describe, it, expect, vi, beforeEach } from 'vitest'
import { makePlaceholder, type PlaceholderOptions } from '@/lib/recording'
import { Game, Replay } from './game'
import type { Drafts } from './gamemeta'
import { PlaceholderMaker, PLACEHOLDER_TRAILER } from './placeholder'
import { ALICE, BOB, makeRecording, makeUnparseable } from './__tests__/recordings'

vi.mock('@/lib/recording', () => ({
  makePlaceholder: vi.fn(),
  knownCivs: () => Array.from({ length: 45 }, (_, i) => i + 1)
}))
const build = vi.mocked(makePlaceholder)

const VALLEY = 'SUBSCRIBEDMODS:RANDOM_MAPS:TTL5 Valley v3.rms:445905_TTL Maps:false'

function playedReplay(name: string, { size = 1000, timestamp = 1700000000 } = {}) {
  const recording = makeRecording({
    teams: [[ALICE], [{ ...BOB, resigned: true }]],
    mapId: 59,
    mapFile: VALLEY,
    timestamp
  })
  return new Replay(new File(['x'.repeat(size)], name), recording)
}

const drafts: Drafts = {
  maps: {
    draft: 'maps',
    preset: 'preset',
    host: 'Alice',
    guest: 'Bob',
    pickedMaps: ['Valley', 'Slopes', 'Arabia'],
    availableMaps: {
      valley: { name: 'Valley', image: '' },
      slopes: { name: 'Slopes', image: '' },
      arabia: { name: 'Arabia', image: '' },
      quarry: { name: 'Quarry', image: '' }
    }
  },
  civs: {
    draft: 'civs',
    preset: 'preset',
    host: 'Bob',
    guest: 'Alice',
    hostCivs: ['Franks', 'Mongols'],
    guestCivs: ['Britons', 'Huns']
  }
}

// Picks the first option every time
const first = () => 0

function options(call = 0) {
  return build.mock.calls[call]![1] as PlaceholderOptions
}

describe('PlaceholderMaker', () => {
  beforeEach(() => {
    build.mockReset()
    build.mockReturnValue(new Uint8Array([1, 2, 3]))
  })

  it('makes a rec with the civs and map the drafts left unplayed', async () => {
    const replay = playedReplay('g1.aoe2record', { size: 1000 })
    const games = [new Game([replay]), new Game()]
    const maker = new PlaceholderMaker(games, drafts, first)
    const blob = await maker.placeholder([replay])

    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]))
    expect(new TextDecoder().decode(build.mock.calls[0]![0])).toBe('x'.repeat(1000))
    // Alice is the civ draft's guest and played Britons; Bob the host and played Franks
    expect(options().civs).toEqual([
      { player: 1, civ: 17 },
      { player: 2, civ: 12 }
    ])
    // Valley was played: Slopes, in the file of the set's custom maps
    expect(options().map).toEqual({
      kind: 'custom',
      file: 'SUBSCRIBEDMODS:RANDOM_MAPS:TTL5 Slopes v3.rms:445905_TTL Maps:false'
    })
    expect(options().playedAt).toBe(1700000000 + 30 * 60)
    expect(options().targetSize).toBe(900)
  })

  it('gives every placeholder other civs and maps, then built-in maps by id', async () => {
    const replay = playedReplay('g1.aoe2record')
    const games = [new Game([replay]), new Game(), new Game(), new Game()]
    const maker = new PlaceholderMaker(games, drafts, first)
    for (let i = 0; i < 3; i++) {
      await maker.placeholder([replay])
    }

    expect(options(1).civs).toEqual([
      { player: 1, civ: 1 },
      { player: 2, civ: 1 }
    ])
    expect(options(1).map).toEqual({ kind: 'builtin', id: 9 })
    // the drafts' picks are used up: the pool's
    expect(options(2).map).toEqual({
      kind: 'custom',
      file: 'SUBSCRIBEDMODS:RANDOM_MAPS:TTL5 Quarry v3.rms:445905_TTL Maps:false'
    })
    expect(options(2).playedAt).toBeGreaterThan(options(1).playedAt)
  })

  it('picks any civ and a built-in map without drafts', async () => {
    const replay = playedReplay('g1.aoe2record')
    const maker = new PlaceholderMaker(
      [new Game([replay]), new Game()],
      { maps: null, civs: null },
      first
    )
    await maker.placeholder([replay])

    expect(options().civs).toEqual([
      { player: 1, civ: 1 },
      { player: 2, civ: 1 }
    ])
    expect(options().map).toEqual({ kind: 'builtin', id: 9 })
  })

  it('pads a replay when the rec cannot be made', async () => {
    build.mockImplementation(() => {
      throw new Error('too short')
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const replay = playedReplay('g1.aoe2record', { size: 100 })
    const maker = new PlaceholderMaker([new Game([replay]), new Game()], drafts, first, () => 10)
    const blob = await maker.placeholder([replay])

    expect(blob.size).toBe(100 + 10 + 4 + PLACEHOLDER_TRAILER.length)
    const text = await blob.text()
    expect(text.endsWith(PLACEHOLDER_TRAILER)).toBe(true)
  })

  it('pads a replay that cannot be edited without trying', async () => {
    const unparseable = new Replay(
      new File(['x'.repeat(50)], 'broken.aoe2record'),
      makeUnparseable()
    )
    const multiChapter = new Replay(new File(['y'.repeat(60)], 'saved.aoe2record'), {
      ...makeRecording(),
      chapters: 2
    })
    const maker = new PlaceholderMaker(
      [new Game([unparseable]), new Game()],
      drafts,
      first,
      () => 0
    )

    expect((await maker.placeholder([unparseable])).size).toBe(50 + 4 + PLACEHOLDER_TRAILER.length)
    expect((await maker.placeholder([multiChapter])).size).toBe(60 + 4 + PLACEHOLDER_TRAILER.length)
    expect(build).not.toHaveBeenCalled()
  })
})
