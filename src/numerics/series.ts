/**
 * Evaluating a function from a series, and why the obvious way is the wrong way.
 *
 * A Taylor series converges to the right answer. That sentence is about mathematics, and it is
 * true; it says nothing about what a computer gets, because convergence is a statement about the
 * limit and a computer stops. The three failures here are all about what happens before the
 * limit:
 *
 *  - **Cancellation between terms.** The series for e^x at x = −20 has terms as large as 4.3e7
 *    and a sum of 2e-9. Sixteen digits of precision cannot survive a cancellation of sixteen
 *    orders of magnitude, so the answer has none left.
 *  - **Cancellation against 1.** `exp(x) − 1` for small x subtracts two numbers that agree to
 *    every digit the small one has. `expm1` exists because this is not fixable downstream.
 *  - **Argument reduction.** `sin(x)` for large x needs x modulo 2π, and π is not a double. By
 *    x = 1e16 the stored reduction has no correct digits at all, and the answer is noise that
 *    looks like a sine.
 *
 * The cure for the first two is algebraic — a different series, or a different formula for the
 * same quantity. The cure for the third is more precision than a double has, which is why the
 * standard library's `sin` carries hundreds of bits of π internally and a hand-rolled reduction
 * does not.
 */

export class SeriesError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SeriesError'
  }
}

export interface SeriesResult {
  value: number
  /** How many terms were summed before the next one stopped changing the total. */
  terms: number
  /** The largest magnitude any single term reached. The cancellation, in one number. */
  largestTerm: number
}

/**
 * e^x from its Taylor series, summed until the terms stop changing the total.
 *
 * Correct for positive x and disastrous for negative x, and the implementation is identical —
 * which is the point. Nothing in the code distinguishes the two cases; the sign of x decides
 * whether the terms reinforce or cancel, and no amount of care in the loop can undo a
 * cancellation that has already happened in exact-looking arithmetic.
 */
export function expTaylor(x: number, maxTerms = 500): SeriesResult {
  let term = 1
  let sum = 1
  let largestTerm = 1
  let terms = 1

  for (let n = 1; n < maxTerms; n += 1) {
    term = (term * x) / n
    largestTerm = Math.max(largestTerm, Math.abs(term))
    const next = sum + term
    terms = n + 1
    if (next === sum) break
    sum = next
  }
  return { value: sum, terms, largestTerm }
}

/**
 * e^x for negative x, computed as 1 / e^|x|.
 *
 * The whole repair: run the series where its terms all have the same sign, then take a
 * reciprocal. One division buys back every digit the cancellation was going to destroy.
 */
export function expTaylorReflected(x: number, maxTerms = 500): SeriesResult {
  if (x >= 0) return expTaylor(x, maxTerms)
  const positive = expTaylor(-x, maxTerms)
  return { value: 1 / positive.value, terms: positive.terms, largestTerm: positive.largestTerm }
}

/** `exp(x) − 1`, written the way it reads. Loses everything for small x. */
export function expm1Naive(x: number): number {
  return Math.exp(x) - 1
}

/** `log(1 + x)`, written the way it reads. Loses everything for small x. */
export function log1pNaive(x: number): number {
  return Math.log(1 + x)
}

/**
 * The relative error of a computed value against a reference.
 *
 * Reported as a plain number so the lessons can quote it; a relative error of 1 means the answer
 * and the truth share no digits, which is the threshold the interesting cases cross.
 */
export function relativeError(computed: number, exact: number): number {
  if (exact === 0) return computed === 0 ? 0 : Number.POSITIVE_INFINITY
  return Math.abs(computed - exact) / Math.abs(exact)
}

/* -------------------------------------------------------------------------------------------
 * Compound growth at small rates
 * ---------------------------------------------------------------------------------------- */

/**
 * `(1 + rate)^periods`, the direct way.
 *
 * This is the money module's `compound` and it is fine at ordinary interest rates. It is not
 * fine at the rates that appear in high-frequency work: a daily rate of 1e-9 compounded over a
 * billion periods should give e ≈ 2.718, and `1 + 1e-9` has already thrown away the part of the
 * rate below the ulp of 1.
 */
