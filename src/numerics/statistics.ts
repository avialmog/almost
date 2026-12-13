/**
 * Summary statistics, and the three different ways they mislead.
 *
 * This module is in the numerics directory rather than the applications one because its failures
 * are numerical failures: the textbook variance formula is the cleanest case of catastrophic
 * cancellation there is, and it is still printed in textbooks and still shipped in code.
 *
 * But the more interesting failure here is not arithmetic at all. A summary is a lossy
 * compression of a dataset, and the three numbers everybody quotes — mean, standard deviation,
 * correlation — are compatible with datasets that have nothing in common. Anscombe's quartet
 * at the bottom of this file is the standard demonstration, and the test suite checks that all
 * four sets really do agree to the decimal place claimed rather than taking it on faith.
 *
 * The variance implementations themselves live in `float.ts`, beside the summation routines
 * they are a special case of. This module builds the rest on top of them.
 */

import { varianceWelford } from './float'
import { leastSquares, vandermonde } from './linalg'

export class StatisticsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StatisticsError'
  }
}

function requireValues(values: readonly number[], atLeast: number): void {
  if (values.length < atLeast) {
    throw new StatisticsError(`need at least ${atLeast} values, got ${values.length}`)
  }
}

export interface Summary {
  count: number
  mean: number
  /** Divided by n − 1: the estimate of a population's variance from a sample of it. */
  sampleVariance: number
  /** Divided by n: the variance of the numbers in hand, treated as the whole population. */
  populationVariance: number
  standardDeviation: number
  minimum: number
  maximum: number
}

/**
 * Every summary number in one stable pass.
 *
 * Welford's recurrence, which carries the mean forward and accumulates squared distances from
 * the *running* mean rather than from zero. Nothing large is ever subtracted from anything
 * large, so there is nothing to cancel.
 *
 * The n versus n−1 distinction is kept in the output rather than chosen here, because it is a
 * question about what the numbers are rather than about how to compute them: n−1 when the data
 * is a sample of something bigger, n when the data is everything. Software that picks one and
 * does not say which is the reason the two are so often confused.
 */
export function summarise(values: readonly number[]): Summary {
  requireValues(values, 1)
  let count = 0
  let mean = 0
  let squaredDistance = 0
  let minimum = Number.POSITIVE_INFINITY
  let maximum = Number.NEGATIVE_INFINITY

  for (const value of values) {
    count += 1
    const delta = value - mean
    mean += delta / count
    squaredDistance += delta * (value - mean)
    if (value < minimum) minimum = value
    if (value > maximum) maximum = value
  }

  const populationVariance = squaredDistance / count
  const sampleVariance = count > 1 ? squaredDistance / (count - 1) : Number.NaN
  return {
    count,
    mean,
    sampleVariance,
    populationVariance,
    standardDeviation: Math.sqrt(count > 1 ? sampleVariance : populationVariance),
    minimum,
    maximum,
  }
}

/**
 * How a quantile is defined, of which there is no single answer.
 *
 * A quantile between two data points has to interpolate somehow, and the choice is not a detail:
 * R ships nine definitions, NumPy five, and Excel two under confusingly similar names. The four
 * here are the ones encountered in practice.
 *
 * - `linear` — R type 7, NumPy's default, Excel's PERCENTILE.INC. Position (n−1)p.
 * - `exclusive` — R type 6, Excel's PERCENTILE.EXC. Position (n+1)p, and undefined at the ends.
 * - `nearest` — R type 1. No interpolation: always returns a value that is in the data.
 * - `midpoint` — the average of the two straddling values, whatever the fraction between them.
 *
 * The test suite measures the spread between them on a 20-point set, because the usual reaction
 * to this list is that the difference cannot be large enough to matter.
 */
export type QuantileMethod = 'linear' | 'exclusive' | 'nearest' | 'midpoint'

export function quantile(
  values: readonly number[],
  probability: number,
  method: QuantileMethod = 'linear',
): number {
  requireValues(values, 1)
  if (!(probability >= 0 && probability <= 1)) {
    throw new StatisticsError(`a probability must be between 0 and 1, got ${probability}`)
  }
  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length
  if (n === 1) return sorted[0]!

  // The position in the sorted array, counted from zero, that the quantile sits at. The four
  // definitions differ in this one line and in how the fraction between two positions is used.
  let position: number
  switch (method) {
    case 'exclusive': {
      position = (n + 1) * probability - 1
      // Outside the data the exclusive definition has no answer. Returning the end value would
      // be a guess presented as a result, so the ends are clamped and the test says so.
      if (position < 0) return sorted[0]!
      if (position > n - 1) return sorted[n - 1]!
      break
    }
    default:
      position = (n - 1) * probability
  }

  const below = Math.floor(position)
  const above = Math.min(below + 1, n - 1)
  const fraction = position - below

  switch (method) {
    case 'nearest':
      // Round half up, which is R's type 1 at the midpoint.
      return sorted[fraction < 0.5 ? below : above]!
    case 'midpoint':
      return fraction === 0 ? sorted[below]! : (sorted[below]! + sorted[above]!) / 2
    default:
      // Written as a + f(b − a) rather than (1−f)a + fb: the two are equal in exact arithmetic,
      // and this form returns exactly `a` when f is 0 and exactly `b` when f is 1, which the
      // other does not always do.
      return sorted[below]! + fraction * (sorted[above]! - sorted[below]!)
  }
}

export function median(values: readonly number[], method: QuantileMethod = 'linear'): number {
  return quantile(values, 0.5, method)
}

