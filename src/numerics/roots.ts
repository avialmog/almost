/**
 * Finding where a function crosses zero.
 *
 * This is the first module where the reader meets the central trade of numerical computing:
 * speed against safety. Bisection cannot fail and cannot be hurried — it buys exactly one
 * bit per step, forever. Newton's method can double its correct digits every step and can
 * also run off to infinity from a starting point that looked fine. Nothing here is a better
 * version of anything else; they sit at different points on that trade.
 *
 * Every method returns its whole trace rather than just the answer, because the trace is the
 * lesson. "Converges quadratically" is a claim a reader should be able to measure, and
 * `observedOrder` below measures it from the trace the browser just computed.
 */

import { EPSILON } from './float'

/** A real function of one real variable. */
export type RealFunction = (x: number) => number

/** One step of a root-finder, as it happened. */
export interface Iteration {
  /** 1 for the first step. */
  step: number
  /** The method's estimate of the root after this step. */
  x: number
  /** The function there. For a converging method this marches towards zero. */
  fx: number
  /**
   * The interval still known to contain a root, for the methods that keep one.
   * Bracketing methods have this; open methods (Newton, secant) do not.
   */
  bracket?: readonly [number, number]
}

/** Why a run stopped. Reading this matters: `exhausted` means the answer is not trustworthy. */
export type Stop =
  /** |f(x)| or the bracket width fell below the tolerance. The normal, happy ending. */
  | 'tolerance'
  /** The iteration limit ran out first. The last estimate is just the last estimate. */
  | 'exhausted'
  /** The method divided by something that had gone to zero: a flat spot, or two equal values. */
  | 'degenerate'
  /** A bracketing method was handed an interval whose ends have the same sign. */
  | 'not-bracketed'

export interface RootResult {
  /** The best estimate. Meaningless unless `stop` is `'tolerance'` — check it. */
  root: number
  /** Every step, in order. The teaching material plots this. */
  iterations: readonly Iteration[]
  stop: Stop
  /** How many times the function itself was called. The honest measure of cost. */
  evaluations: number
}

export interface RootOptions {
  /** Stop when |f(x)| is at most this. Default 1e-12. */
  tolerance?: number
  /** Give up after this many steps. Default 100. */
  maxSteps?: number
}

const DEFAULTS = { tolerance: 1e-12, maxSteps: 100 }

/**
 * Append the final estimate to a trace, unless it is already the last entry.
 *
 * The open methods check their stopping condition at the top of a step, so the estimate that
 * satisfies it was recorded at the end of the previous step. Pushing it again put a repeated
 * point at the end of every trace — harmless to the answer, and quietly fatal to anything
 * that reads the trace: a repeated point is an error ratio of exactly 1, so a convergence
 * measurement taken from it reports linear convergence for a quadratic method.
 */
function recordFinal(iterations: Iteration[], step: number, x: number, fx: number): void {
  if (iterations.at(-1)?.x === x) return
  iterations.push({ step, x, fx })
}

/**
 * Bisection: halve the bracket, keep the half that still changes sign.
 *
 * The only method here that cannot fail. If f is continuous and the ends disagree in sign,
 * a root is inside, and halving an interval that contains a root leaves a half that contains
 * a root. The price is that it is blind — it never looks at *how big* f is, only at its
 * sign, so a function that is nearly zero across most of the bracket helps it not at all.
 *
 * Linear convergence with rate exactly 1/2: the error is multiplied by 1/2 every step, so it
 * gains one bit per step and needs about 52 steps to exhaust a double, from any bracket.
 */
