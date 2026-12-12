import { describe, expect, it } from 'vitest'
import {
  adaptiveSimpson,
  gaussLegendre,
  gaussLegendreNodes,
  observedQuadratureOrder,
  romberg,
  simpson,
  trapezoid,
} from './quadrature'

/** ∫₀^π sin = 2, the integral everyone checks against. */
const sinOverHalfPeriod = { f: Math.sin, a: 0, b: Math.PI, exact: 2 }

describe('the trapezoid rule, and what h² means in practice', () => {
  it('gets the right answer, given enough intervals', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    // A thousand intervals buys about six digits. That is the h² rate being unimpressive:
    // the error here is 1.6e-6, and ten thousand intervals would buy only two digits more.
    expect(trapezoid(f, a, b, 1000).value).toBeCloseTo(exact, 5)
  })

  it('converges at second order, measured', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    expect(observedQuadratureOrder(trapezoid, f, a, b, exact)).toBeCloseTo(2, 1)
  })

  it('integrates a straight line exactly, and nothing harder', () => {
    expect(trapezoid((x) => 3 * x + 1, 0, 2, 1).value).toBeCloseTo(8, 12)
    expect(trapezoid((x) => x * x, 0, 1, 1).value).not.toBeCloseTo(1 / 3, 6)
  })

  it('is extraordinary on a periodic function over a whole period', () => {
    // ∫₀^2π of 1/(2 + cos x) is 2π/√3. The trapezoid rule's error terms cancel for a
    // periodic integrand, and convergence becomes exponential rather than h²: sixteen
    // samples here beat a thousand on the non-periodic case above.
    const periodic = (x: number) => 1 / (2 + Math.cos(x))
    const exact = (2 * Math.PI) / Math.sqrt(3)
    const coarse = trapezoid(periodic, 0, 2 * Math.PI, 8)
    const fine = trapezoid(periodic, 0, 2 * Math.PI, 16)
    expect(Math.abs(fine.value - exact)).toBeLessThan(1e-8)

    // Doubling the samples divided the error by about 38,000. The h² rate would have
    // divided it by 4. Measured: 1.9e-4 at eight samples, 5.1e-9 at sixteen, and 1.4e-13 at
    // twenty-four — each doubling roughly squares the accuracy instead of quadrupling it.
    const ratio = Math.abs(coarse.value - exact) / Math.abs(fine.value - exact)
    expect(ratio).toBeGreaterThan(1000)
    expect(fine.evaluations).toBe(17)
  })

  it('refuses zero intervals rather than dividing by zero', () => {
    expect(() => trapezoid(Math.sin, 0, 1, 0)).toThrow(RangeError)
  })
})

describe("Simpson's rule: the same samples, two more orders", () => {
  it('converges at fourth order, measured', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    expect(observedQuadratureOrder(simpson, f, a, b, exact)).toBeCloseTo(4, 1)
  })

  it('beats the trapezoid rule on identical samples', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    const bySimpson = simpson(f, a, b, 16)
    const byTrapezoid = trapezoid(f, a, b, 16)
    expect(bySimpson.evaluations).toBe(byTrapezoid.evaluations)
    expect(Math.abs(bySimpson.value - exact)).toBeLessThan(
      Math.abs(byTrapezoid.value - exact) / 100,
    )
  })

  it('integrates a cubic exactly, despite being built from parabolas', () => {
    // The cubic error term cancels between the two halves of each panel. Two intervals —
    // three samples — and the answer is exact to the last bit.
    const cubic = (x: number) => 2 * x ** 3 - x * x + 5
    const exact = 2 / 4 - 1 / 3 + 5
    expect(simpson(cubic, 0, 1, 2).value).toBeCloseTo(exact, 14)
  })

  it('is not exact for a quartic, which is where the h⁴ error comes from', () => {
    expect(simpson((x) => x ** 4, 0, 1, 2).value).not.toBeCloseTo(1 / 5, 6)
  })

  it('refuses an odd number of intervals instead of silently doing something else', () => {
    expect(() => simpson(Math.sin, 0, 1, 3)).toThrow(RangeError)
    expect(() => simpson(Math.sin, 0, 1, 1)).toThrow(RangeError)
  })
})

