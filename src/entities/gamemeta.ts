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

// The contents of metadata.json
export type ReplayMetadata = Drafts & {
  player1_score: number | null
  player2_score: number | null
}
