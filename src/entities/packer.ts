import type { Tournament } from 'virtual:tournaments-data'
import { computeReplayFilename, type Game, type Player, type Replay } from './game'
import type { DraftErrors, Drafts, DraftSources, MetadataGame, ReplayMetadata } from './gamemeta'
import { MatchSetDefinition, MatchSetType } from './matchset'
import { extractDraftUrl } from './aoe2cm'
import { type ZipFile } from '@/lib/zip'

type Side = 'left' | 'right'
export type Scores = Record<Side, number>
type PlayerSides = Record<Side, Player['profile'] | undefined>

export function missingReplaysWarning(games: Game[], boPa: MatchSetType | null) {
  return boPa == MatchSetType.PlayAll && games.some((game) => game.isDummy())
}

// Wins by player profile, plus manually set outcomes that only know the side
export function countWins(games: Game[]) {
  return games.reduce(
    (count, game) => {
      const outcome = game.outcome
      if (outcome) {
        const winnerProfile = outcome.firstPlayer?.profile
        if (winnerProfile) {
          count.players[winnerProfile] = (count.players[winnerProfile] ?? 0) + 1
        } else if (outcome.side == 'left') {
          count.left += 1
        } else if (outcome.side == 'right') {
          count.right += 1
        }
      }
      return count
    },
    { left: 0, right: 0, players: {} } as Scores & { players: Record<Player['profile'], number> }
  )
}

// Which profile plays as player 1 (left) and player 2 (right), matched by name
export function findPlayerSides(
  games: Game[],
  player1: string,
  player2: string
): PlayerSides | null {
  const playerNameIsSimilarTo = (draftPlayer: string) => (player: Player) =>
    player.name.toLowerCase().includes(draftPlayer.toLowerCase()) ||
    draftPlayer.toLowerCase().includes(player.name.toLowerCase())

  const parsedGames = games.filter(
    (game) => !game.isUnparseable() && !game.isDummy() && game.teams.length >= 2
  )

  for (const game of parsedGames) {
    const team1 = game.teams[0]
    const team2 = game.teams[1]
    if (!team1 || !team2) {
      continue
    }

    const profile1 = team1.asGameWinner('left').firstPlayer?.profile
    const profile2 = team2.asGameWinner('right').firstPlayer?.profile

    if (team1.players.find(playerNameIsSimilarTo(player1))) {
      return { left: profile1, right: profile2 }
    }
    if (team1.players.find(playerNameIsSimilarTo(player2))) {
      return { left: profile2, right: profile1 }
    }
    if (team2.players.find(playerNameIsSimilarTo(player2))) {
      return { left: profile1, right: profile2 }
    }
    if (team2.players.find(playerNameIsSimilarTo(player1))) {
      return { left: profile2, right: profile1 }
    }
  }

  for (const game of parsedGames) {
    const team1 = game.teams[0]
    const team2 = game.teams[game.teams.length - 1]
    if (!team1 || !team2) {
      continue
    }
    return {
      left: team1.asGameWinner('left').firstPlayer?.profile,
      right: team2.asGameWinner('left').firstPlayer?.profile
    }
  }

  return null
}

// Player names of the first parsed game, if it is a 1v1
export function playerNamesFromReplays(games: Game[]): [string, string] | null {
  const firstGame = games.find((game) => !game.isDummy() && !game.isUnparseable())
  const [left, right, ...rest] = firstGame?.teams ?? []
  if (!left || !right || rest.length > 0 || left.players.length != 1 || right.players.length != 1) {
    return null
  }
  return [left.players[0]!.name, right.players[0]!.name]
}

// Replace the name only if it is still one of the automatically filled in ones
export function autofillName(current: string, replaceable: (string | undefined)[], name: string) {
  return replaceable.includes(current) ? name : current
}

export function computeScores(games: Game[], player1: string, player2: string): Scores {
  const wins = countWins(games)
  const sides = findPlayerSides(games, player1, player2)
  return {
    left: (wins.players[sides?.left ?? ''] ?? 0) + wins.left,
    right: (wins.players[sides?.right ?? ''] ?? 0) + wins.right
  }
}

// A best of ends once a player has won a majority of the games
export function scoreWarning(scores: Scores, gamesCount: number, boPa: MatchSetType | null) {
  if (boPa == MatchSetType.PlayAll) {
    return false
  }
  return 2 * scores.left > gamesCount + 1 || 2 * scores.right > gamesCount + 1
}

// Numbers of the games whose players differ from the most common set of players
export function gamesWithOtherPlayers(games: Game[]) {
  const signatures = games.map((game) =>
    game.isDummy() || game.isUnparseable()
      ? null
      : game.teams
          .flatMap((team) => team.players.map((player) => player.profile))
          .sort()
          .join(',')
  )
  const counts = new Map<string, number>()
  for (const signature of signatures) {
    if (signature != null) {
      counts.set(signature, (counts.get(signature) ?? 0) + 1)
    }
  }
  const mostCommon = [...counts].reduce<[string, number] | null>(
    (best, entry) => (best == null || entry[1] > best[1] ? entry : best),
    null
  )?.[0]
  return signatures.flatMap((signature, idx) =>
    signature != null && signature != mostCommon ? [idx + 1] : []
  )
}

export function draftMissingWarning(presets: string[] | null, draftUri: string) {
  return (presets?.length ?? 0) > 0 && draftUri.length == 0
}

