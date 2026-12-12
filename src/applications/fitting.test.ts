import { describe, expect, it } from 'vitest'
import {
  FitError,
  evaluatePolynomial,
  exponentialDecay,
  fitExponentialByLogs,
  fitNonlinear,
  fitNonlinearMultiStart,
  fitPolynomial,
  gaussianPeak,
  saturating,
  sinusoid,
  syntheticData,
} from './fitting'

describe('a model linear in its parameters has a formula, so use it', () => {
  it('recovers a line from exact data', () => {
    const data = [0, 1, 2, 3, 4].map((x) => ({ x, y: 3 * x - 2 }))
    const fit = fitPolynomial(data, 1)
    expect(fit.route).toBe('linear-exact')
    expect(fit.parameters[0]!).toBeCloseTo(-2, 10)
    expect(fit.parameters[1]!).toBeCloseTo(3, 10)
    expect(fit.residualSumOfSquares).toBeCloseTo(0, 12)
    expect(fit.rSquared).toBeCloseTo(1, 12)
  })

  it('needs no starting guess and no iterations', () => {
    const data = syntheticData((p, x) => p[0]! + p[1]! * x, [5, -1], [0, 1, 2, 3, 4], 0.1)
    expect(fitPolynomial(data, 1).evaluations).toBe(0)
  })

  it('fits a curve, because "linear in its parameters" is not "a straight line"', () => {
    const data = [-2, -1, 0, 1, 2, 3].map((x) => ({ x, y: 2 * x * x - x + 7 }))
    const fit = fitPolynomial(data, 2)
    expect(fit.parameters[2]!).toBeCloseTo(2, 9)
    expect(fit.residualSumOfSquares).toBeCloseTo(0, 10)
  })

  it('is robust to noise, and reports how much is left over', () => {
    const xs = Array.from({ length: 40 }, (_, i) => i / 4)
    const data = syntheticData((p, x) => p[0]! + p[1]! * x, [1, 2], xs, 0.4, 7)
    const fit = fitPolynomial(data, 1)
    expect(fit.parameters[1]!).toBeCloseTo(2, 1)
    // The standard error should be close to the noise's own spread, not to zero.
    expect(fit.standardError).toBeGreaterThan(0.05)
    expect(fit.standardError).toBeLessThan(0.3)
  })

  it('warns in its arithmetic that a model with as many parameters as points proves nothing', () => {
    const data = [0, 1, 2, 3].map((x) => ({ x, y: Math.random() }))
    const fit = fitPolynomial(data, 3)
    // A cubic through four points fits exactly, and the standard error is NaN rather than
    // zero, because there are no degrees of freedom left to estimate anything with.
    expect(fit.residualSumOfSquares).toBeLessThan(1e-15)
    expect(Number.isNaN(fit.standardError)).toBe(true)
  })

  it('refuses a fit with fewer points than parameters', () => {
    expect(() => fitPolynomial([{ x: 0, y: 1 }], 3)).toThrow(FitError)
    expect(() => fitPolynomial([{ x: 0, y: 1 }], -1)).toThrow(FitError)
  })

  it('evaluates by Horner’s rule, agreeing with the direct powers', () => {
    const coefficients = [1, -2, 3, -4]
    for (const x of [-2, 0, 0.5, 3]) {
      const direct = coefficients.reduce((total, c, power) => total + c * x ** power, 0)
      expect(evaluatePolynomial(coefficients, x)).toBeCloseTo(direct, 10)
    }
  })
})

describe('a model nonlinear in its parameters needs the optimiser', () => {
  const xs = Array.from({ length: 20 }, (_, i) => i / 4)

  it('recovers a decaying exponential from exact data', () => {
    const data = syntheticData(exponentialDecay, [5, 0.7], xs)
    const fit = fitNonlinear(data, exponentialDecay, [1, 1])
    expect(fit.route).toBe('nonlinear-search')
    expect(fit.parameters[0]!).toBeCloseTo(5, 4)
    expect(fit.parameters[1]!).toBeCloseTo(0.7, 4)
  })

  it('costs hundreds of evaluations where the linear route costs none', () => {
    const data = syntheticData(exponentialDecay, [5, 0.7], xs)
    expect(fitNonlinear(data, exponentialDecay, [1, 1]).evaluations).toBeGreaterThan(50)
  })

  it('recovers a Gaussian peak: height, centre and width together', () => {
    const data = syntheticData(gaussianPeak, [3, 2.5, 0.8], xs, 0.01, 11)
    const fit = fitNonlinear(data, gaussianPeak, [1, 2, 1], { initialSpread: 0.4 })
    expect(fit.parameters[0]!).toBeCloseTo(3, 1)
    expect(fit.parameters[1]!).toBeCloseTo(2.5, 1)
    expect(Math.abs(fit.parameters[2]!)).toBeCloseTo(0.8, 1)
  })

  it('recovers a saturation curve', () => {
    const data = syntheticData(saturating, [10, 2], xs, 0.02, 3)
    const fit = fitNonlinear(data, saturating, [5, 1])
    expect(fit.parameters[0]!).toBeCloseTo(10, 0)
    expect(fit.parameters[1]!).toBeCloseTo(2, 0)
  })

  it('depends on the starting guess, which the linear route does not', () => {
    const data = syntheticData(sinusoid, [2, 3, 0.5, 1], xs, 0, 5)
    const near = fitNonlinear(data, sinusoid, [2, 3, 0.5, 1], { initialSpread: 0.1 })
    const far = fitNonlinear(data, sinusoid, [1, 0.2, 0, 0], { initialSpread: 0.1 })
    expect(near.residualSumOfSquares).toBeLessThan(1e-6)
    // The far guess lands in a different frequency's valley and stays there.
    expect(far.residualSumOfSquares).toBeGreaterThan(near.residualSumOfSquares * 100)
  })

  it('and multi-start makes the wrong valley less likely, without ruling it out', () => {
    const data = syntheticData(sinusoid, [2, 3, 0.5, 1], xs, 0, 5)
    const multi = fitNonlinearMultiStart(
      data,
      sinusoid,
      [
        [1, 1, 0, 0],
        [2, 3, 0.5, 1],
        [2, 5, 0, 1],
      ],
      { initialSpread: 0.2 },
    )
    const single = fitNonlinear(data, sinusoid, [1, 1, 0, 0], { initialSpread: 0.2 })
    expect(multi.residualSumOfSquares).toBeLessThanOrEqual(single.residualSumOfSquares)
  })

  it('refuses fewer observations than parameters', () => {
    expect(() => fitNonlinear([{ x: 0, y: 1 }], gaussianPeak, [1, 1, 1])).toThrow(FitError)
  })
})

