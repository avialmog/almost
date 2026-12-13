import { describe, expect, it } from 'vitest'

import {
  IntegerError,
  SAFE_LIMIT,
  binarySearch,
  countUntilStuck,
  divide,
  exactSum,
  findIntegerCeiling,
  integerSpacing,
  isSafe,
  midpointNaive,
  midpointSafe,
  remainders,
  shiftLeft,
  survivesNumber,
  toInt32,
  toUint32,
  truncations,
} from './integers'

describe('the ceiling this language puts on counting', () => {
  it('is 2^53, found by search rather than quoted', () => {
    expect(findIntegerCeiling()).toBe(2 ** 53)
    expect(findIntegerCeiling()).toBe(9_007_199_254_740_992)
    expect(SAFE_LIMIT).toBe(2 ** 53 - 1)
    expect(isSafe(2 ** 53 - 1)).toBe(true)
    expect(isSafe(2 ** 53)).toBe(false)
    // 2^53 is an integer and is not "safe", because 2^53 + 1 is unrepresentable, so the double
    // stands for two different mathematical numbers at once.
    expect(Number.isInteger(2 ** 53)).toBe(true)
  })

  it('and a literal past it is accepted and changed', () => {
    // No error, no warning, no loss of a trailing digit that a reader would notice: the source says
    // ...993 and the program holds ...992.
    // The linter's no-loss-of-precision rule warns on both of these, which is the honest other half
    // of the claim above: a literal written in source *is* catchable, and is caught. What is not is
    // the same value arriving through JSON.parse, where there is no literal to flag.
    // oxlint-disable-next-line no-loss-of-precision
    expect(9_007_199_254_740_993).toBe(9_007_199_254_740_992)
    // oxlint-disable-next-line no-loss-of-precision
    expect(String(9_007_199_254_740_993)).toBe('9007199254740992')
  })

  it('and counting by one stops advancing two steps in', () => {
    // Adding 1 to 2^53 − 2 works once, works again, and then does nothing — for ever. A counter does
    // not throw when it reaches the ceiling; it silently stops counting while continuing to run.
    expect(countUntilStuck(2 ** 53 - 2, 10)).toEqual({ reached: 2 ** 53, stuckAfter: 2 })
    expect(countUntilStuck(2 ** 53, 10)).toEqual({ reached: 2 ** 53, stuckAfter: 0 })
    expect(countUntilStuck(2 ** 54, 10)).toEqual({ reached: 2 ** 54, stuckAfter: 0 })
  })

  it('and the gaps grow by a factor of two per binade', () => {
    expect(integerSpacing(1e15)).toBe(1)
    expect(integerSpacing(2 ** 53)).toBe(2)
    expect(integerSpacing(1e16)).toBe(2)
    expect(integerSpacing(1e18)).toBe(128)
    expect(() => integerSpacing(0)).toThrow(IntegerError)
  })
})

describe('the signed 32-bit integer nobody declared', () => {
  it('turns 1 << 31 negative and 1 << 32 into 1', () => {
    // The bitwise operators convert their operands to signed 32-bit integers, and the shift count is
    // taken modulo 32 — so `1 << 32` is not 4,294,967,296 and it is not 0 either. It is 1.
    expect(shiftLeft(31)).toBe(-2_147_483_648)
    expect(shiftLeft(32)).toBe(1)
    expect(shiftLeft(30)).toBe(1_073_741_824)
  })

  it('and makes `x | 0` wrap anything past two billion', () => {
    // Written everywhere as "coerce to an integer". It is a conversion to int32, and three billion —
    // an ordinary count of milliseconds, bytes or rows — comes back negative.
    expect(toInt32(2 ** 31)).toBe(-2_147_483_648)
    expect(toInt32(2 ** 32)).toBe(0)
    expect(toInt32(3e9)).toBe(-1_294_967_296)
    expect(toUint32(3e9)).toBe(3_000_000_000)
    expect(toUint32(-1)).toBe(4_294_967_295)
  })

  it('and `~~x` is a truncation only below 2^31', () => {
    const small = truncations(-7.5)
    expect(small.trunc).toBe(-7)
    expect(small.doubleTilde).toBe(-7)
    expect(small.floor).toBe(-8)

    const large = truncations(3e9)
    expect(large.trunc).toBe(3e9)
    expect(large.doubleTilde).toBe(-1_294_967_296)
    expect(large.floor).toBe(3e9)
  })
})

describe('division, which rounds in two directions', () => {
  it('truncates towards zero and floors towards −∞, and they differ by one', () => {
    // C, Java, C# and Math.trunc truncate; Python's // and Math.floor floor. A hash bucket written
    // with one and read with the other is a bug that only appears for negative keys.
    expect(divide(7, 2)).toEqual({ truncated: 3, floored: 3 })
    expect(divide(-7, 2)).toEqual({ truncated: -3, floored: -4 })
    expect(() => divide(1, 0)).toThrow(IntegerError)
  })

  it('and % is a remainder, not a modulo', () => {
    // `%` takes the sign of the dividend, a modulo takes the sign of the divisor, and only one of
    // them is what an index into an array of n buckets needs.
    expect(remainders(-7, 3)).toEqual({ remainder: -1, modulo: 2 })
    expect(remainders(7, -3)).toEqual({ remainder: 1, modulo: -2 })
    expect(remainders(7, 3)).toEqual({ remainder: 1, modulo: 1 })
  })
})

