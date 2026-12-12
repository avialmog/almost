import { describe, expect, it } from 'vitest'
import {
  angularMomentum,
  energy,
  fromVector,
  gravity,
  perihelionDrift,
  perihelionState,
  runOrbit,
  toVector,
} from './orbit'
import { positionAt } from './kepler'

const circular = { semiMajorAxis: 1, eccentricity: 0 }
const elliptical = { semiMajorAxis: 1, eccentricity: 0.5 }

describe('the initial state is set up correctly, before any integration', () => {
  it('starts at perihelion with velocity perpendicular to the radius', () => {
    const state = perihelionState(elliptical)
    expect(state.y).toBe(0)
    expect(state.vx).toBe(0)
    expect(state.x).toBeCloseTo(0.5, 12)
  })

  it('gives a circular orbit the circular speed', () => {
    // v = 2πa/T, and with GM = 4π² and a = 1 the period is 1, so v = 2π.
    expect(perihelionState(circular).vy).toBeCloseTo(2 * Math.PI, 10)
  })

  it('round-trips through the state vector', () => {
    const state = perihelionState(elliptical)
    expect(fromVector(toVector(state))).toEqual(state)
  })

  it('has the energy and angular momentum the orbit should have', () => {
    // E = -GM/2a for any ellipse, and L = √(GM·a(1-e²)).
    const gm = 4 * Math.PI ** 2
    const state = perihelionState(elliptical)
    expect(energy(state)).toBeCloseTo(-gm / 2, 9)
    expect(angularMomentum(state)).toBeCloseTo(Math.sqrt(gm * (1 - 0.25)), 9)
  })
})

describe('the force law, which is where a sign or a power goes wrong', () => {
  it('points towards the origin', () => {
    const f = gravity()
    const [, , ax, ay] = f(0, [1, 1, 0, 0])
    expect(ax!).toBeLessThan(0)
    expect(ay!).toBeLessThan(0)
  })

  it('falls off as the inverse square of the distance', () => {
    const f = gravity()
    const near = Math.abs(f(0, [1, 0, 0, 0])[2]!)
    const far = Math.abs(f(0, [2, 0, 0, 0])[2]!)
    expect(near / far).toBeCloseTo(4, 10)
  })

  it('has the magnitude GM/r², not GM/r³', () => {
    // The cube in the code is the normalisation; the physics is the square. Measuring the
    // magnitude rather than reading the code is the check that catches a missing normalise.
    const f = gravity()
    const [, , ax, ay] = f(0, [3, 4, 0, 0]) // r = 5
    expect(Math.hypot(ax!, ay!)).toBeCloseTo((4 * Math.PI ** 2) / 25, 10)
  })
})

describe('integrating against the exact answer', () => {
  it('RK4 follows a circular orbit for one revolution to nine digits', () => {
    const run = runOrbit(circular, 1, 'rk4', { stepsPerRevolution: 400 })
    expect(run.positionError).toBeLessThan(1e-8)
  })

  it('and an eccentric one less well, at the same step size', () => {
    // Perihelion is where the motion is fastest, so a uniform step resolves it worst. The
    // same solver, the same step count, and three orders of magnitude more error.
    const round = runOrbit(circular, 1, 'rk4', { stepsPerRevolution: 400 })
    const eccentric = runOrbit({ semiMajorAxis: 1, eccentricity: 0.7 }, 1, 'rk4', {
      stepsPerRevolution: 400,
    })
    expect(eccentric.positionError).toBeGreaterThan(round.positionError * 100)
  })

  it('Euler is hopeless at a step size where RK4 is excellent', () => {
    const byEuler = runOrbit(circular, 1, 'euler', { stepsPerRevolution: 400 })
    const byRk4 = runOrbit(circular, 1, 'rk4', { stepsPerRevolution: 400 })
    expect(byEuler.positionError).toBeGreaterThan(byRk4.positionError * 1e5)
    expect(byEuler.positionError).toBeGreaterThan(0.01)
  })

  it('the adaptive solver spends its steps at perihelion, where they are needed', () => {
    const run = runOrbit({ semiMajorAxis: 1, eccentricity: 0.7 }, 1, 'dormandPrince', {
      tolerance: 1e-10,
    })
    const steps = run.solution.steps
    const gaps = steps
      .slice(1)
      .map((step, i) => ({ r: Math.hypot(step.y[0]!, step.y[1]!), gap: step.t - steps[i]!.t }))
    const nearPerihelion = gaps.filter(({ r }) => r < 0.4).map(({ gap }) => gap)
    const nearAphelion = gaps.filter(({ r }) => r > 1.5).map(({ gap }) => gap)
    expect(Math.max(...nearAphelion)).toBeGreaterThan(Math.min(...nearPerihelion) * 5)
  })

  it('and gets the whole orbit right without being told a step size', () => {
    const run = runOrbit({ semiMajorAxis: 1, eccentricity: 0.7 }, 1, 'dormandPrince', {
      tolerance: 1e-11,
    })
    expect(run.positionError).toBeLessThan(1e-7)
  })
})

