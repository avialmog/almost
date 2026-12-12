/**
 * Integration: adding up a function, and buying accuracy with cleverness instead of effort.
 *
 * The naive route is to take more samples. It works, slowly: the trapezoid rule's error falls
 * as h², so a hundred times the accuracy costs ten times the work. The methods in this module
 * are each a different way of getting a better answer from the *same* samples — by fitting a
 * better shape (Simpson), by extrapolating to zero spacing (Romberg), by choosing where to
 * sample (Gauss), or by spending the samples where the function is difficult (adaptive).
 *
 * Every routine reports how many times it called the function, because that is the real cost.
 * An integrand is often a simulation or a database query, and the method that wins is the one
 * that asks fewest questions, not the one with the shortest loop.
 */

export type Integrand = (x: number) => number

export interface QuadratureResult {
  value: number
  /** The honest cost: how many times the integrand was called. */
  evaluations: number
  /** The method's own error estimate, where it has one. NaN where it does not. */
  estimate: number
}

/**
 * The trapezoid rule: join the samples with straight lines.
 *
 * Error proportional to h², and the baseline everything else is measured against. It has one
 * genuine virtue beyond simplicity: on a periodic function integrated over a whole period it
 * is not merely good but spectacularly good — the error terms cancel and it converges
 * exponentially. The test suite shows that, because it is the kind of fact that saves real
 * work and is almost never mentioned.
 */
export function trapezoid(f: Integrand, a: number, b: number, intervals = 1): QuadratureResult {
  if (intervals < 1) throw new RangeError('need at least one interval')
  const h = (b - a) / intervals
  let total = (f(a) + f(b)) / 2
  for (let i = 1; i < intervals; i++) total += f(a + i * h)
  return { value: total * h, evaluations: intervals + 1, estimate: Number.NaN }
}

/**
 * Simpson's rule: fit a parabola through each pair of intervals.
 *
 * Error proportional to h⁴ for the same samples as the trapezoid rule's h², which is the best
 * return on a change this small anywhere in numerical computing: the weights become
 * 1, 4, 2, 4, …, 4, 1 and nothing else differs. It integrates cubics *exactly* despite being
 * built from parabolas — the cubic error terms cancel between the two halves — which is the
 * first hint of the idea Gauss quadrature takes to its conclusion.
 *
 * It needs an even number of intervals; being handed an odd number is a caller error rather
 * than something to paper over.
 */
export function simpson(f: Integrand, a: number, b: number, intervals = 2): QuadratureResult {
  if (intervals < 2 || intervals % 2 !== 0) {
    throw new RangeError('Simpson’s rule needs an even number of intervals, at least two')
  }
  const h = (b - a) / intervals
  let total = f(a) + f(b)
  for (let i = 1; i < intervals; i++) {
    total += (i % 2 === 1 ? 4 : 2) * f(a + i * h)
  }
  return { value: (total * h) / 3, evaluations: intervals + 1, estimate: Number.NaN }
}

/**
 * Romberg integration: compute the trapezoid rule at several spacings and extrapolate to the
 * spacing zero that cannot be computed.
 *
 * This is Richardson extrapolation, and it is the most transferable idea in the module. The
 * trapezoid error is a known series in h², so two estimates at h and h/2 can be combined to
 * cancel the h² term exactly — which happens to produce Simpson's rule. Doing it again
 * cancels h⁴, and again h⁶. Each extra level costs one column of arithmetic on numbers already
 * computed, no new function calls, and buys two orders of accuracy.
 *
 * The table's last two entries differ by about the error, which gives Romberg something the
 * fixed rules lack: it knows when to stop.
 */
