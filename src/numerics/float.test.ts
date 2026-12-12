import { describe, expect, it } from 'vitest'
import {
  bits,
  correctDigits,
  decompose,
  digitsLostSubtracting,
  EPSILON,
  isExact,
  MIN_SUBNORMAL,
  nextDown,
  nextUp,
  quadraticNaive,
  quadraticStable,
  relativeError,
  sumKahan,
  sumNaive,
  sumNeumaier,
  sumPairwise,
  ulp,
  varianceOnePass,
  varianceTwoPass,
  varianceWelford,
} from './float'

/**
 * The claims this course makes about floating point, checked against the arithmetic.
 *
 * These are not tests of my implementation so much as tests of the teaching. A course that
 * says "the naive sum loses accuracy here" and is wrong about it is worse than one that says
 * nothing, because the reader believes it and concludes they misunderstood. So every claim a
 * lesson makes is asserted here against what the machine actually does, and a claim that
 * stops being true fails the build.
 */

describe('what a double is', () => {
  it('reads the bits of the canonical example', () => {
    // 1.0 is sign 0, exponent field 1023, fraction all zero.
    expect(bits(1)).toBe('0'.repeat(1) + '01111111111' + '0'.repeat(52))
  })

  it('finds the implicit leading one', () => {
    const one = decompose(1)
    expect(one.kind).toBe('normal')
    expect(one.exponent).toBe(0)
    expect(one.significand).toBe(1)

    const six = decompose(6)
    expect(six.exponent).toBe(2)
    expect(six.significand).toBe(1.5)
  })

  it('tells the four special classes apart', () => {
    expect(decompose(0).kind).toBe('zero')
    expect(decompose(MIN_SUBNORMAL).kind).toBe('subnormal')
    expect(decompose(1).kind).toBe('normal')
    expect(decompose(Infinity).kind).toBe('infinity')
    expect(decompose(NaN).kind).toBe('nan')
  })

  it('keeps the sign of negative zero, which is otherwise invisible', () => {
    expect(decompose(-0).sign).toBe(-1)
    expect(decompose(-0).kind).toBe('zero')
    // The thing that makes it worth mentioning: it compares equal to +0, so `===` cannot
    // tell them apart and `Object.is` can. A sign that survives every arithmetic operation
    // and is invisible to the usual comparison is a good way to lose a day.
    expect(Object.is(-0, 0)).toBe(false)
    expect(Math.min(-0, 0)).toBe(-0)
    expect(1 / -0).toBe(Number.NEGATIVE_INFINITY)
  })

  it('pins every subnormal to the same exponent', () => {
    expect(decompose(MIN_SUBNORMAL).exponent).toBe(-1022)
    expect(decompose(MIN_SUBNORMAL * 3).exponent).toBe(-1022)
    expect(decompose(MIN_SUBNORMAL).significand).toBeLessThan(1)
  })
})

describe('the gaps between doubles', () => {
  it('steps to the very next representable value', () => {
    expect(nextUp(1)).toBe(1 + EPSILON)
    expect(nextUp(1) - 1).toBe(EPSILON)
    expect(nextDown(1)).toBe(1 - EPSILON / 2)
  })

  it('leaves no double between a value and its successor', () => {
    for (const value of [1, 0.1, 1e-300, 1e300, -1, -0.1, 12345.678]) {
      const up = nextUp(value)
      expect(nextDown(up), String(value)).toBe(value)
      expect((value + up) / 2 === value || (value + up) / 2 === up, String(value)).toBe(true)
    }
  })

  it('steps out of and back into zero', () => {
    expect(nextUp(0)).toBe(MIN_SUBNORMAL)
    expect(nextDown(0)).toBe(-MIN_SUBNORMAL)
    expect(nextUp(-MIN_SUBNORMAL)).toBe(-0)
  })

  it('makes precision proportional, not absolute', () => {
    expect(ulp(1)).toBe(EPSILON)
    // Each power of two doubles the gap.
    expect(ulp(2)).toBe(2 * EPSILON)
    expect(ulp(1024)).toBe(1024 * EPSILON)
  })

  it('shows why adding 1 to 2^53 does nothing', () => {
    const big = 2 ** 53
    expect(ulp(big)).toBe(2)
    // The claim a lesson makes, asserted rather than described.
    expect(big + 1).toBe(big)
    expect(big + 2).not.toBe(big)
  })

  it('explains 0.1 + 0.2', () => {
    expect(0.1 + 0.2).not.toBe(0.3)
    // The residue is one step at this magnitude, not a mysterious smudge.
    expect(0.1 + 0.2 - 0.3).toBe(5.551115123125783e-17)
    // The stored value is not a tenth, and 20 printed digits is enough to see it.
    expect((0.1).toFixed(20)).toBe('0.10000000000000000555')
  })
})