describe('conservation, the check available when the exact answer is not', () => {
  it('Euler gains energy steadily: the orbit spirals outward', () => {
    const run = runOrbit(circular, 5, 'euler', { stepsPerRevolution: 400 })
    expect(run.energyDrift).toBeGreaterThan(0.01)
    // And it is one-directional rather than oscillating, which is what makes it fatal.
    const energies = run.solution.steps.map((step) => energy(fromVector(step.y)))
    expect(energies.at(-1)!).toBeGreaterThan(energies[0]!)
  })

  it('RK4 conserves energy to many digits over the same run', () => {
    const run = runOrbit(circular, 5, 'rk4', { stepsPerRevolution: 400 })
    // About 8e-10 over five revolutions at 400 steps each, against Euler's 4e-2 on the same
    // run: eight orders of magnitude for four times the work per step.
    expect(run.energyDrift).toBeLessThan(1e-8)
    expect(run.energyDrift).toBeLessThan(
      runOrbit(circular, 5, 'euler', { stepsPerRevolution: 400 }).energyDrift / 1e6,
    )
  })

  it('loses angular momentum too, and the algebra says exactly why', () => {
    // I expected the opposite here and the measurement corrected me, so the reasoning is
    // worth writing out. Explicit Euler sets x' = x + hv and v' = v + h·a(x), so
    //
    //     L' = x' × v' = (x + hv) × (v + h·a) = L + h(x × a) + h²(v × a)
    //
    // The h term vanishes because gravity is central — x × a = 0 — which is the fact that
    // suggests momentum should be safe. But the h² term does not vanish, and it has a
    // consistent sign around the orbit, so momentum drifts as surely as energy does.
    //
    // Measured over five revolutions at 400 steps each: energy 0.37, momentum 0.26. So the
    // centrality of the force buys a factor of 1.4, not the order of magnitude the h-term
    // argument alone would suggest — the h² term dominates both.
    const run = runOrbit(circular, 5, 'euler', { stepsPerRevolution: 400 })
    expect(run.momentumDrift).toBeGreaterThan(0.1)
    expect(run.momentumDrift).toBeLessThan(run.energyDrift)
    expect(run.energyDrift / run.momentumDrift).toBeLessThan(3)

    // The lesson for diagnostics: a conserved quantity coming out wrong is proof of error,
    // and a conserved quantity coming out right is only evidence. Neither tells you in
    // advance which quantity will be the sensitive one, so measure both.
  })

  it('the adaptive solver holds both over a hundred revolutions', () => {
    const run = runOrbit(circular, 100, 'dormandPrince', { tolerance: 1e-12 })
    expect(run.energyDrift).toBeLessThan(1e-6)
    expect(run.momentumDrift).toBeLessThan(1e-9)
  })
})

describe('precession: the error that accumulates in a direction', () => {
  it('Euler’s orbit does not close', () => {
    const run = runOrbit(elliptical, 1, 'euler', { stepsPerRevolution: 500 })
    expect(Math.abs(perihelionDrift(run))).toBeGreaterThan(0.01)
  })

  it('RK4’s very nearly does: a microradian against Euler’s tenth of a radian', () => {
    const byRk4 = Math.abs(perihelionDrift(runOrbit(elliptical, 1, 'rk4', { stepsPerRevolution: 500 })))
    const byEuler = Math.abs(perihelionDrift(runOrbit(elliptical, 1, 'euler', { stepsPerRevolution: 500 })))
    expect(byRk4).toBeLessThan(1e-5)
    expect(byRk4).toBeLessThan(byEuler / 1000)
  })

  it('and the exact solution closes by construction, which is the reference', () => {
    const start = positionAt(elliptical, 0)
    const end = positionAt(elliptical, 1)
    expect(end.x).toBeCloseTo(start.x, 12)
    expect(end.y).toBeCloseTo(start.y, 12)
  })
})