export function growthDirect(rate: number, periods: number): number {
  return (1 + rate) ** periods
}

/**
 * The same quantity through `log1p` and `exp`: `exp(periods · log1p(rate))`.
 *
 * `log1p` computes log(1 + rate) without ever forming 1 + rate, so the small rate keeps all its
 * digits. The identity is exact; the difference is entirely in which intermediate values exist.
 */
export function growthViaLog1p(rate: number, periods: number): number {
  return Math.exp(periods * Math.log1p(rate))
}

/* -------------------------------------------------------------------------------------------
 * Argument reduction
 * ---------------------------------------------------------------------------------------- */

/**
 * π to 36 significant digits, for comparison against the double.
 *
 * `Math.PI` is 3.141592653589793115997963..., and the true π is 3.141592653589793238462643...
 * They part company at the 17th digit, so `Math.PI` is short by about 1.2e-16. Over a reduction
 * by a billion multiples of 2π, that shortfall becomes an error of 1.2e-7 radians — and over
 * 1e16/2π multiples, an error of several radians, which is to say no information.
 */
export const PI_DIGITS = '3.14159265358979323846264338327950288'

/**
 * Reduce an angle modulo 2π using the double π, the way a hand-rolled implementation does.
 *
 * Returned together with the number of multiples removed, because the error is proportional to
 * that count and the lesson is that the count is the problem, not the arithmetic.
 */
export function reduceNaive(x: number): { reduced: number; multiples: number } {
  const twoPi = 2 * Math.PI
  const multiples = Math.round(x / twoPi)
  return { reduced: x - multiples * twoPi, multiples }
}

/**
 * The same reduction carried out in `BigInt` against 36 digits of π, as a reference.
 *
 * This is what the standard library does with hundreds of bits of π in a table. It exists here so
 * the lesson can show the difference between the two rather than assert it: scaled integer
 * arithmetic has no rounding at all, so the only error left is in the final conversion back to a
 * double.
 */
export function reduceExact(x: number): number {
  if (!Number.isInteger(x)) throw new SeriesError('reduceExact works on whole-numbered angles')

  // π scaled to an integer: PI_DIGITS has one digit before the point and 35 after.
  const SCALE = 10n ** 35n
  const piScaled = BigInt(PI_DIGITS.replace('.', ''))
  const twoPiScaled = 2n * piScaled

  // k = round(x / 2π) = round(x · 10^35 / 2π_scaled), computed without any rounding but the last.
  const numerator = BigInt(x) * SCALE
  const k = (2n * numerator + twoPiScaled) / (2n * twoPiScaled) // floor((n/d) + 1/2)

  // x − k·2π, still scaled by 10^35. The subtraction is exact; only the conversion to a double
  // at the end rounds, and by then the quantity is small enough for that to cost one ulp.
  const remainder = numerator - k * twoPiScaled
  return Number(remainder) / Number(SCALE)
}

/**
 * Evaluate a polynomial by Horner's rule: nested multiplication, lowest degree last.
 *
 * `coefficients[i]` multiplies x^i. Horner uses n multiplications and n additions against the
 * naive form's n(n+1)/2 multiplications, and — the part that matters here — it never forms a
 * power of x, so it has no intermediate larger than the result.
 */
export function horner(coefficients: readonly number[], x: number): number {
  if (coefficients.length === 0) throw new SeriesError('a polynomial needs a coefficient')
  let value = coefficients.at(-1)!
  for (let i = coefficients.length - 2; i >= 0; i -= 1) value = value * x + coefficients[i]!
  return value
}

/** The same polynomial summed term by term, each as `c · x^i`. Kept for comparison. */
export function naivePolynomial(coefficients: readonly number[], x: number): number {
  if (coefficients.length === 0) throw new SeriesError('a polynomial needs a coefficient')
  let value = 0
  for (const [i, c] of coefficients.entries()) value += c * x ** i
  return value
}
