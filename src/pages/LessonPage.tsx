import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { type Lesson, neighbours } from '../lessons/registry'

/**
 * The frame every lesson sits in: its heading, its content, and the links out.
 *
 * It also moves focus to the heading on navigation. Without that, a reader using a screen reader
 * or the keyboard follows a link and stays wherever they were in the previous page's DOM, which
 * in a single-page application means the link appears to do nothing at all. The router changes
 * the view; it does not move the reader.
 */
export function LessonPage({ lesson }: { lesson: Lesson }) {
  const { t } = useTranslation()
  const { previous, next } = neighbours(lesson.id)
  const Content = lesson.component

  useEffect(() => {
    document.title = `${t(`lessons.${lesson.id}.title`)} — ${t('site.name')}`
    const heading = document.querySelector<HTMLElement>('main h1')
    heading?.focus()
    window.scrollTo({ top: 0 })
  }, [lesson.id, t])

  return (
    <article className="prose">
      <h1 tabIndex={-1}>{t(`lessons.${lesson.id}.title`)}</h1>
      <p className="lead">{t(`lessons.${lesson.id}.summary`)}</p>

      <Content />

      <p className="source-note">{t('ui.sourceNote')}</p>

      <nav className="lesson-foot">
        {previous ? (
          <Link to={`/${previous.id}`}>
            <span className="direction">{t('ui.previous')}</span>
            {t(`lessons.${previous.id}.title`)}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link to={`/${next.id}`} style={{ textAlign: 'end' }}>
            <span className="direction">{t('ui.next')}</span>
            {t(`lessons.${next.id}.title`)}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  )
}
