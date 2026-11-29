export type SetFormat = 'bo3' | 'bo5' | 'bo7' | 'bo9' | 'pa2' | 'pa3' | 'pa5' | 'pa7'

export type Tournament = {
  name: string
  maps: Record<SetFormat, string[]>
  civs: Record<SetFormat, string[]>
  drafts: 'both' | 'map' | 'civ' | 'none'
}

export function getTournament(params: URLSearchParams, tournaments: Record<string, Tournament>) {
  const tournamentId = params.get('tournament')
  return tournamentId ? tournaments[tournamentId] : undefined
}

// An empty parameter, e.g. ?civpresets=, has no presets
function presetsParam(params: URLSearchParams, name: string) {
  return (params.get(name) ?? '').split(',').filter((preset) => preset.length > 0)
}

// Returns [civ presets, map presets]
export function getPresets(
  params: URLSearchParams,
  tournament?: Tournament
): [string[] | null, string[] | null] {
  const civDraftPresets = presetsParam(params, 'civpresets')
  const mapDraftPresets = presetsParam(params, 'mappresets')
  if (tournament) {
    civDraftPresets.push(...Object.values(tournament.civs).flat())
    mapDraftPresets.push(...Object.values(tournament.maps).flat())
  }
  // Set formats can share a preset
  const civs = [...new Set(civDraftPresets)]
  const maps = [...new Set(mapDraftPresets)]
  return [civs.length > 0 ? civs : null, maps.length > 0 ? maps : null]
}
