/**
 * What a double actually is, and what it costs.
 *
 * This module is the foundation the rest of the course quietly depends on. Every method
 * elsewhere — Newton's iteration, an ODE step, a matrix solve — inherits its accuracy limits
 * from here, and almost every surprising result in numerical computing is one of a small
 * number of facts about this representation showing through.
 *
 * Nothing here is a model or an approximation of floating point. These functions read the
 * actual bits of the actual doubles the browser is computing with, so a reader is not being
 * shown a diagram of a float: they are being shown their float.
 */

/**
 * The gap between 1 and the next representable double: 2^-52.
 *
 * Usually called machine epsilon, and routinely confused with "the smallest number", which
 * is about 10^-308 and a different quantity entirely. This one is a *relative* precision: it
 * says a double carries about 15.95 decimal digits, anywhere in its range.
 */
export const EPSILON = Number.EPSILON

/** 2^-1074 — the smallest positive double, subnormal and with one bit of precision left. */
export const MIN_SUBNORMAL = 5e-324

/** The bits of a double, as a 64-character string, most significant first. */
export function bits(value: number): string {
  const view = new DataView(new ArrayBuffer(8))
  view.setFloat64(0, value)

  let out = ''
  for (let byte = 0; byte < 8; byte++) {
    out += view.getUint8(byte).toString(2).padStart(8, '0')
  }
  return out
}

export interface Decomposed {
  sign: 1 | -1
  /** The stored exponent field, before the bias is removed. */
  exponentField: number
  /** The actual power of two the significand is multiplied by. */
  exponent: number
  /** The 52 stored fraction bits. */
  fractionBits: string
  /** The significand in [1, 2) for a normal number, or [0, 1) for a subnormal one. */
  significand: number
  kind: 'zero' | 'subnormal' | 'normal' | 'infinity' | 'nan'
}

/**
 * Pulls a double apart into the three fields it is actually made of.
 *
 * The exponent is reported twice on purpose: the stored field, and the value it means after
 * the bias of 1023 is removed. The difference between them is where the subnormal numbers
 * come from — a stored exponent of zero does not mean 2^-1023, it means "no implicit leading
 * 1, and the exponent is pinned at the bottom of the range".
 */
export function decompose(value: number): Decomposed {
  const all = bits(value)
  const sign = all[0] === '1' ? -1 : 1
  const exponentField = parseInt(all.slice(1, 12), 2)
  const fractionBits = all.slice(12)
  const fraction = parseInt(fractionBits, 2) / 2 ** 52

  if (exponentField === 0x7ff) {
    return {
      sign,
      exponentField,
      exponent: Infinity,
      fractionBits,
      significand: NaN,
      kind: fraction === 0 ? 'infinity' : 'nan',
    }
  }

  if (exponentField === 0) {
    return {
      sign,
      exponentField,
      // Subnormals all share the exponent of the smallest normal, and give up leading
      // significand bits instead of going lower.
      exponent: -1022,
      fractionBits,
      significand: fraction,
      kind: fraction === 0 ? 'zero' : 'subnormal',
    }
  }

  return {
    sign,
    exponentField,
    exponent: exponentField - 1023,
    fractionBits,
    // The leading 1 is not stored. It is the single cleverest thing in the format and the
    // reason a 53-bit significand fits in 52 bits.
    significand: 1 + fraction,
    kind: 'normal',
  }
}

/** The next double above `value`, with no gap. */
export function nextUp(value: number): number {
  if (Number.isNaN(value)) return NaN
  if (value === Infinity) return Infinity
  if (value === 0) return MIN_SUBNORMAL

  const view = new DataView(new ArrayBuffer(8))
  view.setFloat64(0, value)
  const high = view.getUint32(0)
  const low = view.getUint32(4)

  // Walking the bit pattern as an integer works because IEEE 754 orders same-sign values
  // the same way their bit patterns order as integers. For negatives that order is
  // reversed, so "up" counts down.
  if (value > 0) {
    if (low === 0xffffffff) {
      // The low word is about to wrap, so the carry goes into the exponent field.
      view.setUint32(0, high + 1)
      view.setUint32(4, 0)
    } else {
      view.setUint32(4, low + 1)
    }
  } else if (low === 0) {
    view.setUint32(0, high - 1)
    view.setUint32(4, 0xffffffff)
  } else {
    view.setUint32(4, low - 1)
  }

  return view.getFloat64(0)
}

export function nextDown(value: number): number {
  return -nextUp(-value)
}

