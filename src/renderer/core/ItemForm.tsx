import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Format, Item, SearchResult, Status } from '../../shared/types'
import { api } from './store'
import { Cover } from './Cover'
import { BOOK_COLORS, bookColor, coverUrl, STATUS_DATE } from './items'
import { Modal } from './Modal'
import { Stars } from './Stars'

export function ItemForm({ initial, onClose, onSaved }: { initial: Item; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation()
  const [item, setItem] = useState(initial)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<Item>) => setItem((current) => ({ ...current, ...patch }))

  async function find() {
    if (!query.trim()) return
    setMessage(t('search.searching'))
    setResults(null)
    try {
      const found = await api.searchOnline(item.type, query.trim())
      setResults(found)
      setMessage(found.length ? '' : t('search.none'))
    } catch (error) {
      setMessage(t(String(error).includes('NO_TMDB_KEY') ? 'search.noKey' : 'search.failed'))
    }
  }

  async function pick(result: SearchResult) {
    setResults(null)
    const full = await api.searchDetails(item.type, result).catch(() => result)
    const { ref: _ref, ...fields } = full
    // Empty values from the search never erase what was already typed.
    set(Object.fromEntries(Object.entries(fields).filter(([, value]) => value)))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!item.title.trim() || busy) return
    setBusy(true)
    await api.saveItem({ ...item, title: item.title.trim() })
    onSaved()
  }

  const text = (key: 'title' | 'creator' | 'genre', label: string) => (
    <label>
      {label}
      <input value={item[key]} onChange={(e) => set({ [key]: e.target.value })} required={key === 'title'} />
    </label>
  )

  return (
    <Modal title={t(initial.id ? `edit.${item.type}` : `add.${item.type}`)} onClose={onClose}>
      <div className="search">
        <input
          value={query}
          placeholder={t('search.placeholder')}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void find()}
        />
        <button type="button" onClick={() => void find()}>{t('search.button')}</button>
      </div>
      {message && <p className="hint">{message}</p>}
      {results && (
        <ul className="results">
          {results.map((r, i) => (
            <li key={i}>
              <button type="button" onClick={() => void pick(r)}>
                {r.cover && item.type !== 'book' ? <img src={coverUrl(r.cover)} alt="" /> : <span />}
                <span><strong>{r.title}</strong><br />{[r.format && t(`format.${r.format}`), r.creator, r.date.slice(0, 4)].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submit}>
        {item.type === 'book' ? (
          <fieldset className="form-cover">
            <legend>{t('fields.color')}</legend>
            <span className="book-preview" style={{ backgroundColor: bookColor(item) }}><span>{item.title}</span></span>
            <div className="swatches">
              {BOOK_COLORS.map((color) => (
                <button
                  type="button"
                  key={color}
                  className={`swatch ${item.color === color ? 'chosen' : ''}`}
                  style={{ background: color }}
                  aria-label={color}
                  onClick={() => set({ color })}
                />
              ))}
              <input type="color" aria-label={t('fields.otherColor')} value={bookColor(item)} onChange={(e) => set({ color: e.target.value })} />
            </div>
          </fieldset>
        ) : (
          <div className="form-cover">
            <Cover cover={item.cover} title={item.title || t('fields.cover')} />
            <button type="button" onClick={() => void api.pickCover().then((cover) => cover && set({ cover }))}>
              {t('fields.chooseCover')}
            </button>
            {item.cover && <button type="button" onClick={() => set({ cover: '' })}>{t('fields.removeCover')}</button>}
          </div>
        )}
        <div className="fields">
          {text('title', t('fields.title'))}
          {item.type === 'movie' && (
            <label>
              {t('fields.format')}
              <select value={item.format} onChange={(e) => set({ format: e.target.value as Format })}>
                {(['movie', 'series'] as const).map((f) => <option key={f} value={f}>{t(`format.${f}`)}</option>)}
              </select>
            </label>
          )}
          {text('creator', t(`fields.creator_${item.type}`))}
          {text('genre', t('fields.genre'))}
          <label>
            {t(item.type === 'book' ? 'fields.releaseYear' : 'fields.releaseDate')}
            {item.type === 'book' ? (
              <input type="number" min={1} max={2200} value={item.date} onChange={(e) => set({ date: e.target.value })} />
            ) : (
              <input type="date" value={item.date} onChange={(e) => set({ date: e.target.value })} />
            )}
          </label>
          <label>
            {t('fields.status')}
            <select value={item.status} onChange={(e) => set({ status: e.target.value as Status })}>
              {(['want', 'progress', 'done'] as const).map((s) => (
                <option key={s} value={s}>{t(`status.${item.type}.${s}`)}</option>
              ))}
            </select>
          </label>
          <label>
            {t(`statusDate.${item.type}.${item.status}`)}
            <input type="date" value={item[STATUS_DATE[item.status]]} onChange={(e) => set({ [STATUS_DATE[item.status]]: e.target.value })} />
          </label>
          <label>
            {t('fields.rating')}
            <Stars value={item.rating} onChange={(rating) => set({ rating })} />
          </label>
          <label className="wide">
            {t('fields.description')}
            <textarea rows={4} value={item.description} onChange={(e) => set({ description: e.target.value })} />
          </label>
          <label className="wide">
            {t('fields.comments')}
            <textarea rows={3} value={item.comments} onChange={(e) => set({ comments: e.target.value })} />
          </label>
        </div>
        <div className="actions">
          <button type="button" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="primary" disabled={busy}>{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
