import { describe, expect, it } from 'vitest'
import {
  SingularError,
  ShapeError,
  apply,
  conditionNumber,
  decompose,
  determinant,
  hilbert,
  householderQR,
  identity,
  inverse,
  jacobiEigen,
  leastSquares,
  leastSquaresNormalEquations,
  multiply,
  norm2,
  normInfinity,
  normMax,
  residual,
  solve,
  solveDecomposed,
  symmetricCondition,
  transpose,
  vandermonde,
  type Matrix,
  type Vector,
} from './linalg'

function expectMatrixClose(actual: Matrix, expected: Matrix, digits = 10): void {
  expect(actual.length).toBe(expected.length)
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.length).toBe(expected[i]!.length)
    for (let j = 0; j < actual[i]!.length; j++) {
      expect(actual[i]![j]!, `entry ${i},${j}`).toBeCloseTo(expected[i]![j]!, digits)
    }
  }
}

function expectVectorClose(actual: Vector, expected: Vector, digits = 10): void {
  expect(actual.length).toBe(expected.length)
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!, `entry ${i}`).toBeCloseTo(expected[i]!, digits)
  }
}

describe('the plumbing', () => {
  it('multiplies', () => {
    expectMatrixClose(
      multiply(
        [
          [1, 2],
          [3, 4],
        ],
        [
          [5, 6],
          [7, 8],
        ],
      ),
      [
        [19, 22],
        [43, 50],
      ],
    )
  })

  it('refuses shapes that do not meet, instead of producing nonsense', () => {
    expect(() => multiply([[1, 2]], [[1, 2]])).toThrow(ShapeError)
    expect(() => apply([[1, 2]], [1, 2, 3])).toThrow(ShapeError)
    expect(() => decompose([[1, 2]])).toThrow(ShapeError)
    expect(() =>
      decompose([
        [1, 2],
        [3],
      ]),
    ).toThrow(ShapeError)
  })

  it('computes a vector length without overflowing on the way', () => {
    // 1e200² is Infinity, so the naive sum-of-squares gives Infinity for a finite answer.
    const naive = Math.sqrt(1e200 ** 2 + 1e200 ** 2)
    expect(naive).toBe(Number.POSITIVE_INFINITY)
    expect(Number.isFinite(norm2([1e200, 1e200]))).toBe(true)
    // √2 × 1e200, to within a relative rounding. Compared as a ratio rather than a
    // difference: a difference of 1e184 is enormous as a number and tiny at this scale.
    expect(norm2([1e200, 1e200]) / 1e200).toBeCloseTo(Math.SQRT2, 12)
  })

  it('transposes, and does it twice to get back', () => {
    const a = [
      [1, 2, 3],
      [4, 5, 6],
    ]
    expectMatrixClose(transpose(transpose(a)), a)
  })
})

describe('LU decomposition and the solve it buys', () => {
  const a = [
    [2, 1, -1],
    [-3, -1, 2],
    [-2, 1, 2],
  ]

  it('solves a small system exactly', () => {
    expectVectorClose(solve(a, [8, -11, -3]), [2, 3, -1])
  })

  it('reproduces the original matrix as P·L·U', () => {
    const { lu, permutation } = decompose(a)
    const n = lu.length
    const l = identity(n)
    const u = Array.from({ length: n }, () => Array.from({ length: n }, () => 0))
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (j < i) l[i]![j] = lu[i]![j]!
        else u[i]![j] = lu[i]![j]!
      }
    }
    const product = multiply(l, u)
    // Row i of L·U is row permutation[i] of the original.
    for (let i = 0; i < n; i++) expectVectorClose(product[i]!, a[permutation[i]!]!)
  })

  it('reuses one factorisation for many right-hand sides', () => {
    const decomposition = decompose(a)
    for (const b of [
      [8, -11, -3],
      [1, 0, 0],
      [0, 1, 0],
    ]) {
      const fromFactors = solveDecomposed(decomposition, b)
      expectVectorClose(apply(a, fromFactors), b)
      // And the same answer as a fresh solve, which is the point: the factors are reusable.
      expectVectorClose(fromFactors, solve(a, b), 12)
    }
  })

  it('reports a singular matrix instead of returning Infinity', () => {
    const singular = [
      [1, 2],
      [2, 4],
    ]
    expect(() => solve(singular, [1, 2])).toThrow(SingularError)
    expect(conditionNumber(singular)).toBe(Number.POSITIVE_INFINITY)
  })

  it('gets the determinant from the pivots, with the right sign', () => {
    expect(determinant(a)).toBeCloseTo(-1, 10)
    expect(determinant(identity(5))).toBeCloseTo(1, 12)
    expect(
      determinant([
        [0, 1],
        [1, 0],
      ]),
    ).toBeCloseTo(-1, 12)
  })

  it('inverts, and the inverse times the matrix is the identity', () => {
    expectMatrixClose(multiply(a, inverse(a)), identity(3))
  })

  it('leaves the caller’s matrix untouched', () => {
    const original = a.map((row) => [...row])
    solve(a, [8, -11, -3])
    inverse(a)
    determinant(a)
    expectMatrixClose(a, original, 15)
  })
})

