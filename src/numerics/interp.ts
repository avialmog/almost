/**
 * Interpolation: drawing a curve through points, and the surprising ways that goes wrong.
 *
 * The naive expectation is that more data gives a better curve. The central result of this
 * module is that it does not: a polynomial through n equally spaced points gets *worse* as n
 * grows on perfectly smooth functions, with the error concentrated at the ends and growing
 * without bound. That is the Runge phenomenon, and it is not a rounding artefact — it is
 * exact-arithmetic behaviour, measurable here.
 *
 * Two different fixes exist and they are worth distinguishing. Keep the polynomial and move
 * the points (Chebyshev nodes), or keep the points and abandon the single polynomial for
 * pieces of low degree (splines). Production code almost always picks the second.
 */

/** A point to interpolate through. */
export interface Point {
  x: number
  y: number
}

/** Thrown when the sample points cannot define an interpolant. */
export class InterpolationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InterpolationError'
  }
}

function checkPoints(points: readonly Point[], minimum: number): void {
  if (points.length < minimum) {
    throw new InterpolationError(`need at least ${minimum} points, got ${points.length}`)
  }
  for (let i = 1; i < points.length; i++) {
    if (points[i]!.x <= points[i - 1]!.x) {
      throw new InterpolationError('the points must be sorted by x, with no repeats')
    }
  }
}

/**
 * Neville's algorithm: the value at x of the unique polynomial through all the points, with
 * an error estimate thrown in for free.
 *
 * The polynomial is never built. Instead the table of interpolants is filled in by degree —
 * first the straight lines through adjacent pairs, then the parabolas through adjacent
 * triples, and so on — each row built from the one before. The last correction applied is a
 * usable estimate of the error, which is the practical reason to prefer this over evaluating
 * the Lagrange form: it tells you whether to believe it.
 *
 * Cost is O(n²) for one evaluation, which is why this is for a handful of points, not a
 * thousand. The companion in that case is a spline.
 */
export function neville(points: readonly Point[], x: number): { y: number; error: number } {
  checkPoints(points, 1)
  const n = points.length
  const current = points.map((point) => point.y)
  const previous = [...current]
  let error = Number.POSITIVE_INFINITY

  for (let degree = 1; degree < n; degree++) {
    for (let i = 0; i < n - degree; i++) {
      const left = points[i]!.x
      const right = points[i + degree]!.x
      const width = left - right
      if (width === 0) throw new InterpolationError('two points share an x')
      // The recurrence: blend the two lower-degree interpolants by distance from x.
      const blended = ((x - right) * current[i]! - (x - left) * current[i + 1]!) / width
      previous[i] = current[i]!
      current[i] = blended
    }
    error = Math.abs(current[0]! - previous[0]!)
  }
  return { y: current[0]!, error }
}

/**
 * The Lagrange form, written out directly.
 *
 * Mathematically identical to Neville, and here to be compared with it rather than used: it
 * costs the same, carries no error estimate, and each basis polynomial is a product of
 * differences that can overflow or lose precision for closely spaced points. Including it
 * lets a reader confirm the two agree, which is worth more than being told they do.
 */
export function lagrange(points: readonly Point[], x: number): number {
  checkPoints(points, 1)
  let total = 0
  for (let i = 0; i < points.length; i++) {
    let basis = 1
    for (let j = 0; j < points.length; j++) {
      if (i === j) continue
      basis *= (x - points[j]!.x) / (points[i]!.x - points[j]!.x)
    }
    total += points[i]!.y * basis
  }
  return total
}

/** n equally spaced points across [a, b], inclusive of both ends. */
export function uniformNodes(a: number, b: number, count: number): number[] {
  if (count < 2) throw new InterpolationError('need at least two nodes')
  return Array.from({ length: count }, (_, i) => a + ((b - a) * i) / (count - 1))
}

