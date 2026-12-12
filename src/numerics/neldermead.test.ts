import { describe, expect, it } from 'vitest'
import {
  HIMMELBLAU_MINIMA,
  himmelblau,
  nelderMead,
  nelderMeadMultiStart,
  rosenbrock,
  sumOfSquares,
} from './neldermead'

describe('the downhill simplex finds minima without a derivative', () => {
  it('minimises a paraboloid from a long way off', () => {
    const result = nelderMead((p) => (p[0]! - 3) ** 2 + (p[1]! + 5) ** 2, [100, -100], {
      initialSpread: 10,
    })
    expect(result.stop).toBe('converged')
    expect(result.point[0]!).toBeCloseTo(3, 6)
    expect(result.point[1]!).toBeCloseTo(-5, 6)
  })

  it('solves Rosenbrock, the standard hard case', () => {
    const result = nelderMead(rosenbrock, [-1.2, 1], { maxIterations: 5000 })
    expect(result.point[0]!).toBeCloseTo(1, 4)
    expect(result.point[1]!).toBeCloseTo(1, 4)
    expect(result.value).toBeLessThan(1e-8)
  })

  it('works in one dimension', () => {
    const result = nelderMead((p) => (p[0]! - 7) ** 4, [0], { initialSpread: 2 })
    expect(result.point[0]!).toBeCloseTo(7, 3)
  })

  it('works in five dimensions', () => {
    const target = [1, -2, 3, -4, 5]
    const result = nelderMead(
      (p) => p.reduce((total, value, i) => total + (value - target[i]!) ** 2, 0),
      [0, 0, 0, 0, 0],
      { initialSpread: 2, maxIterations: 5000 },
    )
    for (let i = 0; i < target.length; i++) expect(result.point[i]!).toBeCloseTo(target[i]!, 4)
  })

  it('needs no derivative, so it handles a function that has none', () => {
    // |x - 2| + |y + 1| has a kink exactly at its minimum. Every gradient method fails here;
    // this one does not notice.
    const result = nelderMead((p) => Math.abs(p[0]! - 2) + Math.abs(p[1]! + 1), [10, 10], {
      initialSpread: 5,
      maxIterations: 5000,
    })
    expect(result.point[0]!).toBeCloseTo(2, 4)
    expect(result.point[1]!).toBeCloseTo(-1, 4)
  })

  it('handles a noisy objective, which is its real-world case', () => {
    // A deterministic pseudo-noise of about 1e-6 on top of a smooth bowl. The simplex gets
    // close and then stops improving, which is the correct behaviour: there is no more
    // information in the function.
    const noisy = (p: readonly number[]) => {
      const seed = Math.sin(p[0]! * 12.9898 + p[1]! * 78.233) * 43758.5453
      const noise = (seed - Math.floor(seed)) * 1e-6
      return (p[0]! - 1) ** 2 + (p[1]! - 2) ** 2 + noise
    }
    const result = nelderMead(noisy, [5, 5], { initialSpread: 2, maxIterations: 2000 })
    expect(result.point[0]!).toBeCloseTo(1, 2)
    expect(result.point[1]!).toBeCloseTo(2, 2)
  })

  it('never returns a value worse than where it started', () => {
    for (const start of [
      [0, 0],
      [5, -3],
      [-10, 10],
    ]) {
      const result = nelderMead(rosenbrock, start, { maxIterations: 1000 })
      expect(result.value).toBeLessThanOrEqual(rosenbrock(start))
    }
  })

  it('treats a NaN as the worst possible value instead of anchoring to it', () => {
    // √(negative) is NaN. A naive implementation compares NaN with <, every comparison is
    // false, and the simplex can keep a NaN vertex forever.
    const result = nelderMead((p) => Math.sqrt(p[0]!) + (p[0]! - 4) ** 2, [-5], {
      initialSpread: 3,
      maxIterations: 2000,
    })
    expect(Number.isNaN(result.value)).toBe(false)
    expect(result.point[0]!).toBeGreaterThanOrEqual(0)
  })
})

