import { describe, expect, it } from 'vitest'
import {
  BEALE_CYCLE,
  LinprogError,
  bruteForceCorners,
  simplex,
  verify,
  type LinearProgram,
} from './linprog'

/**
 * The textbook two-product factory. Maximise 3x + 5y subject to
 *   x ≤ 4, 2y ≤ 12, 3x + 2y ≤ 18.
 * The optimum is x = 2, y = 6, worth 36.
 */
const factory: LinearProgram = {
  objective: [3, 5],
  constraints: [
    [1, 0],
    [0, 2],
    [3, 2],
  ],
  limits: [4, 12, 18],
}

describe('the simplex method finds the exact optimum', () => {
  it('solves the two-product factory', () => {
    const result = simplex(factory)
    expect(result.stop).toBe('optimal')
    expect(result.point[0]!).toBeCloseTo(2, 10)
    expect(result.point[1]!).toBeCloseTo(6, 10)
    expect(result.value).toBeCloseTo(36, 10)
  })

  it('returns a feasible point, checked against the original numbers', () => {
    const check = verify(factory, simplex(factory).point)
    expect(check.feasible).toBe(true)
    expect(check.violations).toEqual([])
    expect(check.objective).toBeCloseTo(36, 10)
  })

  it('agrees with brute-force enumeration of every corner', () => {
    const bySimplex = simplex(factory)
    const byBruteForce = bruteForceCorners(factory)
    expect(bySimplex.value).toBeCloseTo(byBruteForce.value, 9)
    for (let j = 0; j < bySimplex.point.length; j++) {
      expect(bySimplex.point[j]!).toBeCloseTo(byBruteForce.point[j]!, 9)
    }
  })

  it('agrees with brute force on a batch of random problems', () => {
    let seed = 20261212
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return seed / 2 ** 31
    }
    for (let trial = 0; trial < 25; trial++) {
      const n = 2 + Math.floor(next() * 3)
      const m = 2 + Math.floor(next() * 3)
      const program: LinearProgram = {
        objective: Array.from({ length: n }, () => Math.round(next() * 10) + 1),
        constraints: Array.from({ length: m }, () =>
          Array.from({ length: n }, () => Math.round(next() * 5) + 1),
        ),
        limits: Array.from({ length: m }, () => Math.round(next() * 40) + 5),
      }
      const bySimplex = simplex(program)
      const byBruteForce = bruteForceCorners(program)
      expect(bySimplex.stop, `trial ${trial}`).toBe('optimal')
      expect(bySimplex.value, `trial ${trial}`).toBeCloseTo(byBruteForce.value, 7)
      expect(verify(program, bySimplex.point).feasible, `trial ${trial}`).toBe(true)
    }
  })

  it('finds the optimum at a corner, which is why corners are all it looks at', () => {
    // With n variables, an optimal corner has at least n tight constraints through it
    // (counting the x ≥ 0 planes). Here both variables are positive, so two of the three
    // real constraints must bind.
    const result = simplex(factory)
    expect(result.binding).toEqual([1, 2])
    expect(result.point.every((value) => value > 0)).toBe(true)
  })

  it('handles an optimum on an axis', () => {
    // Maximise 10x + y with x ≤ 3, x + y ≤ 3: all of the capacity goes to x.
    const result = simplex({
      objective: [10, 1],
      constraints: [
        [1, 0],
        [1, 1],
      ],
      limits: [3, 3],
    })
    expect(result.point[0]!).toBeCloseTo(3, 10)
    expect(result.point[1]!).toBeCloseTo(0, 10)
    expect(result.value).toBeCloseTo(30, 10)
  })

  it('handles an objective that is already optimal at the origin', () => {
    const result = simplex({
      objective: [-1, -2],
      constraints: [[1, 1]],
      limits: [5],
    })
    expect(result.stop).toBe('optimal')
    expect(result.value).toBeCloseTo(0, 12)
    expect(result.point).toEqual([0, 0])
  })

  it('scales to more variables than brute force can enumerate', () => {
    // Eight variables and six constraints: up to C(14, 8) = 3,003 corners. The simplex
    // method visits a handful.
    const n = 8
    const program: LinearProgram = {
      objective: Array.from({ length: n }, (_, j) => n - j),
      constraints: Array.from({ length: 6 }, (_, i) =>
        Array.from({ length: n }, (_, j) => ((i + j) % 4) + 1),
      ),
      limits: Array.from({ length: 6 }, (_, i) => 20 + i * 5),
    }
    const result = simplex(program)
    expect(result.stop).toBe('optimal')
    expect(result.pivots.length).toBeLessThan(20)
    expect(verify(program, result.point).feasible).toBe(true)
  })
})

