import { describe, expect, it } from 'vitest'
import {
  OrbitError,
  PLANETS,
  eccentricAnomaly,
  keplerDerivative,
  keplerResidual,
  orbitalPeriod,
  positionAt,
  solveKeplerEveryWay,
  traceOrbit,
} from './kepler'

describe("Kepler's equation, the problem with no closed-form answer", () => {
  it('solves the easy direction trivially, which is the point of the contrast', () => {
    // E to M is arithmetic. The whole difficulty is that nobody ever has E.
    const e = 0.3
    const E = 1.2
    const M = E - e * Math.sin(E)
    expect(eccentricAnomaly(M, e).value).toBeCloseTo(E, 11)
  })

  it('round-trips for every eccentricity, including near-parabolic', () => {
    for (const e of [0, 0.01, 0.2, 0.5, 0.8, 0.95, 0.99, 0.999]) {
      for (const fraction of [0.001, 0.1, 0.25, 0.5, 0.75, 0.999]) {
        const M = 2 * Math.PI * fraction
        const E = eccentricAnomaly(M, e).value
        expect(E - e * Math.sin(E), `e = ${e}, M = ${M}`).toBeCloseTo(M, 10)
      }
    }
  })

  it('is exact for a circle, where the three anomalies coincide', () => {
    const state = positionAt({ semiMajorAxis: 1, eccentricity: 0 }, 0.3)
    expect(state.eccentricAnomaly).toBeCloseTo(state.meanAnomaly, 12)
    expect(state.trueAnomaly).toBeCloseTo(state.meanAnomaly, 12)
    expect(state.radius).toBeCloseTo(1, 12)
  })

  it('reduces a time far from the epoch to one revolution', () => {
    const e = 0.4
    const near = eccentricAnomaly(1.0, e).value
    const far = eccentricAnomaly(1.0 + 100 * 2 * Math.PI, e).value
    expect(far).toBeCloseTo(near, 10)
  })

  it('handles negative mean anomalies', () => {
    const e = 0.3
    const E = eccentricAnomaly(-1.0, e).value
    expect(E - e * Math.sin(E)).toBeCloseTo(2 * Math.PI - 1.0, 10)
  })

  it('refuses the orbits it does not handle, rather than diverging quietly', () => {
    expect(() => eccentricAnomaly(1, 1)).toThrow(OrbitError)
    expect(() => eccentricAnomaly(1, 1.5)).toThrow(OrbitError)
    expect(() => eccentricAnomaly(1, -0.1)).toThrow(OrbitError)
    expect(() => positionAt({ semiMajorAxis: -1, eccentricity: 0.1 }, 0)).toThrow(OrbitError)
  })

  it("uses Newton's method, and takes very few steps doing it", () => {
    const result = eccentricAnomaly(1.0, 0.2)
    expect(result.method).toBe('newton')
    expect(result.iterations).toBeLessThan(8)
  })

  it('still converges where the derivative nearly vanishes', () => {
    // At e = 0.999 near perihelion, 1 - e·cos E is about 0.001: a nearly horizontal tangent,
    // which is where a naive starting guess sends Newton to infinity.
    const result = eccentricAnomaly(1e-4, 0.999)
    const E = result.value
    expect(E - 0.999 * Math.sin(E)).toBeCloseTo(1e-4, 12)
  })

  it('and the fallback is a real guarantee, not decoration', () => {
    // The bracket [M - 1.1, M + 1.1] always contains the root, because |E - M| ≤ e < 1.
    for (const e of [0.1, 0.9, 0.999]) {
      for (const M of [0.3, 2, 4, 6]) {
        const f = keplerResidual(M, e)
        expect(Math.sign(f(M - 1.1)), `e = ${e}, M = ${M}`).not.toBe(Math.sign(f(M + 1.1)))
      }
    }
  })

  it('has the derivative the residual actually has', () => {
    const e = 0.45
    const f = keplerResidual(1.3, e)
    const df = keplerDerivative(e)
    const h = 1e-7
    for (const E of [0.2, 1.5, 3, 5]) {
      expect(df(E)).toBeCloseTo((f(E + h) - f(E - h)) / (2 * h), 6)
    }
  })
})

describe('the three root-finders on the same problem', () => {
  it('all reach the same answer', () => {
    const results = solveKeplerEveryWay(1.0, 0.5)
    const expected = eccentricAnomaly(1.0, 0.5).value
    for (const [name, result] of Object.entries(results)) {
      expect(result.root, name).toBeCloseTo(expected, 10)
    }
  })

  it('and the cost ranking is the lesson from the roots module, on a real problem', () => {
    const { newton, secant, bisection } = solveKeplerEveryWay(1.0, 0.5)
    expect(newton.iterations.length).toBeLessThan(bisection.iterations.length)
    expect(secant.iterations.length).toBeLessThan(bisection.iterations.length)
    // Bisection needs about one step per bit of the answer, every time, on every orbit.
    expect(bisection.iterations.length).toBeGreaterThan(30)
  })
})

