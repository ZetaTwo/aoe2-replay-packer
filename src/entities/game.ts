import { shallowRef } from 'vue'
import { logn, toBase26 } from '../lib/maths'
import { mapNames } from './maps'
import { civNames } from './civs'
import type { RecSummary } from '../lib/recording'

// NFKD, dropping what is left over, handles accents, fullwidth and styled letters. Names with
// other letters (other scripts, or letters like ø and ł) are transliterated by unidecode, whose
// tables are large: main.ts loads it in the background, and a name that needs it before then
// is updated when it arrives.
const unidecode = shallowRef<(text: string) => string>()
let unidecodeLoading: Promise<void> | undefined

export function loadUnidecode() {
  unidecodeLoading ??= import('unidecode').then(
    (module) => void (unidecode.value = module.default),
    (error) => console.error('Failed to load unidecode', error)
  )
  return unidecodeLoading
}

function toAscii(name: string) {
  const decomposed = name.normalize('NFKD')
  // Letters that are not ASCII
  if (/[^\p{ASCII}\P{L}]/u.test(decomposed)) {
    void loadUnidecode()
    if (unidecode.value) {
      return unidecode.value(name.normalize('NFKC'))
    }
  }
  return decomposed.replace(/[^\x00-\x7F]/g, '')
}

let gameCounter = 0
let replayCounter = 0

type player_id = number

export class Player {
  id: player_id
  name: string
  profile: string
  civ: string
  team_id: number
  color: number
  resigned: boolean

  constructor(
    id: player_id,
    name: string,
    profile: string,
    civ: string,
    team_id: number,
    color: number,
    resigned: boolean
  ) {
    this.id = id
    this.name = name
    this.profile = profile
    this.civ = civ
    this.team_id = team_id
    this.color = color
    this.resigned = resigned
  }
}

export class Team {
  id: number
  players: Player[]
  survivor: boolean
  constructor(team_id: number, players: Player[]) {
    this.id = team_id
    this.players = players
    this.survivor = players.some((player) => !player.resigned)
  }

  asGameWinner(side: 'left' | 'right'): GameWinner {
    const sortedPlayers = this.players.toSorted((p1, p2) => p1.profile.localeCompare(p2.profile))
    return {
      team_id: this.id,
      side: side,
      firstPlayer: sortedPlayers[0],
      players: sortedPlayers
    }
  }
}

type GameWinner = {
  team_id?: Team['id']
  side: 'left' | 'right'
  firstPlayer?: Player
  players: Player[]
}

export const dummyWinner = (side: 'left' | 'right') => {
  return {
    side: side,
    players: []
  }
}

export type GameOutcome = GameWinner | null

export class Game {
  replays: Replay[] = []
  outcome: GameOutcome
  // The outcome the replays showed when it was last worked out
  recordedOutcome: GameOutcome = null
  id: number
  date?: Date
  mapName?: string
  teams: Team[]
  duration: number

  constructor(replays: Replay[] | null = null) {
    this.id = gameCounter++
    this.outcome = null
    this.teams = []
    this.duration = 0
    if (Array.isArray(replays)) {
      this.replays = replays
    } else {
      this.replays = []
    }

    const recording = this.replays[0]?.recording
    if (recording) {
      if ('dummy' in recording) {
        this.date = new Date(recording.played_at * 1000)
        return
      }
      const { date, mapName, duration, teams } = extractRecordingInfo(recording)
      this.date = date
      this.mapName = mapName
      this.duration = duration
      this.teams = teams
      this.setWinner()
    }
  }

  // A winner set by hand is kept unless the replays show one
  setWinner() {
    const left_team = this.teams[0]
    const right_team = this.teams[this.teams.length - 1]
    let recordedOutcome: GameOutcome = null
    if (left_team?.survivor && !right_team?.survivor) {
      recordedOutcome = left_team.asGameWinner('left')
    } else if (right_team?.survivor && !left_team?.survivor) {
      recordedOutcome = right_team.asGameWinner('right')
    }
    if (recordedOutcome || this.outcome == this.recordedOutcome) {
      this.outcome = recordedOutcome
    }
    this.recordedOutcome = recordedOutcome
  }

  isDummy() {
    return this.replays.length == 0 || this.replays.findIndex((replay) => !!replay.recording) == -1
  }

  isUnparseable() {
    return (
      !this.mapName &&
      this.replays.length > 0 &&
      this.replays.every((replay) => 'dummy' in replay.recording)
    )
  }