describe('pivoting is not an optimisation, it is the difference between right and wrong', () => {
  // The standard demonstration. In exact arithmetic the solution is x = y = 1. Without
  // pivoting the first pivot is 1e-18, the multiplier is 1e18, and adding 1e18 to 1 loses
  // the 1 entirely — so the second equation is destroyed before it is ever used.
  const nasty: Matrix = [
    [1e-18, 1],
    [1, 1],
  ]
  const b: Vector = [1, 2]

  it('without pivoting the answer is wrong, and looks perfectly reasonable', () => {
    const wrong = solve(nasty, b, { pivot: false })
    // It returns finite numbers. Nothing throws. One of them is simply not 1.
    expect(Number.isFinite(wrong[0]!)).toBe(true)
    expect(Math.abs(wrong[0]! - 1)).toBeGreaterThan(0.5)
  })

  it('with pivoting the same system solves to full precision', () => {
    expectVectorClose(solve(nasty, b), [1, 1], 12)
  })

  it('leaves a large residual here, so this particular failure is detectable', () => {
    // Worth stating precisely, because the two failure modes in this module look alike and
    // are not. Instability — what happens here — usually announces itself: the computed
    // x = (0, 1) misses the second equation by a whole unit, and any caller checking the
    // residual would catch it. Ill-conditioning is the quiet one: on the Hilbert matrix
    // below, the residual sits at the rounding floor while the answer is wrong in its
    // first digit. A small residual means "this solves a nearby problem", nothing more.
    const wrong = solve(nasty, b, { pivot: false })
    expect(residual(nasty, wrong, b)).toBeCloseTo(1, 12)
    expect(residual(nasty, solve(nasty, b), b)).toBeLessThan(1e-15)
  })

  it('keeps every multiplier at most 1 in magnitude, which is the mechanism', () => {
    const { lu } = decompose([
      [1e-18, 1, 3],
      [1, 1, 2],
      [4, 2, 1],
    ])
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < i; j++) {
        expect(Math.abs(lu[i]![j]!), `multiplier ${i},${j}`).toBeLessThanOrEqual(1)
      }
    }
  })

  it('pivots on magnitude, so a merely small pivot is swapped away too', () => {
    const { swaps } = decompose([
      [1e-8, 1],
      [1, 1],
    ])
    expect(swaps).toBe(1)
  })
})

describe('the Hilbert matrix: a problem no algorithm can rescue', () => {
  it('is ill-conditioned, worse and worse with size', () => {
    const conditions = [4, 6, 8, 10].map((size) => conditionNumber(hilbert(size)))
    for (let n = 1; n < conditions.length; n++) {
      expect(conditions[n]!).toBeGreaterThan(conditions[n - 1]!)
    }
    expect(conditions[0]!).toBeGreaterThan(1e4)
    expect(conditions.at(-1)!).toBeGreaterThan(1e12)
  })

  it('loses about as many digits as the condition number predicts', () => {
    const size = 10
    const a = hilbert(size)
    const exact = Array.from({ length: size }, () => 1)
    const b = apply(a, exact)
    const computed = solve(a, b)

    const error = normMax(computed.map((value, i) => value - exact[i]!))
    const predicted = conditionNumber(a) * Number.EPSILON
    // The error is nowhere near rounding-level, and it is within a couple of orders of the
    // condition number's forecast. This is the forecast working, not the solver failing.
    expect(error).toBeGreaterThan(1e-6)
    expect(error).toBeLessThan(predicted * 1e3)
  })

  it('has a tiny residual while being wrong, so the residual proves nothing', () => {
    const a = hilbert(10)
    const exact = Array.from({ length: 10 }, () => 1)
    const b = apply(a, exact)
    const computed = solve(a, b)
    expect(residual(a, computed, b)).toBeLessThan(1e-15)
    expect(normMax(computed.map((value, i) => value - exact[i]!))).toBeGreaterThan(1e-6)
  })

  it('is not a floating-point bug: the matrix a program holds is already not the one written', () => {
    // 1/3 has no finite binary expansion, so the entry a reader writes as "1/3" is stored
    // as something slightly else before any arithmetic happens. Printing more digits than a
    // double carries shows the stored value rather than the intended one: the repeating 3s
    // stop after sixteen digits and the rest is the binary approximation showing through.
    expect(hilbert(3)[0]![2]!).toBe(1 / 3)
    // toFixed is capped at 20 decimals, which is itself the point: a double carries about
    // 16 significant digits and the printing machinery does not pretend otherwise.
    expect(hilbert(3)[0]![2]!.toFixed(20)).toBe('0.33333333333333331483')

    // And a warning about the obvious test for this, which does not work: (1/3) * 3 is
    // exactly 1, because the two roundings happen to cancel. Arithmetic coming out right is
    // not evidence that the inputs were exact.
    expect(hilbert(3)[0]![2]! * 3).toBe(1)
  })
})

