import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Icon } from './icons'

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useTranslation()
  useEffect(() => ref.current?.showModal(), [])
  // Outside the book, so pop-ups are neither scaled nor turned with the pages.
  return createPortal(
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
        <button type="button" className="icon" onClick={onClose} aria-label={t('common.close')}><Icon name="close" /></button>
      </header>
      {children}
    </dialog>,
    document.body
  )
}

/** A delete button that asks first. */
export function DeleteButton({ name, onConfirm, small, message }: {
  name: string
  onConfirm: () => void
  small?: boolean
  message?: string // when more than the thing itself goes
}) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  return (
    <>
      <button type="button" className={small ? 'icon' : 'danger'} onClick={() => setAsking(true)} aria-label={t('common.delete')}>
        {small ? <Icon name="trash" size={16} /> : t('common.delete')}
      </button>
      {asking && (
        <Modal title={t('common.confirmTitle')} onClose={() => setAsking(false)}>
          <p>{message ?? t('common.confirmDelete', { name })}</p>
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