describe('the walk from corner to corner', () => {
  it('improves the objective at every pivot, never going back', () => {
    const result = simplex(factory)
    let previous = 0
    for (const pivot of result.pivots) {
      expect(pivot.objective).toBeGreaterThanOrEqual(previous - 1e-12)
      previous = pivot.objective
    }
    expect(result.pivots.at(-1)!.objective).toBeCloseTo(36, 10)
  })

  it('stays feasible at every intermediate corner, not only at the end', () => {
    const result = simplex(factory)
    for (const pivot of result.pivots) {
      expect(verify(factory, pivot.point).feasible, `pivot ${pivot.iteration}`).toBe(true)
    }
  })

  it('records which variable entered and which left', () => {
    const result = simplex(factory)
    expect(result.pivots.length).toBeGreaterThan(0)
    for (const pivot of result.pivots) {
      expect(pivot.entering).toBeGreaterThanOrEqual(0)
      expect(pivot.leaving).toBeGreaterThanOrEqual(0)
      expect(pivot.entering).not.toBe(pivot.leaving)
    }
  })
})

describe('shadow prices: usually the most useful output, and usually ignored', () => {
  it('prices the binding constraints and nothing else', () => {
    const result = simplex(factory)
    // x ≤ 4 is not binding — only 2 of the 4 is used — so extra capacity there is worth
    // nothing. The other two are binding and worth something.
    expect(result.shadowPrices[0]!).toBeCloseTo(0, 9)
    expect(result.shadowPrices[1]!).toBeGreaterThan(0)
    expect(result.shadowPrices[2]!).toBeGreaterThan(0)
  })

  it('predicts the gain from one more unit of capacity, which is a checkable claim', () => {
    const base = simplex(factory)
    for (const which of [0, 1, 2]) {
      const loosened: LinearProgram = {
        ...factory,
        limits: factory.limits.map((limit, i) => (i === which ? limit + 1 : limit)),
      }
      const improved = simplex(loosened).value - base.value
      expect(improved, `constraint ${which}`).toBeCloseTo(base.shadowPrices[which]!, 8)
    }
  })

  it('and the prediction is local: it holds for a small change, not a large one', () => {
    const base = simplex(factory)
    const price = base.shadowPrices[1]!
    const hugelyLoosened: LinearProgram = { ...factory, limits: [4, 1200, 18] }
    const actual = simplex(hugelyLoosened).value - base.value
    // The linear forecast says 1188 × the price; the real gain is far less, because another
    // constraint takes over long before then.
    expect(actual).toBeLessThan(price * 1188)
  })
})

describe('unboundedness is a real answer, not an error', () => {
  it('reports it rather than looping or returning a large number', () => {
    // Maximise x + y with only y ≤ 5: x can grow forever.
    const result = simplex({
      objective: [1, 1],
      constraints: [[0, 1]],
      limits: [5],
    })
    expect(result.stop).toBe('unbounded')
    expect(result.value).toBe(Number.POSITIVE_INFINITY)
  })

  it('distinguishes an unbounded feasible region from an unbounded objective', () => {
    // The region is unbounded in x, but the objective does not reward x, so there is an
    // optimum anyway. This is the distinction that catches people.
    const result = simplex({
      objective: [0, 1],
      constraints: [[0, 1]],
      limits: [5],
    })
    expect(result.stop).toBe('optimal')
    expect(result.value).toBeCloseTo(5, 10)
  })
})

