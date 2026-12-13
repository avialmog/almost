import { describe, expect, it } from 'vitest'

import {
  PI_DIGITS,
  SeriesError,
  expTaylor,
  expTaylorReflected,
  expm1Naive,
  growthDirect,
  growthViaLog1p,
  horner,
  log1pNaive,
  naivePolynomial,
  reduceExact,
  reduceNaive,
  relativeError,
} from './series'

describe('the Taylor series for e^x, which converges and is still wrong', () => {
  it('is exact to the last digit where its terms do not cancel', () => {
    for (const x of [1, 5]) {
      expect(relativeError(expTaylor(x).value, Math.exp(x))).toBeLessThan(1e-15)
    }
    expect(expTaylor(1).terms).toBe(19)
  })

  it('and loses digits in proportion to how far the terms overshoot the answer', () => {
    // The mechanism as a table. `largestTerm` is the biggest single term the sum passed through;
    // the answer is what is left after they cancel, and the ratio between the two is the number of
    // digits the cancellation consumed.
    const rows = [-5, -10, -20, -30, -40].map((x) => {
      const result = expTaylor(x)
      return {
        x,
        error: relativeError(result.value, Math.exp(x)),
        ratio: result.largestTerm / Math.exp(x),
      }
    })

    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i]!.ratio).toBeGreaterThan(rows[i - 1]!.ratio)
      expect(rows[i]!.error).toBeGreaterThan(rows[i - 1]!.error)
    }
    // At x = −5 the sum passes through a term 3900 times the answer and keeps 13 digits; at −20 it
    // passes through a term 2e16 times the answer and keeps none.
    expect(rows[0]!.error).toBeLessThan(1e-12)
    expect(rows[2]!.error).toBeGreaterThan(1)
  })

  it('and at x = −40 returns a negative number, which e^x never is', () => {
    // The counterpart of the negative variance in the statistics module, and the reason both are
    // worth the space: this is not an inaccurate answer, it is an impossible one. e^x is positive
    // for every real x. The series summed 139 terms, the largest of them 1.5e16, and arrived at
    // −3.17 where the answer is 4.2e-18.
    const result = expTaylor(-40)
    expect(result.value).toBeLessThan(0)
    expect(result.value).toBeCloseTo(-3.165732, 5)
    expect(result.largestTerm).toBeGreaterThan(1e16)
    expect(Math.exp(-40)).toBeCloseTo(4.248e-18, 20)

    // And so does −30, less dramatically and just as impossibly.
    expect(expTaylor(-30).value).toBeLessThan(0)
  })

  it('while the same series reflected is exact at every one of them', () => {
    // One division. The terms of e^|x| all have the same sign, so nothing cancels, and the
    // reciprocal costs half an ulp.
    for (const x of [-5, -10, -20, -30, -40]) {
      expect(relativeError(expTaylorReflected(x).value, Math.exp(x))).toBeLessThan(1e-15)
    }
    expect(expTaylorReflected(-40).value).toBeGreaterThan(0)
  })
})

describe('subtracting one from something that is nearly one', () => {
  it('costs a digit per order of magnitude, and then everything', () => {
    expect(relativeError(expm1Naive(1e-5), Math.expm1(1e-5))).toBeLessThan(1e-10)
    expect(relativeError(expm1Naive(1e-13), Math.expm1(1e-13))).toBeGreaterThan(1e-4)
    // At 1e-16 the result is exactly zero: `exp(1e-16)` rounds to 1, and 1 − 1 is 0. A growth rate
    // of 1e-16 per step is not small, it is absent.
    expect(expm1Naive(1e-16)).toBe(0)
    expect(Math.expm1(1e-16)).toBe(1e-16)
    expect(relativeError(expm1Naive(1e-16), Math.expm1(1e-16))).toBe(1)
  })

  it('and log(1 + x) fails at exactly the same place for exactly the same reason', () => {
    expect(relativeError(log1pNaive(1e-8), Math.log1p(1e-8))).toBeLessThan(1e-7)
    expect(relativeError(log1pNaive(1e-13), Math.log1p(1e-13))).toBeGreaterThan(1e-4)
    expect(log1pNaive(1e-16)).toBe(0)
    expect(Math.log1p(1e-16)).toBe(1e-16)
  })
})

