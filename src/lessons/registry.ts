import { lazy, type LazyExoticComponent } from 'react'

/**
 * The lessons, in reading order.
 *
 * One list, used for the navigation, the routes, and the previous/next links at the foot of
 * each page — so a lesson cannot appear in the menu and be unroutable, or be reachable and
 * missing from the menu. Those two drifting apart is the usual failure of a hand-maintained
 * site, and it is invisible until a reader follows a link.
 *
 * The order is the order to read them in, and it is not arbitrary: floating point comes first
 * because every later lesson's error analysis assumes it, the applications come last because
 * each one needs two or three of the methods, and within the middle the sections go from the
 * problems with exact answers towards the ones without.
 *
 * Each component is loaded on demand. Every lesson runs its own computations in the browser, so
 * the bundle for all thirty at once is paid for by a reader who opens one.
 */

export type SectionId =
  | 'numbers'
  | 'linear'
  | 'functions'
  | 'dynamics'
  | 'optimisation'
  | 'data'
  | 'applications'
  | 'applied'

/** What a lesson module looks like: a default-exported component and nothing else. */
type LessonModule = { default: () => React.JSX.Element }

export interface Lesson {
  /** The route segment, and the key under `lessons` in the locale files. */
  id: string
  section: SectionId
  /**
   * The dynamic import, kept beside the lazy component rather than hidden inside it.
   *
   * `component` is what the router renders; `load` is the same import, callable directly. The
   * smoke test renders every lesson, and a lazy component can only be rendered through
   * Suspense — so without this the test would either import the fourteen modules by hand,
   * which stops testing the registry, or pull in a DOM to drive Suspense, which tests React.
   */
  load: () => Promise<LessonModule>
  component: LazyExoticComponent<() => React.JSX.Element>
}

/** Build an entry from one import, so the lazy component and `load` cannot disagree. */
function lesson(id: string, section: SectionId, load: () => Promise<LessonModule>): Lesson {
  return { id, section, load, component: lazy(load) }
}

export const SECTIONS: readonly SectionId[] = [
  'numbers',
  'linear',
  'functions',
  'dynamics',
  'optimisation',
  'data',
  'applications',
  'applied',
]

export const LESSONS: readonly Lesson[] = [
  lesson('float', 'numbers', () => import('./FloatLesson')),
  lesson('integers', 'numbers', () => import('./IntegersLesson')),
  lesson('parsing', 'numbers', () => import('./ParsingLesson')),
  lesson('primes', 'numbers', () => import('./PrimesLesson')),
  lesson('counting', 'numbers', () => import('./CountingLesson')),
  lesson('series', 'numbers', () => import('./SeriesLesson')),
  lesson('roots', 'functions', () => import('./RootsLesson')),
  lesson('linalg', 'linear', () => import('./LinalgLesson')),
  lesson('interp', 'functions', () => import('./InterpLesson')),
  lesson('quadrature', 'functions', () => import('./QuadratureLesson')),
  lesson('derivatives', 'functions', () => import('./DerivativesLesson')),
  lesson('ode', 'dynamics', () => import('./OdeLesson')),
  lesson('fft', 'dynamics', () => import('./FftLesson')),
  lesson('neldermead', 'optimisation', () => import('./NelderMeadLesson')),
  lesson('linprog', 'optimisation', () => import('./LinprogLesson')),
  lesson('statistics', 'data', () => import('./StatisticsLesson')),
  lesson('means', 'data', () => import('./MeansLesson')),
  lesson('probability', 'data', () => import('./ProbabilityLesson')),
  lesson('random', 'data', () => import('./RandomLesson')),
  lesson('sorting', 'data', () => import('./SortingLesson')),
  lesson('montecarlo', 'data', () => import('./MonteCarloLesson')),
  lesson('kepler', 'applications', () => import('./KeplerLesson')),
  lesson('orbit', 'applications', () => import('./OrbitLesson')),
  lesson('fitting', 'applications', () => import('./FittingLesson')),
  lesson('bignum', 'applications', () => import('./BignumLesson')),
  lesson('planning', 'applications', () => import('./PlanningLesson')),
  lesson('money', 'applied', () => import('./MoneyLesson')),
  lesson('dates', 'applied', () => import('./DatesLesson')),
  lesson('geo', 'applied', () => import('./GeoLesson')),
  lesson('geometry', 'applied', () => import('./GeometryLesson')),
]

/** The lessons of one section, in reading order. */
export function lessonsOf(section: SectionId): Lesson[] {
  return LESSONS.filter((lesson) => lesson.section === section)
}

export function lessonAt(id: string | undefined): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id)
}

/**
 * The lesson before and after this one, for the foot of the page.
 *
 * Reading order rather than section order, so the sequence runs through the whole site: the
 * last lesson of one section leads into the first of the next rather than dead-ending.
 */
export function neighbours(id: string): { previous?: Lesson; next?: Lesson } {
  const index = LESSONS.findIndex((lesson) => lesson.id === id)
  if (index < 0) return {}
  return {
    previous: index > 0 ? LESSONS[index - 1] : undefined,
    next: index < LESSONS.length - 1 ? LESSONS[index + 1] : undefined,
  }
}