export function romberg(
  f: Integrand,
  a: number,
  b: number,
  { levels = 10, tolerance = 1e-12 } = {},
): QuadratureResult {
  const table: number[][] = []
  let evaluations = 0
  let intervals = 1

  for (let level = 0; level < levels; level++) {
    // Each row reuses every sample from the row above and adds only the new midpoints.
    if (level === 0) {
      const h = b - a
      table.push([((f(a) + f(b)) / 2) * h])
      evaluations += 2
    } else {
      const h = (b - a) / intervals
      let added = 0
      for (let i = 1; i < intervals; i += 2) added += f(a + i * h)
      evaluations += intervals / 2
      const refined = table[level - 1]![0]! / 2 + added * h
      table.push([refined])
    }

    for (let column = 1; column <= level; column++) {
      const factor = 4 ** column
      const better =
        (factor * table[level]![column - 1]! - table[level - 1]![column - 1]!) / (factor - 1)
      table[level]!.push(better)
    }

    if (level >= 2) {
      const best = table[level]![level]!
      const previous = table[level - 1]![level - 1]!
      const estimate = Math.abs(best - previous)
      if (estimate <= tolerance * Math.max(1, Math.abs(best))) {
        return { value: best, evaluations, estimate }
      }
    }
    intervals *= 2
  }

  const last = table.at(-1)!
  const previous = table.at(-2)!
  return {
    value: last.at(-1)!,
    evaluations,
    estimate: Math.abs(last.at(-1)! - previous.at(-1)!),
  }
}

/**
 * The Gauss–Legendre nodes and weights for n points on [-1, 1].
 *
 * The idea is to stop insisting on evenly spaced samples. With n freely chosen positions and
 * n weights there are 2n numbers to play with, and they can be set to integrate every
 * polynomial up to degree 2n-1 exactly — so eight samples integrate a degree-15 polynomial
 * with no error at all, where Simpson's rule with eight samples is exact only to degree three.
 *
 * The nodes are the roots of the nth Legendre polynomial, found here by Newton's iteration on
 * the polynomial's own recurrence. This is the course's first real payoff: the root-finder
 * from an earlier module is a component of the integrator in this one.
 */
export function gaussLegendreNodes(n: number): { nodes: number[]; weights: number[] } {
  if (n < 1) throw new RangeError('need at least one node')
  const nodes = Array.from({ length: n }, () => 0)
  const weights = Array.from({ length: n }, () => 0)

  for (let i = 0; i < n; i++) {
    // A very good starting guess, from the asymptotic position of the ith root.
    let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5))
    let derivative = 0
    for (let step = 0; step < 100; step++) {
      // Legendre by its three-term recurrence; the derivative comes out of the same loop.
      let previous = 1
      let current = x
      for (let k = 2; k <= n; k++) {
        const next = ((2 * k - 1) * x * current - (k - 1) * previous) / k
        previous = current
        current = next
      }
      const value = n === 1 ? x : current
      derivative = (n * (x * value - previous)) / (x * x - 1)
      const delta = value / derivative
      x -= delta
      if (Math.abs(delta) <= 1e-15) break
    }
    nodes[i] = -x // Ascending order.
    weights[i] = 2 / ((1 - x * x) * derivative * derivative)
  }
  return { nodes, weights }
}

/**
 * Gauss–Legendre quadrature on [a, b].
 *
 * Unbeatable on a smooth integrand per function call, and the reason it is not the only method
 * here is the flip side: the nodes are fixed by n, so refining means throwing away every
 * sample and starting again, and a kink or a spike anywhere in the interval degrades the whole
 * estimate. Smooth and known-smooth is its case.
 */
export function gaussLegendre(f: Integrand, a: number, b: number, n = 8): QuadratureResult {
  const { nodes, weights } = gaussLegendreNodes(n)
  const half = (b - a) / 2
  const middle = (a + b) / 2
  let total = 0
  for (let i = 0; i < n; i++) total += weights[i]! * f(middle + half * nodes[i]!)
  return { value: total * half, evaluations: n, estimate: Number.NaN }
}