/**
 * The distance to the next representable double — the size of one step at this magnitude.
 *
 * This is the quantity that makes floating point intuitive once you have it: precision is
 * not absolute, it is proportional. Near 1 the step is about 2.2e-16; near 10^16 the step is
 * 2, which is why adding 1 to 10^16 does nothing at all.
 */
export function ulp(value: number): number {
  const magnitude = Math.abs(value)
  if (!Number.isFinite(magnitude)) return NaN
  return nextUp(magnitude) - magnitude
}

function greatestCommonDivisor(a: bigint, b: bigint): bigint {
  let left = a < 0n ? -a : a
  let right = b < 0n ? -b : b
  while (right !== 0n) [left, right] = [right, left % right]
  return left
}

/**
 * Whether a decimal literal is held *exactly* by a double, or only approximated.
 *
 * Decided in exact integer arithmetic, not by experiment. The obvious test — write the
 * decimal, print the double back, compare the strings — cannot fail: JavaScript prints the
 * shortest decimal that reads back as the same double, so `0.1` always prints as `0.1`
 * whether or not the stored value is a tenth. A check that can only return true is worse
 * than no check, and the lesson here is precisely that `0.1` is *not* exact.
 *
 * The real condition: the decimal is a fraction over a power of ten, and 10 = 2 × 5. Reduced
 * to lowest terms, the denominator must be a pure power of two — any surviving factor of
 * five cannot be written in binary with finitely many bits — and the numerator must still
 * fit in the 53 bits of significand.
 */
export function isExact(decimal: string): boolean {
  const parsed = /^[+-]?(\d*)(?:\.(\d*))?$/.exec(decimal.trim())
  if (!parsed) return false

  const whole = parsed[1] ?? ''
  const fraction = parsed[2] ?? ''
  if (whole === '' && fraction === '') return false

  let numerator = BigInt((whole === '' ? '0' : whole) + fraction)
  if (numerator === 0n) return true

  let denominator = 10n ** BigInt(fraction.length)
  const divisor = greatestCommonDivisor(numerator, denominator)
  numerator /= divisor
  denominator /= divisor

  // A power of two has exactly one bit set, so clearing the lowest set bit leaves zero.
  if ((denominator & (denominator - 1n)) !== 0n) return false

  let significand = numerator < 0n ? -numerator : numerator
  while (significand % 2n === 0n) significand /= 2n
  return significand < 1n << 53n
}

export type Summation = 'naive' | 'kahan' | 'neumaier' | 'pairwise' | 'sorted'

/**
 * Naive left-to-right summation: what a `for` loop does.
 *
 * Its error grows with the number of terms, because every addition rounds and the roundings
 * accumulate against a running total that is much larger than the terms being added to it.
 */
export function sumNaive(values: readonly number[]): number {
  let total = 0
  for (const value of values) total += value
  return total
}

/**
 * Kahan compensated summation.
 *
 * Keeps a running estimate of the part of each addition that was rounded away, and feeds it
 * back in. The subtraction `(total - previous) - value` looks like it must be zero, and is
 * exactly the rounding error — which is why an optimising compiler that "simplifies" it
 * destroys the algorithm. JavaScript engines are required not to.
 */
export function sumKahan(values: readonly number[]): number {
  let total = 0
  let lost = 0

  for (const value of values) {
    const adjusted = value - lost
    const next = total + adjusted
    lost = next - total - adjusted
    total = next
  }

  return total
}

/**
 * Neumaier's variant, which Kahan's misses.
 *
 * Kahan's version loses the compensation when the term being added is larger than the
 * running total. Neumaier branches on which is larger and recovers that case, at the cost of
 * one comparison. It is the one to reach for by default.
 */
export function sumNeumaier(values: readonly number[]): number {
  let total = 0
  let compensation = 0

  for (const value of values) {
    const next = total + value
    compensation +=
      Math.abs(total) >= Math.abs(value) ? total - next + value : value - next + total
    total = next
  }

  return total + compensation
}

/**
 * Pairwise (cascade) summation.
 *
 * Sums halves recursively, so the error grows like log(n) rather than n, with no
 * compensation bookkeeping and no branch in the inner loop. This is what NumPy does.
 */
export function sumPairwise(values: readonly number[]): number {
  if (values.length === 0) return 0
  if (values.length <= 16) return sumNaive(values)

  const middle = values.length >> 1
  return sumPairwise(values.slice(0, middle)) + sumPairwise(values.slice(middle))
}

