import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { LANGUAGES, type Language, i18n, setupI18n } from '../i18n'
import { LESSONS, SECTIONS, lessonAt, lessonsOf, neighbours } from './registry'

/**
 * Every lesson, rendered once in each language.
 *
 * The type checker proves a lesson compiles and the numerics suite proves the maths is right.
 * Neither of those runs a lesson, and almost everything that goes wrong in one is a runtime
 * fault the compiler cannot see: an index past the end of an array, a division that lands on
 * zero at one slider position, a chart handed a series with no drawable point. Rendering is
 * the only check for those, and it costs a second.
 *
 * Static markup rather than a DOM: these lessons compute everything in `useMemo` at first
 * render, so a server render exercises exactly the arithmetic that could throw. What it does
 * not cover is interaction — a control moved to a position the first render never visits — and
 * that limit is worth stating rather than implying.
 */

async function renderLesson(id: string, language: Language): Promise<string> {
  const entry = lessonAt(id)
  if (!entry) throw new Error(`no lesson ${id}`)
  await i18n.changeLanguage(language)
  // `component` is a lazy import; awaiting the module gives the component to render directly,
  // which keeps Suspense out of a test that is not about Suspense.
  const module = await entry.load()
  return renderToStaticMarkup(
    createElement(I18nextProvider, { i18n }, createElement(module.default)),
  )
}

beforeAll(async () => {
  await setupI18n('he')
})

describe('the lesson registry', () => {
  it('declares every lesson under a section that exists', () => {
    for (const lesson of LESSONS) {
      expect(SECTIONS).toContain(lesson.section)
    }
  })

  it('puts every lesson in exactly one section listing', () => {
    const listed = SECTIONS.flatMap((section) => lessonsOf(section)).map((lesson) => lesson.id)
    expect([...listed].sort()).toEqual(LESSONS.map((lesson) => lesson.id).sort())
  })

  it('chains the lessons without a gap or a cycle', () => {
    const first = LESSONS[0]!
    const last = LESSONS.at(-1)!
    expect(neighbours(first.id).previous).toBeUndefined()
    expect(neighbours(last.id).next).toBeUndefined()

    // Walk the chain from the first lesson and check it reaches every lesson once.
    const walked: string[] = [first.id]
    let cursor = neighbours(first.id).next
    while (cursor && walked.length <= LESSONS.length) {
      walked.push(cursor.id)
      cursor = neighbours(cursor.id).next
    }
    expect(walked).toEqual(LESSONS.map((lesson) => lesson.id))
  })

  it('gives every lesson a title and a summary in both languages', () => {
    for (const language of LANGUAGES) {
      for (const lesson of LESSONS) {
        expect(i18n.getFixedT(language)(`lessons.${lesson.id}.title`)).not.toBe(
          `lessons.${lesson.id}.title`,
        )
        expect(i18n.getFixedT(language)(`lessons.${lesson.id}.summary`)).not.toBe(
          `lessons.${lesson.id}.summary`,
        )
      }
    }
  })
})

describe('every lesson renders', () => {
  for (const lesson of LESSONS) {
    for (const language of LANGUAGES) {
      it(`${lesson.id} in ${language}`, async () => {
        const markup = await renderLesson(lesson.id, language)
        // A lesson that renders nothing passes a smoke test that only checks for a throw, so
        // the assertions are on what has to be there: prose, a heading, and no unresolved key.
        expect(markup.length).toBeGreaterThan(2000)
        expect(markup).toContain('<h2>')
        expect(markup).not.toContain('undefined')
        expect(markup).not.toContain('NaN')
      })
    }
  }
})
