import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import counts from './test-count.json'

/**
 * The test counts, generated rather than written down.
 *
 * `test-count.json` is produced by the reporter in `scripts/count-tests.ts` on every full test
 * run and committed, so this page cannot claim a number the suite does not have. Counting the
 * declarations in the source was tried first and was wrong by 32, because fourteen lessons
 * rendered in two languages are one `it` inside two loops; `vitest list` was wrong by 41 for
 * the same reason. The count has to come from the run.
 */
export const TEST_COUNTS: { typescript: number; csharp: number; files: number } = counts

export function AboutPage() {
  const { t } = useTranslation()

  useEffect(() => {
    document.title = `${t('about.title')} — ${t('site.name')}`
  }, [t])

  return (
    <div className="prose">
      <h1>{t('about.title')}</h1>
      <p className="lead">{t('site.description')}</p>

      <h2>{t('about.method.title')}</h2>
      <p>{t('about.method.body')}</p>

      <h2>{t('about.languages.title')}</h2>
      <p>{t('about.languages.body')}</p>
      <p>
        <strong>{t('about.tests', TEST_COUNTS)}</strong>
      </p>

      <h2>{t('about.licence.title')}</h2>
      <p>{t('about.licence.body')}</p>
    </div>
  )
}
