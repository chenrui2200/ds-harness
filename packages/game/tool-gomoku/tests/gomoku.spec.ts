import { describe, it, expect } from 'vitest'
import { createEmptyBoard, checkWin } from '../src/index.ts'

describe('gomoku logic', () => {
  it('creates empty 15x15 board', () => {
    const board = createEmptyBoard()
    expect(board).toHaveLength(15)
    expect(board[0]).toHaveLength(15)
    expect(board[0]![0]).toBeNull()
  })

  it('detects horizontal win', () => {
    const board = createEmptyBoard()
    for (let c = 0; c < 5; c++) {
      board[7]![c] = 'black'
    }
    expect(checkWin(board, 7, 2, 'black')).toBe(true)
  })

  it('detects vertical win', () => {
    const board = createEmptyBoard()
    for (let r = 5; r < 10; r++) {
      board[r]![8] = 'white'
    }
    expect(checkWin(board, 7, 8, 'white')).toBe(true)
  })

  it('detects diagonal win (down-right)', () => {
    const board = createEmptyBoard()
    for (let i = 0; i < 5; i++) {
      board[3 + i]![4 + i] = 'black'
    }
    expect(checkWin(board, 5, 6, 'black')).toBe(true)
  })

  it('detects diagonal win (down-left)', () => {
    const board = createEmptyBoard()
    for (let i = 0; i < 5; i++) {
      board[2 + i]![10 - i] = 'white'
    }
    expect(checkWin(board, 4, 8, 'white')).toBe(true)
  })

  it('does not detect win for 4 in a row', () => {
    const board = createEmptyBoard()
    for (let c = 0; c < 4; c++) {
      board[7]![c] = 'black'
    }
    expect(checkWin(board, 7, 2, 'black')).toBe(false)
  })
})