describe('QR by Householder reflections', () => {
  const a = [
    [12, -51, 4],
    [6, 167, -68],
    [-4, 24, -41],
  ]

  it('factors the matrix: Q·R is A again', () => {
    const { q, r } = householderQR(a)
    expectMatrixClose(multiply(q, r), a, 9)
  })

  it('produces an orthogonal Q: Qᵗ·Q is the identity', () => {
    const { q } = householderQR(a)
    expectMatrixClose(multiply(transpose(q), q), identity(3), 12)
  })

  it('produces an upper-triangular R with exact structural zeros', () => {
    const { r } = householderQR(a)
    expect(r[1]![0]).toBe(0)
    expect(r[2]![0]).toBe(0)
    expect(r[2]![1]).toBe(0)
  })

  it('stays orthogonal on a nearly dependent matrix, where Gram–Schmidt would not', () => {
    const nearlyDependent = [
      [1, 1, 1],
      [1e-10, 0, 0],
      [0, 1e-10, 0],
      [0, 0, 1e-10],
    ]
    const { q } = householderQR(nearlyDependent)
    const qtq = multiply(transpose(q), q)
    const drift = normInfinity(
      qtq.map((row, i) => row.map((value, j) => value - (i === j ? 1 : 0))),
    )
    expect(drift).toBeLessThan(1e-13)
  })

  it('handles a tall matrix', () => {
    const tall = [
      [1, 1],
      [1, 2],
      [1, 3],
      [1, 4],
    ]
    const { q, r } = householderQR(tall)
    expectMatrixClose(multiply(q, r), tall, 12)
    expectMatrixClose(multiply(transpose(q), q), identity(4), 12)
  })
})

describe('least squares, the good way and the usual way', () => {
  const xs = [0, 1, 2, 3, 4, 5]
  const exactLine = [2, 3] as const // 2 + 3x

  it('recovers a line that the data lies on exactly', () => {
    const design = vandermonde(xs, 1)
    const ys = xs.map((x) => exactLine[0] + exactLine[1] * x)
    expectVectorClose(leastSquares(design, ys), [...exactLine], 10)
  })

  it('agrees with the normal equations when the fit is well conditioned', () => {
    const design = vandermonde(xs, 1)
    const ys = [2.1, 4.9, 8.2, 10.9, 14.1, 17.0]
    expectVectorClose(leastSquares(design, ys), leastSquaresNormalEquations(design, ys), 9)
  })

  it('beats the normal equations badly on a high-degree polynomial fit', () => {
    // Degree 8 on points near 1: the Vandermonde columns are almost parallel, so the normal
    // equations square an already bad condition number and the fit falls apart.
    const points = Array.from({ length: 12 }, (_, i) => 1 + i / 11)
    const truth = (x: number) => Math.exp(x)
    const ys = points.map(truth)
    const design = vandermonde(points, 8)

    const byQR = leastSquares(design, ys)
    const byNormal = leastSquaresNormalEquations(design, ys)
    const errorAt = (coefficients: number[]) =>
      Math.max(
        ...points.map((x) =>
          Math.abs(coefficients.reduce((total, c, p) => total + c * x ** p, 0) - truth(x)),
        ),
      )

    expect(errorAt(byQR)).toBeLessThan(errorAt(byNormal))
    // And the reason, measured: the normal equations hand the solver AᵗA, whose condition
    // number is the square of the one QR works with.
    expect(conditionNumber(multiply(transpose(design), design))).toBeGreaterThan(1e12)
  })

  it('refuses a fit with fewer observations than unknowns', () => {
    expect(() => leastSquares(vandermonde([0, 1], 5), [1, 2])).toThrow(ShapeError)
  })

  it('finds the fit that minimises the residual, which is what least squares means', () => {
    const design = vandermonde(xs, 1)
    const ys = [2.1, 4.9, 8.2, 10.9, 14.1, 17.0]
    const best = leastSquares(design, ys)
    const lengthOf = (coefficients: number[]) =>
      norm2(apply(design, coefficients).map((value, i) => value - ys[i]!))

    const bestLength = lengthOf(best)
    for (const nudge of [
      [0.01, 0],
      [-0.01, 0],
      [0, 0.01],
      [0, -0.01],
    ]) {
      expect(lengthOf([best[0]! + nudge[0]!, best[1]! + nudge[1]!])).toBeGreaterThan(bestLength)
    }
  })
})

