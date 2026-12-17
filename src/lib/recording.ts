// The summary wasm, loaded in the background when the app starts (see loadRecParser)
let summaryWasm: typeof import('replay-packer-wasm-summary') | undefined

// The placeholder wasm parses and writes whole recs, so it is loaded when first used
const placeholderWasm = () => import('replay-packer-wasm-placeholders')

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

// Loads the summary wasm, which parseRecSummary needs
export async function loadRecParser() {
  summaryWasm ??= await import('replay-packer-wasm-summary')
}

// Throws if loadRecParser has not finished
export function parseRecSummary(data: Uint8Array): RecSummary {
  if (!summaryWasm) {
    throw new Error('The rec parser is not loaded')
  }
  const summary = summaryWasm.parseRecSummary(data)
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

// A placeholder rec made from a one-chapter base rec; rejects if it cannot be made
export async function makePlaceholder(
  base: Uint8Array,
  options: PlaceholderOptions
): Promise<Uint8Array> {
  return (await placeholderWasm()).makePlaceholder(base, options)
}

// The civilization ids a placeholder can be given
export async function knownCivs(): Promise<number[]> {
  return Array.from((await placeholderWasm()).knownCivs())
}
