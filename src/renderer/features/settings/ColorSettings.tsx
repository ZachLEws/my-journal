import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FREQUENCIES } from '../../../shared/recurrence'
import { DEFAULT_FURNITURE, DEFAULT_THEME, DEFAULT_SCHOOL, PERIOD_COLORS, tabShade, tooClose } from '../../../shared/theme'
import { groupKey, groupLayout, groupName } from '../groups'
import { Page } from '../../core/book/Page'
import { useStore } from '../../core/store'
import { sectionName } from '../registry'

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
  const { theme, furniture, tabColors, periodColors, schoolColors } = settings
  const [refused, setRefused] = useState(false)

  const setSchool = (key: 'work' | 'exam', color: string) => {
    const next = { ...schoolColors, [key]: color }
    const used = journal.categories.filter((c) => c.parentId === null)
    const clash = tooClose(next.work, next.exam) || used.some((c) => tooClose(c.color, color))
    setRefused(clash)
    if (!clash) void set({ schoolColors: next })
  }

  // Every bookmark that can have a color: the main ones, and the sections under them.
  const groups = groupLayout(settings)
  const bookmarks = [
    ...['cover', 'index'].map((id, i) => ({ key: id, label: sectionName(id, settings, t), shade: tabShade(theme, i) })),
    ...groups.map((g, i) => ({ key: groupKey(g), label: groupName(g, settings, t), shade: tabShade(theme, i + 2) })),
    // A section inside a group takes the group's color until it has its own.
    ...groups.flatMap((g, i) =>
      g.sections.length > 1
        ? g.sections.map((id) => ({ key: id, label: sectionName(id, settings, t), shade: tabColors[groupKey(g)] ?? tabShade(theme, i + 2) }))
        : []
    ),
    { key: 'settings', label: sectionName('settings', settings, t), shade: tabShade(theme, 3) }
  ]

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
          <h2>{t('settings.schoolColors')}</h2>
          <div className="colors">
            {(['work', 'exam'] as const).map((key) => (
              <Color key={key} label={t(`school.${key}`)} value={schoolColors[key]} onChange={(c) => setSchool(key, c)} />
            ))}
          </div>
          <p className="hint">{t('settings.schoolColorsHelp')}</p>
          {refused && <p className="warning" role="alert">{t('settings.colorTaken')}</p>}
          <p>
            <button
              onClick={() => {
                const taken = journal.categories.some((c) => c.parentId === null && Object.values(DEFAULT_SCHOOL).some((d) => tooClose(c.color, d)))
                setRefused(taken)
                void set({ theme: DEFAULT_THEME, furniture: DEFAULT_FURNITURE, tabColors: {}, periodColors: {}, ...(taken ? {} : { schoolColors: DEFAULT_SCHOOL }) })
              }}
            >
              {t('settings.resetColors')}
            </button>
          </p>
        </div>
      </Page>
      <Page side="right">
        <header className="page-title">
          <h1>{t('bookmarks.label')}</h1>
        </header>
        <div className="page-body scroll">
          <div className="colors">
            {bookmarks.map((b) => (
              <Color key={b.key} label={b.label} value={tabColors[b.key] ?? b.shade} onChange={(c) => void set({ tabColors: { ...tabColors, [b.key]: c } })} />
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