describe('the midpoint in a binary search', () => {
  it('is wrong by one once the sum passes 2^53', () => {
    // Joshua Bloch's 2006 note about java.util.Arrays.binarySearch: (low + high) / 2 overflows a
    // 32-bit int for arrays past a billion entries, and the bug stood for nine years with a
    // published correctness proof beside it. The proof was about the integers; the code was about
    // int.
    //
    // This language has no overflow to find — and measuring it showed the same bug arriving by
    // another road. At low = 2^52 and high = 2^53 − 1 the sum is 13,510,798,882,111,487, which is
    // past the safe range, so it rounds; the naive midpoint comes back one higher than the real one.
    // Not an exception and not an out-of-range index: a midpoint that is not the midpoint.
    const low = 2 ** 52
    const high = 2 ** 53 - 1
    expect(midpointNaive(low, high)).toBe(6_755_399_441_055_744)
    expect(midpointSafe(low, high)).toBe(6_755_399_441_055_743)
    expect(midpointNaive(low, high) - midpointSafe(low, high)).toBe(1)
    expect(low + high).toBeGreaterThan(Number.MAX_SAFE_INTEGER)
  })

  it('and agrees with the safe form everywhere the sum is exact', () => {
    // The honest other half: for every array anyone will actually index, the two rules are the same
    // number. The safe form costs one subtraction and removes a whole class of question.
    for (const [low, high] of [
      [0, 1],
      [0, 999],
      [500, 501],
      [0, 2 ** 31],
      [2 ** 40, 2 ** 41],
    ]) {
      expect(midpointNaive(low!, high!)).toBe(midpointSafe(low!, high!))
    }
  })

  it('and finds what it is looking for under either rule', () => {
    const sorted = Array.from({ length: 1000 }, (_, i) => i * 3)
    expect(binarySearch(sorted, 999, midpointNaive)).toEqual({ index: 333, steps: 10 })
    expect(binarySearch(sorted, 999, midpointSafe)).toEqual({ index: 333, steps: 10 })
    expect(binarySearch(sorted, 1000).index).toBe(-1)
    expect(binarySearch(sorted, 0).index).toBe(0)
    expect(binarySearch(sorted, 2997).index).toBe(999)
  })

  it('and reports a midpoint rule that leaves the array', () => {
    // The guard that would have caught Bloch's bug at run time: an index the array does not have.
    // Only the out-of-range case is asserted, because the other one I wrote cannot happen: any
    // midpoint inside [low, high] moves low or high, and any midpoint outside it ends the loop
    // immediately, so the non-termination guard in binarySearch is unreachable by construction. It
    // stays in the code as a cheap assertion and not as a tested path, which is worth saying rather
    // than pretending the test covers it.
    const sorted = [1, 2, 3, 4, 5]
    expect(() => binarySearch(sorted, 3, () => 99)).toThrow(IntegerError)
    expect(() => binarySearch(sorted, 3, () => -1)).toThrow(IntegerError)
    expect(binarySearch(sorted, 99, (low) => low).index).toBe(-1)
  })
})

describe('BigInt, which is exact until something converts it', () => {
  it('adds without a ceiling', () => {
    expect(exactSum([2n ** 53n, 1n])).toBe(9_007_199_254_740_993n)
    expect(exactSum([10n ** 30n, 1n])).toBe(10n ** 30n + 1n)
    expect(exactSum([])).toBe(0n)
  })

  it('and loses exactly what a double loses, the moment it becomes one', () => {
    // The risk is the conversion, and nothing raises on it. `JSON.stringify` refuses a BigInt
    // outright, which is honest; `Number(id)` does not, and neither does a template string followed
    // by parseInt. A nineteen-digit identifier of the kind an API returns comes back changed in its
    // last three digits.
    expect(survivesNumber(2n ** 53n)).toBe(true)
    expect(survivesNumber(2n ** 53n + 1n)).toBe(false)
    expect(Number(2n ** 53n + 1n)).toBe(9_007_199_254_740_992)
    expect(survivesNumber(1_234_567_890_123_456_789n)).toBe(false)
    expect(Number(1_234_567_890_123_456_789n)).toBe(1_234_567_890_123_456_800)
  })

  it('and refuses to mix, which is the one part that does raise', () => {
    // The design decision that makes BigInt a change to every expression rather than a drop-in, and
    // the only place in this whole file where a mistake is reported at the moment it is made.
    // @ts-expect-error — the type system also refuses, which is the point.
    expect(() => 1n + 1).toThrow(TypeError)
  })
})
