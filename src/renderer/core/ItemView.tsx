import { useTranslation } from 'react-i18next'
import type { Item } from '../../shared/types'
import { Cover } from './Cover'
import { formatDate } from './i18n'
import { bookColor } from './items'
import { DeleteButton, Modal } from './Modal'
import { Stars } from './Stars'

export function ItemView({ item, onClose, onEdit, onDelete }: {
  item: Item
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const long = (date: string) => (date ? formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' }) : '')
  const rows: [string, string][] = [
    [t('fields.format'), item.type === 'movie' ? t(`format.${item.format}`) : ''],
    [t(`fields.creator_${item.type}`), item.creator],
    [t('fields.genre'), item.genre],
    [t(item.type === 'book' ? 'fields.releaseYear' : 'fields.releaseDate'), item.type === 'book' ? item.date : long(item.date)],
    [t('fields.status'), t(`status.${item.type}.${item.status}`)],
    [t(`statusDate.${item.type}.want`), long(item.plannedOn)],
    [t(`statusDate.${item.type}.progress`), long(item.startedOn)],
    [t(`statusDate.${item.type}.done`), long(item.doneOn)]
  ]
  return (
    <Modal title={item.title} onClose={onClose}>
      <div className="item-view">
        {item.type === 'book' ? (
          <span className="book-preview" style={{ backgroundColor: bookColor(item) }}><span>{item.title}</span></span>
        ) : (
          <Cover cover={item.cover} title={item.title} />
        )}
        <div>
          <Stars value={item.rating} />
          <dl>
            {rows.filter(([, value]) => value).map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          {item.description && <><h3>{t('fields.description')}</h3><p className="text">{item.description}</p></>}
          {item.comments && <><h3>{t('fields.comments')}</h3><p className="text">{item.comments}</p></>}
        </div>
      </div>
      <div className="actions">
        <DeleteButton name={item.title} onConfirm={onDelete} />
        <button type="button" className="primary" onClick={onEdit}>{t('common.edit')}</button>
      </div>
    </Modal>
  )
}
