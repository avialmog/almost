/**
 * Three averages, and the question each of them answers.
 *
 * "Average" is not one operation. The arithmetic mean answers *what total would give the same
 * sum*; the geometric mean answers *what rate would give the same product*; the harmonic mean
 * answers *what rate would take the same time*. Using one where another belongs is not a
 * precision problem and no amount of floating-point care touches it — the answer is wrong by
 * whole per cent, and it is wrong in a direction that always flatters the result.
 *
 * The inequality HM ≤ GM ≤ AM holds for any positive data, with equality only when every value
 * is identical. So reaching for the arithmetic mean out of habit does not produce a random
 * error: it produces an overestimate, every time, by an amount that grows with the spread.
 */

export class MeanError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MeanError'
  }
}

function requirePositive(values: readonly number[], what: string): void {
  if (values.length === 0) throw new MeanError(`${what} of an empty list is not defined`)
  if (values.some((v) => v <= 0)) throw new MeanError(`${what} needs strictly positive values`)
}

/** The sum, divided by the count. The one everybody means by "average". */
export function arithmeticMean(values: readonly number[]): number {
  if (values.length === 0) throw new MeanError('the mean of an empty list is not defined')
  return values.reduce((a, b) => a + b, 0) / values.length
}

/**
 * The nth root of the product — computed through logarithms, which is not an optimisation.
 *
 * The direct product of a hundred daily returns near 1 is fine; the direct product of a hundred
 * monthly figures in the thousands overflows a double at about 10^308, and of a hundred figures
 * below 1 underflows to zero, at which point the nth root of 0 is 0 and the average return on a
 * portfolio is reported as −100%. Summing logs keeps every term the size of a log.
 */
export function geometricMean(values: readonly number[]): number {
  requirePositive(values, 'the geometric mean')
  let sum = 0
  for (const value of values) sum += Math.log(value)
  return Math.exp(sum / values.length)
}

/** The geometric mean by the direct product, kept so the lesson can overflow it. */
export function geometricMeanDirect(values: readonly number[]): number {
  requirePositive(values, 'the geometric mean')
  let product = 1
  for (const value of values) product *= value
  return product ** (1 / values.length)
}

/**
 * The reciprocal of the mean of the reciprocals.
 *
 * The average for rates measured per unit of something you spend a fixed amount of: kilometres
 * per hour over a fixed distance, price per share over a fixed budget, parts per hour over a
 * fixed batch.
 */
export function harmonicMean(values: readonly number[]): number {
  requirePositive(values, 'the harmonic mean')
  let sum = 0
  for (const value of values) sum += 1 / value
  return values.length / sum
}

/**
 * The compound annual growth rate implied by a start value, an end value and a span.
 *
 * The geometric mean wearing a finance hat: `(end/start)^(1/years) − 1`.
 *
 * Written through `log1p` of the *relative change*, not `log` of the ratio. My first version used
 * the ratio, and measuring it showed why that is not enough: for 1e9 growing to 1e9 + 1, the
 * division `end/start` has already rounded before any logarithm sees it, and the answer comes out
 * 1.0000000827e-9 where the exact value is 1e-9 — wrong in the eighth digit. Forming
 * `(end − start)/start` first keeps the subtraction exact, and `log1p` then never forms 1 + x.
 */
export function compoundAnnualGrowthRate(start: number, end: number, years: number): number {
  if (start <= 0) throw new MeanError('a growth rate needs a positive starting value')
  if (end <= 0) throw new MeanError('a growth rate needs a positive ending value')
  if (years <= 0) throw new MeanError('a growth rate needs a positive span')
  return Math.expm1(Math.log1p((end - start) / start) / years)
}

/** The same rate by the direct ratio-and-power route, kept so the lesson can compare them. */
export function compoundAnnualGrowthRateDirect(start: number, end: number, years: number): number {
  if (start <= 0 || end <= 0 || years <= 0) throw new MeanError('a growth rate needs positives')
  return (end / start) ** (1 / years) - 1
}

/**
 * The value a sequence of returns actually multiplies to, minus one.
 *
 * `returns` are fractions: 0.5 for +50%, −0.2 for −20%. This is the number an investor receives,
 * and `arithmeticMean(returns)` is the number a brochure prints. They are never equal unless
 * every return is the same, and the gap is always in the brochure's favour.
 */
export function realisedReturn(returns: readonly number[]): number {
  if (returns.length === 0) throw new MeanError('no returns to compound')
  if (returns.some((r) => r <= -1)) throw new MeanError('a return of −100% ends the sequence')
  let logSum = 0
  for (const r of returns) logSum += Math.log1p(r)
  return Math.expm1(logSum)
}

/** The per-period return that would have produced the same final value: the geometric average. */
export function annualisedReturn(returns: readonly number[]): number {
  if (returns.length === 0) throw new MeanError('no returns to compound')
  if (returns.some((r) => r <= -1)) throw new MeanError('a return of −100% ends the sequence')
  let logSum = 0
  for (const r of returns) logSum += Math.log1p(r)
  return Math.expm1(logSum / returns.length)
}

/**
 * The gap between the arithmetic average of returns and the one actually earned.
 *
 * Known in the trade as volatility drag. To second order it is σ²/2, so it grows with the square
 * of the variability: a portfolio that alternates ±1% a month loses almost nothing to it, and one
 * that alternates ±50% loses a quarter of its value while averaging zero.
 */
export function volatilityDrag(returns: readonly number[]): number {
  return arithmeticMean(returns) - annualisedReturn(returns)
}

/**
 * The average speed over legs of equal distance.
 *
 * The textbook trap, and the reason the harmonic mean has a name: sixty kilometres out at 60 km/h
 * and back at 30 km/h is not an average of 45. The hour out and the two hours back cover 120 km
 * in three hours, which is 40.
 */
export function averageSpeedEqualDistance(speeds: readonly number[]): number {
  return harmonicMean(speeds)
}

/** The average speed over legs of equal *duration*, where the arithmetic mean is correct. */
export function averageSpeedEqualTime(speeds: readonly number[]): number {
  return arithmeticMean(speeds)
}

/**
 * The genuinely correct average speed: total distance over total time.
 *
 * Both of the functions above are special cases of this one, and both are only correct under
 * their stated assumption. This is the version with no assumption, and the one to reach for when
 * the legs are neither equal in distance nor equal in time.
 */
export function averageSpeed(distances: readonly number[], speeds: readonly number[]): number {
  if (distances.length !== speeds.length) throw new MeanError('one speed per leg, please')
  requirePositive(speeds, 'an average speed')
  let distance = 0
  let time = 0
  for (const [i, leg] of distances.entries()) {
    if (leg < 0) throw new MeanError('a negative distance is not a leg')
    distance += leg
    time += leg / speeds[i]!
  }
  if (time === 0) throw new MeanError('a journey of no distance has no average speed')
  return distance / time
}