describe('the simplex moves, and the moves are the algorithm', () => {
  it('records a trace when asked, and nothing when not', () => {
    expect(nelderMead(rosenbrock, [-1.2, 1]).iterations).toHaveLength(0)
    expect(nelderMead(rosenbrock, [-1.2, 1], { trace: true }).iterations.length).toBeGreaterThan(
      10,
    )
  })

  it('keeps its vertices sorted best-first at every recorded step', () => {
    const result = nelderMead(rosenbrock, [-1.2, 1], { trace: true, maxIterations: 200 })
    for (const step of result.iterations) {
      for (let i = 1; i < step.values.length; i++) {
        expect(step.values[i]!).toBeGreaterThanOrEqual(step.values[i - 1]!)
      }
    }
  })

  it('never lets the best vertex get worse', () => {
    const result = nelderMead(rosenbrock, [-1.2, 1], { trace: true, maxIterations: 500 })
    const bests = result.iterations.map((step) => step.values[0]!)
    for (let i = 1; i < bests.length; i++) expect(bests[i]!).toBeLessThanOrEqual(bests[i - 1]!)
  })

  it('uses every one of its five moves on a hard enough problem', () => {
    const result = nelderMead(rosenbrock, [-1.2, 1], { trace: true, maxIterations: 5000 })
    const moves = new Set(result.iterations.map((step) => step.move))
    for (const move of ['reflect', 'expand', 'contract-inside', 'contract-outside']) {
      expect(moves.has(move as never), `expected a ${move} move`).toBe(true)
    }
  })

  it('reports its cost in function calls', () => {
    const result = nelderMead(rosenbrock, [-1.2, 1])
    expect(result.evaluations).toBeGreaterThan(50)
    // Far more than a derivative method would need, which is the price of needing no
    // derivative. Newton on this problem converges in a handful of steps.
    expect(result.evaluations).toBeLessThan(1000)
  })
})

describe('the failures, which are not footnotes', () => {
  it('converges to a local minimum and cannot tell', () => {
    // Himmelblau has four. From (−4, −4) the simplex lands in the third valley and reports
    // 'converged' with complete confidence.
    const result = nelderMead(himmelblau, [-4, -4], { initialSpread: 0.5 })
    expect(result.stop).toBe('converged')
    expect(result.value).toBeCloseTo(0, 6)

    const nearest = HIMMELBLAU_MINIMA.map(([x, y]) =>
      Math.hypot(result.point[0]! - x, result.point[1]! - y),
    )
    expect(Math.min(...nearest)).toBeLessThan(1e-3)
    // It found *a* minimum. It did not find *the* minimum, and nothing in the result says so.
    expect(nearest.indexOf(Math.min(...nearest))).not.toBe(0)
  })

  it('different starting points give different answers, all of them "converged"', () => {
    // The assertion is deliberately weak, and the reason is worth stating. "Decided by the
    // starting point" is not "the nearest minimum wins": the initial simplex spans a full step
    // along each axis, an expansion can double that, and the shape can cross a ridge in one
    // move. The C# port of this test started out expecting one minimum per quadrant and found
    // (3, 2) from three of four quadrants, including from (-4, 4). So the only safe claim is
    // that the start matters — not that it predicts the answer.
    const found = new Set<string>()
    for (const start of [
      [4, 4],
      [-4, 4],
      [-4, -4],
      [4, -4],
    ]) {
      const result = nelderMead(himmelblau, start, { initialSpread: 0.5 })
      expect(result.stop).toBe('converged')
      found.add(result.point.map((value) => value.toFixed(3)).join(','))
    }
    expect(found.size).toBeGreaterThan(1)
  })

  it('reports success without moving when the landscape is flat at its own scale', () => {
    // A plateau at 1 everywhere except a bowl around x = 10. Started at 0 with a simplex of
    // size 1e-9, every vertex returns exactly 1: no reflection improves anything, so the
    // simplex shrinks until it meets the size tolerance and reports 'converged' at zero.
    // Nothing in the result distinguishes this from success, and the fix is not a tolerance
    // — it is knowing the scale on which the function varies before starting.
    const plateau = (p: readonly number[]) =>
      Math.abs(p[0]! - 10) > 1 ? 1 : (p[0]! - 10) ** 2
    const blind = nelderMead(plateau, [0], { initialSpread: 1e-9 })
    expect(blind.stop).toBe('converged')
    expect(blind.value).toBe(1)
    expect(Math.abs(blind.point[0]!)).toBeLessThan(1e-6) // Nowhere near 10.

    // And enlarging the simplex is not the cure, which is the part worth noticing. With
    // vertices at 0 and 12 both samples still land on the plateau, so the method is exactly
    // as blind as before — a larger simplex changes *which* points are sampled, not whether
    // a feature narrower than the sampling is seen.
    const larger = nelderMead(plateau, [0], { initialSpread: 12, maxIterations: 5000 })
    expect(larger.value).toBe(1)

    // The only thing that works is sampling inside the bowl, which means knowing roughly
    // where it is. A derivative-free method cannot find what it never evaluates.
    const inside = nelderMead(plateau, [9.5], { initialSpread: 0.05, maxIterations: 5000 })
    expect(inside.point[0]!).toBeCloseTo(10, 4)
  })

  it('does not stop early just because two vertices happen to be equally good', () => {
    // A simplex straddling the minimum symmetrically has zero spread in the objective and
    // is still a whole unit from the answer. Stopping on the spread alone reported 11 here.
    const result = nelderMead((p) => (p[0]! - 10) ** 2, [0], { initialSpread: 1 })
    expect(result.point[0]!).toBeCloseTo(10, 6)
  })

  it('reports "exhausted" rather than pretending, when it runs out of iterations', () => {
    const result = nelderMead(rosenbrock, [-50, 50], { maxIterations: 5 })
    expect(result.stop).toBe('exhausted')
  })

  it('refuses an empty starting point', () => {
    expect(() => nelderMead(() => 0, [])).toThrow(RangeError)
  })
})