describe('Romberg extrapolation: better answers from numbers already computed', () => {
  it('reaches full precision on a smooth integrand', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    const result = romberg(f, a, b)
    expect(result.value).toBeCloseTo(exact, 13)
  })

  it('does it with a fraction of the samples Simpson needs', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    const byRomberg = romberg(f, a, b, { tolerance: 1e-12 })
    expect(Math.abs(byRomberg.value - exact)).toBeLessThan(1e-12)

    // Find how many intervals Simpson needs for the same accuracy.
    let intervals = 2
    while (Math.abs(simpson(f, a, b, intervals).value - exact) > 1e-12 && intervals < 1e6) {
      intervals *= 2
    }
    expect(byRomberg.evaluations).toBeLessThan(intervals + 1)
  })

  it('knows when it has converged, which the fixed rules do not', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    const result = romberg(f, a, b, { tolerance: 1e-10 })
    expect(result.estimate).toBeLessThan(1e-9)
    // And the estimate is a real bound on the real error, not decoration.
    expect(Math.abs(result.value - exact)).toBeLessThan(Math.max(result.estimate, 1e-15) * 100)
  })

  it('reuses every sample from the previous level: one new column, no new calls', () => {
    const result = romberg(Math.exp, 0, 1, { levels: 6, tolerance: 0 })
    // Levels 0..5 use 2, then 1, 2, 4, 8, 16 new points: 33 in total.
    expect(result.evaluations).toBe(33)
  })

  it('still converges on a function Simpson finds awkward, just more slowly', () => {
    // √x has an infinite derivative at 0, which breaks the error series Romberg assumes.
    // It still gets there; it just does not get there fast, and the estimate says so.
    const result = romberg(Math.sqrt, 0, 1, { levels: 16, tolerance: 1e-10 })
    expect(result.value).toBeCloseTo(2 / 3, 5)
    expect(result.estimate).toBeGreaterThan(1e-12)
  })
})

describe('Gauss–Legendre: choose where to sample', () => {
  it('builds nodes that are symmetric, sorted, and inside the interval', () => {
    const { nodes, weights } = gaussLegendreNodes(7)
    for (let i = 1; i < nodes.length; i++) expect(nodes[i]!).toBeGreaterThan(nodes[i - 1]!)
    for (const node of nodes) expect(Math.abs(node)).toBeLessThan(1)
    for (let i = 0; i < nodes.length; i++) {
      expect(nodes[i]!).toBeCloseTo(-nodes[nodes.length - 1 - i]!, 12)
      expect(weights[i]!).toBeCloseTo(weights[nodes.length - 1 - i]!, 12)
    }
  })

  it('has weights that sum to the length of [-1, 1]', () => {
    for (const n of [1, 2, 5, 12, 40]) {
      const { weights } = gaussLegendreNodes(n)
      expect(weights.reduce((total, w) => total + w, 0)).toBeCloseTo(2, 12)
    }
  })

  it('matches the textbook two-point rule exactly', () => {
    const { nodes, weights } = gaussLegendreNodes(2)
    expect(nodes[0]!).toBeCloseTo(-1 / Math.sqrt(3), 14)
    expect(nodes[1]!).toBeCloseTo(1 / Math.sqrt(3), 14)
    expect(weights[0]!).toBeCloseTo(1, 14)
  })

  it('integrates polynomials up to degree 2n-1 exactly', () => {
    for (const n of [2, 3, 5, 8]) {
      const degree = 2 * n - 1
      const f = (x: number) => x ** degree + 3 * x ** (degree - 1)
      const exact = 1 / (degree + 1) + 3 / degree - (((-1) ** (degree + 1)) / (degree + 1) + (3 * (-1) ** degree) / degree)
      expect(gaussLegendre(f, -1, 1, n).value, `n = ${n}`).toBeCloseTo(exact, 11)
    }
  })

  it('is not exact one degree higher, which pins the claim down', () => {
    const n = 3
    const f = (x: number) => x ** (2 * n)
    const exact = 2 / (2 * n + 1)
    expect(gaussLegendre(f, -1, 1, n).value).not.toBeCloseTo(exact, 8)
  })

  it('beats Simpson by orders of magnitude per function call', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    const byGauss = gaussLegendre(f, a, b, 8)
    const bySimpson = simpson(f, a, b, 8)
    expect(byGauss.evaluations).toBeLessThan(bySimpson.evaluations)
    expect(Math.abs(byGauss.value - exact)).toBeLessThan(Math.abs(bySimpson.value - exact) / 1e6)
  })

  it('handles an interval that is not [-1, 1]', () => {
    expect(gaussLegendre(Math.exp, 2, 5, 10).value).toBeCloseTo(Math.exp(5) - Math.exp(2), 9)
  })

  it('degrades on a kink, because its nodes are fixed in advance', () => {
    // |x| is smooth everywhere except one point, and that is enough: 20 Gauss nodes do worse
    // than the adaptive rule does with a comparable budget.
    const kink = Math.abs
    const exact = 1
    const byGauss = Math.abs(gaussLegendre(kink, -1, 1, 20).value - exact)
    expect(byGauss).toBeGreaterThan(1e-4)
  })
})