describe('compounding a very small rate a very large number of times', () => {
  it('should give e, and the direct form does not', () => {
    // (1 + 1/n)^n → e. Taken literally at n = 1e9 the direct form is already wrong in the eighth
    // digit; at n = 1e15 it gives 3.035; at n = 1e16 it gives exactly 1, because 1 + 1e-16 is 1
    // and 1 to any power is 1. The rate did not get small, it got deleted.
    expect(growthDirect(1e-9, 1e9)).toBeCloseTo(2.718282052, 9)
    expect(growthDirect(1e-15, 1e15)).toBeCloseTo(3.035035207, 8)
    expect(growthDirect(1e-16, 1e16)).toBe(1)
    expect(growthDirect(1e-17, 1e17)).toBe(1)
  })

  it('while log1p gives e at every one of them — though not to fifteen digits', () => {
    // I wrote "fifteen digits" and had to correct it. log1p's own result carries a relative error
    // of about an ulp, and multiplying by `periods` before the exp amplifies it: at n = 1e9 the
    // answer is off by 1.4e-9, not by 1e-15. The form is not exact, it is *conditioned* — the
    // error stays proportional to the rounding of one operation instead of growing with n.
    const errors = [9, 12, 15, 16, 17].map((exponent) => ({
      exponent,
      viaLog1p: relativeError(growthViaLog1p(10 ** -exponent, 10 ** exponent), Math.E),
      direct: relativeError(growthDirect(10 ** -exponent, 10 ** exponent), Math.E),
    }))

    for (const row of errors) {
      expect(row.viaLog1p).toBeLessThan(1e-8)
      expect(row.viaLog1p).toBeLessThan(row.direct)
    }
    expect(errors[0]!.viaLog1p).toBeCloseTo(5e-10, 10)
    expect(errors[0]!.direct / errors[0]!.viaLog1p).toBeGreaterThan(100)
    // And where the direct form has collapsed to 1, the ratio is not a ratio any more.
    expect(errors[3]!.direct).toBeCloseTo(1 - 1 / Math.E, 6)
    expect(errors[3]!.viaLog1p).toBeLessThan(1e-15)
  })

  it('and the two agree to fourteen digits at an ordinary interest rate', () => {
    // The honest other half: at a daily rate of 5%/365 over ten years the direct form is fine.
    // Knowing when a rewrite is unnecessary is the same skill as knowing when it is not.
    const rate = 0.05 / 365
    expect(growthDirect(rate, 3650)).toBeCloseTo(growthViaLog1p(rate, 3650), 12)
    expect(growthDirect(rate, 3650)).toBeCloseTo(1.6486648137, 9)
  })
})

