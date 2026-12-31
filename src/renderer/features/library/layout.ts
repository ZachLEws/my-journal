import { Bodies, Body, Composite, Engine } from 'matter-js'
import type { BookPosition } from '../../../shared/types'

export const SHELF = { width: 760, height: 190 }

export interface Book { id: number; width: number; height: number }

/** A small seeded generator, so the same books always give the same shelf. */
export function random(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), s | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function bookSize(id: number): Book {
  const next = random(id * 7919)
  return { id, width: Math.round(28 + next() * 16), height: Math.round(125 + next() * 45) }
}

/** Fills shelves in order; a shelf takes books until the next one would not fit. */
export function toShelves(books: Book[]) {
  const shelves: Book[][] = []
  let used = Infinity
  for (const book of books) {
    if (used + book.width > SHELF.width) {
      shelves.push([])
      used = 0
    }
    shelves.at(-1)!.push(book)
    used += book.width
  }
  return shelves
}

const upright = (books: Book[]) => {
  let x = 0
  return books.map((b) => {
    const position = { id: b.id, x: x + b.width / 2, y: SHELF.height - b.height / 2, angle: 0 }
    x += b.width
    return position
  })
}

export const isFull = (books: Book[], next?: Book) =>
  next !== undefined && books.reduce((sum, b) => sum + b.width, 0) + next.width > SHELF.width

/**
 * A part-filled shelf gets upright, leaning and stacked books. The physics engine runs once,
 * off screen, until they come to rest; nothing keeps simulating afterwards.
 */
export function settle(books: Book[]): BookPosition[] {
  if (books.length < 2) return upright(books)
  const next = random(books.reduce((seed, b) => seed * 31 + b.id, 17))
  const bodies = new Map<number, Body>()
  const options = { friction: 0.8, frictionStatic: 2, restitution: 0 }
  const place = (b: Book, x: number, y: number, angle: number) => {
    const body = Bodies.rectangle(x, y, b.width, b.height, options)
    Body.setAngle(body, angle)
    bodies.set(b.id, body)
  }

  // Loose books may need more room than upright ones: stop loosening when space runs short.
  let x = 0
  let rest = books.reduce((sum, b) => sum + b.width, 0)
  for (let i = 0; i < books.length; ) {
    const b = books[i]
    const spare = SHELF.width - x - rest
    const roll = next()
    const stack = books.slice(i, i + 2 + Math.floor(next() * 2))
    const stackWidth = Math.max(...stack.map((s) => s.height))

    if (roll < 0.25 && stack.length > 1 && spare + stack.reduce((n, s) => n + s.width, 0) >= stackWidth + 4) {
      let top = SHELF.height
      for (const s of stack) {
        place(s, x + stackWidth / 2 + (next() - 0.5) * 8, top - s.width / 2, -Math.PI / 2)
        top -= s.width
        rest -= s.width
      }
      x += stackWidth + 4
      i += stack.length
      continue
    }

    // Past the tipping point, so a leaning book always comes to rest against something.
    const tilt = roll < 0.6 && x > 0 && spare > 45 ? -(Math.atan(b.width / b.height) + 0.08 + next() * 0.12) : 0
    const room = tilt ? Math.sin(-tilt) * b.height * 0.6 : 0
    const halfHeight = (Math.cos(tilt) * b.height + Math.sin(Math.abs(tilt)) * b.width) / 2
    place(b, x + room + b.width / 2, SHELF.height - halfHeight, tilt)
    x += room + b.width
    rest -= b.width
    i++
  }

  const engine = Engine.create({ positionIterations: 10, velocityIterations: 8 })
  const wall = { isStatic: true, friction: 0.8 }
  Composite.add(engine.world, [
    Bodies.rectangle(SHELF.width / 2, SHELF.height + 50, SHELF.width + 200, 100, wall),
    Bodies.rectangle(-50, SHELF.height - 500, 100, 1200, wall),
    Bodies.rectangle(SHELF.width + 50, SHELF.height - 500, 100, 1200, wall),
    ...bodies.values()
  ])
  for (let step = 0; step < 600; step++) Engine.update(engine, 1000 / 60)

  return books.map((b) => {
    const { position, angle } = bodies.get(b.id)!
    return { id: b.id, x: position.x, y: position.y, angle }
  })
}

export { upright }
