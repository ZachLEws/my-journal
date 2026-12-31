import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PAGES } from './features/registry'

export function App() {
  const { t } = useTranslation()
  const [page, setPage] = useState(PAGES[0].id)
  const [failed, setFailed] = useState(false)
  const Page = PAGES.find((p) => p.id === page)!.component

  useEffect(() => {
    const show = () => setFailed(true)
    window.addEventListener('unhandledrejection', show)
    return () => window.removeEventListener('unhandledrejection', show)
  }, [])

  return (
    <div className="app">
      <nav>
        {PAGES.map((p) => (
          <button key={p.id} data-page={p.id} className={p.id === page ? 'active' : ''} onClick={() => setPage(p.id)}>
            <span aria-hidden>{p.icon}</span>
            {t(`nav.${p.id}`)}
          </button>
        ))}
      </nav>
      <main>
        {failed && (
          <p className="error" role="alert">
            {t('common.error')} <button className="icon" onClick={() => setFailed(false)}>✕</button>
          </p>
        )}
        <Page />
      </main>
    </div>
  )
}
