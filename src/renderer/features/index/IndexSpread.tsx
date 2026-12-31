import { useTranslation } from 'react-i18next'
import { today } from '../../../shared/dates'
import { upcoming } from '../../../shared/events'
import { Page } from '../../core/book/Page'
import { formatDate } from '../../core/i18n'
import { itemsOf } from '../../core/items'
import { useStore } from '../../core/store'
import { SECTIONS, sectionName, sectionOrder } from '../registry'

export function IndexSpread() {
  const { t } = useTranslation()
  const { journal, ui, setUi, go } = useStore()

  // The index itself is pages 1 and 2.
  let page = 3
  const rows = [...sectionOrder(journal.settings), 'settings'].map((id) => {
    const row = { id, page }
    page += 2 * SECTIONS.find((s) => s.id === id)!.spreads(journal, ui)
    return row
  })
  const next = upcoming(journal.events, journal.exceptions, today()).slice(0, 6)

  return (
    <>
      <Page side="left">
        <header className="page-title"><h1>{sectionName('index', journal.settings, t)}</h1></header>
        <div className="page-body">
          <ol className="contents">
            {rows.map((row) => (
              <li key={row.id}>
                <button onClick={() => go(row.id)}>
                  <span>{sectionName(row.id, journal.settings, t)}</span>
                  <i />
                  <b>{row.page}</b>
                </button>
                {row.id === 'mood' && (
                  <ul>
                    {journal.boards.map((b) => (
                      <li key={b.id}>
                        <button
                          onClick={() => {
                            setUi((u) => ({ ...u, mood: { ...u.mood, board: b.id } }))
                            go('mood')
                          }}
                        >
                          {b.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </div>
      </Page>
      <Page side="right">
        <header className="page-title"><h1>{t('index.soon')}</h1></header>
        <div className="page-body">
          <ul className="soon">
            {next.map((o) => (
              <li key={o.event.id}><b>{formatDate(o.date, { day: 'numeric', month: 'short' })}</b> {o.event.title}</li>
            ))}
          </ul>
          {!next.length && <p className="hint">{t('calendar.nothing')}</p>}
          <h2>{t('index.collections')}</h2>
          <ul className="soon">
            <li>{t('index.movies', { count: itemsOf('movie', journal).length })}</li>
            <li>{t('index.books', { count: itemsOf('book', journal).length })}</li>
            <li>{t('index.songs', { count: itemsOf('song', journal).length })}</li>
          </ul>
        </div>
      </Page>
    </>
  )
}
