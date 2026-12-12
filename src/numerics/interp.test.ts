import { describe, expect, it } from 'vitest'
import {
  InterpolationError,
  chebyshevNodes,
  cubicSpline,
  lagrange,
  linearInterpolation,
  neville,
  runge,
  sample,
  uniformNodes,
  worstError,
} from './interp'

describe('polynomial interpolation through a handful of points', () => {
  const parabola = (x: number) => 2 * x * x - 3 * x + 1
  const points = sample(parabola, [-1, 0, 1, 2])

  it('reproduces a polynomial it has enough points for, exactly', () => {
    for (const x of [-0.7, 0.3, 1.5]) {
      expect(neville(points, x).y).toBeCloseTo(parabola(x), 12)
    }
  })

  it('passes through every sample point', () => {
    for (const point of points) expect(neville(points, point.x).y).toBeCloseTo(point.y, 12)
  })

  it('agrees with the Lagrange form, as it must', () => {
    for (const x of [-0.9, 0.1, 1.9]) {
      expect(neville(points, x).y).toBeCloseTo(lagrange(points, x), 11)
    }
  })

  it('reports an error estimate that tracks the real error', () => {
    // Four points cannot capture a sine over a wide interval; the estimate should notice.
    const coarse = sample(Math.sin, [0, 1, 2, 3])
    const { y, error } = neville(coarse, 1.5)
    const real = Math.abs(y - Math.sin(1.5))
    expect(error).toBeGreaterThan(real / 100)
    expect(error).toBeLessThan(Math.max(real, 1e-12) * 1000)
  })

  it('refuses unsorted or repeated x values', () => {
    expect(() => neville([{ x: 1, y: 1 }, { x: 0, y: 0 }], 0.5)).toThrow(InterpolationError)
    expect(() => neville([{ x: 1, y: 1 }, { x: 1, y: 2 }], 0.5)).toThrow(InterpolationError)
  })
})

describe('the Runge phenomenon: more points, worse answer', () => {
  const errorWithUniformNodes = (count: number) =>
    worstError((x) => lagrange(sample(runge, uniformNodes(-1, 1, count)), x), runge, -1, 1)

  it('gets worse as points are added, on a perfectly smooth function', () => {
    const few = errorWithUniformNodes(6)
    const more = errorWithUniformNodes(12)
    const many = errorWithUniformNodes(20)
    expect(more).toBeGreaterThan(few)
    expect(many).toBeGreaterThan(more)
  })

  it('diverges rather than merely converging slowly', () => {
    // At 24 equally spaced points the error exceeds the function's entire range, which is 1.
    expect(errorWithUniformNodes(24)).toBeGreaterThan(1)
  })

  it('is still exact at the sample points, which is why it fools people', () => {
    const nodes = uniformNodes(-1, 1, 16)
    const points = sample(runge, nodes)
    for (const node of nodes) expect(lagrange(points, node)).toBeCloseTo(runge(node), 8)
  })

  it('puts its error at the ends, not in the middle', () => {
    const points = sample(runge, uniformNodes(-1, 1, 16))
    const interpolant = (x: number) => lagrange(points, x)
    // Measured at 16 nodes: about 2.1 near the end against 0.024 in the middle, a factor of
    // nearly ninety. The middle is converging nicely; it is the ends that are diverging.
    const nearEnd = worstError(interpolant, runge, -1, -0.8)
    const middle = worstError(interpolant, runge, -0.3, 0.3)
    expect(nearEnd).toBeGreaterThan(middle * 50)
  })
})

