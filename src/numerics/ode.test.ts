import { describe, expect, it } from 'vitest'
import {
  dormandPrince,
  euler,
  implicitEuler,
  midpoint,
  observedOdeOrder,
  rk4,
  type Derivative,
} from './ode'

/** y' = y, y(0) = 1, so y(t) = e^t: the test case with the shortest exact answer. */
const exponential: Derivative = (_t, y) => [y[0]!]
const exponentialExact = (t: number) => [Math.exp(t)]

/** The harmonic oscillator as a system: y'' = -y, written as two first-order equations. */
const oscillator: Derivative = (_t, y) => [y[1]!, -y[0]!]
const oscillatorExact = (t: number) => [Math.cos(t), -Math.sin(t)]

/**
 * A solution that is flat everywhere except a spike of width about 0.03 at t = 5. Its
 * integral over [0, 10] is √(π/1000).
 */
const narrowSpike: Derivative = (t) => [Math.exp(-((t - 5) ** 2) / 0.001)]

/** The energy of the oscillator, which the true solution conserves exactly. */
const energy = (y: readonly number[]) => (y[0]! ** 2 + y[1]! ** 2) / 2

describe('the orders are what the methods claim, measured', () => {
  it('Euler is first order', () => {
    expect(
      observedOdeOrder(euler, exponential, 0, [1], 1, exponentialExact),
    ).toBeCloseTo(1, 1)
  })

  it('the midpoint method is second order', () => {
    expect(
      observedOdeOrder(midpoint, exponential, 0, [1], 1, exponentialExact),
    ).toBeCloseTo(2, 1)
  })

  it('RK4 is fourth order', () => {
    expect(observedOdeOrder(rk4, exponential, 0, [1], 1, exponentialExact)).toBeCloseTo(4, 1)
  })

  it('implicit Euler is first order too: stability is not accuracy', () => {
    expect(
      observedOdeOrder(implicitEuler, exponential, 0, [1], 1, exponentialExact),
    ).toBeCloseTo(1, 1)
  })

  it('and the orders translate into a cost ratio worth caring about', () => {
    // Four digits at t = 1 on y' = y, measured for each method.
    //
    // The target is 1e-4 rather than 1e-6 for a reason worth stating: to reach six digits
    // Euler needs over a million steps, and this solver records every step, so the test
    // would allocate a million state vectors and time out. That is the cost ratio made
    // concrete — Euler's work is not merely slower, it is large enough to be an obstacle to
    // *demonstrating* how slow it is.
    const errorFor = (method: typeof euler, steps: number) =>
      Math.abs(method(exponential, 0, [1], 1 / steps, steps).steps.at(-1)!.y[0]! - Math.E)

    let eulerSteps = 1
    while (errorFor(euler, eulerSteps) > 1e-4 && eulerSteps < 1e6) eulerSteps *= 2
    let rk4Steps = 1
    while (errorFor(rk4, rk4Steps) > 1e-4 && rk4Steps < 1e6) rk4Steps *= 2

    expect(eulerSteps).toBeGreaterThan(5000)
    expect(rk4Steps).toBeLessThan(16)
    // Counting derivative evaluations, not steps: Euler pays once a step and RK4 four times,
    // and RK4 still wins by three orders of magnitude.
    expect(rk4Steps * 4).toBeLessThan(eulerSteps / 100)
  })
})

