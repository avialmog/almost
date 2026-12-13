/**
 * Two languages, Hebrew first.
 *
 * "Hebrew first" is a decision about the default rather than only about word order: a reader who
 * arrives with no stored preference gets Hebrew, and the English version is the one you switch
 * to. That is the opposite of the usual arrangement and it is deliberate — the site was written
 * for a Hebrew-reading audience, and a default that has to be corrected on every visit is not a
 * default.
 *
 * The direction follows the language, and it is set on the document element rather than on a
 * wrapper, because `dir` has to be on the ancestor of everything for logical CSS properties
 * (`margin-inline-start`, `text-align: start`) to resolve the right way round. Those properties
 * are used throughout instead of `left`/`right`, so the whole layout mirrors without a second
 * stylesheet.
 *
 * Charts are the documented exception and stay left-to-right; `LineChart` explains why.
 */

import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'
import he from './he.json'

export const LANGUAGES = ['he', 'en'] as const
export type Language = (typeof LANGUAGES)[number]

export const DEFAULT_LANGUAGE: Language = 'he'

const STORAGE_KEY = 'almost.language'

export function directionOf(language: Language): 'rtl' | 'ltr' {
  return language === 'he' ? 'rtl' : 'ltr'
}

/**
 * The language to start in: a stored choice, else the browser's preference, else Hebrew.
 *
 * `navigator.language` is read rather than trusted — a browser set to `he-IL`, `he` or `iw`
 * (the old ISO code for Hebrew, still emitted by some platforms) all mean the same thing, and a
 * browser set to anything else gets English, which is more useful to it than a Hebrew default
 * it cannot read.
 */
export function initialLanguage(): Language {
  if (typeof localStorage !== 'undefined') {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'he' || stored === 'en') return stored
  }
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    const tag = navigator.language.toLowerCase()
    if (tag.startsWith('he') || tag.startsWith('iw')) return 'he'
    return 'en'
  }
  return DEFAULT_LANGUAGE
}

export function rememberLanguage(language: Language): void {
  if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, language)
}

/** Put the language and its direction on the document, which is where CSS can see them. */
export function applyDocumentLanguage(language: Language): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = language
  document.documentElement.dir = directionOf(language)
}

export const i18n = i18next.createInstance()

export async function setupI18n(language: Language = initialLanguage()) {
  await i18n.use(initReactI18next).init({
    lng: language,
    fallbackLng: DEFAULT_LANGUAGE,
    resources: {
      he: { translation: he },
      en: { translation: en },
    },
    // The site's own strings are not user input and contain no HTML, so interpolation does not
    // need escaping — and with escaping on, an apostrophe in an English string arrives as
    // &#39; in the DOM as literal text.
    interpolation: { escapeValue: false },
    returnObjects: true,
  })
  applyDocumentLanguage(language)
  return i18n
}

/**
 * The locale to hand number formatting.
 *
 * Hebrew is written right to left and its numbers are written left to right with ordinary
 * Western digits, so `he-IL` and `en-GB` format a number almost identically. The reason to pass
 * the locale anyway is the thousands separator and the decimal mark, which differ between
 * locales in ways that silently change what a table says.
 */
export function localeOf(language: Language): string {
  return language === 'he' ? 'he-IL' : 'en-GB'
}
