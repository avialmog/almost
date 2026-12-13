import { describe, expect, it } from 'vitest'

import {
  SamplingError,
  antitheticMonteCarlo,
  buffonNeedle,
  compareAtDimension,
  confidenceInterval,
  dartsForPi,
  exponentialSumIntegral,
  fittedExponent,
  gridIntegral,
  meanBuffonError,
  meanDartError,
  meanIntegrationError,
  mulberry32,
  plainMonteCarlo,
  samplesForError,
  stratifiedMonteCarlo,
} from './montecarlo'

const SIZES = [100, 1_000, 10_000, 100_000, 1_000_000]

describe('π by darts, and the square root that will not go away', () => {
  it('is reproducible from a seed, or it is not a measurement', () => {
    expect(dartsForPi(10_000, 1).estimate).toBe(dartsForPi(10_000, 1).estimate)
    expect(dartsForPi(10_000, 1).estimate).not.toBe(dartsForPi(10_000, 2).estimate)
    const generator = mulberry32(42)
    const first = generator()
    expect(first).toBeGreaterThanOrEqual(0)
    expect(first).toBeLessThan(1)
    expect(mulberry32(42)()).toBe(first)
    expect(() => dartsForPi(0, 1)).toThrow(SamplingError)
  })

  it('buys one digit for every hundredfold increase in work', () => {
    // The mean absolute error over twenty seeds, at five sizes two orders of magnitude apart.
    const errors = SIZES.map((n) => meanDartError(n))
    for (let i = 1; i < errors.length; i += 1) expect(errors[i]!).toBeLessThan(errors[i - 1]!)
    // Ten thousand times more darts for a hundredth of the error: that is the 1/√n law stated as a
    // bill rather than as a formula.
    expect(errors[0]! / errors[4]!).toBeGreaterThan(50)
    expect(errors[0]! / errors[4]!).toBeLessThan(200)
    // And six digits of π would need something close to 10^12 throws.
    expect(samplesForError(errors[4]!, 1_000_000, 1e-6)).toBeGreaterThan(1e11)
    expect(() => samplesForError(1, 10, 0)).toThrow(SamplingError)
  })

  it('and the exponent cannot be measured from one pair of runs', () => {
    // This is the finding, and it corrected what I was going to assert. The theory says −0.5 and I
    // wrote a test expecting each decade to show it. Measured over twenty seeds per size, the
    // per-decade exponents land between about −0.30 and −0.65 — the rate is a statement about the
    // variance of an average, and estimating it needs its own sample size. Only the fit across the
    // whole four orders of magnitude comes back near −0.5.
    const errors = SIZES.map((n) => meanDartError(n))
    const perDecade = errors
      .slice(1)
      .map((error, i) => fittedExponent(SIZES[i]!, errors[i]!, SIZES[i + 1]!, error))
    expect(Math.min(...perDecade)).toBeLessThan(-0.25)
    expect(Math.max(...perDecade)).toBeGreaterThan(-0.7)
    // At least one decade is more than twenty per cent away from the true exponent.
    expect(perDecade.some((slope) => Math.abs(slope + 0.5) > 0.1)).toBe(true)

    const overall = fittedExponent(SIZES[0]!, errors[0]!, SIZES[4]!, errors[4]!)
    expect(overall).toBeGreaterThan(-0.6)
    expect(overall).toBeLessThan(-0.4)
    expect(() => fittedExponent(0, 1, 10, 1)).toThrow(SamplingError)
  })
})

describe('variance reduction, where one kind is worth more than the other', () => {
  const f = (x: number) => Math.exp(x)
  const truth = Math.E - 1

  it('pairs each sample with its mirror for a constant factor of about five', () => {
    // Antithetic variates: u and 1 − u. For a monotone integrand their errors partly cancel, and the
    // gain is the same factor at every n, because the exponent has not changed.
    for (const n of [1_000, 10_000]) {
      const plain = meanIntegrationError(plainMonteCarlo, f, truth, n)
      const paired = meanIntegrationError(antitheticMonteCarlo, f, truth, n)
      expect(plain / paired).toBeGreaterThan(3)
      expect(plain / paired).toBeLessThan(8)
    }
    expect(() => antitheticMonteCarlo(f, 999, 1)).toThrow(SamplingError)
  })

  it('while stratification changes the exponent, and is worth a hundred thousand', () => {
    // The measurement that reframed the section. I expected stratification to be another constant
    // factor, a little better than antithetic. It is 1,000× at n = 1,000 and 100,000× at n = 100,000,
    // because it improves the *rate*: the gain itself grows with n.
    const gains = [1_000, 10_000, 100_000].map(
      (n) =>
        meanIntegrationError(plainMonteCarlo, f, truth, n) /
        meanIntegrationError(stratifiedMonteCarlo, f, truth, n),
    )
    expect(gains[0]!).toBeGreaterThan(300)
    expect(gains[2]!).toBeGreaterThan(10_000)
    expect(gains[2]! / gains[0]!).toBeGreaterThan(20)
    // Which is the division worth keeping: a better constant is an optimisation, a better exponent
    // is a different algorithm. And stratification is barely random — it is a jittered grid, which
    // is also exactly why it inherits the grid's curse of dimensionality.
    expect(stratifiedMonteCarlo(f, 1_000, 1)).toBeCloseTo(truth, 4)
  })
})