describe('reducing a large angle modulo 2π', () => {
  it('starts from a π that is short by 1.2e-16', () => {
    // Math.PI is 3.14159265358979311600 and π is 3.14159265358979323846. The difference is the
    // entire story of this section.
    expect(Math.PI.toPrecision(20)).toBe('3.1415926535897931160')
    expect(PI_DIGITS.startsWith('3.14159265358979323846')).toBe(true)
    expect(PI_DIGITS).toHaveLength(37)
    // Which is why sin(Math.PI) is not 0 — it is the sine of how far Math.PI is from π.
    expect(Math.sin(Math.PI)).toBeCloseTo(1.2246e-16, 19)
    expect(Math.sin(Math.PI)).not.toBe(0)
  })

  it('is harmless for small angles and wrong by a radian-scale amount for large ones', () => {
    // The error is (multiples removed) × (the shortfall in 2π). At x = 1e3 that is 159 multiples
    // and no visible error. At 1e16 it is 1.6e15 multiples, and the naive reduction returns −4.0
    // — a value that is not even inside (−π, π], so it is wrong before it is inaccurate.
    expect(reduceNaive(1e3).reduced).toBeCloseTo(reduceExact(1e3), 9)
    expect(Math.abs(reduceNaive(1e12).reduced - reduceExact(1e12))).toBeGreaterThan(1e-5)

    const big = reduceNaive(1e16)
    expect(big.multiples).toBeGreaterThan(1e15)
    expect(big.reduced).toBe(-4)
    expect(Math.abs(big.reduced)).toBeGreaterThan(Math.PI)
  })

  it('and an exact reduction agrees with the standard library to ten digits', () => {
    // The check that the reference is a reference. `Math.sin` carries hundreds of bits of π
    // internally; the BigInt reduction here carries 36 digits. They agree, and the naive
    // reduction agrees with neither.
    for (const x of [1e8, 1e12, 1e16]) {
      expect(Math.sin(reduceExact(x))).toBeCloseTo(Math.sin(x), 10)
    }
    expect(Math.sin(1e16)).toBeCloseTo(0.7796880066, 9)
    expect(Math.sin(reduceNaive(1e16).reduced)).toBeCloseTo(0.7568024953, 9)
    expect(Math.abs(Math.sin(1e16) - Math.sin(reduceNaive(1e16).reduced))).toBeGreaterThan(0.02)
  })

  it('refuses an angle it cannot reduce exactly', () => {
    expect(() => reduceExact(1.5)).toThrow(SeriesError)
    expect(() => reduceExact(Number.POSITIVE_INFINITY)).toThrow(SeriesError)
  })
})

describe("Horner's rule, and what it does not fix", () => {
  it('agrees with the naive form to fifteen digits on a well-behaved polynomial', () => {
    const coefficients = Array.from({ length: 30 }, (_, i) => 1 / (i + 1))
    for (const x of [0.5, 1.5]) {
      // Compared relatively, because at x = 1.5 the value is 13835.58 and an absolute tolerance of
      // 1e-12 on a five-figure number is a tolerance of 1e-16 relative — tighter than either
      // routine can promise. Measured, they differ in the last place: 13835.584134486568 against
      // 13835.584134486566.
      expect(relativeError(horner(coefficients, x), naivePolynomial(coefficients, x))).toBeLessThan(
        1e-14,
      )
    }
    expect(horner([1, 2, 3], 2)).toBe(17)
    expect(naivePolynomial([1, 2, 3], 2)).toBe(17)
  })

  it('and is no more accurate than the naive form on an ill-conditioned one', () => {
    // I expected Horner to rescue this and it does not. (x−1)^8 expanded into binomial
    // coefficients, evaluated at 1.001: the true value is 1e-24, Horner gives 8.2e-15 and the
    // naive sum gives −1.6e-14 — negative, for an even power. Both answers are entirely noise.
    // The conditioning is a property of the coefficients, not of the evaluation order; Horner's
    // advantage is n multiplications instead of n(n+1)/2, and that is all it is.
    const expanded = [1, -8, 28, -56, 70, -56, 28, -8, 1]
    const truth = (1.001 - 1) ** 8
    expect(truth).toBeCloseTo(1e-24, 30)

    expect(Math.abs(horner(expanded, 1.001))).toBeGreaterThan(1e-15)
    expect(naivePolynomial(expanded, 1.001)).toBeLessThan(0)
    expect(relativeError(horner(expanded, 1.001), truth)).toBeGreaterThan(1e9)
    expect(relativeError(naivePolynomial(expanded, 1.001), truth)).toBeGreaterThan(1e9)

    // Both are exact at x = 1 and x = 2, where nothing cancels.
    expect(horner(expanded, 1)).toBe(0)
    expect(horner(expanded, 2)).toBe(1)
  })

  it('refuses a polynomial with no coefficients', () => {
    expect(() => horner([], 1)).toThrow(SeriesError)
    expect(() => naivePolynomial([], 1)).toThrow(SeriesError)
  })
})