/**
 * Chebyshev nodes across [a, b]: the projections onto the axis of points spaced evenly around
 * a semicircle, so they crowd towards the ends.
 *
 * This is the fix that keeps the single polynomial. The crowding is exactly what counteracts
 * the error growth at the ends, and with these nodes polynomial interpolation of a smooth
 * function converges — the opposite behaviour to equal spacing, from the same algorithm with
 * different x values. The test suite measures both on Runge's function.
 *
 * These are the second-kind (extremal) nodes, which include the endpoints; that matters when
 * the values at the ends are the ones a reader cares about.
 */
export function chebyshevNodes(a: number, b: number, count: number): number[] {
  if (count < 2) throw new InterpolationError('need at least two nodes')
  const nodes = Array.from({ length: count }, (_, i) => {
    const angle = (Math.PI * i) / (count - 1)
    return (a + b) / 2 + ((b - a) / 2) * -Math.cos(angle)
  })
  // Force the ends to be exactly a and b: the cosine of π is -1 only up to rounding.
  nodes[0] = a
  nodes[count - 1] = b
  return nodes
}

/** Runge's function, 1/(1 + 25x²) on [-1, 1]: smooth, bounded, and the standard counterexample. */
export function runge(x: number): number {
  return 1 / (1 + 25 * x * x)
}

/**
 * The largest interpolation error on a fine grid: the number the Runge lesson plots.
 *
 * Measured rather than bounded. A theoretical bound would have to be believed; this samples
 * the difference at 1,001 points and reports the worst one, so the reader is looking at their
 * own arithmetic.
 */
export function worstError(
  interpolant: (x: number) => number,
  truth: (x: number) => number,
  a: number,
  b: number,
  samples = 1001,
): number {
  let worst = 0
  for (let i = 0; i < samples; i++) {
    const x = a + ((b - a) * i) / (samples - 1)
    worst = Math.max(worst, Math.abs(interpolant(x) - truth(x)))
  }
  return worst
}

/** Sample a function at given x values into points. */
export function sample(f: (x: number) => number, xs: readonly number[]): Point[] {
  return xs.map((x) => ({ x, y: f(x) }))
}

// ---------------------------------------------------------------------------------------
// Cubic splines
// ---------------------------------------------------------------------------------------

export interface Spline {
  /** The knots, in order. */
  readonly points: readonly Point[]
  /** The second derivative at each knot: the quantity the construction solves for. */
  readonly curvature: readonly number[]
  /** Evaluate the spline. Outside the knot range it extrapolates along the end cubic. */
  at(x: number): number
  /** The slope. Continuous across every knot, which is the spline's defining property. */
  slopeAt(x: number): number
}

/**
 * How to pin down the two free constants at the ends of a cubic spline.
 *
 * A cubic through n knots has two degrees of freedom left after continuity of value, slope and
 * curvature are imposed. That choice is not a detail: `natural` sets the end curvature to
 * zero, which is wrong for most real data and shows as a visible flattening at the ends;
 * `clamped` sets the end slopes to values you supply, which is right when you know them.
 */
export type SplineEnds =
  | { kind: 'natural' }
  | { kind: 'clamped'; startSlope: number; endSlope: number }

/**
 * A cubic spline: a separate cubic on each interval, joined so that value, slope and curvature
 * all match at every knot.
 *
 * This is what "a smooth curve through points" means in practice, and the reason it beats a
 * single polynomial is local control. A polynomial of degree 20 ties every point to every
 * other, so moving one point changes the curve everywhere; a spline's cubics are joined only
 * through the curvature system, so a moved point barely disturbs the far end. It also cannot
 * oscillate: each piece is a cubic over a short interval.
 *
 * The construction reduces to a tridiagonal system in the curvatures, solved here by the
 * Thomas algorithm in O(n) rather than by a general matrix solve in O(n³). The system is
 * diagonally dominant, so it needs no pivoting — one of the rare cases where the unpivoted
 * elimination of the previous module is provably safe.
 */