describe('the log transform: a different question, not a shortcut', () => {
  const xs = Array.from({ length: 15 }, (_, i) => i / 2)

  it('agrees closely with the direct fit on clean data', () => {
    const data = syntheticData(exponentialDecay, [4, 0.6], xs)
    const byLogs = fitExponentialByLogs(data)
    const bySearch = fitNonlinear(data, exponentialDecay, [1, 1])
    expect(byLogs.parameters[0]!).toBeCloseTo(bySearch.parameters[0]!, 3)
    expect(byLogs.parameters[1]!).toBeCloseTo(bySearch.parameters[1]!, 3)
  })

  it('costs nothing, because it is a linear fit in disguise', () => {
    const data = syntheticData(exponentialDecay, [4, 0.6], xs)
    expect(fitExponentialByLogs(data).evaluations).toBe(0)
    expect(fitExponentialByLogs(data).route).toBe('linear-exact')
  })

  it('is pulled by noise on the small values, because it minimises relative error', () => {
    // Constant absolute noise is enormous *relatively* where the curve has decayed to near
    // zero, and the log fit weights those points as heavily as the large ones. The two fits
    // part company, and neither is wrong — they answer different questions.
    const data = syntheticData(exponentialDecay, [4, 1.2], xs, 0.05, 23).map(({ x, y }) => ({
      x,
      y: Math.max(y, 1e-4),
    }))
    const byLogs = fitExponentialByLogs(data)
    const bySearch = fitNonlinear(data, exponentialDecay, [4, 1.2], { initialSpread: 0.2 })
    expect(Math.abs(byLogs.parameters[1]! - bySearch.parameters[1]!)).toBeGreaterThan(0.05)

    // The direct fit wins on the sum of squared *absolute* residuals, which is the thing it
    // was asked to minimise — so this is not evidence that the log fit is bad.
    expect(bySearch.residualSumOfSquares).toBeLessThan(byLogs.residualSumOfSquares)
  })

  it('refuses data it cannot take the logarithm of', () => {
    expect(() => fitExponentialByLogs([{ x: 0, y: -1 }, { x: 1, y: 0 }])).toThrow(FitError)
  })
})

describe('the fit statistics, and what they do not say', () => {
  it('reports r² near 1 for a good fit and low for a bad one', () => {
    const xs = Array.from({ length: 20 }, (_, i) => i / 2)
    const curved = xs.map((x) => ({ x, y: x * x }))
    expect(fitPolynomial(curved, 2).rSquared).toBeCloseTo(1, 10)
    expect(fitPolynomial(curved, 1).rSquared).toBeLessThan(0.97)
  })

  it('and a high r² does not mean the model is right, which is the whole warning', () => {
    // A straight line through a quadratic's data over a short interval has r² above 0.99
    // and is the wrong model: it extrapolates to nonsense. r² measures fit, not truth.
    const xs = Array.from({ length: 20 }, (_, i) => 10 + i / 10)
    const data = xs.map((x) => ({ x, y: x * x }))
    const line = fitPolynomial(data, 1)
    expect(line.rSquared).toBeGreaterThan(0.999)

    const predicted = evaluatePolynomial(line.parameters, 50)
    expect(Math.abs(predicted - 2500)).toBeGreaterThan(400)
  })

  it('is deterministic, so a reader can trust what they are seeing', () => {
    const xs = [0, 1, 2, 3, 4]
    expect(syntheticData(exponentialDecay, [3, 0.5], xs, 0.1, 42)).toEqual(
      syntheticData(exponentialDecay, [3, 0.5], xs, 0.1, 42),
    )
    expect(syntheticData(exponentialDecay, [3, 0.5], xs, 0.1, 42)).not.toEqual(
      syntheticData(exponentialDecay, [3, 0.5], xs, 0.1, 43),
    )
  })
})