export function downloadDisabledReason(
  errors: DraftErrors,
  boPa: MatchSetType | null,
  expectedGamesCount: number,
  games: Game[]
) {
  if (errors.civs || errors.maps) {
    return 'The draft links have some issues'
  }
  if (boPa == null || expectedGamesCount == 0) {
    return 'You must choose the type of set (e.g. Best of 5)'
  }
  if (games.every((game) => game.isDummy())) {
    return 'Replays are missing'
  }
  return null
}

// Scores are left out until a game has a winner. The games are added by zipFiles, which
// names the files.
export function replayMetadata(drafts: Drafts, scores: Scores): Omit<ReplayMetadata, 'games'> {
  const hasScores = scores.left > 0 || scores.right > 0
  return {
    ...drafts,
    player1_score: hasScores ? scores.left : null,
    player2_score: hasScores ? scores.right : null
  }
}

// Best of sets have an odd number of games
export function guessSetLength(pickedMapsCount: number) {
  return pickedMapsCount % 2 == 0 ? pickedMapsCount + 1 : pickedMapsCount
}

export function tournamentSetDefinitions(tournament: Tournament) {
  return [...new Set([...Object.keys(tournament.maps), ...Object.keys(tournament.civs)])].map(
    MatchSetDefinition.parse
  )
}

// A preset can be used for several set types, so the chosen one is kept if it fits
export function presetSetDefinition(
  tournament: Tournament,
  preset: string,
  current?: { type: MatchSetType | null; length: number }
) {
  const setDefinitions = [...Object.entries(tournament.maps), ...Object.entries(tournament.civs)]
    .filter(([, presets]) => presets.includes(preset))
    .map(([setType]) => MatchSetDefinition.parse(setType))
  return (
    setDefinitions.find(
      (setDefinition) =>
        setDefinition.type == current?.type && setDefinition.length == current.length
    ) ?? setDefinitions.at(-1)
  )
}

export function discordMessage({
  player1,
  player2,
  scores,
  showResults,
  boPa,
  gamesCount,
  mapDraft,
  civDraft
}: {
  player1: string
  player2: string
  scores: Scores
  showResults: boolean
  boPa: MatchSetType | null
  gamesCount: number
  mapDraft: string
  civDraft: string
}) {
  const boPaLabel = boPa?.toString() ?? 'Best of' // TODO: should there be a default value?
  const scorePreview = showResults ? `|| ${scores.left} - ${scores.right} ||` : 'vs'
  const mapDraftUrl = extractDraftUrl(mapDraft)
  const civDraftUrl = extractDraftUrl(civDraft)
  return [
    `${player1} ${scorePreview} ${player2}`,
    `${boPaLabel} ${gamesCount}`,
    ...(mapDraftUrl ? [`Map draft: <${mapDraftUrl}>`] : []),
    ...(civDraftUrl ? [`Civ draft: <${civDraftUrl}>`] : [])
  ].join('\n')
}

// `game` counts from 1, like the file names
export type ReplayEntry =
  | { kind: 'replay'; game: number; filename: string; file: File; replay: Replay }
  | { kind: 'placeholder'; game: number; filename: string }

export function replayEntries(games: Game[], player1: string, player2: string): ReplayEntry[] {
  return games.flatMap((game, gameIdx): ReplayEntry[] => {
    if (game.isDummy()) {
      const filename = computeReplayFilename(player1, player2, game, gameIdx, 0)
      return [{ kind: 'placeholder', game: gameIdx + 1, filename }]
    }
    return game.replays.map((replay, replayIdx) => ({
      kind: 'replay',
      game: gameIdx + 1,
      filename: computeReplayFilename(player1, player2, game, gameIdx, replayIdx),
      file: replay.file,
      replay
    }))
  })
}

function metadataGames(entries: ReplayEntry[]): MetadataGame[] {
  const games: MetadataGame[] = []
  for (const entry of entries) {
    const last = games.at(-1)
    if (last?.game == entry.game) {
      last.files.push(entry.filename)
    } else {
      games.push({ game: entry.game, files: [entry.filename], dummy: entry.kind == 'placeholder' })
    }
  }
  return games
}

// The names of the draft files in the zip, by draft
export const DRAFT_FILES: Record<keyof DraftSources, string> = {
  maps: 'map_draft.json',
  civs: 'civ_draft.json'
}

function jsonFile(name: string, value: unknown): ZipFile {
  return { name, content: new Blob([JSON.stringify(value)], { type: 'application/json' }) }
}

// Placeholders are made from the real replays (see PlaceholderMaker), so file names and sizes
// don't reveal which games were played
export async function zipFiles(
  games: Game[],
  player1: string,
  player2: string,
  meta: Omit<ReplayMetadata, 'games'>,
  sources: DraftSources,
  placeholder: (replays: Replay[]) => Promise<Blob>
): Promise<ZipFile[] | null> {
  const entries = replayEntries(games, player1, player2)
  const replays = entries.flatMap((entry) => (entry.kind == 'replay' ? [entry.replay] : []))
  if (replays.length == 0) {
    return null
  }

  const files: ZipFile[] = []
  for (const entry of entries) {
    files.push({
      name: entry.filename,
      content: entry.kind == 'replay' ? entry.file : await placeholder(replays)
    })
  }
  const metadata: ReplayMetadata = { ...meta, games: metadataGames(entries) }
  files.push(jsonFile('metadata.json', metadata))
  for (const kind of ['maps', 'civs'] as const) {
    const source = sources[kind]
    if (source) {
      files.push(jsonFile(DRAFT_FILES[kind], source))
    }
  }
  return files
}