describe('the dimension where a grid loses', () => {
  it('is six, for this integrand at ten thousand evaluations', () => {
    // Matched budgets: the grid gets k points per axis for the largest k with k^d ≤ 10,000, and
    // Monte Carlo gets exactly k^d samples. The grid's error grows with d because k collapses —
    // ten points per axis in four dimensions, three in eight — while Monte Carlo's does not depend
    // on d at all.
    const rows = [1, 2, 3, 4, 5, 6, 8].map((d) => compareAtDimension(d))
    expect(rows.slice(0, 5).every((row) => row.winner === 'grid')).toBe(true)
    expect(rows.slice(5).every((row) => row.winner === 'monte carlo')).toBe(true)
    expect(rows[0]!.pointsPerAxis).toBe(10_000)
    expect(rows[5]!.pointsPerAxis).toBe(4)
    expect(rows[6]!.pointsPerAxis).toBe(3)
    // The grid is nine orders of magnitude better in one dimension and three times worse in eight.
    expect(rows[0]!.gridError).toBeLessThan(1e-8)
    expect(rows[6]!.gridError / rows[6]!.monteCarloError).toBeGreaterThan(2)
  })

  it('and the test integral is exact in every dimension, so there is something to compare against', () => {
    expect(exponentialSumIntegral(1)).toBeCloseTo(Math.E - 1, 12)
    expect(exponentialSumIntegral(3)).toBeCloseTo((Math.E - 1) ** 3, 12)
    expect(gridIntegral(1, 10_000)).toBeCloseTo(Math.E - 1, 7)
    expect(() => gridIntegral(10, 10)).toThrow(SamplingError)
    expect(() => gridIntegral(0, 10)).toThrow(SamplingError)
  })
})

describe('Buffon’s needle, which is worse than the darts twice over', () => {
  it('estimates π and is measurably less accurate at the same cost', () => {
    expect(buffonNeedle(1_000_000, 12_345)).toBeCloseTo(Math.PI, 2)
    // Measured: 1.6e-3 against 1.3e-3 at a million throws. The estimator is 2n/hits, and the
    // relative error of a ratio is larger than that of a mean.
    expect(meanBuffonError(1_000_000)).toBeGreaterThan(meanDartError(1_000_000))
    expect(() => buffonNeedle(0, 1)).toThrow(SamplingError)
  })

  it('and has no answer at all when nothing is hit', () => {
    // The structural fault rather than the statistical one: the estimator divides by a count that
    // can be zero. Returning NaN is the honest report; returning Infinity would be a division by
    // zero dressed as a measurement.
    expect(buffonNeedle(1, 4)).toSatisfy((value: number) => Number.isNaN(value) || value === 2)
    let missed = 0
    for (let seed = 1; seed <= 200; seed += 1) if (Number.isNaN(buffonNeedle(1, seed))) missed += 1
    expect(missed).toBeGreaterThan(0)
  })
})

describe('saying how uncertain the answer is', () => {
  it('reports a standard error, without which the estimate is not a result', () => {
    const samples = Array.from({ length: 50 }, (_, i) => dartsForPi(10_000, (i + 1) * 7919).estimate)
    const interval = confidenceInterval(samples)
    expect(interval.mean).toBeCloseTo(Math.PI, 2)
    expect(interval.standardError).toBeGreaterThan(0)
    expect(interval.low).toBeLessThan(Math.PI)
    expect(interval.high).toBeGreaterThan(Math.PI)
    // The interval is the part that says the estimate is a draw rather than a number.
    expect(interval.high - interval.low).toBeGreaterThan(1e-4)
    expect(() => confidenceInterval([1])).toThrow(SamplingError)
  })
})
