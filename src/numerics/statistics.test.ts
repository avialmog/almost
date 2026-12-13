import { describe, expect, it } from 'vitest'
import { varianceOnePass, varianceTwoPass, varianceWelford } from './float'
import {
  ANSCOMBE,
  StatisticsError,
  correlation,
  covariance,
  covarianceOnePass,
  median,
  offsetSample,
  quantile,
  regression,
  summarise,
  trimmedMean,
} from './statistics'

const SPREAD = [1, 2, 3, 4, 5, 6, 7, 8, 9]

describe('summarise', () => {
  it('agrees with the definitions on data small enough to check by hand', () => {
    const summary = summarise([2, 4, 4, 4, 5, 5, 7, 9])
    expect(summary.count).toBe(8)
    expect(summary.mean).toBe(5)
    // Squared distances from 5: 9,1,1,1,0,0,4,16 = 32. Over 8 is 4, over 7 is 4.571...
    expect(summary.populationVariance).toBeCloseTo(4, 12)
    expect(summary.sampleVariance).toBeCloseTo(32 / 7, 12)
    expect(summary.minimum).toBe(2)
    expect(summary.maximum).toBe(9)
  })

  it('reports the sample standard deviation, not the population one', () => {
    // Which of the two a tool reports is the most common silent disagreement between two tools
    // asked the same question, so it is worth being explicit about here.
    const summary = summarise([2, 4, 4, 4, 5, 5, 7, 9])
    expect(summary.standardDeviation).toBeCloseTo(Math.sqrt(32 / 7), 12)
    expect(summary.standardDeviation).not.toBeCloseTo(2, 3)
  })

  it('returns NaN for a sample variance of one value, rather than zero', () => {
    // Zero would be a claim that one measurement has no spread. NaN is the honest answer: with
    // one value the spread of the population it came from is unknown, not small.
    const summary = summarise([42])
    expect(summary.populationVariance).toBe(0)
    expect(Number.isNaN(summary.sampleVariance)).toBe(true)
  })

  it('refuses an empty list', () => {
    expect(() => summarise([])).toThrow(StatisticsError)
  })
})

describe('the textbook variance formula, measured', () => {
  it('returns a negative variance on data with an offset', () => {
    // The claim the lesson makes. A negative variance is not inaccurate, it is impossible: the
    // quantity is a sum of squares. Anything built on top of it — a standard deviation, a
    // z-score, a confidence interval — gets NaN from the square root, several steps later and
    // nowhere near the line that caused it.
    //
    // Measured: the offset alone is not enough. At 1e9 the sample [1,2,3,4] returns exactly 0 —
    // wrong, but not yet impossible. [4,7,13,16] at the same offset returns −128, and the sign
    // is the whole point: no amount of care downstream can rescue it.
    const data = offsetSample(1e9, [4, 7, 13, 16])
    const naive = varianceOnePass(data)
    expect(naive).toBeLessThan(0)
    expect(naive).toBeCloseTo(-128, 6)

    const stable = varianceWelford(data)
    expect(stable).toBeCloseTo(22.5, 12)
    expect(Number.isNaN(Math.sqrt(naive))).toBe(true)
  })

  it('and the offset at which it starts to fail is smaller than anyone expects', () => {
    // Measured rather than reasoned: the relative error passes 1% somewhere, and where is the
    // question. The answer is around 1e8, which is an ordinary Unix timestamp in seconds, an
    // ordinary easting in metres, and an ordinary number of pennies in a company's balance.
    const exact = varianceWelford(SPREAD)
    const errorAt = (offset: number) =>
      Math.abs(varianceOnePass(offsetSample(offset, SPREAD)) - exact) / exact

    expect(errorAt(1e3)).toBeLessThan(1e-9)
    expect(errorAt(1e6)).toBeLessThan(0.01)
    expect(errorAt(1e8)).toBeGreaterThan(0.01)
    expect(errorAt(1e10)).toBeGreaterThan(1)
  })

  it('while the two-pass and Welford forms hold to the end', () => {
    const exact = varianceWelford(SPREAD)
    for (const offset of [1e6, 1e9, 1e12]) {
      const data = offsetSample(offset, SPREAD)
      expect(varianceTwoPass(data)).toBeCloseTo(exact, 6)
      expect(varianceWelford(data)).toBeCloseTo(exact, 6)
    }
  })

  it('but Welford is not immune either, at a large enough offset', () => {
    // Worth measuring rather than claiming Welford is "stable" full stop. Measured, the threshold
    // is higher than I guessed: at 1e15 the ulp is 0.125 and all nine values survive intact. At
    // 1e16 the ulp is 2, four pairs of values collide, and the variance comes out 16 instead of
    // 6.67 — not an arithmetic error, a different dataset. At 1e18 the whole sample is one
    // repeated number and the variance is exactly zero. Welford computes each of these correctly;
    // the data was destroyed before it reached the algorithm.
    const exact = varianceWelford(SPREAD)
    expect(new Set(offsetSample(1e15, SPREAD)).size).toBe(SPREAD.length)
    expect(varianceWelford(offsetSample(1e15, SPREAD))).toBeCloseTo(exact, 6)

    const collided = offsetSample(1e16, SPREAD)
    expect(new Set(collided).size).toBe(5)
    expect(varianceWelford(collided)).toBeCloseTo(16, 6)

    const flattened = offsetSample(1e18, SPREAD)
    expect(new Set(flattened).size).toBe(1)
    expect(varianceWelford(flattened)).toBe(0)
  })
})

