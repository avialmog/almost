/**
 * Where is the planet? — Kepler's equation, solved with the root-finders.
 *
 * This is the oldest application of numerical root-finding and still one of the cleanest. Two
 * of Kepler's laws give the shape of an orbit and the fact that it sweeps equal areas in equal
 * times; together they say that the angle swept, M, relates to the angle around the ellipse, E,
 * by
 *
 *     M = E - e·sin E
 *
 * and that is the whole problem. Going from E to M is a line of arithmetic. Going the other way
 * — the direction every actual question needs, because time is what you have — cannot be done
 * in closed form. There is no formula for E in terms of M. For three and a half centuries the
 * answer has been: solve it numerically.
 *
 * So this module is not an illustration of the root-finders. It is the reason they exist.
 */

import { bisection, newton, secant, type RootResult } from '../numerics/roots'

/** An orbit, by the two numbers that fix its shape and size. */
export interface Orbit {
  /** Semi-major axis: half the long diameter. Any length unit; the answers come back in it. */
  semiMajorAxis: number
  /** Eccentricity: 0 is a circle, approaching 1 is a long thin ellipse. */
  eccentricity: number
}

export class OrbitError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'OrbitError'
  }
}

function checkOrbit(orbit: Orbit): void {
  if (!(orbit.eccentricity >= 0 && orbit.eccentricity < 1)) {
    throw new OrbitError('this module handles closed elliptical orbits: 0 ≤ e < 1')
  }
  if (!(orbit.semiMajorAxis > 0)) throw new OrbitError('the semi-major axis must be positive')
}

/** Kepler's equation as a function whose root is the eccentric anomaly. */
export function keplerResidual(meanAnomaly: number, eccentricity: number) {
  return (E: number) => E - eccentricity * Math.sin(E) - meanAnomaly
}

/** Its derivative, which is what lets Newton's method be used at all. */
export function keplerDerivative(eccentricity: number) {
  return (E: number) => 1 - eccentricity * Math.cos(E)
}

/**
 * Solve Kepler's equation for the eccentric anomaly.
 *
 * Newton's method, because the derivative is free and the function is well behaved — with one
 * exception that decides the starting guess. The derivative 1 - e·cos E approaches zero as e
 * approaches 1 at E = 0, so for a near-parabolic orbit near perihelion Newton is being asked
 * to follow a nearly horizontal tangent, and a careless start diverges.
 *
 * The starting guess below is the standard one, and it is the whole reason this is reliable:
 * E ≈ M for a nearly circular orbit, and a cube-root form near perihelion of an eccentric one.
 * The bisection fallback is not decoration either — it is what makes the function total. If
 * Newton fails to converge, the answer is known to lie in [M - 1, M + 1] for any eccentricity,
 * and bisection on that bracket cannot fail.
 */
export function eccentricAnomaly(
  meanAnomaly: number,
  eccentricity: number,
  { tolerance = 1e-13 } = {},
): { value: number; method: 'newton' | 'bisection'; iterations: number } {
  if (!(eccentricity >= 0 && eccentricity < 1)) {
    throw new OrbitError('this module handles closed elliptical orbits: 0 ≤ e < 1')
  }

  // Reduce to one revolution. Without this a time far from the epoch gives a huge M and a
  // starting guess far from any root.
  const twoPi = 2 * Math.PI
  const M = ((meanAnomaly % twoPi) + twoPi) % twoPi

  const f = keplerResidual(M, eccentricity)
  const df = keplerDerivative(eccentricity)

  // The starting guess. For a nearly circular orbit E ≈ M; for an eccentric one near
  // perihelion the cube root captures the shape, which the linear guess does not.
  let start = M
  if (eccentricity > 0.8) {
    const sign = M < Math.PI ? 1 : -1
    start = M + sign * 0.85 * eccentricity
  }

  const byNewton = newton(f, df, start, { tolerance, maxSteps: 60 })
  if (byNewton.stop === 'tolerance') {
    return { value: byNewton.root, method: 'newton', iterations: byNewton.iterations.length }
  }

  // The guarantee. |E - M| ≤ e < 1 always, so this bracket always contains the root.
  const byBisection = bisection(f, M - 1.1, M + 1.1, { tolerance: 0, maxSteps: 200 })
  if (byBisection.stop !== 'tolerance') {
    throw new OrbitError(`Kepler's equation did not solve for M = ${M}, e = ${eccentricity}`)
  }
  return {
    value: byBisection.root,
    method: 'bisection',
    iterations: byBisection.iterations.length,
  }
}

