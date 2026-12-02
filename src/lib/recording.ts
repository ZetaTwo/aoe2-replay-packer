import {
  knownCivs as wasmKnownCivs,
  makePlaceholder as wasmMakePlaceholder,
  parseRecSummary as wasmParseRecSummary
} from 'replay-packer-wasm'

// The parts of aoe2rec's MatchSummary that the packer uses, as plain objects
export type RecPlayer = {
  // The player number (1 to 8)
  number: number
  name: string
  civ: number
  color: number
  // 1 for no team
  team: number
  profile_id?: number
  // The game time (ms) the player resigned at
  resign_time?: number
}

export type RecTeam = {
  players: number[]
  winner: boolean
}

export type RecSummary = {
  // Unix seconds
  played_at: number
  // ms
  duration: number
  chapters: number
  settings: {
    resolved_map: number
    // e.g. 'SUBSCRIBEDMODS:RANDOM_MAPS:<name>.rms:<mod>:false', or 'NONE:NONE:::false'
    random_map_file: string
  }
  players: RecPlayer[]
  teams: RecTeam[]
}

export function parseRecSummary(data: Uint8Array): RecSummary {
  const summary = wasmParseRecSummary(data)
  try {
    return summary.toJSON() as RecSummary
  } finally {
    summary.free()
  }
}

export type PlaceholderMap = { kind: 'builtin'; id: number } | { kind: 'custom'; file: string }

export type PlaceholderOptions = {
  civs: { player: number; civ: number }[]
  map: PlaceholderMap | null
  // Unix seconds
  playedAt: number
  targetSize: number
  seed: number
}

// A placeholder rec made from a one-chapter base rec; throws if it cannot be made
export function makePlaceholder(base: Uint8Array, options: PlaceholderOptions): Uint8Array {
  return wasmMakePlaceholder(base, options)
}

// The civilization ids a placeholder can be given
export function knownCivs(): number[] {
  return Array.from(wasmKnownCivs())
}