/**
 * The mean of the data with the most extreme values at each end discarded.
 *
 * The usual answer to an outlier, and worth knowing because it is a dial rather than a switch:
 * at a proportion of 0 it is the mean and at 0.5 it is the median, and everything between is a
 * trade between using all the data and being moved by one bad value.
 */
export function trimmedMean(values: readonly number[], proportion = 0.1): number {
  requireValues(values, 1)
  if (!(proportion >= 0 && proportion < 0.5)) {
    throw new StatisticsError(`the trimmed proportion must be in [0, 0.5), got ${proportion}`)
  }
  const sorted = [...values].sort((a, b) => a - b)
  const cut = Math.floor(sorted.length * proportion)
  const kept = sorted.slice(cut, sorted.length - cut)
  if (kept.length === 0) return median(sorted)
  return kept.reduce((total, value) => total + value, 0) / kept.length
}

/**
 * Covariance the textbook way: E[xy] − E[x]E[y].
 *
 * The same shape as the one-pass variance and the same failure. Kept so the lesson can measure
 * it rather than assert it.
 */
export function covarianceOnePass(xs: readonly number[], ys: readonly number[]): number {
  requirePairs(xs, ys)
  let sumX = 0
  let sumY = 0
  let sumXY = 0
  for (let i = 0; i < xs.length; i++) {
    sumX += xs[i]!
    sumY += ys[i]!
    sumXY += xs[i]! * ys[i]!
  }
  const n = xs.length
  return sumXY / n - (sumX / n) * (sumY / n)
}

/** Covariance by the co-moment recurrence: Welford's method with two variables. */
export function covariance(xs: readonly number[], ys: readonly number[]): number {
  requirePairs(xs, ys)
  let count = 0
  let meanX = 0
  let meanY = 0
  let coMoment = 0
  for (let i = 0; i < xs.length; i++) {
    count += 1
    const deltaX = xs[i]! - meanX
    meanX += deltaX / count
    meanY += (ys[i]! - meanY) / count
    // The asymmetry is deliberate: deltaX is taken before the mean update and the y term after,
    // which is what makes the recurrence exact for the co-moment rather than merely close.
    coMoment += deltaX * (ys[i]! - meanY)
  }
  return count > 1 ? coMoment / (count - 1) : Number.NaN
}

function requirePairs(xs: readonly number[], ys: readonly number[]): void {
  requireValues(xs, 2)
  if (xs.length !== ys.length) {
    throw new StatisticsError(`x and y must be the same length: ${xs.length} and ${ys.length}`)
  }
}

/**
 * Pearson's correlation: covariance divided by both standard deviations.
 *
 * Bounded to [-1, 1] in exact arithmetic, and this returns values marginally outside that range
 * if computed carelessly, so the result is clamped — with the clamp written here rather than
 * hidden, because a correlation of 1.0000000000000002 is a real thing to see and a confusing one.
 */
export function correlation(xs: readonly number[], ys: readonly number[]): number {
  const covXY = covariance(xs, ys)
  const spread = Math.sqrt(varianceWelford(xs) * varianceWelford(ys))
  if (spread === 0) return Number.NaN
  // varianceWelford divides by n and covariance by n − 1, so the ratio needs the correction.
  const n = xs.length
  const scaled = covXY / (spread * (n / (n - 1)))
  return Math.min(1, Math.max(-1, scaled))
}

export interface Line {
  slope: number
  intercept: number
}

/**
 * The least-squares straight line through the points.
 *
 * Solved through the QR least-squares routine from the linear algebra module rather than by the
 * closed formula, for the same reason that module gives: the normal equations square the
 * condition number, and a regression on x values far from zero — years, timestamps, Kelvin — is
 * exactly the case where that matters.
 */
export function regression(xs: readonly number[], ys: readonly number[]): Line {
  requirePairs(xs, ys)
  const [intercept = 0, slope = 0] = leastSquares(vandermonde(xs, 1), ys)
  return { slope, intercept }
}

/**
 * Anscombe's quartet: four datasets that agree on every summary statistic and look nothing alike.
 *
 * Constructed by Frank Anscombe in 1973 to make exactly one point, which no amount of prose makes
 * as well as the four numbers being identical: these share their mean in x and y, their variance
 * in both, their correlation and their regression line, to two decimal places. One is linear with
 * scatter, one is a clean parabola, one is perfectly linear but for a single outlier, and one is a
 * vertical stack at a single x plus one distant point.
 *
 * The y values are quoted as published. The test suite computes the agreement rather than
 * assuming it, which is the only way to notice a typo in a table of forty-four numbers.
 */
export const ANSCOMBE: readonly { name: string; xs: number[]; ys: number[] }[] = [
  {
    name: 'I',
    xs: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5],
    ys: [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68],
  },
  {
    name: 'II',
    xs: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5],
    ys: [9.14, 8.14, 8.74, 8.77, 9.26, 8.1, 6.13, 3.1, 9.13, 7.26, 4.74],
  },
  {
    name: 'III',
    xs: [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5],
    ys: [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73],
  },
  {
    name: 'IV',
    xs: [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8],
    ys: [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.5, 5.56, 7.91, 6.89],
  },
]

/**
 * A dataset with a large mean and a small spread, which is where the textbook formula dies.
 *
 * Not a contrived one: these are plausible sensor readings in a unit with a large offset, which
 * is the ordinary case — Kelvin, Unix timestamps, millivolts about a bias, easting coordinates.
 * The offset is the whole problem, and it is the thing nobody thinks of as data.
 */
export function offsetSample(offset: number, spread: readonly number[]): number[] {
  return spread.map((value) => offset + value)
}
