/**
 * Multiplying enormous numbers with the Fourier transform.
 *
 * This is the application that most surprises people, because nothing about multiplication
 * suggests frequencies. The link is one observation: the digits of a number are the
 * coefficients of a polynomial in the base, and multiplying polynomials is convolution, and
 * convolution is multiplication in the frequency domain. So three transforms multiply two
 * million-digit numbers in n log n time, where long multiplication takes n².
 *
 * This is not a curiosity. It is how large-integer arithmetic is actually done — in the
 * libraries behind cryptography, in computations of π to billions of digits — and the crossover
 * where it starts beating schoolbook multiplication is in the low hundreds of digits.
 *
 * It also comes with a failure mode that is instructive in its own right. The transform is done
 * in floating point, and the exact answer is an integer, so the result has to be rounded. If the
 * numbers are large enough that a coefficient exceeds what a double can hold exactly, the
 * rounding lands on the wrong integer and the product is silently, slightly wrong. `safeDigits`
 * below computes where that line is, and the test suite crosses it deliberately.
 */

import { convolve, fft, fromReal, inverseFft, isPowerOfTwo } from '../numerics/fft'

export class BignumError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BignumError'
  }
}

/**
 * Digits in a chosen base, least significant first.
 *
 * Little-endian because that is the order the arithmetic wants: digit i has weight base^i, and
 * a carry propagates upwards. Printing is the only operation that prefers the other order.
 */
export type Digits = number[]

/** Split a decimal string into digits of the given base. */
export function toDigits(decimal: string, base = 10): Digits {
  if (!/^\d+$/.test(decimal)) throw new BignumError('expected a string of decimal digits')
  if (base === 10) {
    return [...decimal].reverse().map((character) => Number(character))
  }
  // For a larger base, convert through BigInt. The base is a power of ten in practice, so
  // this is a regrouping rather than a real base conversion.
  let value = BigInt(decimal)
  const big = BigInt(base)
  const digits: Digits = []
  while (value > 0n) {
    digits.push(Number(value % big))
    value /= big
  }
  return digits.length > 0 ? digits : [0]
}

export function fromDigits(digits: readonly number[], base = 10): string {
  const trimmed = [...digits]
  while (trimmed.length > 1 && trimmed.at(-1) === 0) trimmed.pop()
  if (base === 10) return trimmed.reverse().join('')

  const width = String(base - 1).length
  return trimmed
    .reverse()
    .map((digit, i) => (i === 0 ? String(digit) : String(digit).padStart(width, '0')))
    .join('')
}

/**
 * Long multiplication, the way it is taught. n² digit products.
 *
 * The reference implementation, and the thing to beat. It is also the faster choice for small
 * numbers, which is why a real library keeps both and switches on size.
 */
export function multiplyLong(a: readonly number[], b: readonly number[], base = 10): Digits {
  const out = Array.from({ length: a.length + b.length }, () => 0)
  for (let i = 0; i < a.length; i++) {
    let carry = 0
    for (let j = 0; j < b.length; j++) {
      const total = out[i + j]! + a[i]! * b[j]! + carry
      out[i + j] = total % base
      carry = Math.floor(total / base)
    }
    let k = i + b.length
    while (carry > 0) {
      const total = out[k]! + carry
      out[k] = total % base
      carry = Math.floor(total / base)
      k += 1
    }
  }
  while (out.length > 1 && out.at(-1) === 0) out.pop()
  return out
}

/**
 * How many digits of the given base can be multiplied before the floating-point convolution
 * stops being exactly roundable.
 *
 * The argument, which is worth following because it is the only thing standing between this
 * code and a wrong answer: each convolution coefficient is a sum of up to n products of digits,
 * each at most (base-1)², so the largest coefficient is bounded by n·(base-1)². The transform's
 * own rounding error is roughly that magnitude times the machine epsilon times a factor for the
 * log n levels of butterflies. For the final rounding to land on the right integer, the total
 * error must stay below a half. Solving for n gives the limit below, with a safety factor of
 * four because the bound is approximate.
 *
 * The useful consequence: base 10 is safe to hundreds of millions of digits, and base 10,000 —
 * four digits packed per coefficient, four times less work — is safe only to a few thousand. A
 * faster base is a smaller safe size, and a library that packs aggressively must either check
 * or split the problem.
 */
