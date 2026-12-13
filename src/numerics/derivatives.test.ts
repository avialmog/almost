import { describe, expect, it } from 'vitest'

import {
  DerivativeError,
  bestStep,
  centralDifference,
  centralOptimalStep,
  complex,
  complexStep,
  constant,
  cosComplex,
  differentiate,
  divideComplex,
  divideDual,
  expComplex,
  expDual,
  forwardDifference,
  forwardOptimalStep,
  logDual,
  multiplyComplex,
  multiplyDual,
  powDual,
  richardson,
  sinComplex,
  sinDual,
  stepSweep,
  subtractDual,
  variable,
} from './derivatives'

const EXPONENTS = [-1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -12, -14, -16]
const EXACT = Math.cos(1)

describe('the two errors that pull in opposite directions', () => {
  const rows = stepSweep(Math.sin, 1, EXACT, EXPONENTS)

  it('traces a U: truncation falling, rounding rising', () => {
    // The forward difference improves by a factor of ten per factor of ten in h — first-order
    // accuracy, visible as 7.8e-2, 7.8e-3, 7.8e-4 — until rounding takes over and it gets worse
    // again. The turn is the whole subject.
    expect(rows[0]!.forwardError).toBeCloseTo(7.95e-2, 3)
    expect(rows[1]!.forwardError).toBeCloseTo(7.8e-3, 4)
    expect(rows[2]!.forwardError).toBeCloseTo(7.79e-4, 5)
    // And then the other direction, at the small end.
    expect(rows.at(-1)!.forwardError).toBeCloseTo(1, 6)
    expect(rows.at(-2)!.forwardError).toBeGreaterThan(rows[7]!.forwardError)
  })

  it('and the best the forward difference can do is half the digits', () => {
    // Measured: the minimum is at h = 1e-8 with a relative error of 5.5e-9. Eight correct digits out
    // of the sixteen a double holds — not a property of this code, a property of the formula: the
    // balance between a truncation error of order h and a rounding error of order ε/h is at √ε, and
    // at √ε the error is also √ε.
    const best = bestStep(rows, 'forward')
    expect(best.h).toBe(1e-8)
    expect(best.forwardError).toBeCloseTo(5.5e-9, 10)
    expect(Math.sqrt(Number.EPSILON)).toBeCloseTo(1.49e-8, 10)
  })

  it('while the central difference gets two thirds of them, for the same two evaluations', () => {
    // Second-order accuracy, so the error falls by a hundred per factor of ten: 1.67e-3, 1.67e-5,
    // 1.67e-7. The minimum is 2.06e-11 at h = 1e-5 — eleven digits, against the forward
    // difference's eight, at identical cost. There is no case for the forward difference on
    // accuracy grounds.
    expect(rows[0]!.centralError).toBeCloseTo(1.67e-3, 5)
    expect(rows[1]!.centralError).toBeCloseTo(1.67e-5, 7)
    expect(rows[2]!.centralError).toBeCloseTo(1.67e-7, 9)

    const best = bestStep(rows, 'central')
    expect(best.centralError).toBeLessThan(1e-10)
    expect(best.centralError).toBeLessThan(bestStep(rows, 'forward').forwardError / 100)
  })

  it('and the predicted step is close enough to be worth using and not the best in the sweep', () => {
    // Honest about what the rule of thumb buys. √ε predicts 1.49e-8 for the forward difference,
    // where the sweep's best grid point is 1e-8; the predicted step's error is 1.28e-8 against the
    // grid's 5.5e-9, so the formula is a factor of two worse than a search. For the central
    // difference ∛ε predicts 6.06e-6 and gives 9.3e-12 — better than any point on the grid, because
    // the grid is coarse near the minimum.
    expect(forwardOptimalStep(1)).toBeCloseTo(1.49e-8, 10)
    expect(centralOptimalStep(1)).toBeCloseTo(6.055e-6, 9)

    const atPredicted = Math.abs(forwardDifference(Math.sin, 1, forwardOptimalStep(1)) - EXACT) / EXACT
    expect(atPredicted).toBeCloseTo(1.28e-8, 9)

    const centralAtPredicted =
      Math.abs(centralDifference(Math.sin, 1, centralOptimalStep(1)) - EXACT) / EXACT
    expect(centralAtPredicted).toBeCloseTo(9.3e-12, 12)
    expect(centralAtPredicted).toBeLessThan(bestStep(rows, 'central').centralError)
  })

  it('and at a small enough step the derivative of the sine is reported as zero', () => {
    // The end of the curve, and the reason "use a smaller h" is not advice. At h = 1e-16,
    // sin(1 + h) and sin(1) are the same double, the numerator is exactly 0, and the derivative of
    // a function that is changing at a rate of 0.54 comes back as nothing at all.
    expect(forwardDifference(Math.sin, 1, 1e-16)).toBe(0)
    expect(forwardDifference(Math.sin, 1, 1e-17)).toBe(0)
    expect(centralDifference(Math.sin, 1, 1e-17)).toBe(0)
    expect(EXACT).toBeCloseTo(0.5403, 4)
  })

  it('refuses a step that is not a step', () => {
    expect(() => forwardDifference(Math.sin, 1, 0)).toThrow(DerivativeError)
    expect(() => centralDifference(Math.sin, 1, Number.NaN)).toThrow(DerivativeError)
    expect(() => richardson(Math.sin, 1, Number.POSITIVE_INFINITY)).toThrow(DerivativeError)
  })
})