/** The same solve by each method, for the lesson's side-by-side comparison. */
export function solveKeplerEveryWay(
  meanAnomaly: number,
  eccentricity: number,
): Record<'newton' | 'secant' | 'bisection', RootResult> {
  const f = keplerResidual(meanAnomaly, eccentricity)
  const df = keplerDerivative(eccentricity)
  return {
    newton: newton(f, df, meanAnomaly, { tolerance: 1e-13 }),
    secant: secant(f, meanAnomaly, meanAnomaly + 0.5, { tolerance: 1e-13 }),
    bisection: bisection(f, meanAnomaly - 1.1, meanAnomaly + 1.1, { tolerance: 1e-13 }),
  }
}

export interface OrbitalState {
  /** Fraction of the orbital period elapsed since perihelion. */
  fraction: number
  /** The angle swept at constant rate: the clock, in radians. */
  meanAnomaly: number
  /** The angle around the ellipse: the solution of Kepler's equation. */
  eccentricAnomaly: number
  /** The true angle from the focus: what an observer actually measures. */
  trueAnomaly: number
  /** Distance from the focus. */
  radius: number
  /** Position, with the focus at the origin and perihelion along +x. */
  x: number
  y: number
}

/**
 * The position of a body in its orbit at a given fraction of its period.
 *
 * The three anomalies are worth keeping distinct, because conflating them is the usual bug.
 * The *mean* anomaly is a clock — it advances at a constant rate and is not an angle anything
 * is at. The *eccentric* anomaly is an angle in the circle the ellipse is squashed from. The
 * *true* anomaly is the angle you would measure with a telescope. Only the first is linear in
 * time, and getting from it to the others is this module's entire job.
 */
export function positionAt(orbit: Orbit, fraction: number): OrbitalState {
  checkOrbit(orbit)
  const { semiMajorAxis: a, eccentricity: e } = orbit
  const meanAnomaly = 2 * Math.PI * fraction
  const E = eccentricAnomaly(meanAnomaly, e).value

  const radius = a * (1 - e * Math.cos(E))
  // The true anomaly via atan2 of the two components, rather than via an arccosine. The
  // arccosine form loses the quadrant and is the classic source of an orbit that mirrors
  // itself at aphelion.
  const trueAnomaly = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E), Math.cos(E) - e)

  return {
    fraction,
    meanAnomaly,
    eccentricAnomaly: E,
    trueAnomaly,
    radius,
    x: a * (Math.cos(E) - e),
    y: a * Math.sqrt(1 - e * e) * Math.sin(E),
  }
}

/** A whole orbit, sampled at equal time steps. Unequal spacing in the plot is Kepler's second law. */
export function traceOrbit(orbit: Orbit, samples = 64): OrbitalState[] {
  return Array.from({ length: samples }, (_, i) => positionAt(orbit, i / samples))
}

/**
 * The orbital period from the semi-major axis, by Kepler's third law.
 *
 * `gravitationalParameter` is GM for the central body, in units matching the axis. For the Sun
 * with the axis in astronomical units and the period in years it is 4π², which makes the
 * formula collapse to T = a^(3/2) — the form Kepler published, before anyone knew why.
 */
export function orbitalPeriod(semiMajorAxis: number, gravitationalParameter = 4 * Math.PI ** 2): number {
  if (!(semiMajorAxis > 0)) throw new OrbitError('the semi-major axis must be positive')
  return 2 * Math.PI * Math.sqrt(semiMajorAxis ** 3 / gravitationalParameter)
}

/** Earth and a few neighbours, for a lesson that uses real numbers. */
export const PLANETS: readonly (Orbit & { name: string })[] = [
  { name: 'Mercury', semiMajorAxis: 0.387098, eccentricity: 0.205630 },
  { name: 'Venus', semiMajorAxis: 0.723332, eccentricity: 0.006772 },
  { name: 'Earth', semiMajorAxis: 1.000001, eccentricity: 0.016708 },
  { name: 'Mars', semiMajorAxis: 1.523679, eccentricity: 0.093400 },
  { name: 'Halley', semiMajorAxis: 17.834, eccentricity: 0.967 },
]
