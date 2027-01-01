import { useTranslation } from 'react-i18next'
import { formatTime } from '../../core/i18n'
import { useStore } from '../../core/store'

const two = (n: number) => String(n).padStart(2, '0')
const HOURS = Array.from({ length: 24 }, (_, i) => two(i))
const MINUTES = Array.from({ length: 60 }, (_, i) => two(i))

/** Our own hour and minute lists: the system's time field cannot be told which format to use. */
export function TimeField({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  const { t } = useTranslation()
  const { timeFormat } = useStore().journal.settings
  const [hour = '', minute = ''] = value.split(':')
  // "2 PM" rather than "2:00 PM" in the list of hours.
  const label = (h: string) => (timeFormat === '24' ? h : formatTime(`${h}:00`, timeFormat).replace(/[:\s]00/, ''))

  return (
    <div className="time-field" role="group" aria-label={t('fields.time')}>
      <span>{t('fields.time')}</span>
      <div className="row">
        <select aria-label={t('fields.hour')} value={hour} onChange={(e) => onChange(e.target.value && `${e.target.value}:${minute || '00'}`)}>
          <option value="">–</option>
          {HOURS.map((h) => <option key={h} value={h}>{label(h)}</option>)}
        </select>
        <span>:</span>
        <select aria-label={t('fields.minute')} value={minute} disabled={!hour} onChange={(e) => onChange(`${hour}:${e.target.value}`)}>
          {!hour && <option value="">–</option>}
          {MINUTES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
    </div>
  )
}
