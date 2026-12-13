/**
 * Whole numbers, which this language does not have.
 *
 * Every integer in JavaScript is a double wearing an integer's clothes. That works perfectly up to
 * 2^53 and then stops working, with no boundary to catch: `9007199254740993` is a valid literal, it
 * parses without complaint, and it is the number 9007199254740992. An id, a counter, a monetary
 * amount in the smallest unit — each of them crosses that line in an ordinary system. A linter will
 * warn about the literal; nothing warns about the same value arriving through `JSON.parse`, and
 * nothing at all reports it at run time.
 *
 * Underneath there is a second integer type nobody asked for: the bitwise operators convert their
 * operands to *signed 32-bit* integers. So `1 << 31` is negative, `2 ** 31 | 0` is negative, and
 * `x | 0` — written a million times as "make this an integer" — silently wraps anything past two
 * billion.
 *
 * And a third: BigInt, which is exact, arbitrary-precision, and deliberately refuses to mix with
 * Number, so adopting it is a change to every arithmetic expression it touches rather than a
 * drop-in.
 *
 * The last section is about a bug in a published, proof-carrying binary search that stood for
 * twenty years in Java's standard library. It is an overflow this language cannot have — and the
 * C# port can, which is why it is here.
 */

export class IntegerError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'IntegerError'
  }
}

/* -------------------------------------------------------------------------------------------
 * The 53-bit ceiling
 * ---------------------------------------------------------------------------------------- */

export const SAFE_LIMIT = Number.MAX_SAFE_INTEGER // 2^53 − 1

/**
 * Whether a value is an integer a double can still tell from its neighbours.
 *
 * `Number.isSafeInteger` is not asking whether the value is an integer — 2^53 is an integer and it
 * is not safe, because 2^53 + 1 is not representable, so 2^53 stands for two different mathematical
 * numbers at once.
 */
export function isSafe(value: number): boolean {
  return Number.isSafeInteger(value)
}

/**
 * The smallest positive integer a double cannot represent, found by search rather than quoted.
 *
 * Walks upwards from a starting power of two until it finds n with n + 1 === n. The answer is
 * 2^53 = 9007199254740992, and the point of computing it is that the same search, run on any other
 * numeric type, finds that type's ceiling — there is always one.
 */
export function findIntegerCeiling(start = 2 ** 40): number {
  let candidate = start
  while (candidate + 1 !== candidate) {
    candidate *= 2
    if (!Number.isFinite(candidate)) throw new IntegerError('no ceiling found below infinity')
  }
  return candidate
}

/** How far apart the representable integers are at a given magnitude: 1, then 2, then 4, … */
export function integerSpacing(magnitude: number): number {
  if (!Number.isFinite(magnitude) || magnitude <= 0) {
    throw new IntegerError('a magnitude must be finite and positive')
  }
  if (magnitude < 2 ** 53) return 1
  return 2 ** (Math.floor(Math.log2(magnitude)) - 52)
}

/** Add one repeatedly and report where the count stops advancing. */
export function countUntilStuck(from: number, attempts: number): { reached: number; stuckAfter: number } {
  let value = from
  for (let i = 0; i < attempts; i += 1) {
    const next = value + 1
    if (next === value) return { reached: value, stuckAfter: i }
    value = next
  }
  return { reached: value, stuckAfter: attempts }
}

/* -------------------------------------------------------------------------------------------
 * The hidden 32-bit type
 * ---------------------------------------------------------------------------------------- */

/** `x | 0`: the idiom for "make this an integer", which is a conversion to a signed 32-bit int. */
export function toInt32(value: number): number {
  return value | 0
}

/** `x >>> 0`: the same conversion, unsigned. */
export function toUint32(value: number): number {
  return value >>> 0
}

/**
 * `Math.trunc` and `~~x` agree up to 2^31 and part company immediately afterwards.
 *
 * `~~x` is the shorter idiom and is still recommended in places as a fast truncation. It is a fast
 * truncation to 32 bits, which is a different operation with the same name.
 */
