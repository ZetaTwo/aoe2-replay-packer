import type { Aoe2CmDraft } from './aoe2cm'

export type MapDraft = {
  draft: string
  preset: string
  host: string
  guest: string
  pickedMaps: string[]
  availableMaps: Record<string, { name: string; image: string }>
}
export type CivDraft = {
  draft: string
  preset: string
  host: string
  guest: string
  hostCivs: string[]
  guestCivs: string[]
}

export type Drafts = {
  maps: MapDraft | null
  civs: CivDraft | null
}

export type DraftErrors = Record<keyof Drafts, string | null>

// The drafts as aoe2cm.net returned them, packed as draft-map.json and draft-civ.json
export type DraftSources = Record<keyof Drafts, Aoe2CmDraft | null>

// A game of the set in metadata.json: its files in the zip, and whether it is a placeholder
// for a game that was not played
export type MetadataGame = {
  game: number
  files: string[]
  dummy: boolean
}

// The contents of metadata.json
export type ReplayMetadata = Drafts & {
  player1_score: number | null
  player2_score: number | null
  games: MetadataGame[]
}
