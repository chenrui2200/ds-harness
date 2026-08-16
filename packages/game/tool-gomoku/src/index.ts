/**
 * Gomoku (五子棋) game tool for AI vs AI play.
 * Two agents take turns placing stones on a 15×15 board.
 * First to get 5 in a row (horizontally, vertically, or diagonally) wins.
 * @module @deepseek-ai/dsh-tool-gomoku
 */

import type { Context } from '@deepseek-ai/cordis'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'tool-gomoku'
export const inject = ['tools']

/** Board size. */
const BOARD_SIZE = 15

/** Safe board access — rows are guaranteed valid by createEmptyBoard's invariants. */
function getCell(board: Stone[][], r: number, c: number): Stone {
  const row = board[r]
  if (!row) throw new Error(`gomoku: invalid board row ${r}`)
  return row[c] ?? null
}
function setCell(board: Stone[][], r: number, c: number, stone: Stone): void {
  const row = board[r]
  if (!row) throw new Error(`gomoku: invalid board row ${r}`)
  row[c] = stone
}

/** Stone colors. */
type Stone = 'black' | 'white' | null

/** Game state stored in memory, keyed by game ID. */
interface GameState {
  gameId: string
  board: Stone[][]
  currentTurn: Stone
  moves: { row: number; col: number; stone: Stone; moveNumber: number }[]
  status: 'playing' | 'black_wins' | 'white_wins' | 'draw'
  winner: Stone | null
  moveCount: number
  startedAt: string
}

/** In-memory game store. */
const games = new Map<string, GameState>()

/** Generate a simple game ID. */
let gameCounter = 0
function generateGameId(): string {
  gameCounter += 1
  return `game-${gameCounter}-${Date.now().toString(36)}`
}

/** Initialize a new 15×15 empty board. */
export function createEmptyBoard(): Stone[][] {
  return Array.from({ length: BOARD_SIZE }, () => Array<Stone>(BOARD_SIZE).fill(null))
}

/** Create a new game state. */
function createGame(): GameState {
  return {
    gameId: generateGameId(),
    board: createEmptyBoard(),
    currentTurn: 'black',
    moves: [],
    status: 'playing',
    winner: null,
    moveCount: 0,
    startedAt: new Date().toISOString(),
  }
}

/** Check if a position has 5 in a row from the given stone. */
export function checkWin(board: Stone[][], row: number, col: number, stone: Stone): boolean {
  if (stone === null) return false

  const directions: [number, number][] = [
    [0, 1],   // horizontal
    [1, 0],   // vertical
    [1, 1],   // diagonal down-right
    [1, -1],  // diagonal down-left
  ]

  for (const [dr, dc] of directions) {
    let count = 1

    // Count in positive direction
    for (let i = 1; i < 5; i++) {
      const r = row + dr * i
      const c = col + dc * i
      if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
        const cell = getCell(board, r, c)
        if (cell === stone) {
          count++
        } else {
          break
        }
      } else {
        break
      }
    }

    // Count in negative direction
    for (let i = 1; i < 5; i++) {
      const r = row - dr * i
      const c = col - dc * i
      if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
        const cell = getCell(board, r, c)
        if (cell === stone) {
          count++
        } else {
          break
        }
      } else {
        break
      }
    }

    if (count >= 5) return true
  }

  return false
}

/** Convert column index to label (0-14 → A-O). */
function colLabel(c: number): string {
  return String.fromCharCode(65 + c)
}

/** Convert row index to label (0-14 → 1-15). */
function rowLabel(r: number): string {
  return (r + 1).toString()
}

/** Translate status to Chinese. */
function translateStatus(status: string): string {
  const map: Record<string, string> = {
    playing: '进行中',
    black_wins: '⚫ 黑方获胜',
    white_wins: '⚪ 白方获胜',
    draw: '平局',
  }
  return map[status] ?? status
}