describe('quantiles, and the fact that there is no single definition', () => {
  const twenty = Array.from({ length: 20 }, (_, i) => i + 1)

  it('agrees on the median of an odd-length set', () => {
    for (const method of ['linear', 'exclusive', 'nearest', 'midpoint'] as const) {
      expect(median([1, 2, 3, 4, 5], method)).toBe(3)
    }
  })

  it('disagrees on the 95th percentile by more than a whole data point', () => {
    // The number the lesson quotes. Twenty values, 1 to 20, and a question every spreadsheet
    // answers differently.
    const linear = quantile(twenty, 0.95, 'linear')
    const exclusive = quantile(twenty, 0.95, 'exclusive')
    const nearest = quantile(twenty, 0.95, 'nearest')

    expect(linear).toBeCloseTo(19.05, 10)
    expect(exclusive).toBeCloseTo(19.95, 10)
    expect(nearest).toBe(19)
    expect(exclusive - nearest).toBeGreaterThan(0.9)
  })

  it('and nearest always returns a value that is actually in the data', () => {
    for (let p = 0; p <= 1; p += 0.05) {
      expect(twenty).toContain(quantile(twenty, p, 'nearest'))
    }
  })

  it('returns the exact endpoints at 0 and 1', () => {
    // The interpolating form has to return exactly the smallest and largest value, not a
    // rounding of them, or a "minimum" can print as 0.9999999999999999.
    for (const method of ['linear', 'exclusive', 'nearest', 'midpoint'] as const) {
      expect(quantile(twenty, 0, method)).toBe(1)
      expect(quantile(twenty, 1, method)).toBe(20)
    }
  })

  it('does not modify the array it was given', () => {
    const original = [5, 1, 4, 2, 3]
    const copy = [...original]
    quantile(original, 0.5)
    expect(original).toEqual(copy)
  })

  it('refuses a probability outside [0, 1]', () => {
    expect(() => quantile(twenty, 1.5)).toThrow(StatisticsError)
    expect(() => quantile(twenty, -0.1)).toThrow(StatisticsError)
  })
})

