import { createRoot } from 'react-dom/client'
import { App } from './App'
import { api } from './core/api'
import { initI18n } from './core/i18n'
import './styles.css'

const settings = await api.getSettings()
await initI18n(settings.language)
createRoot(document.getElementById('root')!).render(<App />)
