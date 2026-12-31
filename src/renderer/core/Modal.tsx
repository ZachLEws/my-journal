import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useTranslation()
  useEffect(() => ref.current?.showModal(), [])
  return (
    <dialog
      ref={ref}
      className="modal"
      // Escape closes only the dialog on top.
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" className="icon" onClick={onClose} aria-label={t('common.close')}>✕</button>
      </header>
      {children}
    </dialog>
  )
}

/** A delete button that asks first. */
export function DeleteButton({ name, onConfirm, small }: { name: string; onConfirm: () => void; small?: boolean }) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  return (
    <>
      <button type="button" className={small ? 'icon' : 'danger'} onClick={() => setAsking(true)} title={t('common.delete')}>
        {small ? '🗑' : t('common.delete')}
      </button>
      {asking && (
        <Modal title={t('common.confirmTitle')} onClose={() => setAsking(false)}>
          <p>{t('common.confirmDelete', { name })}</p>
          <div className="actions">
            <button type="button" onClick={() => setAsking(false)}>{t('common.cancel')}</button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                setAsking(false)
                onConfirm()
              }}
            >
              {t('common.delete')}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
