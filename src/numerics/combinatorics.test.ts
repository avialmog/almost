import { describe, expect, it } from 'vitest'

import {
  CountingError,
  LARGEST_EXACT_FACTORIAL,
  LARGEST_FINITE_FACTORIAL,
  LAST_EXACT_PASCAL_ROW,
  binomialExact,
  binomialMultiplicative,
  binomialViaFactorials,
  binomialViaLogs,
  catalan,
  catalanExact,
  factorial,
  factorialExact,
  isExactly,
  largestExactCatalan,
  logBinomial,
  logFactorial,
  pascalRow,
  permutations,
  stirling,
} from './combinatorics'

describe('the factorial, and how far a double carries it', () => {
  it('is exact to 22, which is a hundred times past 2^53', () => {
    // I expected the answer to be the last factorial below 2^53, which would be 18. It is 22, and
    // 22! is 1.12 × 10^21 — about 125 times larger than 2^53. A factorial accumulates factors of
    // two (22! has nineteen of them), and a double whose significand ends in zero bits represents a
    // far larger integer exactly. The limit is on significant bits, not on magnitude, and conflating
    // the two is the error this whole collection keeps returning to.
    expect(LARGEST_EXACT_FACTORIAL).toBe(22)
    expect(isExactly(factorial(22), factorialExact(22n))).toBe(true)
    expect(isExactly(factorial(23), factorialExact(23n))).toBe(false)
    expect(factorialExact(22n)).toBe(1_124_000_727_777_607_680_000n)
    expect(factorial(22)).toBeGreaterThan(2 ** 53 * 100)

    let twos = 0n
    let value = factorialExact(22n)
    while (value % 2n === 0n) {
      value /= 2n
      twos += 1n
    }
    expect(twos).toBe(19n)
  })

  it('and 23! is wrong by 1,572,864 while looking like an integer', () => {
    // The dangerous range starts here: a finite, plausible, integral-looking answer that is simply
    // not the number. The error is itself a power of two times a small integer, which is what a
    // rounded double always is — and nothing about the value says so.
    expect(factorialExact(23n) - BigInt(factorial(23))).toBe(-1_572_864n)
    expect(Number.isInteger(factorial(23))).toBe(true)
  })

  it('and runs out of range at 171', () => {
    expect(LARGEST_FINITE_FACTORIAL).toBe(170)
    expect(Number.isFinite(factorial(170))).toBe(true)
    expect(factorial(171)).toBe(Number.POSITIVE_INFINITY)
    // 170! is finite and still wrong, by a relative error of about 7 × 10^-16 — one ulp of a number
    // with 307 digits. There are 148 factorials between "exact" and "infinite", and every one of
    // them returns something a caller will use.
    const relative =
      Math.abs(factorial(170) - Number(factorialExact(170n))) / Number(factorialExact(170n))
    expect(relative).toBeLessThan(1e-15)
    expect(relative).toBeGreaterThan(0)
  })

  it('and refuses a factorial of something that has none', () => {
    expect(() => factorial(-1)).toThrow(CountingError)
    expect(() => factorial(2.5)).toThrow(CountingError)
    expect(() => factorialExact(-1n)).toThrow(CountingError)
  })
})

describe('Stirling’s approximation, whose error is its own first correction term', () => {
  it('has a relative error of 1/(12n), to four digits', () => {
    // Not a tolerance: the measured relative error divided by 1/(12n) converges to one. At n = 170
    // the approximation is accurate to four digits — of a number with 307.
    for (const n of [5, 10, 20, 50, 100, 170]) {
      const exact = Number(factorialExact(BigInt(n)))
      const relative = Math.abs(stirling(n) - exact) / exact
      expect(relative / (1 / (12 * n))).toBeCloseTo(1, 1)
    }
    const at170 = Math.abs(stirling(170) - Number(factorialExact(170n))) / Number(factorialExact(170n))
    expect(at170).toBeCloseTo(4.9e-4, 5)
    expect(() => stirling(0)).toThrow(CountingError)
  })
})

