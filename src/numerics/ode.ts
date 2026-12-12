/**
 * Stepping a differential equation forward in time.
 *
 * Everything in this module solves the same problem — given where you are and the rule for
 * how fast things change, find where you will be — and they differ in how the arithmetic
 * fails. Three distinct failures are worth telling apart, because the fix for each is
 * different and applying the wrong one wastes a great deal of computer time:
 *
 *   • Too little accuracy. The step is too coarse for the method's order. Fix: smaller steps,
 *     or a higher-order method. This is the one everybody thinks of.
 *   • Drift. The method is accurate but loses a conserved quantity — energy, or in orbital
 *     mechanics the orbit itself — a little every step, forever. Smaller steps slow it without
 *     stopping it. Fix: a method that conserves the quantity by construction.
 *   • Instability. The step size exceeds the method's stability limit and the answer explodes
 *     by factors of ten per step, which is not inaccuracy but nonsense. Fix: an implicit
 *     method, or steps small enough to be unaffordable.
 *
 * The test suite produces all three.
 */

/** The right-hand side of y' = f(t, y). The state is a vector, so systems come for free. */
export type Derivative = (t: number, y: readonly number[]) => number[]

/** One recorded point of a solution. */
export interface Step {
  t: number
  y: number[]
}

export interface Solution {
  steps: Step[]
  /** How many times the derivative was evaluated: the cost that matters. */
  evaluations: number
  /** For the adaptive solver: how many proposed steps were rejected and retried. */
  rejected: number
}

function add(y: readonly number[], scale: number, delta: readonly number[]): number[] {
  return y.map((value, i) => value + scale * delta[i]!)
}

/**
 * Explicit (forward) Euler: go in the direction you are currently heading.
 *
 * The simplest possible answer and the one with the clearest failure. Error per step is
 * proportional to h², accumulating to h over a fixed interval — so first order, which means
 * halving the step buys only half the error. Three digits of accuracy costs a thousand steps
 * and six digits costs a million, which is why nobody uses it for real work.
 *
 * It earns its place by being transparent: every method below is visibly a patch on this one.
 */
export function euler(
  f: Derivative,
  t0: number,
  y0: readonly number[],
  h: number,
  steps: number,
): Solution {
  const out: Step[] = [{ t: t0, y: [...y0] }]
  let t = t0
  let y = [...y0]
  let evaluations = 0

  for (let step = 0; step < steps; step++) {
    const slope = f(t, y)
    evaluations += 1
    y = add(y, h, slope)
    t = t0 + (step + 1) * h // Accumulate from t0 rather than t += h, which drifts.
    out.push({ t, y: [...y] })
  }
  return { steps: out, evaluations, rejected: 0 }
}

/**
 * The midpoint method: look ahead half a step, then use the slope you find there.
 *
 * Second order from two derivative evaluations per step. The idea generalises — evaluate at
 * several points inside the step and take a weighted average — and that generalisation is the
 * Runge–Kutta family, of which this is the smallest useful member.
 */
export function midpoint(
  f: Derivative,
  t0: number,
  y0: readonly number[],
  h: number,
  steps: number,
): Solution {
  const out: Step[] = [{ t: t0, y: [...y0] }]
  let t = t0
  let y = [...y0]
  let evaluations = 0

  for (let step = 0; step < steps; step++) {
    const k1 = f(t, y)
    const k2 = f(t + h / 2, add(y, h / 2, k1))
    evaluations += 2
    y = add(y, h, k2)
    t = t0 + (step + 1) * h
    out.push({ t, y: [...y] })
  }
  return { steps: out, evaluations, rejected: 0 }
}

/**
 * Classical fourth-order Runge–Kutta: four evaluations, four orders.
 *
 * The default workhorse for decades, and still the right first choice for a smooth problem at
 * a fixed step. Fourth order is the sweet spot of the family: it costs four evaluations for
 * four orders, while fifth order costs six, and the extra accuracy stops paying for itself
 * before the extra work does.
 *
 * The weights (1, 2, 2, 1)/6 are Simpson's rule in disguise, which is not a coincidence —
 * integrating a derivative over a step *is* quadrature.
 */
export function rk4(
  f: Derivative,
  t0: number,
  y0: readonly number[],
  h: number,
  steps: number,
): Solution {
  const out: Step[] = [{ t: t0, y: [...y0] }]
  let t = t0
  let y = [...y0]
  let evaluations = 0

  for (let step = 0; step < steps; step++) {
    const k1 = f(t, y)
    const k2 = f(t + h / 2, add(y, h / 2, k1))
    const k3 = f(t + h / 2, add(y, h / 2, k2))
    const k4 = f(t + h, add(y, h, k3))
    evaluations += 4
    y = y.map((value, i) => value + (h / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!))
    t = t0 + (step + 1) * h
    out.push({ t, y: [...y] })
  }
  return { steps: out, evaluations, rejected: 0 }
}