/** Generate SVG board as data URI. */
function generateBoardSvg(board: Stone[][], lastMove?: { row: number; col: number }): string {
  const cellSize = 32
  const padding = 40
  const labelSize = 20
  const boardPx = (BOARD_SIZE - 1) * cellSize
  const width = boardPx + padding * 2 + labelSize
  const height = boardPx + padding * 2 + labelSize

  const lines: string[] = []
  lines.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`)
  lines.push(`<rect width="${width}" height="${height}" fill="#1a1a2e" rx="8"/>`)

  // Title
  lines.push(`<text x="${width / 2}" y="22" text-anchor="middle" fill="#e2e8f0" font-size="14" font-family="sans-serif">五子棋 Gomoku</text>`)

  // Grid lines
  for (let i = 0; i < BOARD_SIZE; i++) {
    const x = padding + labelSize + i * cellSize
    const y = padding + labelSize + i * cellSize
    lines.push(`<line x1="${padding + labelSize}" y1="${y}" x2="${padding + labelSize + boardPx}" y2="${y}" stroke="#4a4a6a" stroke-width="1"/>`)
    lines.push(`<line x1="${x}" y1="${padding + labelSize}" x2="${x}" y2="${padding + labelSize + boardPx}" stroke="#4a4a6a" stroke-width="1"/>`)
  }

  // Star points (天元 + 四角星)
  const starPoints: [number, number][] = [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]]
  for (const [r, c] of starPoints) {
    const x = padding + labelSize + c * cellSize
    const y = padding + labelSize + r * cellSize
    lines.push(`<circle cx="${x}" cy="${y}" r="3" fill="#6a6a8a"/>`)
  }

  // Column labels (top)
  for (let c = 0; c < BOARD_SIZE; c++) {
    const x = padding + labelSize + c * cellSize
    lines.push(`<text x="${x}" y="${padding + labelSize / 2 + 5}" text-anchor="middle" fill="#64748b" font-size="10" font-family="monospace">${colLabel(c)}</text>`)
  }

  // Row labels (left)
  for (let r = 0; r < BOARD_SIZE; r++) {
    const y = padding + labelSize + r * cellSize
    lines.push(`<text x="${padding + labelSize / 2 - 2}" y="${y + 4}" text-anchor="middle" fill="#64748b" font-size="10" font-family="monospace">${rowLabel(r)}</text>`)
  }

  // Stones
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const stone = getCell(board, r, c)
      if (!stone) continue

      const x = padding + labelSize + c * cellSize
      const y = padding + labelSize + r * cellSize
      const isLast = lastMove && lastMove.row === r && lastMove.col === c
      const radius = 13

      if (stone === 'black') {
        lines.push(`<circle cx="${x}" cy="${y}" r="${radius}" fill="#2d2d3d" stroke="#e2e8f0" stroke-width="1.5"/>`)
        if (isLast) {
          lines.push(`<circle cx="${x}" cy="${y}" r="${radius + 2}" fill="none" stroke="#22d3ee" stroke-width="2" opacity="0.8"/>`)
        }
      } else {
        lines.push(`<circle cx="${x}" cy="${y}" r="${radius}" fill="#e2e8f0" stroke="#2d2d3d" stroke-width="1.5"/>`)
        if (isLast) {
          lines.push(`<circle cx="${x}" cy="${y}" r="${radius + 2}" fill="none" stroke="#f59e0b" stroke-width="2" opacity="0.8"/>`)
        }
      }
    }
  }

  lines.push('</svg>')
  return lines.join('')
}

/** Encode SVG as data URI for markdown image. */
function svgToDataUri(svg: string): string {
  const encoded = encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')
  return `data:image/svg+xml,${encoded}`
}

/** Tool output type. */
interface GomokuOutput {
  gameId: string
  status: string
  nextTurn: string | null
  boardSvg: string
  moveHistory: string
  winner: string | null
  totalMoves: number
  error: string | null
}

/** Render the board output as content blocks. */
function renderBoardOutput(output: GomokuOutput): ContentBlock[] {
  const parts: string[] = []

  if (output.error) {
    parts.push(`❌ **错误**: ${output.error}`)
  } else {
    // Render board as SVG image
    const dataUri = svgToDataUri(output.boardSvg)
    parts.push(`![五子棋棋盘](${dataUri})`)

    parts.push(`**对局 ID**: ${output.gameId}`)
    parts.push(`**状态**: ${translateStatus(output.status)}`)

    if (output.winner) {
      parts.push(`**获胜方**: ${output.winner === 'black' ? '⚫ 黑方' : '⚪ 白方'} 🎉`)
    }

    if (output.nextTurn) {
      parts.push(`**下一步**: ${output.nextTurn === 'black' ? '⚫ 黑方' : '⚪ 白方'}`)
    }

    if (output.moveHistory) {
      parts.push('')
      parts.push(`**棋谱**: ${output.moveHistory}`)
    }

    parts.push('')
    parts.push(`**总步数**: ${output.totalMoves}`)

    if (output.status === 'playing') {
      parts.push(`\n💡 轮到 \`${output.nextTurn}\` 落子，指定 row (0-14) 和 col (0-14)。`)
    }
  }

  return parts.map(text => ({ type: 'text' as const, text }))
}