describe('which decimals a double holds exactly', () => {
  it.each(['0.5', '0.25', '0.125', '2.5', '0', '1', '-0.75', '1024'])('holds %s exactly', (decimal) => {
    expect(isExact(decimal)).toBe(true)
  })

  it.each(['0.1', '0.2', '0.3', '0.7', '1.1', '0.01', '-0.1'])('only approximates %s', (decimal) => {
    // Any surviving factor of five in the denominator is unrepresentable in binary. This is
    // the entire reason money is not kept in doubles.
    expect(isExact(decimal)).toBe(false)
  })

  it('rejects a decimal whose numerator needs more than 53 bits', () => {
    // Representable in principle as a dyadic fraction, but not in a double: the significand
    // has run out of room.
    expect(isExact('9007199254740993')).toBe(false) // 2^53 + 1
    expect(isExact('9007199254740992')).toBe(true) // 2^53 itself
  })

  it('is decided in exact arithmetic, not by printing the number back', () => {
    // The guard against the earlier version of this function, which compared the decimal
    // with its own round trip and so could only ever return true.
    expect(String(Number('0.1'))).toBe('0.1')
    expect(isExact('0.1')).toBe(false)
  })
})

describe('summation', () => {
  /** A sum whose exact answer is known, built so the naive order is bad at it. */
  const hard = [1e16, 1, 1, 1, 1, 1, 1, 1, 1, -1e16]

  it('loses every small term to a large running total, naively', () => {
    // Nine ones are added to 10^16, where one ulp is 2, so every one of them vanishes.
    expect(sumNaive(hard)).toBe(0)
  })

  it('and compensated summation is a large improvement, not a guarantee', () => {
    // Found by accident: the C# port of this module mistyped one fewer 1, and the test it
    // broke turned out to be more informative than this one. With *seven* ones instead of
    // nine, Kahan returns 8 — close, and wrong — while Neumaier returns exactly 7.
    //
    // The reason is that Kahan's compensation term is itself rounded, at a scale where the
    // gap between doubles is 2. It never settles: it alternates -1, 0, +1 as the ones go in,
    // and whichever value it happens to hold at the end is carried into the answer. Nine
    // ones land on a step where it is zero, which is why the case above looks perfect.
    const seven = [1e16, 1, 1, 1, 1, 1, 1, 1, -1e16]
    expect(seven.filter((value) => value === 1)).toHaveLength(7)
    expect(sumNaive(seven)).toBe(0)
    expect(sumNeumaier(seven)).toBe(7)
    expect(sumKahan(seven)).toBe(8)
  })

  it.each([
    ['kahan', sumKahan],
    ['neumaier', sumNeumaier],
  ])('recovers the exact answer with %s compensation', (_name, sum) => {
    expect(sum(hard)).toBe(8)
  })

  it('finds the case Kahan misses and Neumaier does not', () => {
    // Kahan's compensation is lost when a term dwarfs the running total; Neumaier's branch
    // is exactly for this. This is the reason the course shows both.
    const awkward = [1, 1e100, 1, -1e100]
    expect(sumKahan(awkward)).toBe(0)
    expect(sumNeumaier(awkward)).toBe(2)
  })

  it('beats the naive sum on many small terms, without compensation', () => {
    const tenths = Array.from({ length: 100_000 }, () => 0.1)
    const exact = 10_000

    const naive = relativeError(sumNaive(tenths), exact)
    const pairwise = relativeError(sumPairwise(tenths), exact)

    expect(pairwise).toBeLessThan(naive)
    expect(sumNeumaier(tenths)).toBe(exact)
  })

  it('is not associative, which is the whole point', () => {
    expect((0.1 + 0.2) + 0.3).not.toBe(0.1 + (0.2 + 0.3))
  })
})

