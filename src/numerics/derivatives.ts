/**
 * Numerical differentiation, where the two errors pull in opposite directions.
 *
 * A derivative is a limit as h goes to zero, and a finite-difference formula is that limit stopped
 * early. Stopping early costs *truncation* error, proportional to h. But the formula also divides
 * by h, and the subtraction in its numerator cancels — so the rounding error is proportional to
 * ε/h. Shrink h and one error falls while the other rises.
 *
 * That is the whole subject, and it has an exact consequence: there is a best h, it is nowhere
 * near zero, and the accuracy it buys is roughly *half* the digits a double holds. Eight correct
 * digits out of sixteen, for the forward difference, no matter how carefully the code is written.
 *
 * Then two methods that sidestep it entirely, because they never subtract:
 *
 *  - The complex step, f(x + ih)/h, which is exact to the last bit at h = 1e-20.
 *  - Dual numbers, which carry the derivative through the arithmetic and never approximate at all.
 *
 * Both are shorter than the Richardson extrapolation they replace, and neither has a step size to
 * tune. The reason to teach the finite difference first is that it explains why they are worth it.
 */

export class DerivativeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DerivativeError'
  }
}

export type RealFunction = (x: number) => number

/* -------------------------------------------------------------------------------------------
 * The finite differences
 * ---------------------------------------------------------------------------------------- */

function requireStep(h: number): void {
  if (!Number.isFinite(h) || h === 0) throw new DerivativeError('a step must be finite and non-zero')
}

/**
 * The definition, taken literally: (f(x + h) − f(x)) / h.
 *
 * First-order accurate: halving h halves the truncation error. The one worth knowing for its
 * failure mode rather than its accuracy.
 */
export function forwardDifference(f: RealFunction, x: number, h: number): number {
  requireStep(h)
  return (f(x + h) - f(x)) / h
}

/**
 * The symmetric version: (f(x + h) − f(x − h)) / 2h.
 *
 * Second-order accurate — the first-order error terms cancel between the two sides — for the same
 * two function evaluations. It is strictly better than the forward difference at every step size
 * and costs nothing extra, which makes the forward difference a choice almost nobody should make.
 */
export function centralDifference(f: RealFunction, x: number, h: number): number {
  requireStep(h)
  return (f(x + h) - f(x - h)) / (2 * h)
}

/**
 * The step that minimises the total error of the forward difference.
 *
 * Truncation is about |f''|·h/2 and rounding about 2ε|f|/h; setting the two equal gives
 * h ≈ 2√(ε·|f/f''|), which for a function whose scale and curvature are both order 1 is about
 * √ε ≈ 1.5e-8. The constant is not the point — the exponent is. Half the digits, by construction.
 */
export function forwardOptimalStep(x: number): number {
  return Math.sqrt(Number.EPSILON) * Math.max(Math.abs(x), 1)
}

/** The same for the central difference, where the balance gives h ≈ ∛ε ≈ 6e-6 and two thirds of the digits. */
export function centralOptimalStep(x: number): number {
  return Math.cbrt(Number.EPSILON) * Math.max(Math.abs(x), 1)
}

/**
 * Richardson extrapolation: combine two central differences to cancel the leading error term.
 *
 * D(h) = D + c·h² + O(h⁴), so (4·D(h/2) − D(h)) / 3 removes the h² term. One more function
 * evaluation buys two more orders of accuracy, and the same trick applied repeatedly is Romberg
 * integration, which the quadrature lesson uses for the same reason.
 */
export function richardson(f: RealFunction, x: number, h: number): number {
  requireStep(h)
  const coarse = centralDifference(f, x, h)
  const fine = centralDifference(f, x, h / 2)
  return (4 * fine - coarse) / 3
}

/* -------------------------------------------------------------------------------------------
 * The complex step, which does not subtract
 * ---------------------------------------------------------------------------------------- */

export interface Complex {
  readonly re: number
  readonly im: number
}

export const complex = (re: number, im = 0): Complex => ({ re, im })

export const addComplex = (a: Complex, b: Complex): Complex => complex(a.re + b.re, a.im + b.im)
export const subtractComplex = (a: Complex, b: Complex): Complex =>
  complex(a.re - b.re, a.im - b.im)
export const multiplyComplex = (a: Complex, b: Complex): Complex =>
  complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re)

export function divideComplex(a: Complex, b: Complex): Complex {
  const denominator = b.re * b.re + b.im * b.im
  if (denominator === 0) throw new DerivativeError('division by a complex zero')
  return complex(
    (a.re * b.re + a.im * b.im) / denominator,
    (a.im * b.re - a.re * b.im) / denominator,
  )
}

export const expComplex = (z: Complex): Complex =>
  complex(Math.exp(z.re) * Math.cos(z.im), Math.exp(z.re) * Math.sin(z.im))
export const sinComplex = (z: Complex): Complex =>
  complex(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im))