export function safeDigits(base: number): number {
  const maxCoefficient = (base - 1) ** 2
  // error ≈ maxCoefficient · n · log2(n) · ε, required < 0.5, with a factor of 4 in hand.
  // Solved by iteration, since n appears inside its own logarithm.
  let n = 2
  while (n < 2 ** 30) {
    const error = maxCoefficient * n * Math.log2(n) * Number.EPSILON * 4
    if (error > 0.5) return Math.max(1, Math.floor(n / 2))
    n *= 2
  }
  return 2 ** 30
}

/**
 * Multiplication by FFT.
 *
 * Pad both digit arrays to a power of two at least as long as the product, transform both,
 * multiply the spectra pointwise, transform back, round, and carry. The rounding step is where
 * the exactness is recovered: the true coefficients are integers, so as long as the error is
 * under a half, `Math.round` returns the exact value, and the answer is exactly right rather
 * than approximately right.
 *
 * `checkExactness` defaults to true and throws when the inputs are too long for the base. That
 * is a deliberate choice over returning a possibly-wrong product — the failure is silent
 * otherwise, and a silently wrong multiplication is the worst kind of bug in a numeric library.
 */
export function multiplyByFft(
  a: readonly number[],
  b: readonly number[],
  base = 10,
  { checkExactness = true } = {},
): Digits {
  const needed = a.length + b.length
  let size = 1
  while (size < needed) size *= 2
  if (!isPowerOfTwo(size)) throw new BignumError('internal: padded size is not a power of two')

  if (checkExactness) {
    const limit = safeDigits(base)
    if (size > limit) {
      throw new BignumError(
        `base ${base} is exactly roundable only up to ${limit} coefficients; this product needs ${size}. Use a smaller base, or split the multiplication.`,
      )
    }
  }

  const padA = [...a, ...Array.from({ length: size - a.length }, () => 0)]
  const padB = [...b, ...Array.from({ length: size - b.length }, () => 0)]
  const raw = convolve(padA, padB)

  // Round to the integers the convolution is really made of, then carry.
  const out = raw.map((value) => Math.round(value))
  let carry = 0
  for (let i = 0; i < out.length; i++) {
    const total = out[i]! + carry
    out[i] = ((total % base) + base) % base
    carry = Math.floor(total / base)
  }
  while (carry > 0) {
    out.push(carry % base)
    carry = Math.floor(carry / base)
  }
  while (out.length > 1 && out.at(-1) === 0) out.pop()
  return out
}

/** The worst rounding distance in a transform-based product: how close it came to being wrong. */
export function roundingMargin(
  a: readonly number[],
  b: readonly number[],
): { worst: number; exact: boolean } {
  const needed = a.length + b.length
  let size = 1
  while (size < needed) size *= 2
  const padA = [...a, ...Array.from({ length: size - a.length }, () => 0)]
  const padB = [...b, ...Array.from({ length: size - b.length }, () => 0)]
  const raw = convolve(padA, padB)
  const worst = Math.max(...raw.map((value) => Math.abs(value - Math.round(value))))
  return { worst, exact: worst < 0.5 }
}

/** Multiply two decimal strings with the transform, and return a decimal string. */
export function multiplyDecimalStrings(a: string, b: string, base = 10): string {
  return fromDigits(multiplyByFft(toDigits(a, base), toDigits(b, base), base), base)
}

/**
 * Polynomial multiplication, which is the same operation with the carrying removed.
 *
 * Worth exposing separately because it is the honest shape of the algorithm: convolution
 * multiplies polynomials, and integers are polynomials in the base plus a carry pass. Signal
 * processing uses the first half and never needs the second.
 */
export function multiplyPolynomials(a: readonly number[], b: readonly number[]): number[] {
  const needed = a.length + b.length - 1
  let size = 1
  while (size < needed) size *= 2
  const padA = [...a, ...Array.from({ length: size - a.length }, () => 0)]
  const padB = [...b, ...Array.from({ length: size - b.length }, () => 0)]
  const spectrumA = fft(fromReal(padA))
  const spectrumB = fft(fromReal(padB))
  const product = spectrumA.map((z, i) => ({
    re: z.re * spectrumB[i]!.re - z.im * spectrumB[i]!.im,
    im: z.re * spectrumB[i]!.im + z.im * spectrumB[i]!.re,
  }))
  return inverseFft(product)
    .slice(0, needed)
    .map((z) => z.re)
}

/** The operation counts for the two methods, for the lesson's crossover chart. */
export function multiplicationCost(digits: number): { long: number; transform: number } {
  let size = 1
  while (size < 2 * digits) size *= 2
  return {
    long: digits * digits,
    // Three transforms of n log n butterflies, plus the pointwise product and the carry pass.
    transform: 3 * size * Math.log2(size) + size,
  }
}
