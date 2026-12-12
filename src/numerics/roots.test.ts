import { describe, expect, it } from 'vitest'
import {
  bisection,
  brent,
  falsePosition,
  newton,
  numericalDerivative,
  observedOrder,
  secant,
} from './roots'

/** x² - 2: the oldest root-finding problem there is. */
const sqrt2 = (x: number) => x * x - 2
const sqrt2Prime = (x: number) => 2 * x
const SQRT2 = Math.SQRT2

describe('bisection cannot fail', () => {
  it('finds the root from a bracket', () => {
    const result = bisection(sqrt2, 1, 2)
    expect(result.stop).toBe('tolerance')
    expect(result.root).toBeCloseTo(SQRT2, 12)
  })

  it('refuses an interval whose ends agree in sign instead of returning a wrong answer', () => {
    const result = bisection(sqrt2, 2, 3)
    expect(result.stop).toBe('not-bracketed')
    expect(Number.isNaN(result.root)).toBe(true)
  })

  it('halves the bracket exactly, every step', () => {
    const result = bisection(sqrt2, 1, 2, { tolerance: 1e-15, maxSteps: 30 })
    const widths = result.iterations.map(({ bracket }) => bracket![1] - bracket![0])
    for (let n = 1; n < widths.length; n++) {
      expect(widths[n]! / widths[n - 1]!).toBeCloseTo(0.5, 12)
    }
  })

  it('needs about one step per bit, so a double takes about 52', () => {
    const result = bisection(sqrt2, 1, 2, { tolerance: 0, maxSteps: 200 })
    // Tolerance 0 means it runs until the bracket collapses to adjacent doubles.
    expect(result.iterations.length).toBeGreaterThan(45)
    expect(result.iterations.length).toBeLessThan(60)
  })

  it('still works on a function that is nearly flat near its root', () => {
    // (x - 1)^5 has a quintuple root at 1 and is flat for a long way around it. Every open
    // method struggles; bisection does not care, because it only reads the sign. Asking for
    // tolerance 0 means "run until the bracket is two adjacent doubles".
    const flat = (x: number) => (x - 1) ** 5
    const result = bisection(flat, 0, 3, { tolerance: 0, maxSteps: 200 })
    expect(result.stop).toBe('tolerance')
    expect(result.root).toBeCloseTo(1, 12)
  })

  it('shows why a residual tolerance is the wrong stopping test on a flat root', () => {
    // This is a trap rather than a failure of the method, and it is worth meeting once. A
    // tolerance on |f(x)| is not a tolerance on x: the two are related by the slope, and here
    // the slope at the root is zero. Asking for |f| < 1e-20 on (x - 1)^5 stops while x is
    // still four digits away, because (6e-5)^5 is already under 1e-21.
    const flat = (x: number) => (x - 1) ** 5
    const loose = bisection(flat, 0, 3, { tolerance: 1e-20, maxSteps: 200 })
    expect(Math.abs(loose.iterations.at(-1)!.fx)).toBeLessThan(1e-20)
    expect(Math.abs(loose.root - 1)).toBeGreaterThan(1e-5)

    // The cure is to stop on the bracket width, which is a statement about x.
    const tight = bisection(flat, 0, 3, { tolerance: 0, maxSteps: 200 })
    expect(Math.abs(tight.root - 1)).toBeLessThan(1e-12)
  })
})

describe("Newton's method is fast, and that is the whole of its case", () => {
  it('converges quadratically: the measured order is about 2', () => {
    const result = newton(sqrt2, sqrt2Prime, 2)
    expect(result.stop).toBe('tolerance')
    expect(observedOrder(result, SQRT2)).toBeGreaterThan(1.8)
  })

  it('reaches full double precision in a handful of steps', () => {
    const result = newton(sqrt2, sqrt2Prime, 2)
    expect(result.iterations.length).toBeLessThan(7)
  })

  it('doubles its correct digits per step, which is what quadratic means', () => {
    const result = newton(sqrt2, sqrt2Prime, 2)
    const errors = result.iterations.map(({ x }) => Math.abs(x - SQRT2))
    // Until precision runs out, each error is about the square of the previous one.
    expect(errors[1]!).toBeLessThan(errors[0]! ** 2 * 2)
    expect(errors[2]!).toBeLessThan(errors[1]! ** 2 * 2)
  })

  it('stops honestly when the tangent is horizontal', () => {
    // x² + 1 never crosses zero. From x = 0 the derivative is 0 and there is nowhere to go.
    const result = newton((x) => x * x + 1, (x) => 2 * x, 0)
    expect(result.stop).toBe('degenerate')
  })

  it('cycles forever between two points that each point at the other', () => {
    // x³ - 2x + 2 from x = 0: Newton sends 0 -> 1 -> 0 -> 1 and never leaves.
    const result = newton((x) => x ** 3 - 2 * x + 2, (x) => 3 * x * x - 2, 0, { maxSteps: 20 })
    expect(result.stop).toBe('exhausted')
    const visited = result.iterations.map(({ x }) => x)
    expect(new Set(visited.map((x) => x.toFixed(12))).size).toBe(2)
  })

  it('slides away to infinity from the wrong side of a flat tail', () => {
    // atan has a root at 0, but outside about |x| > 1.39 the tangent overshoots further than
    // it started, every step, forever.
    const result = newton(Math.atan, (x) => 1 / (1 + x * x), 2, { maxSteps: 40 })
    expect(result.stop).not.toBe('tolerance')
    expect(Math.abs(result.iterations.at(-1)!.x)).toBeGreaterThan(100)
  })

  it('degrades to linear at a double root, losing its only advantage', () => {
    // (x - 1)² has a double root. Newton's error halves per step: bisection's speed, without
    // bisection's bracket.
    const result = newton((x) => (x - 1) ** 2, (x) => 2 * (x - 1), 2, { maxSteps: 60 })
    const errors = result.iterations.map(({ x }) => Math.abs(x - 1)).filter((e) => e > 1e-12)
    expect(errors.length).toBeGreaterThan(5)
    for (let n = 1; n < errors.length; n++) {
      expect(errors[n]! / errors[n - 1]!).toBeCloseTo(0.5, 2)
    }
  })
})