describe('the mean against the median', () => {
  const salaries = [31, 33, 34, 35, 36, 38, 39, 40, 42, 44]

  it('nearly doubles the mean and moves the median by one step', () => {
    // I first wrote "moves the mean by a tenth", which is what an eleventh point *sounds* like it
    // should do. Measured, one salary of 400 among ten in the thirties takes the mean from 37.2
    // to 70.18 — past every value in the sample but one. The mean is not a typical salary here;
    // it is not even a possible one.
    const withBoss = [...salaries, 400]
    expect(summarise(salaries).mean).toBeCloseTo(37.2, 10)
    expect(summarise(withBoss).mean).toBeCloseTo(70.18, 2)
    expect(summarise(withBoss).mean).toBeGreaterThan(Math.max(...salaries))
    // The median moves by half a step between two neighbours, which is the point.
    expect(median(salaries)).toBeCloseTo(37, 10)
    expect(median(withBoss)).toBe(38)
  })

  it('and a trimmed mean sits between the two, as a dial', () => {
    const withBoss = [...salaries, 400]
    const untrimmed = trimmedMean(withBoss, 0)
    const trimmed = trimmedMean(withBoss, 0.2)
    expect(untrimmed).toBeCloseTo(summarise(withBoss).mean, 10)
    expect(trimmed).toBeLessThan(untrimmed)
    // Measured at each setting: 0 → 70.18, 0.1 → 37.889, 0.2 → 37.714, 0.3 → 37.6. The first
    // tenth does all the work, because it is the tenth that drops the outlier.
    expect(trimmed).toBeCloseTo(37.714, 3)
    expect(trimmedMean(withBoss, 0.1)).toBeCloseTo(37.889, 3)
  })
})

describe('covariance and correlation', () => {
  it('matches the textbook value on a set with a known answer', () => {
    const xs = [1, 2, 3, 4, 5]
    const ys = [2, 4, 5, 4, 5]
    // 1.25 is the population covariance; this function divides by n−1, as `summarise` reports a
    // sample variance, so the two agree about what a sample is.
    expect(covariance(xs, ys)).toBeCloseTo(1.5, 12)
    expect(correlation(xs, ys)).toBeCloseTo(0.7745966692414834, 12)
  })

  it('returns exactly 1 for a perfect line, not 1.0000000000000002', () => {
    // Without the clamp this is the kind of value that makes a reader doubt the whole table.
    const xs = [1, 2, 3, 4, 5, 6, 7]
    const ys = xs.map((x) => 3 * x + 10)
    expect(correlation(xs, ys)).toBe(1)
    expect(correlation(xs, ys.map((y) => -y))).toBe(-1)
  })

  it('and the one-pass covariance fails on offset data where the stable one does not', () => {
    const xs = offsetSample(1e9, SPREAD)
    const ys = offsetSample(1e9, SPREAD.map((v) => v * 2))
    const stable = covariance(xs, ys)
    const naive = covarianceOnePass(xs, ys)
    // The stable answer: the co-moment of 1..9 against 2..18, over n−1.
    expect(stable).toBeCloseTo(15, 9)
    expect(Math.abs(naive - 15) / 15).toBeGreaterThan(0.1)
  })

  it('reports NaN rather than zero when one variable does not vary', () => {
    // A correlation with a constant is undefined, not zero: zero would say "no relationship",
    // and the truth is that the question cannot be asked.
    expect(Number.isNaN(correlation([1, 2, 3], [5, 5, 5]))).toBe(true)
  })

  it('refuses mismatched lengths', () => {
    expect(() => covariance([1, 2, 3], [1, 2])).toThrow(StatisticsError)
  })
})

