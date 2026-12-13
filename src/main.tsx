import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { App } from './App'
import { i18n, setupI18n } from './i18n'
import './ui/tokens.css'
import './ui/app.css'

/**
 * i18next is initialised before the first render rather than alongside it.
 *
 * The alternative — render, then swap the strings in when the translations arrive — shows a
 * flash of untranslated keys, and on a right-to-left language it also shows a flash of the
 * wrong direction, which reflows the entire page. Waiting costs nothing here because the
 * translations are bundled rather than fetched.
 */
const root = document.getElementById('root')
if (!root) throw new Error('no #root element to mount into')

setupI18n().then(() => {
  createRoot(root).render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>
    </StrictMode>,
  )
})
