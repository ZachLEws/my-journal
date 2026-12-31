import { useTranslation } from 'react-i18next'
import { CollectionPage } from '../../core/CollectionPage'
import { Cover } from '../../core/Cover'
import { Stars } from '../../core/Stars'

export function MusicPage() {
  const { t } = useTranslation()
  return (
    <CollectionPage type="song" title={t('nav.music')}>
      {(items, open) => (
        <div className="players">
          {items.map((item, index) => (
            <article key={item.id} className="player">
              <Cover cover={item.cover} title={item.title} />
              <strong title={item.title}>{item.title}</strong>
              <span>{item.creator || ' '}</span>
              <Stars value={item.rating} />
              <div className="controls">
                <button aria-label={t('music.previous')} disabled={index === 0} onClick={() => open(items[index - 1].id)}>⏮</button>
                <button className="play" aria-label={t('music.play')} onClick={() => open(item.id)}>▶</button>
                <button aria-label={t('music.next')} disabled={index === items.length - 1} onClick={() => open(items[index + 1].id)}>⏭</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </CollectionPage>
  )
}