export function bisection(
  f: RealFunction,
  lower: number,
  upper: number,
  options: RootOptions = {},
): RootResult {
  const { tolerance, maxSteps } = { ...DEFAULTS, ...options }
  const iterations: Iteration[] = []
  let evaluations = 2

  let a = lower
  let b = upper
  let fa = f(a)
  let fb = f(b)

  if (fa === 0) return { root: a, iterations, stop: 'tolerance', evaluations }
  if (fb === 0) return { root: b, iterations, stop: 'tolerance', evaluations }
  if (Math.sign(fa) === Math.sign(fb)) {
    return { root: Number.NaN, iterations, stop: 'not-bracketed', evaluations }
  }

  let mid = a
  for (let step = 1; step <= maxSteps; step++) {
    mid = a + (b - a) / 2 // Not (a + b) / 2, which can overflow and can land outside [a, b].
    const fmid = f(mid)
    evaluations += 1
    iterations.push({ step, x: mid, fx: fmid, bracket: [a, b] })

    // The second clause is the one that is easy to leave out and then loop forever. Once a
    // and b are adjacent doubles, a + (b - a) / 2 rounds back to a, so `b - a === 0` never
    // comes true and the bracket stops shrinking. Comparing the midpoint to the ends is the
    // test that actually terminates: it says "there is no double left between these two".
    if (Math.abs(fmid) <= tolerance || mid === a || mid === b) {
      return { root: mid, iterations, stop: 'tolerance', evaluations }
    }
    if (Math.sign(fmid) === Math.sign(fa)) {
      a = mid
      fa = fmid
    } else {
      b = mid
      fb = fmid
    }
  }
  return { root: mid, iterations, stop: 'exhausted', evaluations }
}

/**
 * False position (regula falsi): like bisection, but take the straight line through the two
 * ends and keep its root instead of the midpoint.
 *
 * It uses the values of f and not only their signs, so on a gently curved function it is far
 * faster than bisection. Its famous weakness is in the test suite: on a function that is very
 * steep at one end, the same end is retained over and over, the bracket stops shrinking, and
 * the approach to the root becomes *linear and slow* — slower than bisection, while still
 * being safe. (The Illinois variant halves the stale end's value to fix this; it is left out
 * here so the failure is visible.)
 */
export function falsePosition(
  f: RealFunction,
  lower: number,
  upper: number,
  options: RootOptions = {},
): RootResult {
  const { tolerance, maxSteps } = { ...DEFAULTS, ...options }
  const iterations: Iteration[] = []
  let evaluations = 2

  let a = lower
  let b = upper
  let fa = f(a)
  let fb = f(b)

  if (Math.sign(fa) === Math.sign(fb) && fa !== 0 && fb !== 0) {
    return { root: Number.NaN, iterations, stop: 'not-bracketed', evaluations }
  }

  let x = a
  for (let step = 1; step <= maxSteps; step++) {
    if (fb === fa) return { root: x, iterations, stop: 'degenerate', evaluations }
    x = b - (fb * (b - a)) / (fb - fa)
    const fx = f(x)
    evaluations += 1
    iterations.push({ step, x, fx, bracket: [Math.min(a, b), Math.max(a, b)] })

    if (Math.abs(fx) <= tolerance) {
      return { root: x, iterations, stop: 'tolerance', evaluations }
    }
    if (Math.sign(fx) === Math.sign(fa)) {
      a = x
      fa = fx
    } else {
      b = x
      fb = fx
    }
  }
  return { root: x, iterations, stop: 'exhausted', evaluations }
}

/**
 * Newton's method: follow the tangent to where it crosses zero.
 *
 * Quadratically convergent near a simple root — the number of correct digits roughly doubles
 * per step, which is why it is everywhere. It is also the method with the most ways to go
 * wrong, and the test suite exercises each: a derivative of zero (the tangent is horizontal
 * and the next estimate is at infinity), a cycle between two points that each point at the
 * other, and a slide away to infinity from a starting point on the wrong side of a maximum.
 *
 * At a double root convergence degrades to linear with rate 1/2, which is the same speed as
 * bisection with none of its safety.
 */
export function newton(
  f: RealFunction,
  derivative: RealFunction,
  start: number,
  options: RootOptions = {},
): RootResult {
  const { tolerance, maxSteps } = { ...DEFAULTS, ...options }
  const iterations: Iteration[] = []
  let evaluations = 0

  let x = start
  for (let step = 1; step <= maxSteps; step++) {
    const fx = f(x)
    const dfx = derivative(x)
    evaluations += 2

    if (Math.abs(fx) <= tolerance) {
      recordFinal(iterations, step, x, fx)
      return { root: x, iterations, stop: 'tolerance', evaluations }
    }
    if (dfx === 0 || !Number.isFinite(dfx)) {
      recordFinal(iterations, step, x, fx)
      return { root: x, iterations, stop: 'degenerate', evaluations }
    }

    x = x - fx / dfx
    iterations.push({ step, x, fx: f(x) })
    evaluations += 1

    if (!Number.isFinite(x)) {
      return { root: x, iterations, stop: 'degenerate', evaluations }
    }
  }
  return { root: x, iterations, stop: 'exhausted', evaluations }
}