describe('symmetric eigenvalues by Jacobi rotation', () => {
  it('diagonalises a small symmetric matrix', () => {
    const a = [
      [4, 1],
      [1, 4],
    ]
    const { values, converged } = jacobiEigen(a)
    expect(converged).toBe(true)
    expectVectorClose(values, [3, 5], 12)
  })

  it('returns eigenvectors that satisfy A v = λ v', () => {
    const a = [
      [2, -1, 0],
      [-1, 2, -1],
      [0, -1, 2],
    ]
    const { values, vectors } = jacobiEigen(a)
    for (let k = 0; k < values.length; k++) {
      const left = apply(a, vectors[k]!)
      const right = vectors[k]!.map((value) => values[k]! * value)
      expectVectorClose(left, right, 10)
    }
  })

  it('returns unit, mutually perpendicular eigenvectors', () => {
    const a = [
      [2, -1, 0],
      [-1, 2, -1],
      [0, -1, 2],
    ]
    const { vectors } = jacobiEigen(a)
    for (const vector of vectors) expect(norm2(vector)).toBeCloseTo(1, 12)
    for (let i = 0; i < vectors.length; i++) {
      for (let j = i + 1; j < vectors.length; j++) {
        const dot = vectors[i]!.reduce((total, value, k) => total + value * vectors[j]![k]!, 0)
        expect(dot).toBeCloseTo(0, 10)
      }
    }
  })

  it('matches the known eigenvalues of the tridiagonal 2,-1 matrix', () => {
    // 2 - 2cos(kπ/(n+1)), a case where the answer is known in closed form.
    const n = 5
    const a = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => (i === j ? 2 : Math.abs(i - j) === 1 ? -1 : 0)),
    )
    const expected = Array.from(
      { length: n },
      (_, k) => 2 - 2 * Math.cos(((k + 1) * Math.PI) / (n + 1)),
    ).sort((p, q) => p - q)
    expectVectorClose(jacobiEigen(a).values, expected, 10)
  })

  it('agrees with the trace and the determinant, two independent checks', () => {
    const a = [
      [6, 2, 1],
      [2, 5, -1],
      [1, -1, 4],
    ]
    const { values } = jacobiEigen(a)
    const trace = a.reduce((total, row, i) => total + row[i]!, 0)
    expect(values.reduce((total, value) => total + value, 0)).toBeCloseTo(trace, 10)
    expect(values.reduce((product, value) => product * value, 1)).toBeCloseTo(determinant(a), 8)
  })

  it('refuses a matrix that is not symmetric rather than returning plausible nonsense', () => {
    expect(() =>
      jacobiEigen([
        [1, 2],
        [3, 4],
      ]),
    ).toThrow(ShapeError)
  })

  it('gets tiny eigenvalues of a Hilbert matrix right, which is its selling point', () => {
    const { values } = jacobiEigen(hilbert(6))
    // All positive: the Hilbert matrix is positive definite, and the smallest eigenvalue here
    // is around 1e-7. A method that lost it to rounding would report zero or negative.
    for (const value of values) expect(value).toBeGreaterThan(0)
    expect(Math.min(...values)).toBeLessThan(1e-6)
  })

  it('agrees with the norm-based condition number to within the choice of norm', () => {
    const a = hilbert(5)
    const byEigen = symmetricCondition(a)
    const byNorms = conditionNumber(a)
    expect(byEigen).toBeGreaterThan(1e4)
    // Different norms, so not equal; the same order of magnitude is the claim.
    expect(Math.log10(byNorms / byEigen)).toBeLessThan(2)
  })
})