describe('solving a system, not just a scalar', () => {
  it('tracks the harmonic oscillator through a full period', () => {
    const solution = rk4(oscillator, 0, [1, 0], 0.001, 2000)
    const final = solution.steps.at(-1)!
    const truth = oscillatorExact(final.t)
    expect(final.y[0]!).toBeCloseTo(truth[0]!, 9)
    expect(final.y[1]!).toBeCloseTo(truth[1]!, 9)
  })

  it('records every step, starting with the initial condition', () => {
    const solution = euler(exponential, 0, [1], 0.1, 10)
    expect(solution.steps).toHaveLength(11)
    expect(solution.steps[0]).toEqual({ t: 0, y: [1] })
    expect(solution.steps.at(-1)!.t).toBeCloseTo(1, 12)
  })

  it('accumulates time from t0 rather than by repeated addition', () => {
    // 0.1 is not representable, so t += 0.1 a thousand times lands at 99.9999999999986
    // instead of 100. Multiplying instead keeps the grid exact to within one rounding.
    const solution = euler(exponential, 0, [1], 0.1, 1000)
    expect(solution.steps.at(-1)!.t).toBe(100)
    let drifted = 0
    for (let i = 0; i < 1000; i++) drifted += 0.1
    expect(Math.abs(drifted - 100)).toBeGreaterThan(Math.abs(solution.steps.at(-1)!.t - 100))
  })

  it('does not alias the caller’s initial state', () => {
    const y0 = [1, 2]
    rk4(oscillator, 0, y0, 0.1, 5)
    expect(y0).toEqual([1, 2])
  })
})

describe('drift: an accurate method that loses something anyway', () => {
  it('Euler gains energy every step, without bound', () => {
    // The oscillator's energy is conserved exactly by the true solution. Explicit Euler
    // spirals outward: after a hundred periods the amplitude is visibly wrong, and no step
    // size removes it — it only slows it down.
    const solution = euler(oscillator, 0, [1, 0], 0.01, 100 * 628)
    const finalEnergy = energy(solution.steps.at(-1)!.y)
    expect(finalEnergy).toBeGreaterThan(energy([1, 0]) * 10)
  })

  it('halving the step slows the drift but does not stop it', () => {
    const driftAt = (h: number, steps: number) =>
      energy(euler(oscillator, 0, [1, 0], h, steps).steps.at(-1)!.y) - energy([1, 0])
    const coarse = driftAt(0.01, 6280)
    const fine = driftAt(0.005, 12560)
    expect(fine).toBeLessThan(coarse)
    expect(fine).toBeGreaterThan(0.001) // Still there, and still one-directional.
  })

  it('implicit Euler loses energy, which is the mirror-image failure', () => {
    const solution = implicitEuler(oscillator, 0, [1, 0], 0.01, 6280)
    expect(energy(solution.steps.at(-1)!.y)).toBeLessThan(energy([1, 0]) * 0.99)
  })

  it('RK4 drifts far more slowly, but still drifts', () => {
    const solution = rk4(oscillator, 0, [1, 0], 0.01, 6280)
    const drift = Math.abs(energy(solution.steps.at(-1)!.y) - energy([1, 0]))
    expect(drift).toBeLessThan(1e-9)
    expect(drift).toBeGreaterThan(0)
  })
})