describe('the secant method trades a derivative for a little speed', () => {
  it('converges at about the golden ratio, not 2', () => {
    const result = secant(sqrt2, 1, 2)
    expect(result.stop).toBe('tolerance')
    const order = observedOrder(result, SQRT2)
    expect(order).toBeGreaterThan(1.3)
    expect(order).toBeLessThan(1.9)
  })

  it('costs fewer function calls than Newton for the same accuracy', () => {
    const bySecant = secant(sqrt2, 1, 2)
    const byNewton = newton(sqrt2, sqrt2Prime, 2)
    expect(bySecant.root).toBeCloseTo(SQRT2, 12)
    expect(byNewton.root).toBeCloseTo(SQRT2, 12)
    // Newton pays for f and f' every step; the secant method pays for f once.
    expect(bySecant.evaluations).toBeLessThanOrEqual(byNewton.evaluations)
  })

  it('keeps no bracket, so it can leave the region entirely', () => {
    const result = secant(Math.atan, 2, 3, { maxSteps: 40 })
    expect(result.stop).not.toBe('tolerance')
  })
})

describe('false position is fast on a gentle curve and slow on a steep one', () => {
  it('beats bisection badly on a nearly straight function', () => {
    const line = (x: number) => 2 * x - 3
    expect(falsePosition(line, 0, 10).iterations.length).toBeLessThan(
      bisection(line, 0, 10).iterations.length,
    )
  })

  it('is slower than bisection when one end of the bracket is very steep', () => {
    // x^20 - 1 is flat near 0 and explodes near 1.2: the right end is retained again and
    // again, the bracket never shrinks from that side, and progress crawls.
    const steep = (x: number) => x ** 20 - 1
    const byFalsePosition = falsePosition(steep, 0, 1.2, { tolerance: 1e-10, maxSteps: 300 })
    const byBisection = bisection(steep, 0, 1.2, { tolerance: 1e-10, maxSteps: 300 })
    expect(byFalsePosition.iterations.length).toBeGreaterThan(byBisection.iterations.length)
  })

  it('keeps its bracket even while it crawls, so the answer is still right', () => {
    const steep = (x: number) => x ** 20 - 1
    const result = falsePosition(steep, 0, 1.2, { tolerance: 1e-10, maxSteps: 300 })
    expect(result.stop).toBe('tolerance')
    expect(result.root).toBeCloseTo(1, 8)
  })
})

describe("Brent's method is the one to ship", () => {
  it('finds the root with a bracket and no derivative', () => {
    const result = brent(sqrt2, 1, 2)
    expect(result.stop).toBe('tolerance')
    expect(result.root).toBeCloseTo(SQRT2, 12)
  })

  it('needs far fewer evaluations than bisection on the same problem', () => {
    const steep = (x: number) => x ** 20 - 1
    const byBrent = brent(steep, 0, 1.2, { tolerance: 1e-12, maxSteps: 300 })
    const byBisection = bisection(steep, 0, 1.2, { tolerance: 1e-12, maxSteps: 300 })
    expect(byBrent.stop).toBe('tolerance')
    expect(byBrent.evaluations).toBeLessThan(byBisection.evaluations)
  })

  it('survives the functions that defeat Newton, because it keeps a bracket', () => {
    const result = brent(Math.atan, -2, 3)
    expect(result.stop).toBe('tolerance')
    expect(result.root).toBeCloseTo(0, 10)
  })

  it('never leaves its bracket', () => {
    const result = brent((x) => Math.cos(x) - x, 0, 2)
    for (const { x, bracket } of result.iterations) {
      expect(x).toBeGreaterThanOrEqual(bracket![0])
      expect(x).toBeLessThanOrEqual(bracket![1])
    }
  })
})

describe('a numerical derivative costs Newton its last digits', () => {
  it('still finds the root', () => {
    const result = newton(sqrt2, numericalDerivative(sqrt2), 2)
    expect(result.root).toBeCloseTo(SQRT2, 10)
  })

  it('approximates the true derivative to about ten digits, not sixteen', () => {
    const approximate = numericalDerivative(sqrt2)(3)
    const exact = sqrt2Prime(3)
    const relative = Math.abs((approximate - exact) / exact)
    expect(relative).toBeLessThan(1e-9)
    // And not better than that: this is the ε^(2/3) floor, not a bug.
    expect(relative).toBeGreaterThan(0)
  })
})

describe('observedOrder reports NaN rather than a number nobody should trust', () => {
  it('has nothing to say about a run that converged immediately', () => {
    const result = newton(sqrt2, sqrt2Prime, SQRT2)
    expect(Number.isNaN(observedOrder(result, SQRT2))).toBe(true)
  })

  it('separates the three methods on the same problem', () => {
    const byBisection = observedOrder(bisection(sqrt2, 1, 2, { tolerance: 1e-13 }), SQRT2)
    const byNewton = observedOrder(newton(sqrt2, sqrt2Prime, 2), SQRT2)
    expect(byBisection).toBeLessThan(byNewton)
  })
})