  matchesRecording(recording: RecSummary | DummyReplay) {
    if ('dummy' in recording) {
      return false
    }
    const recordingInfo = extractRecordingInfo(recording)
    if (recordingInfo.mapName != this.mapName) {
      return false
    }
    if (recordingInfo.teams.length != (this?.teams?.length ?? -1)) {
      return false
    }
    return recordingInfo.teams.every((team, index) => {
      const recordingPlayers = team.players
      if (!this.teams || !this.teams[index]) {
        return false
      }
      const players = this.teams[index].players
      if (recordingPlayers.length != players.length) {
        return false
      }
      return recordingPlayers.every((recordingPlayer, playerIndex) => {
        const player = players[playerIndex]
        if (recordingPlayer.profile != player?.profile) {
          return false
        }
        if (recordingPlayer.civ != player?.civ) {
          return false
        }
        return true
      })
    })
  }

  addReplay(replay: Replay) {
    this.replays = [...this.replays, replay].sort(
      (replayA, replayB) =>
        (replayA.recording?.played_at ?? 0) - (replayB.recording?.played_at ?? 0)
    )
    this.updateFromLatestRecording()
  }

  removeReplay(replayId: Replay['id']) {
    this.replays = this.replays.filter((replay) => replay.id != replayId)
    // Everything known about the game came from the parsed replays
    if (this.replays.every((replay) => 'dummy' in replay.recording)) {
      this.mapName = undefined
      this.teams = []
      this.duration = 0
      this.outcome = null
      this.recordedOutcome = null
      return
    }
    this.updateFromLatestRecording()
  }

  // The latest parsed replay has the final state of the game
  updateFromLatestRecording() {
    const latestRecording = this.replays.findLast(
      (replay) => !('dummy' in replay.recording)
    )?.recording
    if (!latestRecording || 'dummy' in latestRecording) {
      return
    }
    const recordingInfo = extractRecordingInfo(latestRecording)
    this.mapName = recordingInfo.mapName
    this.duration = recordingInfo.duration
    this.teams = recordingInfo.teams
    this.setWinner()
  }
}

export class Replay {
  id: number
  file: File
  recording: RecSummary | DummyReplay
  contentHash: string
  constructor(file: File, recording: RecSummary | DummyReplay, contentHash = '') {
    this.id = replayCounter++
    this.file = file
    this.recording = recording
    this.contentHash = contentHash
  }
}

export type DummyReplay = { played_at: number; dummy: true }

export function normalizePlayerName(playerName: string, defaultName: string) {
  const asciiName = toAscii(playerName)

  const noWhitespaceName = asciiName.replace(/\s/g, '')

  const noUnprintableName = noWhitespaceName.replace(/[\x00-\x20]/g, '')
  const normalizedName = noUnprintableName.replace(/[<>:"/\\|?*]/g, '')

  if (normalizedName.length == 0) {
    return defaultName
  } else {
    return normalizedName
  }
}

export function matchName(player1: string, player2: string) {
  return `${normalizePlayerName(player1, 'Player1')}_vs_${normalizePlayerName(player2, 'Player2')}`
}

export function zipFilename(player1: string, player2: string) {
  return `${matchName(normalizePlayerName(player1, 'Player1'), normalizePlayerName(player2, 'Player2'))}.zip`
}

export function computeReplayFilename(
  player1: string,
  player2: string,
  game: Game,
  gameIdx: number,
  replayIdx: number
) {
  const numReplays = game.replays.length
  const replaySubNumbering =
    numReplays > 1 ? toBase26(replayIdx, Math.ceil(logn(numReplays, 26))) : ''
  return `${matchName(normalizePlayerName(player1, 'Player1'), normalizePlayerName(player2, 'Player2'))}_G${gameIdx + 1}${replaySubNumbering}.aoe2record`
}

function getTeams(recording: RecSummary) {
  return recording.teams.map((team) => {
    const players = team.players.flatMap(
      (number) => recording.players.find((player) => player.number == number) ?? []
    )
    const team_id = players.at(0)?.team ?? -1
    return new Team(
      team_id,
      players.map(
        (player) =>
          new Player(
            player.number,
            player.name,
            `${player.profile_id}`,
            civNames[player.civ] ?? 'Unknown Civ',
            team_id,
            player.color + 1,
            player.resign_time != null
          )
      )
    )
  })
}

export function extractRecordingInfo(recording: RecSummary) {
  const date = new Date(recording.played_at * 1000)
  const mapName =
    mapNames[recording.settings.resolved_map] ??
    customMapName(recording.settings.random_map_file) ??
    'Unknown map'
  const duration = recording.duration
  const teams = getTeams(recording)
  return { date, mapName, duration, teams }
}

// The map name in a custom map's file, e.g. 'SUBSCRIBEDMODS:RANDOM_MAPS:<name>.rms:<mod>:false'
export function customMapName(file: string) {
  return file.split(':')[2]?.replace(/\.rms$/, '') || undefined
}
