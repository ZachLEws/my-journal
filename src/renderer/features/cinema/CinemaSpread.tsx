import type { Journal } from '../../../shared/types'
import { chunk } from '../../../shared/filter'
import { CollectionSpread } from '../../core/CollectionSpread'
import { Cover } from '../../core/Cover'
import { visibleItems } from '../../core/items'
import type { Ui } from '../../core/store'

const PER_PAGE = 9

export const cinemaSpreads = (journal: Journal, ui: Ui) =>
  journal.settings.views.cinema === 'slider' ? 1 : Math.max(1, Math.ceil(visibleItems('movie', journal, ui).length / (PER_PAGE * 2)))

export function CinemaSpread({ spread }: { spread: number }) {
  return (
    <CollectionSpread
      type="movie"
      section="cinema"
      spread={spread}
      paginate={(items) => chunk(items, PER_PAGE)}
      renderPage={(movies = [], open) => (
        <div className="film">
          {movies.map((item) => (
            <button key={item.id} className="frame" onClick={() => open(item.id)} title={item.title} aria-label={item.title}>
              <Cover cover={item.cover} title={item.title} />
            </button>
          ))}
        </div>
      )}
    />
  )
}