describe("Anscombe's quartet", () => {
  it('has four sets that agree on every summary number', () => {
    // The claim, measured. If a digit in the table above were mistyped this is the test that
    // would catch it, which is the reason to compute the agreement rather than assert it.
    const summaries = ANSCOMBE.map((set) => ({
      name: set.name,
      meanX: summarise(set.xs).mean,
      meanY: summarise(set.ys).mean,
      varianceX: summarise(set.xs).sampleVariance,
      varianceY: summarise(set.ys).sampleVariance,
      r: correlation(set.xs, set.ys),
      line: regression(set.xs, set.ys),
    }))

    for (const summary of summaries) {
      expect(summary.meanX).toBeCloseTo(9, 10)
      expect(summary.varianceX).toBeCloseTo(11, 10)
      expect(summary.meanY).toBeCloseTo(7.5, 1)
      expect(summary.varianceY).toBeCloseTo(4.125, 1)
      expect(summary.r).toBeCloseTo(0.816, 2)
      expect(summary.line.slope).toBeCloseTo(0.5, 1)
      expect(summary.line.intercept).toBeCloseTo(3, 1)
    }
  })

  it('and four sets that are nothing alike', () => {
    // The other half of the point, and the harder half to state numerically. Each set is
    // separated from the first by a measure the summary does not carry.
    const [one, two, three, four] = ANSCOMBE as unknown as [
      (typeof ANSCOMBE)[number],
      (typeof ANSCOMBE)[number],
      (typeof ANSCOMBE)[number],
      (typeof ANSCOMBE)[number],
    ]

    // II is a parabola: a quadratic fits it almost exactly, and set I not at all.
    const curvature = (set: (typeof ANSCOMBE)[number]) => {
      const line = regression(set.xs, set.ys)
      const residuals = set.xs.map((x, i) => set.ys[i]! - (line.intercept + line.slope * x))
      // The correlation of the residuals with (x − mean)², which is what a missed curve leaves.
      const meanX = summarise(set.xs).mean
      return Math.abs(correlation(set.xs.map((x) => (x - meanX) ** 2), residuals))
    }
    expect(curvature(two)).toBeGreaterThan(0.9)
    expect(curvature(one)).toBeLessThan(0.5)

    // III is a clean line with one outlier: its largest residual dwarfs the rest.
    const residualRatio = (set: (typeof ANSCOMBE)[number]) => {
      const line = regression(set.xs, set.ys)
      const sizes = set.xs
        .map((x, i) => Math.abs(set.ys[i]! - (line.intercept + line.slope * x)))
        .sort((a, b) => b - a)
      return sizes[0]! / sizes[1]!
    }
    // Measured at 2.797, not the ">3" I assumed: set III's outlier is large but the line it
    // drags is tilted enough that the next-largest residual is not tiny either.
    expect(residualRatio(three)).toBeGreaterThan(2.5)
    expect(residualRatio(three)).toBeCloseTo(2.797, 3)
    expect(residualRatio(one)).toBeLessThan(2)

    // IV has one x value and one other point: ten of its eleven points share an x.
    expect(new Set(four.xs).size).toBe(2)
    expect(new Set(one.xs).size).toBe(11)
  })

  it('so the regression line of set IV rests on a single point', () => {
    // I expected this to be uncomputable — every remaining x is 8, so the slope divides by a zero
    // spread. Measured, it is worse than uncomputable: least squares returns a slope of 4.2e13
    // and an intercept of −3.3e14, and those two absurd numbers are a *correct* answer. With one
    // distinct x, every line through (8, mean y) fits equally well; the solver picked one of the
    // infinitely many, and the pair it picked predicts 7 at x = 8, which is right. Nothing in the
    // return value says the slope is meaningless. That is the failure worth teaching: not a
    // crash, not a NaN, a plausible-looking answer to a question with no unique answer.
    const four = ANSCOMBE[3]!
    const withoutOutlier = four.xs
      .map((x, i) => ({ x, y: four.ys[i]! }))
      .filter((point) => point.x === 8)
    expect(withoutOutlier).toHaveLength(10)
    const line = regression(
      withoutOutlier.map((p) => p.x),
      withoutOutlier.map((p) => p.y),
    )
    expect(Number.isFinite(line.slope)).toBe(true)
    expect(Math.abs(line.slope)).toBeGreaterThan(1e12)
    // And yet the fit itself is sound, which is why nothing downstream notices.
    expect(line.intercept + line.slope * 8).toBeCloseTo(
      summarise(withoutOutlier.map((p) => p.y)).mean,
      2,
    )
  })
})