export interface AdaptiveOptions {
  /** Absolute tolerance per component, per step. */
  tolerance?: number
  /** First step to try. The controller corrects a bad guess within a step or two. */
  initialStep?: number
  /** Refuse to go below this: the guard against an infinite loop at a singularity. */
  minStep?: number
  /**
   * Refuse to go above this. Not a performance knob — a correctness one.
   *
   * An adaptive solver measures the error of the step it is taking, which means it cannot
   * see a feature that falls entirely between its samples. On a solution that is flat
   * everywhere except a narrow spike, the error estimate is zero, the controller grows the
   * step by its maximum factor every time, and the solver strides over the spike and
   * reports success. The test suite does exactly that: the integral of a narrow Gaussian
   * comes back as zero, with no rejected steps and no warning.
   *
   * There is no way for the solver to fix this by itself; the information is not in the
   * samples. The caller knows the narrowest feature worth seeing, and this is where that
   * knowledge goes.
   */
  maxStep?: number
  maxSteps?: number
}

/**
 * Dormand–Prince RK45: the method behind `ode45` and most production ODE solvers.
 *
 * The trick is two methods sharing their work. The same six derivative evaluations produce
 * both a fourth-order and a fifth-order estimate of the step; their difference estimates the
 * error, and the error chooses the next step size. So accuracy becomes something the caller
 * asks for rather than something the caller has to guess a step size for — which is the whole
 * reason adaptive methods replaced fixed ones.
 *
 * The step-size formula is the practical heart of it: h_new = h · (tol/err)^(1/5), with a
 * safety factor because the estimate is itself approximate, and growth capped so one easy
 * stretch cannot launch the solver past a feature it has not noticed yet.
 */
export function dormandPrince(
  f: Derivative,
  t0: number,
  tEnd: number,
  y0: readonly number[],
  options: AdaptiveOptions = {},
): Solution {
  const {
    tolerance = 1e-8,
    initialStep = (tEnd - t0) / 100,
    minStep = 1e-14,
    maxStep = Math.abs(tEnd - t0),
    maxSteps = 100000,
  } = options

  // The Dormand–Prince tableau. The two weight rows are the fifth- and fourth-order answers.
  const a = [
    [1 / 5],
    [3 / 40, 9 / 40],
    [44 / 45, -56 / 15, 32 / 9],
    [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
    [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
    [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
  ]
  const c = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1]
  const fifth = [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84, 0]
  const fourth = [
    5179 / 57600,
    0,
    7571 / 16695,
    393 / 640,
    -92097 / 339200,
    187 / 2100,
    1 / 40,
  ]

  const out: Step[] = [{ t: t0, y: [...y0] }]
  let t = t0
  let y = [...y0]
  let h = Math.min(Math.abs(initialStep), Math.abs(tEnd - t0)) * Math.sign(tEnd - t0 || 1)
  let evaluations = 0
  let rejected = 0
  let taken = 0

  while ((tEnd - t) * Math.sign(h) > 0 && taken < maxSteps) {
    if ((t + h - tEnd) * Math.sign(h) > 0) h = tEnd - t // Land exactly on the endpoint.

    const k: number[][] = [f(t, y)]
    evaluations += 1
    for (let stage = 0; stage < 6; stage++) {
      let shifted = [...y]
      for (let j = 0; j <= stage; j++) {
        const coefficient = a[stage]![j]!
        if (coefficient !== 0) shifted = add(shifted, h * coefficient, k[j]!)
      }
      k.push(f(t + c[stage + 1]! * h, shifted))
      evaluations += 1
    }

    const yFifth = y.map(
      (value, i) => value + h * fifth.reduce((total, w, s) => total + w * k[s]![i]!, 0),
    )
    const yFourth = y.map(
      (value, i) => value + h * fourth.reduce((total, w, s) => total + w * k[s]![i]!, 0),
    )
    const error = Math.max(...yFifth.map((value, i) => Math.abs(value - yFourth[i]!)))

    if (error <= tolerance || Math.abs(h) <= minStep) {
      t = t + h
      y = yFifth // Local extrapolation: keep the better of the two estimates.
      out.push({ t, y: [...y] })
      taken += 1
    } else {
      rejected += 1
    }

    // The controller. 0.9 is the safety factor; the error can be zero on a linear stretch,
    // so the growth is capped rather than computed from a division by zero.
    const factor =
      error === 0 ? 5 : Math.min(5, Math.max(0.2, 0.9 * (tolerance / error) ** (1 / 5)))
    h = h * factor
    if (Math.abs(h) < minStep) h = minStep * Math.sign(h || 1)
    if (Math.abs(h) > maxStep) h = maxStep * Math.sign(h || 1)
  }
  return { steps: out, evaluations, rejected }
}

/**
 * Implicit (backward) Euler, with the implicit equation solved by Newton's iteration on a
 * numerical Jacobian.
 *
 * Only one thing recommends it: it is unconditionally stable. On a stiff problem — one with
 * two timescales, where the fast one has long since died away but still dictates the step size
 * every explicit method may use — this takes steps sized by the behaviour you care about
 * rather than by the behaviour that has already finished. The test suite has a problem where
 * explicit Euler needs a step below 2/1000 to avoid exploding and this is fine at 1/10.
 *
 * The cost is that every step solves a system of equations, so a step here costs far more than
 * a step there. Stiffness is what makes that trade worthwhile, and only stiffness.
 */
export function implicitEuler(
  f: Derivative,
  t0: number,
  y0: readonly number[],
  h: number,
  steps: number,
  { newtonSteps = 50, newtonTolerance = 1e-12 } = {},
): Solution {
  const out: Step[] = [{ t: t0, y: [...y0] }]
  let t = t0
  let y = [...y0]
  let evaluations = 0
  const n = y0.length

  for (let step = 0; step < steps; step++) {
    const tNext = t0 + (step + 1) * h
    // Solve g(z) = z - y - h·f(tNext, z) = 0 for z, starting from an explicit Euler guess.
    let z = add(y, h, f(t, y))
    evaluations += 1

    for (let iteration = 0; iteration < newtonSteps; iteration++) {
      const fz = f(tNext, z)
      evaluations += 1
      const g = z.map((value, i) => value - y[i]! - h * fz[i]!)
      if (Math.max(...g.map(Math.abs)) <= newtonTolerance) break

      // The Jacobian of g, by finite difference. Costs n extra evaluations per iteration,
      // which is exactly why implicit methods are expensive.
      const jacobian: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => 0))
      for (let j = 0; j < n; j++) {
        const delta = Math.max(Math.abs(z[j]!), 1) * 1e-8
        const shifted = [...z]
        shifted[j]! += delta
        const shiftedF = f(tNext, shifted)
        evaluations += 1
        for (let i = 0; i < n; i++) {
          const dfi = (shiftedF[i]! - fz[i]!) / delta
          jacobian[i]![j] = (i === j ? 1 : 0) - h * dfi
        }
      }
      const delta = solveSmall(jacobian, g)
      if (!delta) break
      z = z.map((value, i) => value - delta[i]!)
    }

    y = z
    t = tNext
    out.push({ t, y: [...y] })
  }
  return { steps: out, evaluations, rejected: 0 }
}

