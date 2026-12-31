import type { BookPosition, Item, Journal } from '../../../shared/types'
import { chunk } from '../../../shared/filter'
import { CollectionSpread } from '../../core/CollectionSpread'
import { bookColor, visibleItems } from '../../core/items'
import type { Ui } from '../../core/store'
import { bookSize, isFull, settle, SHELF, toShelves, upright, type Book } from './layout'

const SHELVES_PER_PAGE = 3

interface Shelf { books: Book[]; full: boolean; items: Map<number, Item> }

/** Pages of three shelves each. */
function bookcases(items: Item[]): Shelf[][] {
  const byId = new Map(items.map((i) => [i.id, i]))
  const shelves = toShelves(items.map((i) => bookSize(i.id)))
  const all = shelves.map((books, i) => ({ books, full: isFull(books, shelves[i + 1]?.[0]), items: byId }))
  return chunk(all, SHELVES_PER_PAGE)
}

export const librarySpreads = (journal: Journal, ui: Ui) =>
  journal.settings.views.library === 'slider' ? 1 : Math.max(1, Math.ceil(bookcases(visibleItems('book', journal, ui)).length / 2))

// The physics run is remembered, and always gives the same result for the same books.
const settled = new Map<string, BookPosition[]>()
function positionsFor({ books, full }: Shelf) {
  if (full) return upright(books)
  const key = books.map((b) => b.id).join(',')
  if (!settled.has(key)) settled.set(key, settle(books))
  return settled.get(key)!
}

export function LibrarySpread({ spread }: { spread: number }) {
  return (
    <CollectionSpread
      type="book"
      section="library"
      spread={spread}
      paginate={bookcases}
      renderPage={(shelves = [], open) => (
        <div className="bookcase" style={{ width: SHELF.width }}>
          {Array.from({ length: SHELVES_PER_PAGE }, (_, i) => {
            const shelf = shelves[i]
            return (
              <div key={i} className="shelf" style={{ height: SHELF.height }}>
                {shelf && positionsFor(shelf).map((p) => {
                  const item = shelf.items.get(p.id)!
                  const { width, height } = shelf.books.find((b) => b.id === p.id)!
                  return (
                    <button
                      key={p.id}
                      className="book-spine"
                      title={item.title}
                      onClick={() => open(p.id)}
                      style={{
                        width,
                        height,
                        left: p.x - width / 2,
                        top: p.y - height / 2,
                        transform: `rotate(${p.angle}rad)`,
                        backgroundColor: bookColor(item)
                      }}
                    >
                      <span>{item.title}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    />
  )
}
