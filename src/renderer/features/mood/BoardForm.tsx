import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Board } from '../../../shared/types'
import { DeleteButton, Modal } from '../../core/Modal'
import { api, useStore } from '../../core/store'

export function BoardForm({ initial, onClose, onDone }: { initial: Board; onClose: () => void; onDone: (id: number | null) => void }) {
  const { t } = useTranslation()
  const { act } = useStore()
  const [board, setBoard] = useState(initial)
  return (
    <Modal title={t(initial.id ? 'mood.editBoard' : 'mood.newBoard')} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (board.name.trim()) void act(api.saveBoard({ ...board, name: board.name.trim() })).then(onDone)
        }}
      >
        <label>
          {t('fields.name')}
          <input autoFocus required value={board.name} onChange={(e) => setBoard({ ...board, name: e.target.value })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={board.isCalendar} onChange={(e) => setBoard({ ...board, isCalendar: e.target.checked })} />
          {t('mood.colorsCalendar')}
        </label>
        <div className="actions">
          {initial.id > 0 && <DeleteButton name={initial.name} onConfirm={() => void act(api.deleteBoard(initial.id)).then(() => onDone(null))} />}
          <button type="button" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="primary">{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