describe('cancellation', () => {
  it('counts the digits a subtraction destroys', () => {
    // Two numbers agreeing to 8 digits lose about 8.
    expect(digitsLostSubtracting(1.0000000123, 1.0000000122)).toBeGreaterThan(8)
    expect(digitsLostSubtracting(1, -1)).toBeLessThan(1)
  })

  it('ruins one root of a quadratic, and the rearrangement saves it', () => {
    // x^2 + 10^9 x + 1: the roots are about -10^9 and -10^-9.
    const a = 1
    const b = 1e9
    const c = 1

    // Both roots are negative, so ascending order puts the large-magnitude one first and
    // the delicate near-zero one second.
    const [bigNaive, smallNaive] = quadraticNaive(a, b, c)
    const [bigStable, smallStable] = quadraticStable(a, b, c)

    // The exact roots. They multiply to c/a = 1, so the small one is the reciprocal of the
    // large one: 1 / (-(b + D)/2) = -2 / (b + D).
    const exactBig = -(1e9 + Math.sqrt(1e18 - 4)) / 2
    const exactSmall = -2 / (1e9 + Math.sqrt(1e18 - 4))

    expect(correctDigits(smallStable, exactSmall)).toBeGreaterThan(15)
    expect(correctDigits(smallNaive, exactSmall)).toBeLessThan(8)

    // And the root that was never in danger is accurate either way, which is the point:
    // the formula is not wrong, one of its two subtractions is ill-conditioned.
    expect(correctDigits(bigNaive, exactBig)).toBeGreaterThan(15)
    expect(correctDigits(bigStable, exactBig)).toBeGreaterThan(15)
  })

  it('returns its roots in a stated order, so the two routes can be compared at all', () => {
    for (const [a, b, c] of [
      [1, 1e9, 1],
      [1, -1e9, 1],
      [2, 5, -3],
      [1, 0, -4],
    ]) {
      const naive = quadraticNaive(a, b, c)
      const stable = quadraticStable(a, b, c)
      expect(naive[0], `${a},${b},${c}`).toBeLessThanOrEqual(naive[1])
      expect(stable[0], `${a},${b},${c}`).toBeLessThanOrEqual(stable[1])
    }
  })

  it('returns a negative variance from the textbook one-pass formula', () => {
    // Impossible, not merely inaccurate: a sum of squares cannot be negative.
    const values = [1e9 + 4, 1e9 + 7, 1e9 + 13, 1e9 + 16]
    expect(varianceOnePass(values)).toBeLessThan(0)

    // The two stable forms agree with each other and with the exact answer.
    const exact = 22.5
    expect(varianceTwoPass(values)).toBeCloseTo(exact, 9)
    expect(varianceWelford(values)).toBeCloseTo(exact, 9)
  })

  it('agrees with the one-pass formula when the data is well scaled', () => {
    // The formula is not wrong, it is ill-conditioned. On kind data it is fine, which is
    // why it survives in textbooks.
    const values = [1, 2, 3, 4, 5]
    expect(varianceOnePass(values)).toBeCloseTo(2, 12)
    expect(varianceWelford(values)).toBeCloseTo(2, 12)
  })
})

describe('error measures', () => {
  it('counts correct digits the way a reader would', () => {
    expect(correctDigits(1, 1)).toBe(17)
    expect(correctDigits(1.0001, 1)).toBeCloseTo(4, 0)
    expect(correctDigits(1.1, 1)).toBeCloseTo(1, 0)
  })

  it('falls back to absolute error when the exact answer is zero', () => {
    expect(relativeError(1e-9, 0)).toBe(1e-9)
  })
})