export function truncations(value: number): { trunc: number; doubleTilde: number; floor: number } {
  return { trunc: Math.trunc(value), doubleTilde: ~~value, floor: Math.floor(value) }
}

/** The classic: shifting a 1 to the sign bit. */
export function shiftLeft(bits: number): number {
  return 1 << bits
}

/* -------------------------------------------------------------------------------------------
 * Division, which rounds in two different directions
 * ---------------------------------------------------------------------------------------- */

/**
 * Integer division by truncation (towards zero) and by flooring (towards −∞).
 *
 * They agree for positive operands and differ by one for negative ones, and almost every language
 * picks one without saying so: C, Java, C# and JavaScript's `Math.trunc` truncate; Python's `//`
 * and `Math.floor` floor. A hash bucket computed with one and read with the other is a bug that
 * only appears for negative keys.
 */
export function divide(numerator: number, denominator: number): { truncated: number; floored: number } {
  if (denominator === 0) throw new IntegerError('division by zero')
  return {
    truncated: Math.trunc(numerator / denominator),
    floored: Math.floor(numerator / denominator),
  }
}

/** The remainder under each convention. `%` follows the dividend's sign; a modulo follows the divisor's. */
export function remainders(numerator: number, denominator: number): { remainder: number; modulo: number } {
  if (denominator === 0) throw new IntegerError('division by zero')
  return {
    remainder: numerator % denominator,
    modulo: ((numerator % denominator) + denominator) % denominator,
  }
}

/* -------------------------------------------------------------------------------------------
 * The binary search that was wrong for twenty years
 * ---------------------------------------------------------------------------------------- */

/** The midpoint everybody writes. */
export function midpointNaive(low: number, high: number): number {
  return Math.trunc((low + high) / 2)
}

/**
 * The midpoint that cannot overflow: low + (high − low) / 2.
 *
 * Joshua Bloch's 2006 note, "Nearly All Binary Searches and Mergesorts Are Broken", about a bug in
 * `java.util.Arrays.binarySearch` that had been there since 1997 and had a published correctness
 * proof. The proof was right; it was about the integers, and the code was about 32-bit integers.
 *
 * In this language the sum cannot overflow — it loses precision at 2^53 instead, which is the same
 * failure wearing different clothes, and the C# port of this module demonstrates the original.
 */
export function midpointSafe(low: number, high: number): number {
  return low + Math.trunc((high - low) / 2)
}

export interface SearchResult {
  /** The index of the value, or −1. */
  index: number
  /** How many iterations it took. */
  steps: number
}

/** Binary search over a sorted array, with the midpoint rule supplied. */
export function binarySearch(
  sorted: readonly number[],
  target: number,
  midpoint: (low: number, high: number) => number = midpointSafe,
): SearchResult {
  let low = 0
  let high = sorted.length - 1
  let steps = 0

  while (low <= high) {
    steps += 1
    if (steps > 200) throw new IntegerError('the search did not terminate')
    const middle = midpoint(low, high)
    const value = sorted[middle]
    if (value === undefined) throw new IntegerError(`the midpoint rule produced index ${middle}`)
    if (value === target) return { index: middle, steps }
    if (value < target) low = middle + 1
    else high = middle - 1
  }
  return { index: -1, steps }
}

/* -------------------------------------------------------------------------------------------
 * The exact type
 * ---------------------------------------------------------------------------------------- */

/** The same arithmetic in BigInt, where there is no ceiling and no 32-bit shadow. */
export function exactSum(values: readonly bigint[]): bigint {
  return values.reduce((total, value) => total + value, 0n)
}

/**
 * A round trip through Number, which is where a BigInt quietly stops being exact.
 *
 * BigInt is exact until something converts it — `JSON.stringify` refuses outright, which is
 * honest, but `Number(id)` does not, and neither does a template string followed by `parseInt`.
 * The conversion is the whole risk, and it never raises anything.
 */
export function throughNumber(value: bigint): bigint {
  return BigInt(Math.trunc(Number(value)))
}

/** Whether a BigInt survives a round trip through a double. */
export function survivesNumber(value: bigint): boolean {
  return throughNumber(value) === value
}