/**
 * A small dense solve with partial pivoting, local to this module.
 *
 * Deliberately not imported from the linear algebra module: that one throws on a singular
 * matrix, and a Newton step inside an ODE solver wants to abandon the iteration and keep the
 * previous estimate rather than abort the whole integration. Returning null says "no step
 * available" and the caller decides, which a thrown error would not allow.
 */
function solveSmall(a: number[][], b: readonly number[]): number[] | null {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]!])

  for (let k = 0; k < n; k++) {
    let best = k
    for (let i = k + 1; i < n; i++) {
      if (Math.abs(m[i]![k]!) > Math.abs(m[best]![k]!)) best = i
    }
    if (Math.abs(m[best]![k]!) < 1e-300) return null
    ;[m[k], m[best]] = [m[best]!, m[k]!]
    for (let i = k + 1; i < n; i++) {
      const factor = m[i]![k]! / m[k]![k]!
      for (let j = k; j <= n; j++) m[i]![j]! -= factor * m[k]![j]!
    }
  }
  const x = Array.from({ length: n }, () => 0)
  for (let i = n - 1; i >= 0; i--) {
    let total = m[i]![n]!
    for (let j = i + 1; j < n; j++) total -= m[i]![j]! * x[j]!
    x[i] = total / m[i]![i]!
  }
  return x
}

/** The fixed-step solvers, by name, for the comparison table. */
export const FIXED_STEP = {
  euler,
  midpoint,
  rk4,
  implicitEuler,
} satisfies Record<
  string,
  (f: Derivative, t0: number, y0: readonly number[], h: number, steps: number) => Solution
>

/**
 * The convergence order a fixed-step method actually achieves, measured by halving the step.
 *
 * Halving h divides the final error by 2^p for a method of order p, so p comes out of a
 * logarithm. Measured rather than claimed: the same code reports 1 for Euler, 2 for the
 * midpoint method and 4 for RK4, and reports a *lower* number the moment a problem violates
 * the smoothness those orders assume.
 */
export function observedOdeOrder(
  method: (
    f: Derivative,
    t0: number,
    y0: readonly number[],
    h: number,
    steps: number,
  ) => Solution,
  f: Derivative,
  t0: number,
  y0: readonly number[],
  tEnd: number,
  exact: (t: number) => number[],
  coarseSteps = 20,
): number {
  const errorFor = (steps: number) => {
    const h = (tEnd - t0) / steps
    const solution = method(f, t0, y0, h, steps)
    const last = solution.steps.at(-1)!
    const truth = exact(last.t)
    return Math.max(...last.y.map((value, i) => Math.abs(value - truth[i]!)))
  }
  const coarse = errorFor(coarseSteps)
  const fine = errorFor(coarseSteps * 2)
  if (fine === 0 || coarse === 0) return Number.NaN
  return Math.log2(coarse / fine)
}
