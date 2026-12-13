import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { LESSONS, SECTIONS, lessonsOf } from '../lessons/registry'

export function HomePage() {
  const { t } = useTranslation()
  const body = t('home.body', { returnObjects: true }) as string[]

  useEffect(() => {
    document.title = `${t('site.name')} — ${t('site.tagline')}`
  }, [t])

  return (
    <div className="prose">
      <h1>{t('home.title')}</h1>
      <p className="lead">{t('home.lead')}</p>
      {body.map((paragraph) => (
        <p key={paragraph.slice(0, 24)}>{paragraph}</p>
      ))}

      <p>
        <Link to={`/${LESSONS[0]!.id}`}>{t('home.startHere')} →</Link>
      </p>

      <h2>{t('home.whyName')}</h2>
      <p>{t('home.whyNameBody')}</p>

      <div className="home-sections">
        {SECTIONS.map((section) => (
          <section key={section} className="home-card">
            <h2>{t(`nav.sections.${section}`)}</h2>
            <ul>
              {lessonsOf(section).map((lesson) => (
                <li key={lesson.id}>
                  <Link to={`/${lesson.id}`}>{t(`lessons.${lesson.id}.title`)}</Link>
                  <span className="summary">{t(`lessons.${lesson.id}.summary`)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