describe('stiffness: the failure that is not about accuracy at all', () => {
  // y' = -1000(y - cos t) - sin t. The exact solution is y = cos t, a slow, gentle curve.
  // The -1000 term is a fast transient that has died within 0.005 of the start and then
  // dictates the stable step size for every explicit method for the rest of the run.
  const stiff: Derivative = (t, y) => [-1000 * (y[0]! - Math.cos(t)) - Math.sin(t)]
  const stiffExact = (t: number) => [Math.cos(t)]

  it('explicit Euler explodes at a step size the solution does not need', () => {
    // The stability limit is h < 2/1000. At h = 0.01, five times over, it does not merely
    // lose accuracy: it grows by a factor of nine per step.
    const solution = euler(stiff, 0, [1], 0.01, 200)
    const final = solution.steps.at(-1)!.y[0]!
    expect(Number.isFinite(final) ? Math.abs(final) : Infinity).toBeGreaterThan(1e10)
  })

  it('and it is not inaccuracy: at a step within the limit it is fine', () => {
    const solution = euler(stiff, 0, [1], 0.001, 2000)
    const final = solution.steps.at(-1)!
    expect(final.y[0]!).toBeCloseTo(stiffExact(final.t)[0]!, 2)
  })

  it('RK4 explodes too, at a slightly larger step: order does not buy stability', () => {
    const solution = rk4(stiff, 0, [1], 0.01, 200)
    const final = solution.steps.at(-1)!.y[0]!
    expect(Number.isFinite(final) ? Math.abs(final) : Infinity).toBeGreaterThan(1e10)
  })

  it('implicit Euler is untroubled at a hundred times that step', () => {
    const solution = implicitEuler(stiff, 0, [1], 0.1, 20)
    const final = solution.steps.at(-1)!
    expect(final.y[0]!).toBeCloseTo(stiffExact(final.t)[0]!, 1)
    expect(Number.isFinite(final.y[0]!)).toBe(true)
  })

  it('implicit Euler stays stable at any step size, which is the whole claim', () => {
    for (const h of [0.01, 0.1, 0.5, 1]) {
      const solution = implicitEuler(stiff, 0, [1], h, Math.ceil(2 / h))
      const final = solution.steps.at(-1)!.y[0]!
      expect(Math.abs(final), `h = ${h}`).toBeLessThan(2)
    }
  })

  it('and it pays for that in derivative evaluations per step', () => {
    const steps = 20
    const implicitCost = implicitEuler(stiff, 0, [1], 0.1, steps).evaluations / steps
    const explicitCost = euler(stiff, 0, [1], 0.1, steps).evaluations / steps
    expect(explicitCost).toBe(1)
    expect(implicitCost).toBeGreaterThan(3)
  })
})

