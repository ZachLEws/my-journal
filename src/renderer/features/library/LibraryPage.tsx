import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BookPosition, Item, ShelfLayout } from '../../../shared/types'
import { api } from '../../core/api'
import { CollectionPage } from '../../core/CollectionPage'
import { coverUrl } from '../../core/items'
import { bookSize, isFull, settle, SHELF, toShelves, upright, type Book } from './layout'

const COLORS = ['#7a3b2e', '#2f4a5c', '#4d5d3a', '#6b4a6e', '#8a6a2f', '#33514c', '#80333f', '#3d3f63']
const MIN_SHELVES = 3
// Bump when the layout rules change, so saved shelves are settled again.
const RULES = 1

function positionsFor(books: Book[], full: boolean, shelf: number, saved: ShelfLayout[]): BookPosition[] {
  if (full) return upright(books)
  const signature = `${RULES}:${books.map((b) => b.id).join(',')}`
  const known = saved.find((l) => l.shelf === shelf && l.signature === signature)
  if (known) return known.positions
  const positions = settle(books)
  void api.saveShelfLayout({ shelf, signature, positions })
  return positions
}

function Bookcase({ items, open }: { items: Item[]; open: (id: number) => void }) {
  const [saved, setSaved] = useState<ShelfLayout[] | null>(null)
  useEffect(() => void api.listShelfLayouts().then(setSaved), [items])
  if (!saved) return null

  const byId = new Map(items.map((i) => [i.id, i]))
  const shelves = toShelves(items.map((i) => bookSize(i.id)))
  const count = Math.max(MIN_SHELVES, shelves.length)

  return (
    <div className="bookcase" style={{ width: SHELF.width }}>
      {Array.from({ length: count }, (_, shelf) => {
        const books = shelves[shelf] ?? []
        const positions = positionsFor(books, isFull(books, shelves[shelf + 1]?.[0]), shelf, saved)
        return (
          <div key={shelf} className="shelf" style={{ height: SHELF.height }}>
            {positions.map((p) => {
              const item = byId.get(p.id)!
              const { width, height } = books.find((b) => b.id === p.id)!
              return (
                <button
                  key={p.id}
                  className="book"
                  title={item.title}
                  onClick={() => open(p.id)}
                  style={{
                    width,
                    height,
                    left: p.x - width / 2,
                    top: p.y - height / 2,
                    transform: `rotate(${p.angle}rad)`,
                    backgroundColor: COLORS[p.id % COLORS.length],
                    backgroundImage: item.cover ? `url("${coverUrl(item.cover)}")` : undefined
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
  )
}

export function LibraryPage() {
  const { t } = useTranslation()
  return (
    <CollectionPage type="book" title={t('nav.library')}>
      {(items, open) => <Bookcase items={items} open={open} />}
    </CollectionPage>
  )
}