describe("Kepler's laws come out of the arithmetic", () => {
  it('first law: the orbit is an ellipse with the focus at the origin', () => {
    const orbit = { semiMajorAxis: 2, eccentricity: 0.4 }
    const a = orbit.semiMajorAxis
    const b = a * Math.sqrt(1 - orbit.eccentricity ** 2)
    const centre = -a * orbit.eccentricity
    for (const state of traceOrbit(orbit, 32)) {
      // ((x - centre)/a)² + (y/b)² = 1 for every point, to the last digits.
      expect(((state.x - centre) / a) ** 2 + (state.y / b) ** 2).toBeCloseTo(1, 10)
    }
  })

  it('second law: equal areas in equal times, which is why the samples bunch up', () => {
    // Sampled at equal time steps, the arc near perihelion is longer than the arc near
    // aphelion. The swept area between consecutive samples is the quantity that is equal.
    const orbit = { semiMajorAxis: 1, eccentricity: 0.6 }
    const spreadAt = (samples: number) => {
      const states = traceOrbit(orbit, samples)
      const areas = states.map((state, i) => {
        const next = states[(i + 1) % states.length]!
        // The triangle from the focus to two consecutive samples: a chord, not the arc, so
        // this *under*-estimates the swept area by an amount that shrinks with the spacing.
        return Math.abs(state.x * next.y - next.x * state.y) / 2
      })
      return (Math.max(...areas) - Math.min(...areas)) / Math.max(...areas)
    }

    // At 64 samples the triangles differ by about 2.4%, and that residue is the chord
    // approximation rather than the law: refining the sampling four-fold cuts it by about
    // sixteen, which is the second-order behaviour of a chord against its arc.
    const coarse = spreadAt(64)
    const fine = spreadAt(256)
    expect(coarse).toBeLessThan(0.03)
    expect(coarse / fine).toBeGreaterThan(10)
    expect(fine).toBeLessThan(0.002)

    // And the arcs themselves are very much not equal, which is the visible version.
    const states = traceOrbit(orbit, 64)
    const arcs = states.map((state, i) => {
      const next = states[(i + 1) % states.length]!
      return Math.hypot(next.x - state.x, next.y - state.y)
    })
    expect(Math.max(...arcs) / Math.min(...arcs)).toBeGreaterThan(3)
  })

  it('third law: the period goes as the three-halves power of the axis', () => {
    expect(orbitalPeriod(1)).toBeCloseTo(1, 10)
    expect(orbitalPeriod(4)).toBeCloseTo(8, 10)
    for (const planet of PLANETS) {
      expect(orbitalPeriod(planet.semiMajorAxis)).toBeCloseTo(
        planet.semiMajorAxis ** 1.5,
        8,
      )
    }
  })

  it('reproduces the real orbital periods of the planets', () => {
    const known: Record<string, number> = {
      Mercury: 0.2408,
      Venus: 0.6152,
      Earth: 1.0,
      Mars: 1.8808,
      Halley: 75.3,
    }
    for (const planet of PLANETS) {
      expect(orbitalPeriod(planet.semiMajorAxis), planet.name).toBeCloseTo(
        known[planet.name]!,
        known[planet.name]! > 10 ? 0 : 2,
      )
    }
  })

  it('puts perihelion and aphelion where they belong', () => {
    const orbit = { semiMajorAxis: 1, eccentricity: 0.5 }
    const perihelion = positionAt(orbit, 0)
    const aphelion = positionAt(orbit, 0.5)
    expect(perihelion.radius).toBeCloseTo(0.5, 10)
    expect(aphelion.radius).toBeCloseTo(1.5, 10)
    expect(perihelion.y).toBeCloseTo(0, 10)
    expect(aphelion.y).toBeCloseTo(0, 10)
  })

  it('keeps the true anomaly in the right quadrant through the whole orbit', () => {
    // The arccosine form of the true anomaly loses the sign and mirrors the second half of
    // the orbit onto the first. atan2 does not, and this is the test that catches it.
    const states = traceOrbit({ semiMajorAxis: 1, eccentricity: 0.6 }, 50)
    for (const state of states) {
      expect(Math.sign(state.y)).toBe(Math.sign(Math.sin(state.trueAnomaly)) || Math.sign(state.y))
    }
  })

  it("Halley's comet spends most of its time far from the Sun", () => {
    // e = 0.967, so it crosses the inner solar system in months and crawls for decades. Half
    // its orbital time is spent beyond about 80% of its maximum distance.
    const halley = PLANETS.find((planet) => planet.name === 'Halley')!
    const states = traceOrbit(halley, 200)
    const maxRadius = Math.max(...states.map((state) => state.radius))
    const farFraction = states.filter((state) => state.radius > 0.8 * maxRadius).length / 200
    expect(farFraction).toBeGreaterThan(0.4)
  })
})