/** Build output from game state. */
function buildOutput(
  game: GameState,
  error?: string | null,
): GomokuOutput {
  const lastMove = game.moves.length > 0 ? game.moves[game.moves.length - 1] : undefined
  return {
    gameId: game.gameId,
    status: game.status,
    nextTurn: game.status === 'playing' ? game.currentTurn : null,
    boardSvg: generateBoardSvg(game.board, lastMove ? { row: lastMove.row, col: lastMove.col } : undefined),
    moveHistory: game.moves.map(m => `${m.moveNumber}. ${m.stone === 'black' ? '黑' : '白'}(${colLabel(m.col)}${rowLabel(m.row)})`).join(', '),
    winner: game.winner,
    totalMoves: game.moveCount,
    error: error ?? null,
  }
}

/** Get the most recent game. */
function getRecentGame(): GameState | undefined {
  let recent: GameState | undefined
  for (const game of games.values()) {
    recent = game
  }
  return recent
}

/**
 * Register the `gomoku` tool on `ctx.tools`.
 */
export function apply(ctx: Context): void {
  ctx.tools.register(defineTool({
    name: 'gomoku',
    description:
      '五子棋 (Gomoku) 对弈工具。两个 AI Agent 轮流在 15×15 棋盘上落子，'
      + '先在横、竖或斜方向连成五子者获胜。黑方先行。\n\n'
      + '用法:\n'
      + '- `action: "new_game"` — 开始新对局\n'
      + '- `action: "move"` — 在指定位置落子\n'
      + '- `action: "status"` — 查看当前棋局状态\n'
      + '- `action: "undo"` — 撤销最后一步\n\n'
      + '坐标系统: row 0-14 (从上到下), col 0-14 (从左到右), 对应棋盘 A-O 列, 1-15 行。\n\n'
      + 'AI 对弈时，两个 Agent 轮流调用此工具，根据 `nextTurn` 判断轮到谁落子。',
    parameters: {
      action: {
        type: 'string',
        required: true,
        description:
          '操作类型: "new_game" (开始新对局), "move" (落子), "status" (查看状态), "undo" (撤销最后一步)。',
      },
      gameId: {
        type: 'string',
        description:
          '对局 ID。落子或查看状态时可选，留空则自动使用最近的对局。',
      },
      stone: {
        type: 'string',
        description:
          '落子颜色: "black" (黑方) 或 "white" (白方)。落子操作时必须指定。',
      },
      row: {
        type: 'integer',
        description:
          '落子行号 (0-14)，对应棋盘第 1-15 行。落子操作时必须指定。',
      },
      col: {
        type: 'integer',
        description:
          '落子列号 (0-14)，对应棋盘 A-O 列。落子操作时必须指定。',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          gameId: { type: 'string', required: true },
          status: { type: 'string', required: true },
          nextTurn: { oneOf: [{ type: 'string' }, { type: 'null' }], required: true },
          boardSvg: { type: 'string', required: true },
          moveHistory: { type: 'string', required: true },
          winner: { oneOf: [{ type: 'string' }, { type: 'null' }], required: true },
          totalMoves: { type: 'integer', required: true },
          error: { oneOf: [{ type: 'string' }, { type: 'null' }], required: true },
        },
      },
      render: (_args, value: GomokuOutput) => renderBoardOutput(value),
    },
    execute: async (args, _exec): Promise<GomokuOutput> => {
      const { action, gameId, stone, row, col } = args as {
        action: string
        gameId?: string
        stone?: string
        row?: number
        col?: number
      }

      // Find or create game
      let game: GameState | undefined
      if (gameId) {
        game = games.get(gameId)
        if (!game && action !== 'new_game') {
          return buildOutput({
            gameId: '', board: createEmptyBoard(), currentTurn: null, moves: [],
            status: 'playing', winner: null, moveCount: 0, startedAt: '',
          } as GameState, `找不到对局 "${gameId}"，请检查 game_id 或使用 new_game 开始新对局。`)
        }
      }

      switch (action) {
        case 'new_game': {
          const newGame = createGame()
          games.set(newGame.gameId, newGame)
          return buildOutput(newGame)
        }

        case 'move': {
          game = game ?? getRecentGame()
          if (!game) {
            return buildOutput({
              gameId: '', board: createEmptyBoard(), currentTurn: null, moves: [],
              status: 'playing', winner: null, moveCount: 0, startedAt: '',
            } as GameState, '没有活跃的对局。请先用 action: "new_game" 开始新对局。')
          }

          if (game.status !== 'playing') {
            return buildOutput(game, `对局已结束 (${translateStatus(game.status)})。请开始新对局。`)
          }

          // Validate stone
          if (!stone || (stone !== 'black' && stone !== 'white')) {
            return buildOutput(game, '必须指定 stone: "black" (黑方) 或 "white" (白方)。')
          }

          // Validate turn order
          if (stone !== game.currentTurn) {
            return buildOutput(game, `现在是 ${game.currentTurn === 'black' ? '黑方' : '白方'} 的回合，不能由 ${stone === 'black' ? '黑方' : '白方'} 落子。`)
          }

          // Validate position
          if (row === undefined || col === undefined) {
            return buildOutput(game, '落子必须指定 row (0-14) 和 col (0-14)。')
          }

          if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
            return buildOutput(game, `位置 (${row}, ${col}) 超出棋盘范围。有效范围: row 0-14, col 0-14。`)
          }

          const cell = getCell(game.board, row, col)
          if (cell !== null) {
            return buildOutput(game, `位置 (${row}, ${col}) [${colLabel(col)}${rowLabel(row)}] 已有棋子 (${cell === 'black' ? '黑' : '白'})，请另选位置。`)
          }

          // Place stone
          setCell(game.board, row, col, stone)
          game.moveCount += 1
          game.moves.push({ row, col, stone, moveNumber: game.moveCount })

          // Check for win
          if (checkWin(game.board, row, col, stone)) {
            game.status = stone === 'black' ? 'black_wins' : 'white_wins'
            game.winner = stone
            return buildOutput(game)
          }

          // Check for draw
          if (game.moveCount >= 225) {
            game.status = 'draw'
            game.winner = null
            return buildOutput(game)
          }

          // Switch turns
          game.currentTurn = stone === 'black' ? 'white' : 'black'
          return buildOutput(game)
        }

        case 'status': {
          game = game ?? getRecentGame()
          if (!game) {
            return buildOutput({
              gameId: '', board: createEmptyBoard(), currentTurn: null, moves: [],
              status: 'playing', winner: null, moveCount: 0, startedAt: '',
            } as GameState, '没有活跃的对局。请先用 action: "new_game" 开始新对局。')
          }
          return buildOutput(game)
        }

        case 'undo': {
          game = game ?? getRecentGame()
          if (!game) {
            return buildOutput({
              gameId: '', board: createEmptyBoard(), currentTurn: null, moves: [],
              status: 'playing', winner: null, moveCount: 0, startedAt: '',
            } as GameState, '没有活跃的对局。')
          }

          if (game.moves.length === 0) {
            return buildOutput(game)
          }

          const lastMove = game.moves.pop()
          if (!lastMove) return buildOutput(game)
          setCell(game.board, lastMove.row, lastMove.col, null)
          game.moveCount -= 1
          game.currentTurn = lastMove.stone
          game.status = 'playing'
          game.winner = null

          return buildOutput(game)
        }

        default:
          return buildOutput(game ?? {
            gameId: '', board: createEmptyBoard(), currentTurn: null, moves: [],
            status: 'playing', winner: null, moveCount: 0, startedAt: '',
          } as GameState, `未知操作: "${action}"。有效操作: "new_game", "move", "status", "undo"。`)
      }
    },
    presentCall: (args) => {
      const a = args as Record<string, unknown>
      const action = a.action as string
      const titles: Record<string, string> = {
        new_game: '开始新对局',
        move: `落子: ${(a.stone as string) === 'black' ? '⚫ 黑' : '⚪ 白'}`,
        status: '查看棋局状态',
        undo: '撤销最后一步',
      }
      return { card: 'generic', title: titles[action] ?? '五子棋', kind: 'other', rawInput: a }
    },
  }))
}