describe('a binomial coefficient, which is a count of subsets', () => {
  it('comes back as 155,117,519.99999997 from the textbook formula', () => {
    // There is no such thing as a fractional number of subsets. The factorial route divides one
    // rounded double by another and lands next to the integer rather than on it.
    expect(binomialViaFactorials(30, 15)).toBe(155_117_519.999_999_97)
    expect(Number.isInteger(binomialViaFactorials(30, 15))).toBe(false)
    expect(binomialExact(30n, 15n)).toBe(155_117_520n)
    expect(binomialMultiplicative(30, 15)).toBe(155_117_520)
  })

  it('and the non-integer is the lucky case, because it is visible', () => {
    // C(60, 30) by the same route returns a whole number that is wrong by 48. A caller checking
    // Number.isInteger as a sanity test would pass this one and reject the honest one above.
    //
    // I first wrote 46, from the difference between the two printed values — and the printed value
    // is not the value. JavaScript prints 118264581564861470, the shortest decimal that round-trips
    // to that double; the double itself is 118264581564861472. So even reading the wrong answer off
    // the screen gives a wrong account of how wrong it is, and the only way to see the difference is
    // to convert the double to an exact integer, which is what BigInt(double) does here.
    const viaFactorials = binomialViaFactorials(60, 30)
    expect(Number.isInteger(viaFactorials)).toBe(true)
    expect(String(viaFactorials)).toBe('118264581564861470')
    expect(BigInt(viaFactorials)).toBe(118_264_581_564_861_472n)
    expect(binomialExact(60n, 30n) - BigInt(viaFactorials)).toBe(-48n)
    expect(() => binomialViaFactorials(200, 100)).not.toThrow()
    expect(Number.isNaN(binomialViaFactorials(200, 100))).toBe(true)
  })

  it('while the multiplicative form is exact to C(56, 28)', () => {
    // Each intermediate of result · (n−m+i) / i is itself a binomial coefficient, so every division
    // is exact in the integers and nothing is ever rounded until the result itself cannot fit.
    let lastExact = 0
    for (let n = 2; n <= 70; n += 2) {
      if (!isExactly(binomialMultiplicative(n, n / 2), binomialExact(BigInt(n), BigInt(n / 2)))) break
      lastExact = n
    }
    expect(lastExact).toBe(56)
    expect(binomialExact(56n, 28n)).toBe(7_648_690_600_760_440n)
    expect(binomialExact(58n, 29n) - BigInt(binomialMultiplicative(58, 29))).toBe(4n)
    // And it overflows rather than going quietly wrong, which the factorial route does not.
    expect(binomialMultiplicative(1030, 515)).toBe(Number.POSITIVE_INFINITY)
  })

  it('and Pascal’s triangle reaches exactly the same row', () => {
    // Addition only, no division anywhere — and it stops being exact at row 56, the same place the
    // multiplicative form does. The boundary is a property of the numbers, not of the method: that
    // is where the central coefficient needs more than 53 significant bits.
    expect(LAST_EXACT_PASCAL_ROW).toBe(56)
    for (let k = 0; k <= 56; k += 1) {
      expect(isExactly(pascalRow(56)[k]!, binomialExact(56n, BigInt(k)))).toBe(true)
    }
    expect(pascalRow(58).some((value, k) => !isExactly(value, binomialExact(58n, BigInt(k))))).toBe(true)
    expect(pascalRow(4)).toEqual([1, 4, 6, 4, 1])
    expect(() => pascalRow(-1)).toThrow(CountingError)
  })

  it('and the log route never overflows and is never exact', () => {
    // A relative error around 10^-15, growing with n: 3.8e-15 at C(30,15) and 3.3e-13 at C(500,250).
    for (const [n, k, bound] of [
      [30, 15, 1e-14],
      [100, 50, 1e-14],
      [500, 250, 1e-12],
    ] as [number, number, number][]) {
      const exact = Number(binomialExact(BigInt(n), BigInt(k)))
      expect(Math.abs(binomialViaLogs(n, k) - exact) / exact).toBeLessThan(bound)
    }

    // And the whole advantage is thrown away by returning to linear space: the logarithm of
    // C(1030, 515) is an ordinary 710.2, and its exponential is Infinity. A log-space routine has to
    // stay in logs — which, for the probability this coefficient is usually part of, it wants to.
    expect(logBinomial(1030, 515)).toBeCloseTo(710.2469, 4)
    expect(binomialViaLogs(1030, 515)).toBe(Number.POSITIVE_INFINITY)
    expect(logBinomial(1_000_000, 500_000)).toBeCloseTo(693_140.047, 3)
    expect(logFactorial(1_000_000)).toBeCloseTo(12_815_518.3847, 3)
    // C(2n, n) ≈ 4^n/√(πn), so its logarithm is just under n·ln 4.
    expect(logBinomial(1_000_000, 500_000)).toBeLessThan(1_000_000 * Math.LN2)
  })

  it('and refuses pairs that count nothing', () => {
    expect(() => binomialMultiplicative(5, 6)).toThrow(CountingError)
    expect(() => binomialExact(5n, 6n)).toThrow(CountingError)
    expect(() => logBinomial(-1, 0)).toThrow(CountingError)
    expect(binomialMultiplicative(5, 0)).toBe(1)
    expect(binomialMultiplicative(5, 5)).toBe(1)
  })
})

describe('two counts built on binomials', () => {
  it('counts permutations exactly as far as the factorial does', () => {
    expect(permutations(52, 5)).toBe(311_875_200)
    expect(permutations(20, 20)).toBe(Number(factorialExact(20n)))
    expect(permutations(5, 0)).toBe(1)
  })

  it('and the Catalan numbers go wrong while still looking like integers', () => {
    // C(2n, n)/(n+1) inherits the central binomial's boundary, and the division by n+1 can land an
    // already-inexact value back on a whole number. Catalan(31) is an integer, is five short, and
    // there is nothing in the value to say which.
    expect(largestExactCatalan()).toBe(28)
    expect(catalan(10)).toBe(16_796)
    expect(catalanExact(30n)).toBe(3_814_986_502_092_304n)
    expect(isExactly(catalan(30), catalanExact(30n))).toBe(true)
    expect(Number.isInteger(catalan(31))).toBe(true)
    expect(catalanExact(31n) - BigInt(catalan(31))).toBe(-5n)
    expect(() => catalan(-1)).toThrow(CountingError)
  })
})
