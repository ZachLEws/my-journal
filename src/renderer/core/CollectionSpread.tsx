import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Item, ItemType, Status } from '../../shared/types'
import { doneYearOf, genresOf, NO_FILTER, yearOf, type Filter } from '../../shared/filter'
import { sectionName } from '../features/registry'
import { Page } from './book/Page'
import { ItemForm } from './ItemForm'
import { ItemView } from './ItemView'
import { emptyItem, itemsOf, visibleItems } from './items'
import { api, useStore } from './store'

/**
 * What Cinema, Library and Music share: search, filters, the two ways of browsing and the pop-ups.
 * `paginate` cuts the items into pages; `renderPage` draws one of them.
 */
export function CollectionSpread<P>({ type, section, spread, paginate, renderPage }: {
  type: ItemType
  section: string
  spread: number
  paginate: (items: Item[]) => P[]
  renderPage: (page: P | undefined, open: (id: number) => void, index: number) => ReactNode
}) {
  const { t } = useTranslation()
  const { journal, ui, setUi, act, set, go } = useStore()
  const [openId, setOpenId] = useState<number | null>(null)
  const [editing, setEditing] = useState<Item | null>(null)
  const [position, setPosition] = useState(0)
  const track = useRef<HTMLDivElement>(null)

  const all = itemsOf(type, journal)
  const items = visibleItems(type, journal, ui)
  const pages = paginate(items)
  const filter = ui.filters[type] ?? NO_FILTER
  const slider = journal.settings.views[section] === 'slider'
  const open = journal.items.find((i) => i.id === openId)

  const change = (patch: Partial<Filter>) => {
    setUi((u) => ({ ...u, filters: { ...u.filters, [type]: { ...filter, ...patch } } }))
    go(section, 0)
  }
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))

  const slide = (value: number) => {
    const element = track.current!
    element.scrollLeft = (value / 1000) * (element.scrollWidth - element.clientWidth)
    setPosition(value)
  }

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{sectionName(section, journal.settings, t)}</h1>
          <div className="row tools">
            <button className="primary" onClick={() => setEditing(emptyItem(type))}>+ {t(`add.${type}`)}</button>
            <div className="segmented">
              {(['pages', 'slider'] as const).map((view) => (
                <button
                  key={view}
                  className={(view === 'slider') === slider ? 'active' : ''}
                  onClick={() => {
                    void set({ views: { ...journal.settings.views, [section]: view } })
                    go(section, 0)
                  }}
                >
                  {t(`view.${view}`)}
                </button>
              ))}
            </div>
          </div>
          <p className="hint">
            {t('filter.count', { shown: items.length, total: all.length })}
            {all.length === 0 && ` ${t('common.empty')}`}
          </p>
        </header>
        {!slider && <div className="page-body">{renderPage(pages[spread * 2], setOpenId, spread * 2)}</div>}
      </Page>

      <Page side="right">
        <header className="page-title">
          <input
            type="search"
            value={filter.query}
            placeholder={t('filter.search')}
            aria-label={t('filter.search')}
            onChange={(e) => change({ query: e.target.value })}
          />
          <div className="filters">
            <select aria-label={t('fields.status')} value={filter.status} onChange={(e) => change({ status: e.target.value as Status | '' })}>
              <option value="">{t('filter.anyStatus')}</option>
              {(['want', 'progress', 'done'] as const).map((s) => <option key={s} value={s}>{t(`status.${type}.${s}`)}</option>)}
            </select>
            <select aria-label={t('fields.genre')} value={filter.genre} onChange={(e) => change({ genre: e.target.value })}>
              <option value="">{t('filter.anyGenre')}</option>
              {unique(all.flatMap(genresOf)).map((g) => <option key={g}>{g}</option>)}
            </select>
            <select aria-label={t('fields.rating')} value={filter.stars} onChange={(e) => change({ stars: Number(e.target.value) })}>
              <option value={0}>{t('filter.anyStars')}</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{'★'.repeat(n)}+</option>)}
            </select>
            <select aria-label={t('filter.year')} value={filter.year} onChange={(e) => change({ year: e.target.value })}>
              <option value="">{t('filter.anyYear')}</option>
              {unique(all.map(yearOf)).reverse().map((y) => <option key={y}>{y}</option>)}
            </select>
            <select aria-label={t(`filter.doneYear.${type}`)} value={filter.doneYear} onChange={(e) => change({ doneYear: e.target.value })}>
              <option value="">{t(`filter.anyDoneYear.${type}`)}</option>
              {unique(all.map(doneYearOf)).reverse().map((y) => <option key={y} value={y}>{t(`status.${type}.done`)} {y}</option>)}
            </select>
            <select aria-label={t('filter.sort')} value={filter.sort} onChange={(e) => change({ sort: e.target.value as Filter['sort'] })}>
              {(['added', 'title', 'rating', 'year'] as const).map((s) => <option key={s} value={s}>{t(`filter.by_${s}`)}</option>)}
            </select>
            <button onClick={() => change(NO_FILTER)} disabled={JSON.stringify(filter) === JSON.stringify(NO_FILTER)}>
              {t('filter.clear')}
            </button>
          </div>
        </header>
        {!slider && <div className="page-body">{renderPage(pages[spread * 2 + 1], setOpenId, spread * 2 + 1)}</div>}
      </Page>

      {slider && (
        <>
          <div className="slider-track" ref={track} onScroll={(e) => {
            const el = e.currentTarget
            setPosition((el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth)) * 1000)
          }}>
            {(pages.length ? pages : [undefined]).map((page, i) => (
              <div key={i} className="slide">{renderPage(page, setOpenId, i)}</div>
            ))}
          </div>
          <input className="slider-bar" type="range" min={0} max={1000} value={position} disabled={pages.length <= 2} aria-label={t('view.slider')} onChange={(e) => slide(Number(e.target.value))} />
        </>
      )}

      {open && !editing && (
        <ItemView
          item={open}
          onClose={() => setOpenId(null)}
          onEdit={() => setEditing(open)}
          onDelete={() => {
            setOpenId(null)
            void act(api.deleteItem(open.id))
          }}
        />
      )}
      {editing && (
        <ItemForm initial={editing} onClose={() => setEditing(null)} onSaved={() => void act(Promise.resolve()).then(() => setEditing(null))} />
      )}
    </>
  )
}


