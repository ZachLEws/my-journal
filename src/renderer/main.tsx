import { createRoot } from 'react-dom/client'
import '@fontsource/caveat/500.css'
import '@fontsource/caveat/700.css'
import '@fontsource/lora/400.css'
import '@fontsource/lora/600.css'
import { App } from './App'
import { api } from './core/store'
import { Failure, Safety } from './core/Failure'
import { initI18n } from './core/i18n'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
try {
  const journal = await api.load()
  await initI18n(journal.settings.language)
  root.render(
    <Safety>
      <App initial={journal} />
    </Safety>
  )
} catch (error) {
  console.error(error)
  root.render(<Failure />)
}
