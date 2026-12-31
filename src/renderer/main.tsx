import { createRoot } from 'react-dom/client'
import '@fontsource/caveat/500.css'
import '@fontsource/caveat/700.css'
import '@fontsource/lora/400.css'
import '@fontsource/lora/600.css'
import { App } from './App'
import { api } from './core/store'
import { initI18n } from './core/i18n'
import './styles.css'

const journal = await api.load()
await initI18n(journal.settings.language)
createRoot(document.getElementById('root')!).render(<App initial={journal} />)
