import { describe, expect, it } from 'vitest'

import {
  MeanError,
  annualisedReturn,
  arithmeticMean,
  averageSpeed,
  averageSpeedEqualDistance,
  averageSpeedEqualTime,
  compoundAnnualGrowthRate,
  compoundAnnualGrowthRateDirect,
  geometricMean,
  geometricMeanDirect,
  harmonicMean,
  realisedReturn,
  volatilityDrag,
} from './means'

describe('HM ≤ GM ≤ AM, and the size of the gap', () => {
  it('holds on every positive sample, with equality only when the values agree', () => {
    const samples = [[1, 1, 1], [1, 2, 4], [1, 10, 100], [0.5, 2], [100, 101], [3, 3, 3, 3]]
    for (const values of samples) {
      const hm = harmonicMean(values)
      const gm = geometricMean(values)
      const am = arithmeticMean(values)
      expect(hm).toBeLessThanOrEqual(gm + 1e-12)
      expect(gm).toBeLessThanOrEqual(am + 1e-12)
      const identical = new Set(values).size === 1
      expect(Math.abs(am - gm) < 1e-12).toBe(identical)
    }
  })

  it('and the gap is driven by spread, not by magnitude', () => {
    // Two values an order of magnitude apart and two values one apart, at the same scale. The
    // arithmetic mean of [1, 10, 100] is 37 against a geometric mean of 10 — not a few per cent
    // out, a factor of 3.7. For [100, 101] the two agree to five decimal places.
    expect(arithmeticMean([1, 10, 100]) / geometricMean([1, 10, 100])).toBeCloseTo(3.7, 10)
    expect(arithmeticMean([100, 101]) / geometricMean([100, 101])).toBeCloseTo(1.000012, 6)
    expect(geometricMean([1, 10, 100])).toBeCloseTo(10, 12)
    expect(harmonicMean([1, 10, 100])).toBeCloseTo(2.702703, 6)
  })

  it('refuses the values on which they are undefined', () => {
    expect(() => arithmeticMean([])).toThrow(MeanError)
    expect(() => geometricMean([1, 0, 3])).toThrow(MeanError)
    expect(() => geometricMean([1, -2])).toThrow(MeanError)
    expect(() => harmonicMean([])).toThrow(MeanError)
  })
})

describe('the geometric mean through logs rather than a product', () => {
  it('survives a product that overflows a double', () => {
    // Two hundred values of 1e200. Their product is 1e40000, which is Infinity, and Infinity^(1/200)
    // is Infinity. The answer is 1e200 and the direct route cannot reach it.
    const large = Array.from({ length: 200 }, () => 1e200)
    expect(geometricMeanDirect(large)).toBe(Number.POSITIVE_INFINITY)
    expect(geometricMean(large)).toBeCloseTo(1e200, -190)
    expect(geometricMean(large) / 1e200).toBeCloseTo(1, 10)
  })

  it('and one that underflows to zero', () => {
    // The worse half, because it does not look like a failure: a portfolio average return of
    // exactly −100%, reported with no error and no warning.
    const small = Array.from({ length: 200 }, () => 1e-200)
    expect(geometricMeanDirect(small)).toBe(0)
    expect(geometricMean(small) / 1e-200).toBeCloseTo(1, 10)
  })

  it('and agrees with the direct form where the direct form works', () => {
    const returns = Array.from({ length: 400 }, (_, i) => 1 + (i % 2 === 0 ? 0.02 : -0.019))
    expect(geometricMean(returns)).toBeCloseTo(geometricMeanDirect(returns), 10)
  })
})

describe('the return a brochure prints and the one an investor receives', () => {
  it('differ by a quarter of the money at ±50%', () => {
    // The clearest case in the collection. Up 50%, then down 50%: the arithmetic average return is
    // exactly zero and the investor has exactly three quarters of their money.
    const swing = [0.5, -0.5]
    expect(arithmeticMean(swing)).toBe(0)
    expect(realisedReturn(swing)).toBeCloseTo(-0.25, 12)
    expect(annualisedReturn(swing)).toBeCloseTo(-0.1339746, 7)
    expect(volatilityDrag(swing)).toBeCloseTo(0.1339746, 7)
  })

  it('and the drag follows σ²/2 closely while the swings are small', () => {
    // Measured against the second-order estimate at four amplitudes. At ±1% the two agree to eight
    // decimal places; at ±50% the estimate of 0.125 is 7% away from the actual 0.134. The rule of
    // thumb is a rule of thumb, and it is a good one precisely where the drag is too small to
    // notice.
    const rows = [0.01, 0.1, 0.2, 0.5].map((amplitude) => {
      const returns = [amplitude, -amplitude]
      return {
        amplitude,
        drag: volatilityDrag(returns),
        estimate: amplitude ** 2 / 2,
      }
    })
    expect(rows[0]!.drag).toBeCloseTo(rows[0]!.estimate, 8)
    expect(rows[1]!.drag).toBeCloseTo(rows[1]!.estimate, 4)
    expect(Math.abs(rows[3]!.drag - rows[3]!.estimate) / rows[3]!.drag).toBeGreaterThan(0.06)
    for (const row of rows) expect(row.drag).toBeGreaterThan(0)
  })

  it('and a two-year boom followed by a two-year bust averages +10% and loses half', () => {
    // +80%, +80%, −60%, −60%. The arithmetic average is +10% a year. The money is down 48.2%.
    const cycle = [0.8, 0.8, -0.6, -0.6]
    expect(arithmeticMean(cycle)).toBeCloseTo(0.1, 12)
    expect(realisedReturn(cycle)).toBeCloseTo(-0.4816, 10)
    expect(annualisedReturn(cycle)).toBeCloseTo(-0.151472, 6)
  })

  it('and agree exactly when every return is the same', () => {
    // The equality case, which is also the only case in which quoting an average return is honest.
    expect(annualisedReturn([0.3, 0.3])).toBeCloseTo(0.3, 12)
    expect(volatilityDrag([0.3, 0.3])).toBeCloseTo(0, 12)
    expect(realisedReturn([0.3, 0.3])).toBeCloseTo(0.69, 12)
  })

  it('refuses a sequence that ends in nothing', () => {
    expect(() => realisedReturn([0.1, -1])).toThrow(MeanError)
    expect(() => annualisedReturn([])).toThrow(MeanError)
  })
})

