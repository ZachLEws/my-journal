import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Item, ItemType, Status } from '../../shared/types'
import { api, useLoad } from './api'
import { ItemForm } from './ItemForm'
import { ItemView } from './ItemView'
import { emptyItem } from './items'

/** What Cinema, Library and Music share: loading, filtering, the pop-up and the form. */
export function CollectionPage({ type, title, children }: {
  type: ItemType
  title: string
  children: (items: Item[], open: (id: number) => void) => ReactNode
}) {
  const { t } = useTranslation()
  const [items, reload] = useLoad<Item[] | null>(() => api.listItems(type), null)
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const [openId, setOpenId] = useState<number | null>(null)
  const [editing, setEditing] = useState<Item | null>(null)
  const open = items?.find((i) => i.id === openId)

  return (
    <>
      <header className="page-header">
        <h1>{title}</h1>
        <div className="segmented">
          {(['all', 'want', 'progress', 'done'] as const).map((s) => (
            <button key={s} className={filter === s ? 'active' : ''} onClick={() => setFilter(s)}>
              {s === 'all' ? t('status.all') : t(`status.${type}.${s}`)}
            </button>
          ))}
        </div>
        <button className="primary" onClick={() => setEditing(emptyItem(type))}>+ {t(`add.${type}`)}</button>
      </header>
      {items && (items.length === 0 ? <p className="hint">{t('common.empty')}</p> : null)}
      {items && children(items.filter((i) => filter === 'all' || i.status === filter), setOpenId)}
      {open && !editing && (
        <ItemView
          item={open}
          onClose={() => setOpenId(null)}
          onEdit={() => setEditing(open)}
          onDelete={() => void api.deleteItem(open.id).then(() => {
            setOpenId(null)
            reload()
          })}
        />
      )}
      {editing && (
        <ItemForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
    </>
  )
}
