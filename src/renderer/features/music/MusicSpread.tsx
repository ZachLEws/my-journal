import { useTranslation } from 'react-i18next'
import type { Journal } from '../../../shared/types'
import { chunk } from '../../../shared/filter'
import { CollectionSpread } from '../../core/CollectionSpread'
import { Cover } from '../../core/Cover'
import { visibleItems } from '../../core/items'
import { Stars } from '../../core/Stars'
import type { Ui } from '../../core/store'

const PER_PAGE = 6

export const musicSpreads = (journal: Journal, ui: Ui) =>
  journal.settings.views.music === 'slider' ? 1 : Math.max(1, Math.ceil(visibleItems('song', journal, ui).length / (PER_PAGE * 2)))

export function MusicSpread({ spread }: { spread: number }) {
  const { t } = useTranslation()
  return (
    <CollectionSpread
      type="song"
      section="music"
      spread={spread}
      paginate={(items) => chunk(items, PER_PAGE)}
      renderPage={(songs = [], open) => (
        <div className="players">
          {songs.map((item, index) => (
            <article key={item.id} className="player">
              <Cover cover={item.cover} title={item.title} />
              <strong title={item.title}>{item.title}</strong>
              <span>{item.creator || ' '}</span>
              <Stars value={item.rating} />
              <div className="controls">
                <button aria-label={t('music.previous')} disabled={index === 0} onClick={() => open(songs[index - 1].id)}>⏮</button>
                <button className="play" aria-label={t('music.play')} onClick={() => open(item.id)}>▶</button>
                <button aria-label={t('music.next')} disabled={index === songs.length - 1} onClick={() => open(songs[index + 1].id)}>⏭</button>
              </div>
            </article>
          ))}
        </div>
      )}
    />
  )
}