describe('average speed, where the right mean depends on what is held fixed', () => {
  it('is 40 over equal distances and 45 over equal times', () => {
    // 60 km/h out and 30 km/h back. Both answers are correct; they answer different questions, and
    // only one of them is the question anybody asks.
    expect(averageSpeedEqualDistance([60, 30])).toBe(40)
    expect(averageSpeedEqualTime([60, 30])).toBe(45)
    expect(averageSpeed([60, 60], [60, 30])).toBe(40)
    expect(averageSpeed([60, 30], [60, 30])).toBe(45)
  })

  it('and neither is right when the legs are unequal', () => {
    // 60 km out at 60 and 120 km back at 30: one hour plus four hours for 180 km, which is 36. The
    // harmonic mean says 40 and the arithmetic mean says 45, and the correct answer is outside
    // both — total distance over total time has no competitors.
    expect(averageSpeed([60, 120], [60, 30])).toBe(36)
    expect(averageSpeedEqualDistance([60, 30])).toBeGreaterThan(36)
  })

  it('and the second lap cannot save the first, at any speed', () => {
    // The classic puzzle, as a limit. One lap at 30 km/h, and you want 60 km/h over two laps: the
    // first lap has already used the entire time budget. At a second-lap speed of 1e9 the average
    // is 59.9999982 and at 1e15 it is 59.9999999999982. It approaches 60 and never arrives, which
    // is what "impossible" looks like when you compute it instead of arguing about it.
    expect(averageSpeedEqualDistance([30, 1e9])).toBeLessThan(60)
    expect(averageSpeedEqualDistance([30, 1e15])).toBeLessThan(60)
    expect(averageSpeedEqualDistance([30, 1e9])).toBeCloseTo(59.9999982, 6)
    expect(averageSpeedEqualDistance([30, 1e15])).toBeCloseTo(60, 11)
    expect(averageSpeedEqualDistance([30, 1e15])).not.toBe(60)
  })

  it('refuses a journey it cannot average', () => {
    expect(() => averageSpeed([1, 2], [60])).toThrow(MeanError)
    expect(() => averageSpeed([1], [0])).toThrow(MeanError)
    expect(() => averageSpeed([0], [60])).toThrow(MeanError)
    expect(() => averageSpeed([-1, 2], [60, 30])).toThrow(MeanError)
  })
})

describe('compound growth rates, and the division that happens too early', () => {
  it('recovers the end value it was derived from', () => {
    const rate = compoundAnnualGrowthRate(100, 200, 10)
    expect(rate).toBeCloseTo(0.071773462536, 12)
    expect(100 * (1 + rate) ** 10).toBeCloseTo(200, 10)
  })

  it('and keeps every digit of a small growth that the direct form loses', () => {
    // 1e9 growing to 1e9 + 1 is a growth of exactly 1e-9. The direct form computes end/start first,
    // which rounds, and reports 1.0000000827e-9 — wrong in the eighth digit before the power is
    // even taken. At 1e12 the direct form is out by 8.9e-5 relative, and at 1e15 by 11 per cent.
    expect(compoundAnnualGrowthRate(1e9, 1e9 + 1, 1)).toBe(1e-9)
    expect(compoundAnnualGrowthRateDirect(1e9, 1e9 + 1, 1)).toBeCloseTo(1.0000000827e-9, 18)

    const relative = (start: number, end: number) => {
      const good = compoundAnnualGrowthRate(start, end, 1)
      return Math.abs(compoundAnnualGrowthRateDirect(start, end, 1) - good) / good
    }
    expect(relative(1e9, 1e9 + 1)).toBeCloseTo(8.27e-8, 9)
    expect(relative(1e12, 1e12 + 1)).toBeCloseTo(8.89e-5, 6)
    expect(relative(1e15, 1e15 + 1)).toBeGreaterThan(0.1)
  })

  it('and agrees with the direct form at ordinary sizes, to the last digit', () => {
    // The other half, again: where the ratio is not near 1, the two forms are the same calculation.
    const a = compoundAnnualGrowthRate(100, 200, 10)
    const b = compoundAnnualGrowthRateDirect(100, 200, 10)
    expect(Math.abs(a - b) / a).toBeLessThan(1e-15)
  })

  it('refuses the inputs on which a growth rate is not defined', () => {
    expect(() => compoundAnnualGrowthRate(0, 100, 10)).toThrow(MeanError)
    expect(() => compoundAnnualGrowthRate(100, -5, 10)).toThrow(MeanError)
    expect(() => compoundAnnualGrowthRate(100, 200, 0)).toThrow(MeanError)
  })
})
