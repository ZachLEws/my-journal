import { useTranslation } from 'react-i18next'
import { today } from '../../../shared/dates'
import { upcoming } from '../../../shared/events'
import { Page } from '../../core/book/Page'
import { Grip } from '../../core/Grip'
import { formatDate } from '../../core/i18n'
import { itemsOf } from '../../core/items'
import { useStore } from '../../core/store'
import { SECTIONS, sectionName } from '../registry'
import { groupLayout, groupName } from '../groups'

export function IndexSpread() {
  const { t } = useTranslation()
  const { journal, ui, setUi, go } = useStore()

  // The index itself is pages 1 and 2.
  let page = 3
  const row = (id: string) => {
    const start = page
    page += 2 * SECTIONS.find((s) => s.id === id)!.spreads(journal, ui)
    return { id, page: start }
  }
  const groups = groupLayout(journal.settings)
    .filter((g) => g.sections.length)
    .map((group) => ({ group, rows: group.sections.map(row) }))
  const last = row('settings')

  const line = ({ id, page }: { id: string; page: number }) => (
    <li key={id}>
      <button onClick={() => go(id)}>
        <span>{sectionName(id, journal.settings, t)}</span>
        <i />
        <b>{page}</b>
      </button>
      {id === 'mood' && (
        <ul>
          {journal.boards.map((b) => (
            <li key={b.id} className="board-line" data-sort="boards" data-id={b.id}>
              <Grip list="boards" id={b.id} ids={journal.boards.map((other) => other.id)} name={b.name} />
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
  )
  const next = upcoming(journal.events, journal.exceptions, today()).slice(0, 6)

  return (
    <>
      <Page side="left">
        <header className="page-title"><h1>{sectionName('index', journal.settings, t)}</h1></header>
        <div className="page-body">
          <ol className="contents">
            {groups.map(({ group, rows }) =>
              rows.length === 1 ? (
                line(rows[0])
              ) : (
                <li key={group.id} className="contents-group">
                  <h3>{groupName(group, journal.settings, t)}</h3>
                  <ol className="contents">{rows.map(line)}</ol>
                </li>
              )
            )}
            {line(last)}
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