describe('adaptive Simpson: spend the samples where the function is difficult', () => {
  it('matches a smooth integral and reports its cost', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    const result = adaptiveSimpson(f, a, b, { tolerance: 1e-12 })
    expect(result.value).toBeCloseTo(exact, 12)
    expect(result.evaluations).toBeGreaterThan(0)
    expect(result.maxDepthReached).toBe(false)
  })

  it('reports an error estimate that actually bounds the error', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    for (const tolerance of [1e-6, 1e-8, 1e-10]) {
      const result = adaptiveSimpson(f, a, b, { tolerance })
      const real = Math.abs(result.value - exact)
      expect(result.estimate, `tolerance ${tolerance}`).toBeGreaterThanOrEqual(real)
      // And it is not vacuous: a bound of 1 would also pass the line above.
      expect(result.estimate).toBeLessThan(tolerance * 1000)
    }
  })

  it('keeps the error within the tolerance it was asked for', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    for (const tolerance of [1e-4, 1e-6, 1e-8, 1e-10]) {
      expect(Math.abs(adaptiveSimpson(f, a, b, { tolerance }).value - exact)).toBeLessThan(
        tolerance,
      )
    }
  })

  it('handles a spike that defeats a uniform rule at the same budget', () => {
    // A narrow spike at 0.7: almost all of the integral lives in a width of about 0.02.
    const spike = (x: number) => 1 / (1e-4 + (x - 0.7) ** 2)
    const exact = (Math.atan((1 - 0.7) / 1e-2) - Math.atan((0 - 0.7) / 1e-2)) / 1e-2

    const adaptive = adaptiveSimpson(spike, 0, 1, { tolerance: 1e-4 })

    // Simpson with the same number of samples, spread evenly, is seventy times worse:
    // measured, 7.4e-7 against 5.4e-5 at 477 samples each.
    const even = adaptive.evaluations - (adaptive.evaluations % 2)
    const uniform = simpson(spike, 0, 1, even)
    expect(Math.abs(uniform.value - exact)).toBeGreaterThan(
      Math.abs(adaptive.value - exact) * 50,
    )

    // At a small budget the uniform rule is not merely worse, it is useless: 160 intervals
    // give an error of about 1.4 on an integral of about 314, because the spike falls
    // between samples and the rule never sees it.
    expect(Math.abs(simpson(spike, 0, 1, 160).value - exact)).toBeGreaterThan(1)

    // And the honest other half, which is why this is not a one-sided comparison: once the
    // budget reaches a few thousand samples the uniform rule resolves the spike too, and
    // the two become comparable. Adaptivity buys accuracy *early*, not forever.
    const generous = simpson(spike, 0, 1, 4592)
    expect(Math.abs(generous.value - exact)).toBeLessThan(1e-10)
  })

  it('concentrates its samples: a flat function costs almost nothing', () => {
    const flat = adaptiveSimpson(() => 3, 0, 1, { tolerance: 1e-12 })
    const wiggly = adaptiveSimpson((x) => Math.sin(50 * x), 0, 1, { tolerance: 1e-12 })
    expect(flat.value).toBeCloseTo(3, 14)
    expect(flat.evaluations).toBeLessThan(10)
    expect(wiggly.evaluations).toBeGreaterThan(flat.evaluations * 10)
  })

  it('stops at the depth limit instead of exhausting the stack', () => {
    // 1/√x is integrable but has a singularity at the endpoint: no tolerance can be met by
    // subdividing, so without the limit this recurses forever.
    const result = adaptiveSimpson((x) => (x === 0 ? 0 : 1 / Math.sqrt(x)), 0, 1, {
      tolerance: 1e-12,
      maxDepth: 20,
    })
    expect(result.maxDepthReached).toBe(true)
    expect(Number.isFinite(result.value)).toBe(true)
    // It gets within a few digits of 2 even so, which is more than it promised.
    expect(result.value).toBeCloseTo(2, 2)
  })

  it('tightening the tolerance costs more samples and delivers more accuracy', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    const loose = adaptiveSimpson(f, a, b, { tolerance: 1e-4 })
    const tight = adaptiveSimpson(f, a, b, { tolerance: 1e-12 })
    expect(tight.evaluations).toBeGreaterThan(loose.evaluations)
    expect(Math.abs(tight.value - exact)).toBeLessThan(Math.abs(loose.value - exact))
  })
})

describe('the methods disagree in a way that is worth seeing', () => {
  it('all five agree on a smooth integral', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    const values = [
      trapezoid(f, a, b, 8192).value,
      simpson(f, a, b, 128).value,
      romberg(f, a, b).value,
      gaussLegendre(f, a, b, 12).value,
      adaptiveSimpson(f, a, b).value,
    ]
    for (const value of values) expect(value).toBeCloseTo(exact, 7)
  })

  it('and the ranking by cost is the lesson', () => {
    const { f, a, b, exact } = sinOverHalfPeriod
    const costFor = (accuracy: number) => {
      let intervals = 2
      while (Math.abs(trapezoid(f, a, b, intervals).value - exact) > accuracy) intervals *= 2
      return intervals + 1
    }
    // For eight digits, the trapezoid rule needs thousands of samples; Gauss needs twelve.
    expect(costFor(1e-8)).toBeGreaterThan(1000)
    expect(Math.abs(gaussLegendre(f, a, b, 12).value - exact)).toBeLessThan(1e-8)
  })
})