/**
 * Adaptive Simpson: subdivide only where the function is hard.
 *
 * Compare Simpson's rule on an interval with Simpson's rule on its two halves. If they agree
 * to within the tolerance, accept the finer one — plus the Richardson correction, which is
 * free — and stop. If they do not, split the tolerance and recurse into both halves.
 *
 * This is the method that handles the integrands the fixed rules cannot: a spike in one
 * corner, a near-singularity at an endpoint, a smooth stretch that deserves no attention. It
 * spends its samples where the error is, which on a spiky integrand is a factor of hundreds.
 * The depth limit is not optional — without it a true singularity recurses until the stack
 * gives out, and `maxDepthReached` reports when it mattered.
 */
export function adaptiveSimpson(
  f: Integrand,
  a: number,
  b: number,
  { tolerance = 1e-10, maxDepth = 50 } = {},
): QuadratureResult & { maxDepthReached: boolean } {
  let evaluations = 0
  let maxDepthReached = false
  // The error estimate has to be accumulated from the accepted pieces. The first version of
  // this function reported |value - whole|, the distance from the single-panel estimate, and
  // that is not an error estimate at all: it stayed at 0.094 while the real error fell to
  // 1e-15, so a caller trusting it would have concluded the integrator had failed.
  let estimate = 0
  const call = (x: number) => {
    evaluations += 1
    return f(x)
  }

  const simpsonOn = (left: number, right: number, fl: number, fm: number, fr: number) =>
    ((right - left) / 6) * (fl + 4 * fm + fr)

  const recurse = (
    left: number,
    right: number,
    fl: number,
    fm: number,
    fr: number,
    whole: number,
    allowed: number,
    depth: number,
  ): number => {
    const middle = (left + right) / 2
    const leftMid = (left + middle) / 2
    const rightMid = (middle + right) / 2
    const flm = call(leftMid)
    const frm = call(rightMid)
    const leftHalf = simpsonOn(left, middle, fl, flm, fm)
    const rightHalf = simpsonOn(middle, right, fm, frm, fr)
    const refined = leftHalf + rightHalf

    if (depth >= maxDepth) {
      maxDepthReached = true
      estimate += Math.abs(refined - whole) / 15
      return refined + (refined - whole) / 15
    }
    if (Math.abs(refined - whole) <= 15 * allowed) {
      // The /15 is the Richardson correction for Simpson's h⁴ error: a better answer, free.
      // The same quantity is this piece's error estimate, so accepting a piece is also when
      // its contribution to the total uncertainty becomes known.
      estimate += Math.abs(refined - whole) / 15
      return refined + (refined - whole) / 15
    }
    return (
      recurse(left, middle, fl, flm, fm, leftHalf, allowed / 2, depth + 1) +
      recurse(middle, right, fm, frm, fr, rightHalf, allowed / 2, depth + 1)
    )
  }

  const fa = call(a)
  const fb = call(b)
  const fm = call((a + b) / 2)
  const whole = simpsonOn(a, b, fa, fm, fb)
  const value = recurse(a, b, fa, fm, fb, whole, tolerance, 0)
  return { value, evaluations, estimate, maxDepthReached }
}

/** The fixed-sample rules, for the lesson's side-by-side comparison. */
export const RULES = {
  trapezoid,
  simpson,
} satisfies Record<string, (f: Integrand, a: number, b: number, n: number) => QuadratureResult>

/**
 * The observed convergence order of a fixed rule, measured by halving the spacing.
 *
 * If the error behaves like h^p then doubling the number of intervals divides the error by
 * 2^p, so p is the base-2 logarithm of the ratio. About 2 for the trapezoid rule, about 4 for
 * Simpson's — and the point of measuring rather than asserting is that both claims have
 * conditions attached, and a function that violates them (a kink, an infinite derivative)
 * shows a lower order immediately.
 */
export function observedQuadratureOrder(
  rule: (f: Integrand, a: number, b: number, intervals: number) => QuadratureResult,
  f: Integrand,
  a: number,
  b: number,
  exact: number,
  intervals = 16,
): number {
  const coarse = Math.abs(rule(f, a, b, intervals).value - exact)
  const fine = Math.abs(rule(f, a, b, intervals * 2).value - exact)
  if (fine === 0 || coarse === 0) return Number.NaN
  return Math.log2(coarse / fine)
}