describe('cycling, and the rule that prevents it', () => {
  it("Bland's rule terminates on Beale's problem", () => {
    const result = simplex(BEALE_CYCLE, { pivoting: 'bland', maxIterations: 200 })
    expect(result.stop).toBe('optimal')
    expect(verify(BEALE_CYCLE, result.point).feasible).toBe(true)
  })

  it('steepest ascent stalls on it: a run of pivots that achieve nothing', () => {
    // Worth being precise, because the textbook claim is stronger than what this code does.
    // Beale's problem is the standard example of *cycling* — a tableau returning to a state
    // it has already visited and looping forever — and whether it actually loops depends on
    // the exact entering and tie-breaking rules. With the rules here it does not loop: it
    // stalls, pivoting five times at a degenerate corner with the objective pinned at zero,
    // and then escapes.
    //
    // The lesson is the same and the measurement is honest: steepest ascent can spend an
    // unbounded number of pivots at a degenerate corner, and nothing in the method bounds
    // it. Bland's rule is the one with a termination proof, which is why it is the default.
    const result = simplex(BEALE_CYCLE, { pivoting: 'dantzig', maxIterations: 200 })
    const stalled = result.pivots.filter((pivot) => Math.abs(pivot.objective) < 1e-12).length
    expect(stalled).toBeGreaterThanOrEqual(5)

    // And when it finishes, it finishes at the same optimum Bland's rule reaches.
    const byBland = simplex(BEALE_CYCLE, { pivoting: 'bland', maxIterations: 200 })
    expect(result.value).toBeCloseTo(byBland.value, 9)
  })

  it('a degenerate corner is one where more constraints meet than there are variables', () => {
    // Which is the condition that makes the ratio test tie, and ties are where stalling and
    // cycling live. Three constraints through a two-variable corner: one more than needed.
    const degenerate: LinearProgram = {
      objective: [1, 1],
      constraints: [
        [1, 0],
        [0, 1],
        [1, 1],
      ],
      limits: [2, 2, 4],
    }
    const result = simplex(degenerate)
    expect(result.stop).toBe('optimal')
    expect(result.binding.length).toBeGreaterThan(2)
    expect(result.value).toBeCloseTo(4, 10)
  })

  it('and steepest ascent is still usually the faster rule, which is the trade', () => {
    const n = 8
    const program: LinearProgram = {
      objective: Array.from({ length: n }, (_, j) => (j * 7) % 11 + 1),
      constraints: Array.from({ length: 6 }, (_, i) =>
        Array.from({ length: n }, (_, j) => ((i * 3 + j) % 5) + 1),
      ),
      limits: Array.from({ length: 6 }, (_, i) => 30 + i * 7),
    }
    const byDantzig = simplex(program, { pivoting: 'dantzig' })
    const byBland = simplex(program, { pivoting: 'bland' })
    expect(byDantzig.stop).toBe('optimal')
    expect(byBland.stop).toBe('optimal')
    expect(byDantzig.value).toBeCloseTo(byBland.value, 8)
    expect(byDantzig.pivots.length).toBeLessThanOrEqual(byBland.pivots.length)
  })
})

describe('the problems it refuses, and why', () => {
  it('refuses a negative limit instead of returning a wrong answer', () => {
    // A negative limit means the origin is infeasible, so there is no starting corner. The
    // fix is a two-phase method, which this implementation does not have — and saying so is
    // better than quietly solving a different problem.
    expect(() =>
      simplex({
        objective: [1, 1],
        constraints: [
          [1, 1],
          [-1, -1],
        ],
        limits: [10, -2],
      }),
    ).toThrow(LinprogError)
  })

  it('refuses mismatched shapes', () => {
    expect(() => simplex({ objective: [1, 2], constraints: [[1]], limits: [5] })).toThrow(
      LinprogError,
    )
    expect(() => simplex({ objective: [1], constraints: [[1]], limits: [5, 6] })).toThrow(
      LinprogError,
    )
    expect(() => simplex({ objective: [1], constraints: [], limits: [] })).toThrow(LinprogError)
  })

  it('refuses to enumerate corners past six variables', () => {
    expect(() =>
      bruteForceCorners({
        objective: Array.from({ length: 7 }, () => 1),
        constraints: [Array.from({ length: 7 }, () => 1)],
        limits: [10],
      }),
    ).toThrow(LinprogError)
  })
})

describe('verify is independent of the solver, which is the point of it', () => {
  it('catches a point that breaks a constraint', () => {
    const check = verify(factory, [4, 6])
    expect(check.feasible).toBe(false)
    expect(check.violations).toContain(2) // 3·4 + 2·6 = 24 > 18
  })

  it('catches a negative variable', () => {
    const check = verify(factory, [-1, 0])
    expect(check.feasible).toBe(false)
    expect(check.violations).toContain(-1)
  })

  it('accepts a point on the boundary', () => {
    expect(verify(factory, [2, 6]).feasible).toBe(true)
  })
})
