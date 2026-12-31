import { useTranslation } from 'react-i18next'
import { CollectionPage } from '../../core/CollectionPage'
import { Cover } from '../../core/Cover'

export function CinemaPage() {
  const { t } = useTranslation()
  return (
    <CollectionPage type="movie" title={t('nav.cinema')}>
      {(items, open) => (
        <div className="film">
          {items.map((item) => (
            <button key={item.id} className="frame" onClick={() => open(item.id)} title={item.title}>
              <Cover cover={item.cover} title={item.title} />
            </button>
          ))}
        </div>
      )}
    </CollectionPage>
  )
}
