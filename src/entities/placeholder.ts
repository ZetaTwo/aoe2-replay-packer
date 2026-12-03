import { padBlob } from '@/lib/zip'
import {
  knownCivs,
  makePlaceholder,
  type PlaceholderMap,
  type PlaceholderOptions,
  type RecSummary
} from '@/lib/recording'
import { civNames } from './civs'
import { customMapName, type Game, type Replay } from './game'
import type { Drafts } from './gamemeta'
import { mapNames } from './maps'

export type Random = () => number

// The trailer that marks a padded placeholder, after the padding (an edited one has a
// DUMMYREC chat message instead)
export const PLACEHOLDER_TRAILER = 'DUMMYREC'

const BUILTIN_MAP_FILE = 'NONE:NONE:::false'
// Between an unplayed game and the one before it
const MIN_GAP_SECONDS = 30 * 60
const MAX_GAP_SECONDS = 60 * 60

function pick<T>(items: T[], random: Random): T | undefined {
  return items[Math.floor(random() * items.length)]
}

function normalized(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

const civIds: Record<string, number> = Object.fromEntries(
  Object.entries(civNames).map(([id, name]) => [name, Number(id)])
)
const builtinMapIds: Record<string, number> = Object.fromEntries(
  Object.entries(mapNames).map(([id, name]) => [normalized(name), Number(id)])
)

type Side = 'host' | 'guest'

function editable(replay: Replay): RecSummary | null {
  const recording = replay.recording
  return 'dummy' in recording || recording.chapters != 1 ? null : recording
}

// Placeholder recs for the unplayed games of a set: a real rec of the set with civs and a map
// that the drafts left unplayed, a time after the games before it, and a size like the set's
// recs. When that cannot be made, the base rec padded to a random size.
export class PlaceholderMaker {
  private usedCivs: Record<Side, Set<string>> = { host: new Set(), guest: new Set() }
  private usedMaps = new Set<string>()
  private lastPlayedAt = 0

  constructor(
    private games: Game[],
    private drafts: Drafts,
    private random: Random = Math.random,
    private padding: () => number = () => 1e5 + Math.floor(random() * 4e5),
    private build: typeof makePlaceholder = makePlaceholder
  ) {
    for (const game of this.realGames()) {
      if (game.mapName) {
        this.usedMaps.add(normalized(game.mapName))
      }
      game.teams.forEach((team, teamIndex) =>
        team.players.forEach((player) =>
          this.usedCivs[this.side(player.name, teamIndex)].add(player.civ)
        )
      )
      this.lastPlayedAt = Math.max(this.lastPlayedAt, (game.date?.getTime() ?? 0) / 1000)
    }
  }

  private realGames() {
    return this.games.filter((game) => !game.isDummy() && !game.isUnparseable())
  }

  // The draft side of a player: by name, else the first team hosts
  private side(name: string, teamIndex: number): Side {
    const civs = this.drafts.civs
    if (civs && normalized(civs.host) == normalized(name)) {
      return 'host'
    }
    if (civs && normalized(civs.guest) == normalized(name)) {
      return 'guest'
    }
    return teamIndex == 0 ? 'host' : 'guest'
  }

  // A placeholder based on one of the set's replays
  async placeholder(replays: Replay[]): Promise<Blob> {
    const bases = replays.filter((replay) => editable(replay))
    const base = pick(bases.length ? bases : replays, this.random)!
    const recording = editable(base)
    if (recording) {
      try {
        const options = this.plan(recording, replays, new Set(await knownCivs()))
        const data = await this.build(new Uint8Array(await base.file.arrayBuffer()), options)
        return new Blob([data as Uint8Array<ArrayBuffer>])
      } catch (error) {
        console.warn('Could not make a placeholder rec, padding one instead', error)
      }
    }
    return padBlob(base.file, this.padding(), PLACEHOLDER_TRAILER)
  }

  plan(base: RecSummary, replays: Replay[], known: Set<number>): PlaceholderOptions {
    const civs = base.teams.flatMap((team, teamIndex) =>
      team.players.flatMap((number) => {
        const player = base.players.find((p) => p.number == number)
        return player
          ? [{ player: number, civ: this.civ(this.side(player.name, teamIndex), known) }]
          : []
      })
    )
    const gap = MIN_GAP_SECONDS + Math.floor(this.random() * (MAX_GAP_SECONDS - MIN_GAP_SECONDS))
    this.lastPlayedAt = Math.floor((this.lastPlayedAt || base.played_at) + gap)
    const sizes = replays.map((replay) => replay.file.size)
    const [min, max] = [Math.min(...sizes) * 0.9, Math.max(...sizes) * 1.1]
    return {
      civs,
      map: this.map(base, replays),
      playedAt: this.lastPlayedAt,
      targetSize: Math.round(min + this.random() * (max - min)),
      seed: Math.floor(this.random() * 2 ** 32)
    }
  }

  // An unplayed civ of the side's draft picks, else any known civ
  private civ(side: Side, known: Set<number>): number {
    const draft = this.drafts.civs
    const picks = draft ? (side == 'host' ? draft.hostCivs : draft.guestCivs) : []
    const unplayed = picks.filter(
      (name) => !this.usedCivs[side].has(name) && known.has(civIds[name] ?? -1)
    )
    const name = pick(unplayed, this.random)
    if (name) {
      this.usedCivs[side].add(name)
      return civIds[name]!
    }
    return pick([...known], this.random)!
  }

  // An unplayed map of the draft's picks, else of its pool, else a built-in one
  private map(base: RecSummary, replays: Replay[]): PlaceholderMap {
    const draft = this.drafts.maps
    const played = (name: string) =>
      [...this.usedMaps].some((used) => used.includes(normalized(name)))
    const unplayedPicks = (draft?.pickedMaps ?? []).filter((name) => !played(name))
    const unplayedPool = Object.values(draft?.availableMaps ?? {})
      .map(({ name }) => name)
      .filter((name) => !played(name))
    const name =
      pick(unplayedPicks, this.random) ??
      pick(unplayedPool, this.random) ??
      pick(Object.values(mapNames), this.random)!
    this.usedMaps.add(normalized(name))

    const builtin = builtinMapIds[normalized(name)]
    if (builtin !== undefined) {
      return { kind: 'builtin', id: builtin }
    }
    return { kind: 'custom', file: this.customMapFile(name, base, replays) }
  }

  // The file of a custom map, like the set's: the base's or another rec's file with the map
  // name in it replaced, keeping its prefix, version and mod
  private customMapFile(name: string, base: RecSummary, replays: Replay[]) {
    const files = [base, ...replays.map(editable)]
      .map((recording) => recording?.settings.random_map_file ?? BUILTIN_MAP_FILE)
      .filter((file) => customMapName(file))
    const template = files[0]
    if (!template) {
      return `SUBSCRIBEDMODS:RANDOM_MAPS:${name}.rms::false`
    }
    const parts = template.split(':')
    const oldName = customMapName(template)!
    const draftNames = [
      ...(this.drafts.maps?.pickedMaps ?? []),
      ...Object.values(this.drafts.maps?.availableMaps ?? {}).map((map) => map.name)
    ]
    const inName = draftNames
      .filter((draftName) => oldName.toLowerCase().includes(draftName.toLowerCase()))
      .sort((a, b) => b.length - a.length)[0]
    const newName = inName
      ? oldName.replace(new RegExp(inName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), name)
      : name
    parts[2] = `${newName}.rms`
    return parts.join(':')
  }
}