describe('Richardson extrapolation', () => {
  it('buys three more digits for one more evaluation, and then loses them again', () => {
    // Cancelling the h² term takes the error from the central difference's 1.67e-7 at h = 1e-3 to
    // 6.6e-14 — six orders of magnitude for one extra function call. But the trick only removes
    // truncation error, so below h = 1e-3 the rounding error it cannot touch takes over and the
    // answer gets worse: 2.0e-12 at 1e-4 and 2.0e-11 at 1e-5. The best step for the extrapolation
    // is *larger* than the best step for the formula it extrapolates.
    const error = (h: number) => Math.abs(richardson(Math.sin, 1, h) - EXACT) / EXACT
    expect(error(1e-1)).toBeCloseTo(2.08e-7, 8)
    expect(error(1e-2)).toBeCloseTo(2.09e-11, 12)
    expect(error(1e-3)).toBeLessThan(1e-13)
    expect(error(1e-4)).toBeGreaterThan(error(1e-3))
    expect(error(1e-5)).toBeGreaterThan(error(1e-4))
  })
})

describe('the complex step, which never subtracts', () => {
  it('is exact to the last bit, and stays exact at h = 1e-200', () => {
    // The result that makes the whole finite-difference apparatus look like a workaround. There is
    // no cancellation to balance against truncation, because the real and imaginary parts never
    // meet: the step can be taken absurdly small and the only error left is O(h³), which at 1e-20
    // is below anything a double can hold. Measured, the returned double *is* Math.cos(1) — not
    // close to it, identical to it — at 1e-20, 1e-100 and 1e-200.
    expect(complexStep(sinComplex, 1, 1e-20)).toBe(EXACT)
    expect(complexStep(sinComplex, 1, 1e-100)).toBe(EXACT)
    expect(complexStep(sinComplex, 1, 1e-200)).toBe(EXACT)
    // And at a step where a finite difference is at its best, it is already a thousand times better.
    expect(Math.abs(complexStep(sinComplex, 1, 1e-8) - EXACT) / EXACT).toBeLessThan(1e-15)
  })

  it('differentiates the other transcendentals the same way', () => {
    expect(complexStep(expComplex, 2)).toBeCloseTo(Math.exp(2), 12)
    expect(complexStep(cosComplex, 1)).toBeCloseTo(-Math.sin(1), 12)
    // x² e^x at x = 2, whose derivative is 8e².
    const f = (z: ReturnType<typeof complex>) => multiplyComplex(multiplyComplex(z, z), expComplex(z))
    expect(complexStep(f, 2)).toBeCloseTo(8 * Math.E ** 2, 10)
  })

  it('and its arithmetic is the ordinary complex arithmetic', () => {
    expect(multiplyComplex(complex(1, 2), complex(3, 4))).toEqual(complex(-5, 10))
    expect(divideComplex(complex(-5, 10), complex(3, 4))).toEqual(complex(1, 2))
    expect(() => divideComplex(complex(1, 1), complex(0, 0))).toThrow(DerivativeError)
  })
})