describe('Chebyshev nodes: the same polynomial, better points', () => {
  const errorWithChebyshev = (count: number) =>
    worstError((x) => lagrange(sample(runge, chebyshevNodes(-1, 1, count)), x), runge, -1, 1)

  it('converges where equal spacing diverges', () => {
    const few = errorWithChebyshev(6)
    const many = errorWithChebyshev(40)
    expect(many).toBeLessThan(few)
    expect(many).toBeLessThan(1e-3)
  })

  it('converges geometrically, but slowly for this function, and that is honest', () => {
    // Runge's function has poles at ±i/5, close to the interval, so the convergence factor
    // per added node is only about 1.22 — measured here as roughly a factor of 50 for each
    // twenty nodes. Chebyshev interpolation converges; it is not magic, and a function with
    // a nearby singularity is genuinely hard for any polynomial.
    const ratio = errorWithChebyshev(20) / errorWithChebyshev(40)
    expect(ratio).toBeGreaterThan(20)
    expect(ratio).toBeLessThan(200)
  })

  it('beats equal spacing by orders of magnitude at the same cost', () => {
    const uniform = worstError(
      (x) => lagrange(sample(runge, uniformNodes(-1, 1, 20)), x),
      runge,
      -1,
      1,
    )
    // Measured: 0.045 against 8.6, a factor of about 190, at exactly the same number of
    // function samples and the same arithmetic.
    expect(errorWithChebyshev(20)).toBeLessThan(uniform / 100)
  })

  it('includes both endpoints exactly', () => {
    const nodes = chebyshevNodes(-2, 5, 9)
    expect(nodes[0]).toBe(-2)
    expect(nodes.at(-1)).toBe(5)
  })

  it('crowds towards the ends, which is the entire mechanism', () => {
    const nodes = chebyshevNodes(-1, 1, 11)
    const gaps = nodes.slice(1).map((x, i) => x - nodes[i]!)
    const endGap = gaps[0]!
    const middleGap = gaps[Math.floor(gaps.length / 2)]!
    expect(endGap).toBeLessThan(middleGap)
  })

  it('is sorted and inside the interval', () => {
    const nodes = chebyshevNodes(0, 10, 13)
    for (let i = 1; i < nodes.length; i++) expect(nodes[i]!).toBeGreaterThan(nodes[i - 1]!)
    for (const x of nodes) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(10)
    }
  })
})

