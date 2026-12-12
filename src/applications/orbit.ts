/**
 * The two-body problem, integrated — and a check on the integrator that the integrator cannot
 * perform on itself.
 *
 * Kepler's equation gives the exact answer for two bodies. That makes this the ideal test of an
 * ODE solver: integrate Newton's law of gravitation step by step, then compare with the closed
 * form. Any disagreement is the solver's, and the three failure modes from the ODE module show
 * up here as things one can see — an orbit that spirals outward, an orbit that precesses when
 * it should close, an orbit that survives a thousand revolutions.
 *
 * Two conserved quantities make this especially good as a diagnostic: energy and angular
 * momentum. Both are exactly constant for the true motion, so any drift in them is pure
 * numerical error, measurable without knowing the right answer. That is rarer and more valuable
 * than it sounds — most problems have no such check.
 */

import { dormandPrince, euler, rk4, type Derivative, type Solution } from '../numerics/ode'
import { positionAt, type Orbit } from './kepler'

/** Position and velocity in the orbital plane: the state an integrator carries. */
export interface State {
  x: number
  y: number
  vx: number
  vy: number
}

export function toVector(state: State): number[] {
  return [state.x, state.y, state.vx, state.vy]
}

export function fromVector(y: readonly number[]): State {
  return { x: y[0]!, y: y[1]!, vx: y[2]!, vy: y[3]! }
}

/**
 * The equations of motion: acceleration is -GM r / |r|³.
 *
 * Note the cube. The force falls off as 1/r², and the extra power turns the direction vector
 * into a unit vector. Writing 1/r² here and forgetting to normalise is the single most common
 * mistake in this code, and it does not crash — it produces a slightly wrong force law with
 * orbits that precess, which looks like an integrator problem and is not.
 */
export function gravity(gravitationalParameter = 4 * Math.PI ** 2): Derivative {
  return (_t, y) => {
    const [x = 0, yPos = 0, vx = 0, vy = 0] = y
    const r = Math.hypot(x, yPos)
    const cube = r ** 3
    return [vx, vy, (-gravitationalParameter * x) / cube, (-gravitationalParameter * yPos) / cube]
  }
}

/**
 * The state at perihelion for a given orbit: the natural place to start.
 *
 * At perihelion the velocity is perpendicular to the radius, so the initial state needs no
 * trigonometry — which removes one source of error from every experiment built on it.
 */
export function perihelionState(orbit: Orbit, gravitationalParameter = 4 * Math.PI ** 2): State {
  const { semiMajorAxis: a, eccentricity: e } = orbit
  const r = a * (1 - e)
  // From the vis-viva equation: v² = GM(2/r - 1/a).
  const speed = Math.sqrt(gravitationalParameter * (2 / r - 1 / a))
  return { x: r, y: 0, vx: 0, vy: speed }
}

/** Specific orbital energy: kinetic plus potential, per unit mass. Exactly constant in truth. */
export function energy(state: State, gravitationalParameter = 4 * Math.PI ** 2): number {
  const speedSquared = state.vx ** 2 + state.vy ** 2
  return speedSquared / 2 - gravitationalParameter / Math.hypot(state.x, state.y)
}

/** Specific angular momentum. Also exactly constant, and conserved by different mechanisms. */
export function angularMomentum(state: State): number {
  return state.x * state.vy - state.y * state.vx
}

export interface OrbitRun {
  solution: Solution
  /** The worst relative drift in energy over the whole run. */
  energyDrift: number
  /** The worst relative drift in angular momentum. */
  momentumDrift: number
  /** The largest distance from the exact Kepler position, at the sampled times. */
  positionError: number
}

/**
 * Integrate an orbit and measure the three things worth measuring.
 *
 * `positionError` is the honest one — it compares against the exact solution, which is
 * available only because this problem has one. The two drifts are what remains available for a
 * problem that does not, which is why they are worth learning to read.
 */
export function runOrbit(
  orbit: Orbit,
  revolutions: number,
  method: 'euler' | 'rk4' | 'dormandPrince',
  { stepsPerRevolution = 200, tolerance = 1e-10, gravitationalParameter = 4 * Math.PI ** 2 } = {},
): OrbitRun {
  const period = 2 * Math.PI * Math.sqrt(orbit.semiMajorAxis ** 3 / gravitationalParameter)
  const start = perihelionState(orbit, gravitationalParameter)
  const f = gravity(gravitationalParameter)
  const tEnd = period * revolutions

  const solution =
    method === 'dormandPrince'
      ? dormandPrince(f, 0, tEnd, toVector(start), { tolerance })
      : (method === 'rk4' ? rk4 : euler)(
          f,
          0,
          toVector(start),
          period / stepsPerRevolution,
          Math.round(stepsPerRevolution * revolutions),
        )

  const energy0 = energy(start, gravitationalParameter)
  const momentum0 = angularMomentum(start)
  let energyDrift = 0
  let momentumDrift = 0
  let positionError = 0

  for (const step of solution.steps) {
    const state = fromVector(step.y)
    energyDrift = Math.max(
      energyDrift,
      Math.abs((energy(state, gravitationalParameter) - energy0) / energy0),
    )
    momentumDrift = Math.max(
      momentumDrift,
      Math.abs((angularMomentum(state) - momentum0) / momentum0),
    )
    const exact = positionAt(orbit, step.t / period)
    positionError = Math.max(positionError, Math.hypot(state.x - exact.x, state.y - exact.y))
  }

  return { solution, energyDrift, momentumDrift, positionError }
}

/**
 * How far the orbit's perihelion has rotated after a whole number of revolutions.
 *
 * Zero for the true two-body motion — the ellipse closes exactly. A numerical orbit's
 * perihelion creeps, and the creep is the most visible of all integration errors because it
 * accumulates in a direction rather than cancelling. (The real precession of Mercury is a
 * relativistic effect of a few arcseconds a century; a careless integrator can manufacture
 * degrees of it, which is a trap in the history of this calculation.)
 */
export function perihelionDrift(run: OrbitRun): number {
  const first = fromVector(run.solution.steps[0]!.y)
  const last = fromVector(run.solution.steps.at(-1)!.y)
  const angleOf = (state: State) => Math.atan2(state.y, state.x)
  let drift = angleOf(last) - angleOf(first)
  while (drift > Math.PI) drift -= 2 * Math.PI
  while (drift < -Math.PI) drift += 2 * Math.PI
  return drift
}