export function cubicSpline(
  points: readonly Point[],
  ends: SplineEnds = { kind: 'natural' },
): Spline {
  checkPoints(points, 3)
  const n = points.length
  const h = Array.from({ length: n - 1 }, (_, i) => points[i + 1]!.x - points[i]!.x)
  const slope = Array.from(
    { length: n - 1 },
    (_, i) => (points[i + 1]!.y - points[i]!.y) / h[i]!,
  )

  // The tridiagonal system for the second derivatives.
  const lower = Array.from({ length: n }, () => 0)
  const diagonal = Array.from({ length: n }, () => 0)
  const upper = Array.from({ length: n }, () => 0)
  const right = Array.from({ length: n }, () => 0)

  for (let i = 1; i < n - 1; i++) {
    lower[i] = h[i - 1]!
    diagonal[i] = 2 * (h[i - 1]! + h[i]!)
    upper[i] = h[i]!
    right[i] = 6 * (slope[i]! - slope[i - 1]!)
  }

  if (ends.kind === 'natural') {
    diagonal[0] = 1
    diagonal[n - 1] = 1
  } else {
    diagonal[0] = 2 * h[0]!
    upper[0] = h[0]!
    right[0] = 6 * (slope[0]! - ends.startSlope)
    lower[n - 1] = h[n - 2]!
    diagonal[n - 1] = 2 * h[n - 2]!
    right[n - 1] = 6 * (ends.endSlope - slope[n - 2]!)
  }

  // Thomas algorithm: one forward sweep, one back.
  const c = Array.from({ length: n }, () => 0)
  const d = Array.from({ length: n }, () => 0)
  c[0] = upper[0]! / diagonal[0]!
  d[0] = right[0]! / diagonal[0]!
  for (let i = 1; i < n; i++) {
    const denominator = diagonal[i]! - lower[i]! * c[i - 1]!
    c[i] = upper[i]! / denominator
    d[i] = (right[i]! - lower[i]! * d[i - 1]!) / denominator
  }
  const curvature = Array.from({ length: n }, () => 0)
  curvature[n - 1] = d[n - 1]!
  for (let i = n - 2; i >= 0; i--) curvature[i] = d[i]! - c[i]! * curvature[i + 1]!

  /** Which interval x falls in, by binary search; clamped to the ends for extrapolation. */
  const intervalFor = (x: number): number => {
    let low = 0
    let high = n - 2
    while (low < high) {
      const mid = (low + high + 1) >> 1
      if (points[mid]!.x <= x) low = mid
      else high = mid - 1
    }
    return low
  }

  return {
    points,
    curvature,
    at(x: number): number {
      const i = intervalFor(x)
      const width = h[i]!
      const left = points[i]!
      const rightPoint = points[i + 1]!
      const a = (rightPoint.x - x) / width
      const b = (x - left.x) / width
      return (
        a * left.y +
        b * rightPoint.y +
        ((a ** 3 - a) * curvature[i]! + (b ** 3 - b) * curvature[i + 1]!) * (width * width) / 6
      )
    },
    slopeAt(x: number): number {
      const i = intervalFor(x)
      const width = h[i]!
      const left = points[i]!
      const rightPoint = points[i + 1]!
      const a = (rightPoint.x - x) / width
      const b = (x - left.x) / width
      return (
        slope[i]! +
        ((-(3 * a * a - 1) * curvature[i]! + (3 * b * b - 1) * curvature[i + 1]!) * width) / 6
      )
    },
  }
}

/**
 * Linear interpolation, for completeness and for comparison.
 *
 * Continuous but with a visible kink at every knot, which is exactly where its error lives.
 * Its error falls off as h², against h⁴ for a cubic spline — so halving the spacing buys four
 * times the accuracy here and sixteen times there. The test suite measures both rates rather
 * than asserting them.
 */
export function linearInterpolation(points: readonly Point[]): (x: number) => number {
  checkPoints(points, 2)
  return (x: number) => {
    let i = 0
    while (i < points.length - 2 && points[i + 1]!.x < x) i++
    const left = points[i]!
    const right = points[i + 1]!
    const t = (x - left.x) / (right.x - left.x)
    return left.y + t * (right.y - left.y)
  }
}
