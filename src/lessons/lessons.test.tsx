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

/**
 * The lessons that display a NaN as teaching material rather than leaking one.
 *
 * Kept as a set rather than a per-lesson flag because it is a property of the prose, not of the
 * registry: adding a lesson here is a claim that its NaN was measured and written about, and the
 * claim is checked by the second assertion below — a lesson on this list that stops showing a NaN
 * is a lesson whose finding has been edited away, and the list should shrink with it.
 */
/**
 * The lessons that print the word "undefined" on purpose.
 *
 * The assertion below exists because an `undefined` in the markup is almost always a value that
 * leaked out of a computation into the prose. One lesson genuinely has it as subject matter:
 * `Number(undefined)` is NaN while `Number(null)` is 0, and a lesson about reading numbers from
 * untrusted input cannot make that point without naming the value. Same contract as the NaN list —
 * an entry here is a claim, checked below.
 */
const SHOWS_UNDEFINED_DELIBERATELY = new Set([
  'parsing', // Number(undefined) beside Number(null), which disagree
])

const SHOWS_NAN_DELIBERATELY = new Set([
  'statistics', // the square root of a negative variance
  'geo', // Vincenty failing to converge between antipodes
  'money', // an IRR with two roots and no single answer
  'random', // sqrt(-2 * log(0)) in the Box–Muller guard
  'probability', // a softmax that returns no distribution
  'sorting', // the one value no comparator can place in an order
  'counting', // C(200, 100) by the factorial route: Infinity divided by Infinity
  'parsing', // Number('12px'), and the three other conversions that disagree with it
  'montecarlo', // Buffon's needle with no hits, which has no answer rather than a wrong one
])

describe('every lesson renders', () => {
  for (const lesson of LESSONS) {
    for (const language of LANGUAGES) {
      // 30 seconds rather than the default 5. Each case lazily imports a lesson module, which Vite
      // must transform on first use, and every lesson runs its own numerics on render — the ODE
      // lesson integrates, the FFT lesson transforms, the simplex lesson solves. Alone the file
      // takes 16 seconds for 32 cases; under the full suite, with a worker per file competing for
      // the same cores, the first case crossed 5 seconds and failed on time rather than on anything
      // it measured. A render that takes seconds is the honest cost of these lessons, not a fault
      // to hide by asserting less.
      it(`${lesson.id} in ${language}`, { timeout: 30_000 }, async () => {
        const markup = await renderLesson(lesson.id, language)
        // A lesson that renders nothing passes a smoke test that only checks for a throw, so
        // the assertions are on what has to be there: prose, a heading, and no unresolved key.
        expect(markup.length).toBeGreaterThan(2000)
        expect(markup).toContain('<h2>')
        if (!SHOWS_UNDEFINED_DELIBERATELY.has(lesson.id)) expect(markup).not.toContain('undefined')

        // NaN in the output almost always means a computation leaked one into the prose, so the
        // assertion stays strict — except on the lessons whose subject *is* NaN, where showing it
        // is the whole point: the square root of a negative variance, Vincenty refusing to
        // converge, an IRR that has no single answer, a softmax that produced no distribution.
        // Listing them by name keeps the check live everywhere else; a NaN appearing on, say, the
        // interpolation page would still fail here, which is what this assertion is for.
        if (!SHOWS_NAN_DELIBERATELY.has(lesson.id)) expect(markup).not.toContain('NaN')
      })
    }
  }

  it('and every lesson on the undefined list actually shows one', () => {
    return Promise.all(
      [...SHOWS_UNDEFINED_DELIBERATELY].map(async (id) => {
        expect(await renderLesson(id, 'en')).toContain('undefined')
      }),
    )
  })

  it('and every lesson on the NaN list actually shows one', () => {
    // The other half of the exemption. Without this, the list is a way to turn the check off and
    // forget; with it, a stale entry fails as loudly as a leaked NaN would.
    return Promise.all(
      [...SHOWS_NAN_DELIBERATELY].map(async (id) => {
        expect(await renderLesson(id, 'en')).toContain('NaN')
      }),
    )
  })
})
