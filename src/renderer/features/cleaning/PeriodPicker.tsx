import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Frequency } from '../../../shared/types'
import { FREQUENCIES } from '../../../shared/recurrence'

/** A drop-down where several periods can be ticked. None ticked means everything. */
export function PeriodPicker({ chosen, onToggle, onClear }: {
  chosen: Frequency[]
  onToggle: (frequency: Frequency) => void
  onClear: () => void
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) ref.current!.open = false
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [])

  return (
    <details className="multi" ref={ref}>
      <summary aria-label={t('cleaning.show')}>
        {t('cleaning.show')}: {chosen.length ? chosen.map((f) => t(`frequency.${f}`)).join(', ') : t('cleaning.all')}
      </summary>
      <div>
        <button className="link" onClick={onClear} disabled={!chosen.length}>{t('cleaning.all')}</button>
        {FREQUENCIES.map((f) => (
          <label key={f} className="check">
            <input type="checkbox" checked={chosen.includes(f)} onChange={() => onToggle(f)} />
            {t(`frequency.${f}`)}
          </label>
        ))}
      </div>
    </details>
  )
}
