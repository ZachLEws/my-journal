import { describe, expect, it } from 'vitest'
import { bookSize, settle, SHELF, toShelves } from '../src/renderer/features/library/layout'

const books = (n: number, from = 1) => Array.from({ length: n }, (_, i) => bookSize(from + i))

describe('bookshelf', () => {
  it('fills a shelf before starting the next', () => {
    const shelves = toShelves(books(50))
    expect(shelves.flat()).toHaveLength(50)
    for (const shelf of shelves) expect(shelf.reduce((s, b) => s + b.width, 0)).toBeLessThanOrEqual(SHELF.width)
  })

  it('gives the same result every time', () => {
    expect(settle(books(9))).toEqual(settle(books(9)))
  })

  it('keeps every book inside the shelf, for many collections', () => {
    for (let from = 1; from <= 40; from++) {
      for (const n of [2, 5, 10, 16]) {
        const shelf = toShelves(books(n, from * 100))[0]
        for (const { id, x, y, angle } of settle(shelf)) {
          const { width, height } = shelf.find((b) => b.id === id)!
          const halfX = (Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * height) / 2
          const halfY = (Math.abs(Math.sin(angle)) * width + Math.abs(Math.cos(angle)) * height) / 2
          const where = `books ${from * 100}+${n}, id ${id}`
          expect(x - halfX, where).toBeGreaterThan(-4)
          expect(x + halfX, where).toBeLessThan(SHELF.width + 4)
          expect(y + halfY, where).toBeLessThan(SHELF.height + 4)
          expect(y - halfY, where).toBeGreaterThan(-4)
        }
      }
    }
  })

  it('does not leave every part-filled shelf upright', () => {
    const tilted = settle(books(10)).filter((p) => Math.abs(p.angle) > 0.05)
    expect(tilted.length).toBeGreaterThan(0)
  })
})