/**
 * The secant method: Newton's method with the derivative replaced by the slope through the
 * last two points.
 *
 * This matters more than it looks. A derivative is often unavailable — f might be the output
 * of a simulation — and the secant method needs only f. It gives up a little speed for it:
 * the convergence order is the golden ratio, 1.618, rather than 2. Measured per *function
 * evaluation* rather than per step it is often the faster of the two, because Newton pays for
 * two evaluations a step and the secant method pays for one.
 *
 * Like Newton it keeps no bracket, so it can leave the region entirely.
 */
export function secant(
  f: RealFunction,
  first: number,
  second: number,
  options: RootOptions = {},
): RootResult {
  const { tolerance, maxSteps } = { ...DEFAULTS, ...options }
  const iterations: Iteration[] = []
  let evaluations = 2

  let previous = first
  let current = second
  let fPrevious = f(previous)
  let fCurrent = f(current)

  for (let step = 1; step <= maxSteps; step++) {
    if (Math.abs(fCurrent) <= tolerance) {
      recordFinal(iterations, step, current, fCurrent)
      return { root: current, iterations, stop: 'tolerance', evaluations }
    }
    const slope = (fCurrent - fPrevious) / (current - previous)
    if (slope === 0 || !Number.isFinite(slope)) {
      recordFinal(iterations, step, current, fCurrent)
      return { root: current, iterations, stop: 'degenerate', evaluations }
    }

    const next = current - fCurrent / slope
    const fNext = f(next)
    evaluations += 1
    iterations.push({ step, x: next, fx: fNext })

    previous = current
    fPrevious = fCurrent
    current = next
    fCurrent = fNext

    if (!Number.isFinite(current)) {
      return { root: current, iterations, stop: 'degenerate', evaluations }
    }
  }
  return { root: current, iterations, stop: 'exhausted', evaluations }
}

/**
 * Brent's method: bisection's safety with the speed of something better.
 *
 * It keeps a bracket at all times, so it inherits bisection's guarantee, but each step it
 * tries an inverse quadratic interpolation through its three best points, falls back to a
 * secant step, and falls back again to bisection if the clever step would land outside the
 * bracket or fail to shrink it fast enough. This is the method a library ships when the
 * caller has a bracket and no derivative.
 *
 * The bookkeeping below is the point rather than an obstacle: a production root-finder is
 * mostly the logic that decides when *not* to be clever.
 */
