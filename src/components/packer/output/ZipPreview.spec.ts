import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ZipPreview from './ZipPreview.vue'
import { Game } from '@/entities/game'
import { makeGame, makeRecording } from '@/entities/__tests__/recordings'
import type { Aoe2CmDraft } from '@/entities/aoe2cm'
import type { DraftSources } from '@/entities/gamemeta'

function previewLines(games: Game[], drafts?: DraftSources) {
  const wrapper = mount(ZipPreview, { props: { games, player1: 'Alice', player2: 'Bob', drafts } })
  return wrapper
    .find('div')
    .element.innerHTML.split('<br>')
    .map((line) => line.replace(/<[^>]+>/g, '').trim())
    .filter((line) => line.length > 0)
}

describe('ZipPreview', () => {
  it('always lists metadata.json, which the download always includes', () => {
    expect(previewLines([new Game()])).toContain('├──metadata.json')
  })

  it('lists the drafts that are loaded', () => {
    const draft = {} as Aoe2CmDraft
    expect(previewLines([new Game()], { maps: draft, civs: null })).toContain('├──map_draft.json')
    expect(previewLines([new Game()], { maps: draft, civs: draft }).slice(1, 4)).toEqual([
      '├──metadata.json',
      '├──map_draft.json',
      '├──civ_draft.json'
    ])
    expect(previewLines([new Game()], { maps: null, civs: null })).not.toContain(
      '├──map_draft.json'
    )
  })

  it('lists one file per replay and one for each placeholder game', () => {
    expect(previewLines([makeGame(makeRecording(), makeRecording()), new Game()])).toEqual([
      'Alice_vs_Bob.zip',
      '├──metadata.json',
      '├──Alice_vs_Bob_G1a.aoe2record',
      '├──Alice_vs_Bob_G1b.aoe2record',
      '└──Alice_vs_Bob_G2.aoe2recorddummy file'
    ])
  })
})