describe('Dormand–Prince: ask for accuracy, not for a step size', () => {
  it('hits the tolerance it was given', () => {
    for (const tolerance of [1e-6, 1e-9, 1e-12]) {
      const solution = dormandPrince(exponential, 0, 1, [1], { tolerance })
      const final = solution.steps.at(-1)!
      expect(final.t).toBeCloseTo(1, 12)
      expect(Math.abs(final.y[0]! - Math.E), `tolerance ${tolerance}`).toBeLessThan(
        tolerance * 1000,
      )
    }
  })

  it('lands exactly on the endpoint rather than overshooting it', () => {
    const solution = dormandPrince(oscillator, 0, 7.3, [1, 0], { tolerance: 1e-9 })
    expect(solution.steps.at(-1)!.t).toBe(7.3)
  })

  it('takes large steps where the solution is easy and small ones where it is not', () => {
    // A solution with a sharp feature near t = 5 and nothing happening elsewhere. With the
    // step capped so the feature cannot be jumped over, the step sizes tell the story.
    const solution = dormandPrince(narrowSpike, 0, 10, [0], {
      tolerance: 1e-9,
      maxStep: 0.05,
    })
    const gaps = solution.steps
      .slice(1)
      .map((step, i) => ({ t: step.t, gap: step.t - solution.steps[i]!.t }))
    const gapNear = Math.min(...gaps.filter(({ t }) => Math.abs(t - 5) < 0.1).map((g) => g.gap))
    const gapFar = Math.max(...gaps.filter(({ t }) => t < 3).map((g) => g.gap))
    expect(gapFar).toBeGreaterThan(gapNear * 5)
  })

  it('steps straight over a narrow feature and reports success — the trap', () => {
    // This is the most useful failure in the module, and it is not a bug in the solver.
    // The integral of this Gaussian is √(π/1000) ≈ 0.0561. Left to choose its own steps,
    // the solver samples a flat function, measures zero error, grows the step fivefold
    // every time, and walks past the spike without ever evaluating inside it. The answer
    // comes back as zero — with no rejected steps, no warning, and an error estimate that
    // was correct about every step it actually took.
    const exact = Math.sqrt(Math.PI / 1000)
    const blind = dormandPrince(narrowSpike, 0, 10, [0], { tolerance: 1e-10 })
    expect(blind.steps.at(-1)!.y[0]!).toBeLessThan(exact / 100)
    expect(blind.rejected).toBe(0)

    // Capping the step at something smaller than the feature is the only cure, and it has
    // to come from the caller, who is the only one who knows the feature is there.
    const sighted = dormandPrince(narrowSpike, 0, 10, [0], {
      tolerance: 1e-10,
      maxStep: 0.01,
    })
    expect(sighted.steps.at(-1)!.y[0]!).toBeCloseTo(exact, 8)
  })

  it('rejects steps when it has to, and says how many', () => {
    // Forced to start with a step far too large for the feature it is inside.
    const solution = dormandPrince(oscillator, 0, 20, [1, 0], {
      tolerance: 1e-12,
      initialStep: 10,
    })
    expect(solution.rejected).toBeGreaterThan(0)
  })

  it('can have its step capped by stability rather than by accuracy', () => {
    // Found while porting this module to C#, and it contradicts the obvious reading of the
    // step-size tests above. y' = -200ty decays to nothing by t = 0.5, so from there on the
    // solution is flat, the error estimate is zero, and the steps ought to grow to the cap.
    //
    // They do not. They sit at about 0.01 for the whole remaining interval. The decay rate is
    // -200t, which grows with t, and an explicit method is stable only while the product of
    // the rate and the step is roughly below 3 in magnitude; at t = 1.6 that pins h near 0.01
    // however little accuracy is being asked for. Push past it and the error estimate
    // explodes, so the controller backs off — the accuracy machinery enforcing a stability
    // limit it knows nothing about.
    //
    // The consequence: an adaptive explicit solver on a stiff problem does not fail. It quietly
    // does a hundred times the work it looks like it should need, and the step size is the only
    // place that shows.
    const decaying: Derivative = (t, y) => [-200 * t * y[0]!]
    const solution = dormandPrince(decaying, 0, 2, [1], { tolerance: 1e-9 })

    const tail: number[] = []
    for (let i = 1; i < solution.steps.length; i += 1) {
      if (solution.steps[i - 1]!.t > 1) {
        tail.push(solution.steps[i]!.t - solution.steps[i - 1]!.t)
      }
    }
    expect(tail.length).toBeGreaterThan(50)
    // A rate of -300 at t = 1.5 and a product limit of 3 give h of about 0.01, which is what
    // comes out of the controller.
    for (const h of tail) {
      expect(h).toBeGreaterThan(0.002)
      expect(h).toBeLessThan(0.02)
    }
  })

  it('costs fewer derivative calls than fixed-step RK4 for the same accuracy', () => {
    const target = 1e-9
    const adaptive = dormandPrince(oscillator, 0, 20, [1, 0], { tolerance: 1e-11 })
    const adaptiveError = Math.abs(adaptive.steps.at(-1)!.y[0]! - Math.cos(20))
    expect(adaptiveError).toBeLessThan(target)

    let steps = 16
    while (
      Math.abs(rk4(oscillator, 0, [1, 0], 20 / steps, steps).steps.at(-1)!.y[0]! - Math.cos(20)) >
        target &&
      steps < 1e6
    ) {
      steps *= 2
    }
    expect(adaptive.evaluations).toBeLessThan(steps * 4)
  })

  it('does not hang at a singularity: the minimum step is a real floor', () => {
    // y' = y² blows up at t = 1 from y(0) = 1. No step size reaches t = 2.
    const blowUp: Derivative = (_t, y) => [y[0]! ** 2]
    const solution = dormandPrince(blowUp, 0, 2, [1], { tolerance: 1e-10, maxSteps: 2000 })
    expect(solution.steps.length).toBeLessThanOrEqual(2001)
    expect(solution.steps.at(-1)!.t).toBeLessThan(2)
    expect(solution.steps.at(-1)!.t).toBeGreaterThan(0.9)
  })

  it('integrates backwards in time', () => {
    const solution = dormandPrince(exponential, 1, 0, [Math.E], { tolerance: 1e-10 })
    expect(solution.steps.at(-1)!.t).toBe(0)
    expect(solution.steps.at(-1)!.y[0]!).toBeCloseTo(1, 7)
  })
})