describe('cubic splines: keep the points, drop the single polynomial', () => {
  const points = sample(runge, uniformNodes(-1, 1, 16))

  it('passes through every knot', () => {
    const spline = cubicSpline(points)
    for (const point of points) expect(spline.at(point.x)).toBeCloseTo(point.y, 11)
  })

  it('does not oscillate on Runge’s function, at the same points that defeat a polynomial', () => {
    const spline = cubicSpline(points)
    const byPolynomial = worstError((x) => lagrange(points, x), runge, -1, 1)
    const bySpline = worstError((x) => spline.at(x), runge, -1, 1)
    expect(bySpline).toBeLessThan(0.05)
    expect(bySpline).toBeLessThan(byPolynomial / 10)
  })

  it('has a continuous slope across every knot, which is what makes it smooth', () => {
    const spline = cubicSpline(sample(Math.sin, uniformNodes(0, 6, 13)))
    for (const point of spline.points.slice(1, -1)) {
      const h = 1e-7
      expect(spline.slopeAt(point.x - h)).toBeCloseTo(spline.slopeAt(point.x + h), 6)
    }
  })

  it('has a slope that matches a finite difference of its own values', () => {
    const spline = cubicSpline(sample(Math.sin, uniformNodes(0, 6, 13)))
    for (const x of [0.5, 2.2, 4.7]) {
      const h = 1e-6
      const difference = (spline.at(x + h) - spline.at(x - h)) / (2 * h)
      expect(spline.slopeAt(x)).toBeCloseTo(difference, 7)
    }
  })

  it('converges at fourth order when the ends are clamped, and only second when they are not', () => {
    // This one surprised me into checking it, and it is the most practical fact in the
    // module. A cubic spline is fourth-order accurate in its interior, so halving the
    // spacing should cut the error sixteen-fold. A *natural* spline forces the wrong
    // curvature at the two end knots, and that error is only second order — it does not
    // stay at the ends either, it sets the global maximum. Measured over [0, 3] on sin:
    // natural goes 1.0e-3 → 2.4e-4 → 6.1e-5, a ratio of about 4; clamped goes
    // 5.3e-5 → 3.3e-6 → 2.0e-7, a ratio of about 16.
    //
    // So "use a cubic spline" is not the whole advice. If the end slopes are known, clamping
    // them is worth two orders of convergence for one line of code.
    const errorFor = (count: number, clamped: boolean) => {
      const xs = uniformNodes(0, 3, count)
      const spline = clamped
        ? cubicSpline(sample(Math.sin, xs), {
            kind: 'clamped',
            startSlope: Math.cos(0),
            endSlope: Math.cos(3),
          })
        : cubicSpline(sample(Math.sin, xs))
      return worstError((x) => spline.at(x), Math.sin, 0, 3)
    }

    const naturalRatio = errorFor(9, false) / errorFor(17, false)
    expect(naturalRatio).toBeGreaterThan(3)
    expect(naturalRatio).toBeLessThan(6)

    const clampedRatio = errorFor(9, true) / errorFor(17, true)
    expect(clampedRatio).toBeGreaterThan(12)
    expect(clampedRatio).toBeLessThan(22)

    // And at every resolution, clamping wins outright.
    for (const count of [9, 17, 33]) {
      expect(errorFor(count, true)).toBeLessThan(errorFor(count, false))
    }
  })

  it('zero end curvature is a choice, and a visibly wrong one for this data', () => {
    // sin has curvature 0 at x = 0 but not at x = 3, so a natural spline is forced wrong
    // there. Clamping the end slopes to the true derivatives fixes it.
    const xs = uniformNodes(0, 3, 7)
    const natural = cubicSpline(sample(Math.sin, xs))
    const clamped = cubicSpline(sample(Math.sin, xs), {
      kind: 'clamped',
      startSlope: Math.cos(0),
      endSlope: Math.cos(3),
    })
    expect(natural.curvature.at(-1)).toBe(0)
    expect(Math.abs(clamped.curvature.at(-1)!)).toBeGreaterThan(0.01)

    const nearEnd = (spline: { at(x: number): number }) =>
      worstError((x) => spline.at(x), Math.sin, 2.5, 3)
    expect(nearEnd(clamped)).toBeLessThan(nearEnd(natural))
  })

  it('is local: moving one knot barely changes the far end', () => {
    const xs = uniformNodes(0, 10, 11)
    const base = sample(Math.sin, xs)
    const nudged = base.map((point, i) => (i === 1 ? { ...point, y: point.y + 1 } : point))
    const before = cubicSpline(base)
    const after = cubicSpline(nudged)

    const nearChange = Math.abs(after.at(1.5) - before.at(1.5))
    const farFromChange = Math.abs(after.at(9.5) - before.at(9.5))
    expect(nearChange).toBeGreaterThan(0.1)
    expect(farFromChange).toBeLessThan(nearChange / 100)
  })

  it('refuses fewer than three points', () => {
    expect(() => cubicSpline(sample(Math.sin, [0, 1]))).toThrow(InterpolationError)
  })

  it('handles unevenly spaced knots', () => {
    const xs = [0, 0.1, 0.15, 1, 3, 3.2, 7]
    const spline = cubicSpline(sample(Math.sin, xs))
    for (const x of xs) expect(spline.at(x)).toBeCloseTo(Math.sin(x), 11)
  })
})

describe('linear interpolation converges at second order, not fourth', () => {
  it('halving the spacing cuts the error about four-fold', () => {
    const errorFor = (count: number) =>
      worstError(linearInterpolation(sample(Math.sin, uniformNodes(0, 3, count))), Math.sin, 0, 3)
    const ratio = errorFor(9) / errorFor(17)
    expect(ratio).toBeGreaterThan(3)
    expect(ratio).toBeLessThan(5.5)
  })

  it('is much worse than a spline at the same knots', () => {
    const xs = uniformNodes(0, 3, 9)
    const linear = worstError(linearInterpolation(sample(Math.sin, xs)), Math.sin, 0, 3)
    const spline = cubicSpline(sample(Math.sin, xs))
    expect(worstError((x) => spline.at(x), Math.sin, 0, 3)).toBeLessThan(linear / 10)
  })
})
