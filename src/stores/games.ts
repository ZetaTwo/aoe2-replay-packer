import { computed, ref, type Ref } from 'vue'
import { defineStore } from 'pinia'
import { loadRecParser, parseRecSummary, type RecSummary } from '@/lib/recording'
import { Game, Replay, type DummyReplay } from '@/entities/game'
import { extractRecordings } from '@/lib/archive'
import { sha256 } from '@/lib/hash'

export const useGamesStore = defineStore('games', () => {
  const games: Ref<Game[]> = ref([new Game(), new Game(), new Game()])
  const skippedDuplicates: Ref<string[]> = ref([])
  // Dropped files that are not recordings and have none in them, e.g. a corrupt zip
  const filesWithoutRecordings: Ref<string[]> = ref([])

  async function addRec(file: File) {
    const contents = await file.arrayBuffer()
    // A parser that fails to load makes the rec unparseable, like any parse error
    const [contentHash] = await Promise.all([
      sha256(contents),
      loadRecParser().catch((error) => console.error('Failed to load the rec parser', error))
    ])
    // No awaits from here on, so files added in parallel can't both pass the duplicate check
    const isDuplicate = games.value.some((game) =>
      game.replays.some((replay) => replay.contentHash == contentHash)
    )
    if (isDuplicate) {
      skippedDuplicates.value = [...skippedDuplicates.value, file.name]
      return
    }

    const replay = new Replay(file, parseRec(file, contents), contentHash)
    const gameTypes = Object.groupBy(games.value, (game) => (game.isDummy() ? 'dummy' : 'real'))
    const existingGame = (gameTypes.real ?? []).find((game) =>
      game.matchesRecording(replay.recording)
    )
    if (existingGame) {
      existingGame.addReplay(replay)
      return
    }

    addGame(new Game([replay]))
  }

  function clearSkippedFiles() {
    skippedDuplicates.value = []
    filesWithoutRecordings.value = []
  }

  function parseRec(file: File, contents: ArrayBuffer): RecSummary | DummyReplay {
    try {
      return parseRecSummary(new Uint8Array(contents))
    } catch (error) {
      console.error('Failed to parse', error)
      return { played_at: file.lastModified / 1000, dummy: true }
    }
  }

  function addGame(newGame: Game) {
    const gameTypes = Object.groupBy(games.value, (game) => (game.isDummy() ? 'dummy' : 'real'))

    const realGames = Object.groupBy(gameTypes.real ?? [], (game) =>
      (game.date?.getTime() ?? 0) < (newGame.date?.getTime() ?? 0) ? 'before' : 'after'
    )
    const sortedGames = [...(realGames.before ?? []), newGame, ...(realGames.after ?? [])]

    games.value = [...sortedGames, ...(gameTypes['dummy']?.slice(0, -1) ?? [])]
  }

  function clearGame(index: number) {
    games.value = games.value.filter((_game, game_index) => index != game_index)
    games.value.push(new Game())
  }

  function removeGame(index: number) {
    games.value = games.value.filter((_game, game_index) => index != game_index)
  }

  // Games past the new length are dropped even when they have replays. Keeping them is an edge
  // case not worth the complexity, and this also removes replays added by mistake.
  function setGamesNumber(gamesNumber: number) {
    games.value = games.value.slice(0, gamesNumber)
    while (games.value.length < gamesNumber) {
      games.value.push(new Game())
    }
  }

  function moveGame(index: number, positionShift: number) {
    const otherIndex = index + positionShift
    if (!games.value[index] || !games.value[otherIndex] || otherIndex == index) {
      return
    }

    ;[games.value[index], games.value[otherIndex]] = [games.value[otherIndex], games.value[index]]
  }

  function moveReplay(replayId: number, sourceGameIdx: number, targetGameIdx: number) {
    const sourceGame = games.value[sourceGameIdx]
    // -1 moves the replay to a new game
    const isNewGame = targetGameIdx == -1
    const targetGame = games.value[targetGameIdx]
    if (!sourceGame || (!isNewGame && (!targetGame || targetGame == sourceGame))) {
      return
    }

    const replayToMove = sourceGame.replays.find((replay) => replay.id == replayId)

    if (!replayToMove) {
      return
    }

    games.value = games.value
      .map((game, index) => {
        if (index == sourceGameIdx) {
          game.removeReplay(replayId)
          return game.replays.length > 0 ? game : new Game()
        }
        if (index == targetGameIdx) {
          game.addReplay(replayToMove)
        }
        return game
      })
      .toSorted((game1, game2) => +game1.isDummy() - +game2.isDummy())

    if (isNewGame) {
      addGame(new Game([replayToMove]))
    }
  }

  async function expandArchive(file: File) {
    const recFiles = await extractRecordings(file).catch((error) => {
      console.error('Failed to extract', file.name, error)
      return []
    })
    if (recFiles.length == 0) {
      filesWithoutRecordings.value = [...filesWithoutRecordings.value, file.name]
    }
    await Promise.all(recFiles.map((rec) => addRec(rec)))
  }

  const realGamesCount = computed(() => games.value.filter((game) => !game.isDummy()).length)
  const hasGames = computed(() => realGamesCount.value > 0)
  return {
    addRec,
    games,
    skippedDuplicates,
    filesWithoutRecordings,
    clearSkippedFiles,
    hasGames,
    clearGame,
    removeGame,
    setGamesNumber,
    moveGame,
    realGamesCount,
    moveReplay,
    expandArchive
  }
})