export const cosComplex = (z: Complex): Complex =>
  complex(Math.cos(z.re) * Math.cosh(z.im), -Math.sin(z.re) * Math.sinh(z.im))

/**
 * The derivative as Im f(x + ih) / h, which involves no subtraction of nearly equal numbers.
 *
 * The Taylor expansion of f(x + ih) is f(x) + ih·f'(x) − h²f''(x)/2 − …, so the imaginary part is
 * h·f'(x) + O(h³) and the real part never enters the division. There is nothing to cancel, so h can
 * be taken absurdly small — 1e-20, 1e-100 — and the only error left is the O(h³) truncation, which
 * at h = 1e-20 is below anything a double can represent.
 *
 * Squire and Trapp, 1998, though the identity is Lyness and Moler's from 1967. The catch is real:
 * `f` must be written in complex arithmetic, so `abs`, `max` and comparisons in the function body
 * have to be reconsidered. For a function made of arithmetic and the usual transcendentals it is a
 * free exact derivative.
 */
export function complexStep(f: (z: Complex) => Complex, x: number, h = 1e-20): number {
  requireStep(h)
  return f(complex(x, h)).im / h
}

/* -------------------------------------------------------------------------------------------
 * Dual numbers: forward-mode automatic differentiation
 * ---------------------------------------------------------------------------------------- */

/**
 * A value and its derivative, carried together through every operation.
 *
 * Not an approximation of any kind, and not symbolic differentiation either: no expression is
 * built and nothing is simplified. Each arithmetic operation applies the chain rule to the pair it
 * already has, so the derivative arrives with the value, exact to the same precision, for a
 * constant factor of extra work.
 */
export interface Dual {
  readonly value: number
  readonly derivative: number
}

export const constant = (value: number): Dual => ({ value, derivative: 0 })
/** The variable being differentiated with respect to: its derivative is 1. */
export const variable = (value: number): Dual => ({ value, derivative: 1 })

export const addDual = (a: Dual, b: Dual): Dual => ({
  value: a.value + b.value,
  derivative: a.derivative + b.derivative,
})

export const subtractDual = (a: Dual, b: Dual): Dual => ({
  value: a.value - b.value,
  derivative: a.derivative - b.derivative,
})

/** The product rule, which is what multiplication of duals *is*. */
export const multiplyDual = (a: Dual, b: Dual): Dual => ({
  value: a.value * b.value,
  derivative: a.derivative * b.value + a.value * b.derivative,
})

export function divideDual(a: Dual, b: Dual): Dual {
  if (b.value === 0) throw new DerivativeError('division by a dual zero')
  return {
    value: a.value / b.value,
    derivative: (a.derivative * b.value - a.value * b.derivative) / (b.value * b.value),
  }
}

export const sinDual = (a: Dual): Dual => ({
  value: Math.sin(a.value),
  derivative: Math.cos(a.value) * a.derivative,
})

export const cosDual = (a: Dual): Dual => ({
  value: Math.cos(a.value),
  derivative: -Math.sin(a.value) * a.derivative,
})

export const expDual = (a: Dual): Dual => ({
  value: Math.exp(a.value),
  derivative: Math.exp(a.value) * a.derivative,
})

export function logDual(a: Dual): Dual {
  if (a.value <= 0) throw new DerivativeError('the logarithm of a non-positive dual')
  return { value: Math.log(a.value), derivative: a.derivative / a.value }
}

export function powDual(a: Dual, exponent: number): Dual {
  return {
    value: a.value ** exponent,
    derivative: exponent * a.value ** (exponent - 1) * a.derivative,
  }
}

/** Differentiate a function written in dual arithmetic. No step size, because there is no step. */
export function differentiate(f: (d: Dual) => Dual, x: number): number {
  return f(variable(x)).derivative
}

/* -------------------------------------------------------------------------------------------
 * Measuring the trade-off
 * ---------------------------------------------------------------------------------------- */

export interface StepRow {
  h: number
  forward: number
  central: number
  forwardError: number
  centralError: number
}

/** The error of both finite differences across a range of step sizes: the U-shaped curve. */
export function stepSweep(
  f: RealFunction,
  x: number,
  exact: number,
  exponents: readonly number[],
): StepRow[] {
  return exponents.map((exponent) => {
    const h = 10 ** exponent
    const forward = forwardDifference(f, x, h)
    const central = centralDifference(f, x, h)
    return {
      h,
      forward,
      central,
      forwardError: Math.abs(forward - exact) / Math.abs(exact),
      centralError: Math.abs(central - exact) / Math.abs(exact),
    }
  })
}

/** The smallest error in a sweep, and the step that produced it. */
export function bestStep(rows: readonly StepRow[], which: 'forward' | 'central'): StepRow {
  if (rows.length === 0) throw new DerivativeError('an empty sweep has no best step')
  const key = which === 'forward' ? 'forwardError' : 'centralError'
  return rows.reduce((best, row) => (row[key] < best[key] ? row : best))
}