/** Naive summation of the values sorted by magnitude, smallest first. */
export function sumSorted(values: readonly number[]): number {
  return sumNaive([...values].sort((a, b) => Math.abs(a) - Math.abs(b)))
}

export const SUMMATIONS: Record<Summation, (values: readonly number[]) => number> = {
  naive: sumNaive,
  kahan: sumKahan,
  neumaier: sumNeumaier,
  pairwise: sumPairwise,
  sorted: sumSorted,
}

/**
 * How many decimal digits a subtraction destroys.
 *
 * Subtracting two close numbers is the one arithmetic operation that can ruin an answer
 * outright. Each input carries a relative error of about eps; the difference inherits those
 * errors as *absolute* errors, which are then relative to a much smaller result. The ratio
 * below is the condition number of the subtraction, and its log is the number of correct
 * digits that cease to exist — not because the subtraction was inaccurate (it is usually
 * exact) but because the information was already gone from the inputs.
 */
export function digitsLostSubtracting(a: number, b: number): number {
  const difference = Math.abs(a - b)
  if (difference === 0) return Infinity
  return Math.max(0, Math.log10((Math.abs(a) + Math.abs(b)) / difference))
}

/** Relative error of `approximate` against `exact`, falling back to absolute error at zero. */
export function relativeError(approximate: number, exact: number): number {
  if (exact === 0) return Math.abs(approximate)
  return Math.abs((approximate - exact) / exact)
}

/** Correct significant decimal digits, as a count rather than an error. */
export function correctDigits(approximate: number, exact: number): number {
  const error = relativeError(approximate, exact)
  if (error === 0) return 17
  return Math.max(0, Math.min(17, -Math.log10(error)))
}

/**
 * The textbook quadratic formula, and the stable rearrangement of it.
 *
 * For b² much larger than 4ac, one of the two roots comes out as a difference of two nearly
 * equal numbers and loses most of its digits. The fix is not more precision: it is to
 * compute the well-conditioned root first and get the other from the product of the roots,
 * c/a — the same algebra, reassociated so the cancellation never happens.
 */
/**
 * Both functions return the two roots **in ascending order**.
 *
 * A stated order is not a detail. These two functions compute the same two numbers by
 * different routes, and the only reason to have both is to compare them — so if one returned
 * `[small, large]` and the other `[large, small]`, every comparison would silently pair the
 * ruined root with the healthy one. The first version of this module did exactly that, and
 * the test that caught it looked like a failure of the arithmetic.
 */
export function quadraticNaive(a: number, b: number, c: number): [number, number] {
  const discriminant = Math.sqrt(b * b - 4 * a * c)
  return ascending((-b + discriminant) / (2 * a), (-b - discriminant) / (2 * a))
}

export function quadraticStable(a: number, b: number, c: number): [number, number] {
  const discriminant = Math.sqrt(b * b - 4 * a * c)
  // Adding two quantities of the same sign never cancels, so this root is always the
  // accurate one; `Math.sign` picks the pairing that keeps it that way. The other root then
  // comes from the product of the roots, c/a, which needs no subtraction at all.
  const safe = (-b - Math.sign(b) * discriminant) / 2
  return ascending(safe / a, c / safe)
}

function ascending(first: number, second: number): [number, number] {
  return first <= second ? [first, second] : [second, first]
}

/**
 * Variance computed in one pass from the sums, and in two passes from the mean.
 *
 * The one-pass form is in every statistics textbook and is the classic worked example of
 * cancellation: E[x²] − E[x]² subtracts two large, nearly equal numbers. On data with a
 * large mean and small spread it returns a negative variance, which is not merely inaccurate
 * but impossible.
 */
export function varianceOnePass(values: readonly number[]): number {
  let sum = 0
  let sumOfSquares = 0
  for (const value of values) {
    sum += value
    sumOfSquares += value * value
  }
  const n = values.length
  return sumOfSquares / n - (sum / n) ** 2
}

export function varianceTwoPass(values: readonly number[]): number {
  const n = values.length
  const mean = sumNeumaier(values) / n
  let total = 0
  for (const value of values) total += (value - mean) ** 2
  return total / n
}

/** Welford's online variance: one pass, and stable. Neither textbook form is necessary. */
export function varianceWelford(values: readonly number[]): number {
  let count = 0
  let mean = 0
  let squaredDistance = 0

  for (const value of values) {
    count += 1
    const delta = value - mean
    mean += delta / count
    squaredDistance += delta * (value - mean)
  }

  return count === 0 ? NaN : squaredDistance / count
}