describe('multi-start: an admission, not a fix', () => {
  it('finds the global minimum of Himmelblau more reliably than a single run', () => {
    const starts = [
      [4, 4],
      [-4, 4],
      [-4, -4],
      [4, -4],
      [0, 0],
    ]
    const result = nelderMeadMultiStart(himmelblau, starts, { initialSpread: 0.5 })
    expect(result.value).toBeCloseTo(0, 8)
  })

  it('costs the sum of its runs', () => {
    const starts = [
      [1, 1],
      [2, 2],
    ]
    const multi = nelderMeadMultiStart(rosenbrock, starts)
    const single = nelderMead(rosenbrock, starts[0]!)
    expect(multi.evaluations).toBeGreaterThan(single.evaluations)
  })

  it('still proves nothing: a narrow valley between the starts is missed by all of them', () => {
    // A deep, narrow well at x = 0.5 that none of the three starting simplexes ever samples.
    const trap = (p: readonly number[]) =>
      p[0]! ** 2 - 10 * Math.exp(-((p[0]! - 0.5) ** 2) / 1e-6)
    const result = nelderMeadMultiStart(
      trap,
      [[-5], [5], [10]],
      { initialSpread: 1 },
    )
    expect(result.value).toBeGreaterThan(-1)
    // The real minimum is about -10, and every run reported success.
    expect(trap([0.5])).toBeLessThan(-9)
  })

  it('refuses an empty list of starts', () => {
    expect(() => nelderMeadMultiStart(rosenbrock, [])).toThrow(RangeError)
  })
})

describe('sumOfSquares is the bridge to curve fitting', () => {
  it('is zero when the model fits the data exactly', () => {
    const data = [0, 1, 2, 3].map((x) => ({ x, y: 2 * x + 1 }))
    const objective = sumOfSquares(([a = 0, b = 0], x) => a * x + b, data)
    expect(objective([2, 1])).toBeCloseTo(0, 12)
    expect(objective([2.1, 1])).toBeGreaterThan(0)
  })

  it('and minimising it recovers the parameters', () => {
    const data = [0, 1, 2, 3, 4].map((x) => ({ x, y: 3 * Math.exp(-0.5 * x) }))
    const objective = sumOfSquares(([a = 0, k = 0], x) => a * Math.exp(-k * x), data)
    const result = nelderMead(objective, [1, 1], { maxIterations: 5000 })
    expect(result.point[0]!).toBeCloseTo(3, 4)
    expect(result.point[1]!).toBeCloseTo(0.5, 4)
  })
})