export function brent(
  f: RealFunction,
  lower: number,
  upper: number,
  options: RootOptions = {},
): RootResult {
  const { tolerance, maxSteps } = { ...DEFAULTS, ...options }
  const iterations: Iteration[] = []
  let evaluations = 2

  let a = lower
  let b = upper
  let fa = f(a)
  let fb = f(b)

  if (Math.sign(fa) === Math.sign(fb) && fa !== 0 && fb !== 0) {
    return { root: Number.NaN, iterations, stop: 'not-bracketed', evaluations }
  }
  // Keep b as the better of the two, so b is always the current estimate.
  if (Math.abs(fa) < Math.abs(fb)) {
    ;[a, b] = [b, a]
    ;[fa, fb] = [fb, fa]
  }

  let c = a
  let fc = fa
  let previousStep = b - a
  let usedBisection = true

  for (let step = 1; step <= maxSteps; step++) {
    if (Math.abs(fb) <= tolerance) {
      return { root: b, iterations, stop: 'tolerance', evaluations }
    }

    let candidate: number
    if (fa !== fc && fb !== fc && a !== c) {
      // Inverse quadratic: fit x as a quadratic in f through (a, b, c) and evaluate at f = 0.
      candidate =
        (a * fb * fc) / ((fa - fb) * (fa - fc)) +
        (b * fa * fc) / ((fb - fa) * (fb - fc)) +
        (c * fa * fb) / ((fc - fa) * (fc - fb))
    } else {
      candidate = b - (fb * (b - a)) / (fb - fa)
    }

    // Accept the clever step only if it lands well inside the bracket and is shrinking the
    // step size. Otherwise bisect: this is the clause that preserves the guarantee.
    const low = Math.min(a, b)
    const high = Math.max(a, b)
    const inside = candidate > low + (high - low) / 100 && candidate < high - (high - low) / 100
    const shrinking = Math.abs(candidate - b) < Math.abs(previousStep) / 2
    if (!inside || !(shrinking || usedBisection)) {
      candidate = b + (a - b) / 2
      usedBisection = true
    } else {
      usedBisection = false
    }

    previousStep = candidate - b
    const fCandidate = f(candidate)
    evaluations += 1
    iterations.push({ step, x: candidate, fx: fCandidate, bracket: [low, high] })

    c = b
    fc = fb
    if (Math.sign(fa) === Math.sign(fCandidate)) {
      a = candidate
      fa = fCandidate
    } else {
      b = candidate
      fb = fCandidate
    }
    if (Math.abs(fa) < Math.abs(fb)) {
      ;[a, b] = [b, a]
      ;[fa, fb] = [fb, fa]
    }
    if (a === b) return { root: b, iterations, stop: 'tolerance', evaluations }
  }
  return { root: b, iterations, stop: 'exhausted', evaluations }
}

/** The root-finders that take a bracket, by name, for the lesson's comparison table. */
export const BRACKETING = {
  bisection,
  falsePosition,
  brent,
} satisfies Record<string, (f: RealFunction, a: number, b: number, o?: RootOptions) => RootResult>

/**
 * The convergence order a run actually achieved, measured from its own trace.
 *
 * If the error shrinks as e_{n+1} ≈ C·e_n^p then log e_{n+1} is linear in log e_n with slope
 * p, so p falls out of the ratio of two successive log-error differences. This is the number
 * the lesson compares against the theory: about 1 for bisection, 1.6 for the secant method,
 * 2 for Newton.
 *
 * Steps whose error has already reached the floor of double precision are dropped. They are
 * not converging any more — they are rounding — and including them drives the estimate to
 * nonsense. Returns NaN if fewer than three usable steps survive, which is the honest answer
 * rather than a number nobody should trust.
 */
export function observedOrder(result: RootResult, exactRoot: number): number {
  const scale = Math.max(Math.abs(exactRoot), 1)
  const errors = result.iterations
    .map((iteration) => Math.abs(iteration.x - exactRoot))
    .filter((error) => error > scale * 1e-14 && error > 0)

  if (errors.length < 3) return Number.NaN

  const orders: number[] = []
  for (let n = 1; n < errors.length - 1; n++) {
    const numerator = Math.log(errors[n + 1]! / errors[n]!)
    const denominator = Math.log(errors[n]! / errors[n - 1]!)
    if (Number.isFinite(numerator) && Number.isFinite(denominator) && denominator !== 0) {
      orders.push(numerator / denominator)
    }
  }
  if (orders.length === 0) return Number.NaN
  // The last few steps are the asymptotic regime; the first ones are still finding the root.
  const tail = orders.slice(-3)
  return tail.reduce((total, order) => total + order, 0) / tail.length
}

/**
 * A derivative by finite difference, for when the reader has no analytic one.
 *
 * The step size is the subject here, not a detail. A central difference has truncation error
 * proportional to h² and rounding error proportional to ε/h, and the sum of those is smallest
 * near h = ε^(1/3), which is about 6e-6 — so the best a central difference can do is about
 * 10 correct digits, not 16. Scaling by |x| keeps that true far from the origin.
 *
 * Handing this to `newton` costs it its quadratic convergence in the last few digits, and the
 * lesson measures exactly that, which is the honest case for deriving f' by hand.
 */
export function numericalDerivative(
  f: RealFunction,
  relativeStep = Math.cbrt(EPSILON),
): RealFunction {
  return (x: number) => {
    const h = relativeStep * Math.max(Math.abs(x), 1)
    return (f(x + h) - f(x - h)) / (2 * h)
  }
}