describe('dual numbers, where there is no step at all', () => {
  it('returns the derivative of the sine as the same double the library does', () => {
    expect(differentiate(sinDual, 1)).toBe(EXACT)
    expect(differentiate(expDual, 2)).toBe(Math.exp(2))
    expect(differentiate((d) => powDual(d, 3), 2)).toBe(12)
    expect(differentiate((d) => logDual(d), 4)).toBe(0.25)
  })

  it('and applies the product rule exactly — to within one ulp of the exact answer', () => {
    // The correction measurement forced here. "Automatic differentiation is exact" is the usual
    // claim and it is exact in the *rule*: no step, no truncation, no limit. It is not exact in the
    // rounding. For x² e^x at x = 2 it returns 59.1124487914452 where 8e² is 59.112448791445196 —
    // one unit in the last place apart, because the two expressions multiply the same numbers in a
    // different order. Fifteen digits where the best central difference gets seven.
    const f = (d: ReturnType<typeof variable>) => multiplyDual(multiplyDual(d, d), expDual(d))
    const automatic = differentiate(f, 2)
    const exact = 8 * Math.E ** 2
    expect(automatic).not.toBe(exact)
    expect(Math.abs(automatic - exact) / exact).toBeLessThan(1e-15)

    const finite = centralDifference((x) => x * x * Math.exp(x), 2, centralOptimalStep(2))
    expect(Math.abs(finite - exact) / exact).toBeGreaterThan(1e-11)
    expect(Math.abs(automatic - exact)).toBeLessThan(Math.abs(finite - exact) / 1e5)
  })

  it('and a constant has a derivative of zero, which is the whole bookkeeping', () => {
    expect(differentiate((d) => multiplyDual(constant(3), d), 7)).toBe(3)
    expect(differentiate((d) => subtractDual(d, constant(100)), 7)).toBe(1)
    expect(constant(3).derivative).toBe(0)
    expect(variable(3).derivative).toBe(1)
  })

  it('and the quotient rule, with the division it cannot do', () => {
    // 1/x at x = 4 has derivative −1/16.
    expect(differentiate((d) => divideDual(constant(1), d), 4)).toBe(-0.0625)
    expect(() => differentiate((d) => divideDual(constant(1), subtractDual(d, constant(4))), 4)).toThrow(
      DerivativeError,
    )
    expect(() => differentiate(logDual, -1)).toThrow(DerivativeError)
  })
})

describe('the four methods side by side', () => {
  it('rank in the order their algebra predicts', () => {
    // sin at x = 1, each method at its own best setting. The ordering is not a measurement of this
    // code's quality; it is a measurement of how much of the problem each method declines to have.
    const forward = Math.abs(forwardDifference(Math.sin, 1, forwardOptimalStep(1)) - EXACT) / EXACT
    const central = Math.abs(centralDifference(Math.sin, 1, centralOptimalStep(1)) - EXACT) / EXACT
    const extrapolated = Math.abs(richardson(Math.sin, 1, 1e-3) - EXACT) / EXACT
    const stepped = Math.abs(complexStep(sinComplex, 1) - EXACT) / EXACT
    const automatic = Math.abs(differentiate(sinDual, 1) - EXACT) / EXACT

    expect(forward).toBeGreaterThan(central)
    expect(central).toBeGreaterThan(extrapolated)
    expect(extrapolated).toBeGreaterThan(stepped)
    expect(stepped).toBe(0)
    expect(automatic).toBe(0)
  })
})
