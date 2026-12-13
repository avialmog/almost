import { Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  type Language,
  applyDocumentLanguage,
  directionOf,
  rememberLanguage,
} from '../i18n'
import { LESSONS, SECTIONS, lessonsOf } from '../lessons/registry'

type ThemeChoice = 'system' | 'light' | 'dark'

const THEME_KEY = 'almost.theme'

function storedTheme(): ThemeChoice {
  if (typeof localStorage === 'undefined') return 'system'
  const value = localStorage.getItem(THEME_KEY)
  return value === 'light' || value === 'dark' ? value : 'system'
}

/**
 * The theme, applied as an attribute on the document element.
 *
 * "System" removes the attribute rather than writing the current system value into it. The
 * difference shows up when a reader changes their operating system theme with the page open:
 * with the attribute removed the media query takes over and the page follows along; with a
 * value stamped in, it does not, and the page is stuck on whatever the system said at load.
 */
function applyTheme(choice: ThemeChoice): void {
  if (typeof document === 'undefined') return
  if (choice === 'system') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', choice)
}

export function Layout() {
  const { t, i18n } = useTranslation()
  const language = i18n.language as Language
  const location = useLocation()
  const [theme, setTheme] = useState<ThemeChoice>(storedTheme)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => applyTheme(theme), [theme])
  useEffect(() => applyDocumentLanguage(language), [language])

  // Close the mobile menu on navigation. Without this the menu stays open over the page the
  // reader just asked for, which on a phone looks like the link did nothing.
  useEffect(() => setMenuOpen(false), [location.pathname])

  function chooseTheme(choice: ThemeChoice) {
    setTheme(choice)
    if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_KEY, choice)
  }

  async function toggleLanguage() {
    const next: Language = language === 'he' ? 'en' : 'he'
    await i18n.changeLanguage(next)
    rememberLanguage(next)
    applyDocumentLanguage(next)
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#content">
        {t('nav.skipToContent')}
      </a>

      <header className="masthead">
        <div className="masthead-inner">
          <Link to="/" className="brand">
            <span className="brand-name">{t('site.name')}</span>
            <span className="brand-tagline">{t('site.tagline')}</span>
          </Link>

          <div className="masthead-controls">
            <button
              type="button"
              className="control"
              onClick={toggleLanguage}
              lang={language === 'he' ? 'en' : 'he'}
              aria-label={t('ui.languageLabel')}
            >
              {t('ui.language')}
            </button>

            <fieldset className="theme-switch">
              <legend className="visually-hidden">{t('ui.theme.label')}</legend>
              {(['system', 'light', 'dark'] as const).map((choice) => (
                <label key={choice} className={theme === choice ? 'chosen' : undefined}>
                  <input
                    type="radio"
                    name="theme"
                    value={choice}
                    checked={theme === choice}
                    onChange={() => chooseTheme(choice)}
                  />
                  {t(`ui.theme.${choice}`)}
                </label>
              ))}
            </fieldset>

            <button
              type="button"
              className="control menu-button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-expanded={menuOpen}
              aria-controls="site-nav"
            >
              {menuOpen ? t('nav.close') : t('nav.menu')}
            </button>
          </div>
        </div>
      </header>

      <div className="body">
        <nav
          id="site-nav"
          className={menuOpen ? 'sidebar sidebar-open' : 'sidebar'}
          dir={directionOf(language)}
        >
          <NavLink to="/" className="nav-home" end>
            {t('nav.home')}
          </NavLink>

          {SECTIONS.map((section) => (
            <section key={section} className="nav-section">
              <h2>{t(`nav.sections.${section}`)}</h2>
              <ul>
                {lessonsOf(section).map((lesson) => (
                  <li key={lesson.id}>
                    <NavLink to={`/${lesson.id}`}>{t(`lessons.${lesson.id}.title`)}</NavLink>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <NavLink to="/about" className="nav-home">
            {t('nav.about')}
          </NavLink>

          <p className="nav-count">
            {LESSONS.length} {language === 'he' ? 'שיעורים' : 'lessons'}
          </p>
        </nav>

        <main id="content" className="content" tabIndex={-1}>
          <Suspense fallback={<p className="loading">…</p>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
