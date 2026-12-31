import { useTranslation } from 'react-i18next'
import { FREQUENCIES } from '../../../shared/recurrence'
import { DEFAULT_FURNITURE, DEFAULT_THEME, PERIOD_COLORS, tabShade } from '../../../shared/theme'
import { Page } from '../../core/book/Page'
import { useStore } from '../../core/store'
import { bookOrder, sectionName } from '../registry'

function Color({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  return (
    <label className="color">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      {label}
    </label>
  )
}

export function ColorSettings() {
  const { t } = useTranslation()
  const { journal, set, go } = useStore()
  const { settings } = journal
  const { theme, furniture, tabColors, periodColors } = settings

  return (
    <>
      <Page side="left">
        <header className="page-title">
          <h1>{t('settings.colors')}</h1>
          <button onClick={() => go('settings', 0)}>{t('settings.back')}</button>
        </header>
        <div className="page-body">
          <h2>{t('settings.theme')}</h2>
          <div className="colors">
            {(['paper', 'accent', 'binding', 'ink'] as const).map((key) => (
              <Color key={key} label={t(`color.${key}`)} value={theme[key]} onChange={(c) => void set({ theme: { ...theme, [key]: c } })} />
            ))}
          </div>
          <p className="hint">{t('settings.coverColorHelp')}</p>
          <h2>{t('settings.furniture')}</h2>
          <div className="colors">
            {(['bookcase', 'film'] as const).map((key) => (
              <Color key={key} label={t(`color.${key}`)} value={furniture[key]} onChange={(c) => void set({ furniture: { ...furniture, [key]: c } })} />
            ))}
          </div>
          <p>
            <button onClick={() => void set({ theme: DEFAULT_THEME, furniture: DEFAULT_FURNITURE, tabColors: {}, periodColors: {} })}>
              {t('settings.resetColors')}
            </button>
          </p>
        </div>
      </Page>
      <Page side="right">
        <header className="page-title">
          <h1>{t('bookmarks.label')}</h1>
        </header>
        <div className="page-body">
          <div className="colors">
            {bookOrder(settings).map((id, i) => (
              <Color
                key={id}
                label={sectionName(id, settings, t)}
                // The settings bookmark sits apart and has a fixed shade.
                value={tabColors[id] ?? tabShade(theme, id === 'settings' ? 3 : i)}
                onChange={(c) => void set({ tabColors: { ...tabColors, [id]: c } })}
              />
            ))}
          </div>
          <h2>{t('settings.periods')}</h2>
          <div className="colors">
            {/* Daily tasks are not shown on the calendar. */}
            {FREQUENCIES.filter((f) => f !== 'daily').map((f) => (
              <Color key={f} label={t(`frequency.${f}`)} value={periodColors[f] ?? PERIOD_COLORS[f]} onChange={(c) => void set({ periodColors: { ...periodColors, [f]: c } })} />
            ))}
          </div>
        </div>
      </Page>
    </>
  )
}
