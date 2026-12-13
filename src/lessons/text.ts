import { useTranslation } from 'react-i18next'
import type { Language } from '../i18n'
import { DEFAULT_LANGUAGE } from '../i18n'

/**
 * A lesson's prose, kept beside the code it describes.
 *
 * The site's chrome lives in `i18n/he.json` and `i18n/en.json`, where a shared string belongs.
 * Lesson prose does not: almost every paragraph makes a claim about a number computed a few
 * lines below it, and splitting the two across files is how a text ends up describing a
 * measurement that has since changed. So each lesson carries its own two language maps, loaded
 * with the lesson and discarded with it.
 *
 * The type parameter is what makes this worth a helper: `useLessonText` returns the map for the
 * current language with its keys intact, so a missing or misspelt key is a compile error rather
 * than an empty paragraph.
 */
export type LessonText<Keys extends string> = Record<Language, Record<Keys, string>>

export function useLessonText<Keys extends string>(
  text: LessonText<Keys>,
): { copy: Record<Keys, string>; language: Language; locale: string } {
  const { i18n } = useTranslation()
  const language = (i18n.language === 'en' ? 'en' : DEFAULT_LANGUAGE) as Language
  return {
    copy: text[language],
    language,
    locale: language === 'he' ? 'he-IL' : 'en-GB',
  }
}
