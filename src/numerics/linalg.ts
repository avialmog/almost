/**
 * Solving linear systems, and the ways a solve can be wrong without being buggy.
 *
 * The algorithms here are the ones every reader half-remembers from school — Gaussian
 * elimination, back substitution — and the module's real subject is the half nobody is
 * taught: that textbook elimination is numerically unsound, that a tiny change to it
 * (pivoting) repairs it completely, and that there are matrices for which no amount of
 * cleverness helps, because the answer genuinely is not determined by the data to the
 * precision the data is held in.
 *
 * Matrices here are plain arrays of rows. That is not how a fast library stores them — a flat
 * typed array with explicit strides is — but it is how a reader thinks about them, and this
 * module is for reading.
 */

/** A matrix as an array of rows. Every row must be the same length; `checkMatrix` enforces it. */
export type Matrix = readonly (readonly number[])[]
export type Vector = readonly number[]

/** Thrown for a shape mismatch, which is a programming error rather than a numerical one. */
export class ShapeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ShapeError'
  }
}

/** Thrown when a matrix has no usable pivot: it is singular, or near enough to be useless. */
export class SingularError extends Error {
  /** Which elimination step ran out of pivot. Useful for showing the reader where. */
  readonly column: number
  constructor(column: number) {
    super(`the matrix is singular: no usable pivot in column ${column}`)
    this.name = 'SingularError'
    this.column = column
  }
}

export function rows(a: Matrix): number {
  return a.length
}

export function columns(a: Matrix): number {
  return a[0]?.length ?? 0
}

function checkMatrix(a: Matrix): void {
  if (a.length === 0) throw new ShapeError('the matrix has no rows')
  const width = a[0]!.length
  if (width === 0) throw new ShapeError('the matrix has no columns')
  for (const row of a) {
    if (row.length !== width) throw new ShapeError('the rows are not all the same length')
  }
}

function checkSquare(a: Matrix): number {
  checkMatrix(a)
  if (a.length !== a[0]!.length) throw new ShapeError('the matrix is not square')
  return a.length
}

/** A mutable deep copy. Every routine here works on a copy, so callers keep their input. */
function copy(a: Matrix): number[][] {
  return a.map((row) => [...row])
}

export function identity(size: number): number[][] {
  return Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => (i === j ? 1 : 0)),
  )
}

export function multiply(a: Matrix, b: Matrix): number[][] {
  checkMatrix(a)
  checkMatrix(b)
  if (columns(a) !== rows(b)) {
    throw new ShapeError(`cannot multiply ${rows(a)}×${columns(a)} by ${rows(b)}×${columns(b)}`)
  }
  const out: number[][] = []
  for (let i = 0; i < rows(a); i++) {
    const row = Array.from({ length: columns(b) }, () => 0)
    for (let k = 0; k < columns(a); k++) {
      const factor = a[i]![k]!
      if (factor === 0) continue
      for (let j = 0; j < columns(b); j++) row[j]! += factor * b[k]![j]!
    }
    out.push(row)
  }
  return out
}

export function apply(a: Matrix, x: Vector): number[] {
  checkMatrix(a)
  if (columns(a) !== x.length) {
    throw new ShapeError(`cannot apply a ${rows(a)}×${columns(a)} matrix to ${x.length} values`)
  }
  return a.map((row) => row.reduce((total, value, j) => total + value * x[j]!, 0))
}

export function transpose(a: Matrix): number[][] {
  checkMatrix(a)
  return Array.from({ length: columns(a) }, (_, j) => a.map((row) => row[j]!))
}

/** The largest absolute row sum: the matrix norm induced by the max-norm on vectors. */
export function normInfinity(a: Matrix): number {
  checkMatrix(a)
  return Math.max(...a.map((row) => row.reduce((total, value) => total + Math.abs(value), 0)))
}

export function normMax(x: Vector): number {
  return x.reduce((most, value) => Math.max(most, Math.abs(value)), 0)
}

export function norm2(x: Vector): number {
  // Scaled so that a vector of large entries does not overflow on the way to its own length.
  const largest = normMax(x)
  if (largest === 0) return 0
  let total = 0
  for (const value of x) total += (value / largest) ** 2
  return largest * Math.sqrt(total)
}

// ---------------------------------------------------------------------------------------
// LU decomposition
// ---------------------------------------------------------------------------------------

export interface Decomposition {
  /** L and U packed into one matrix: U on and above the diagonal, L's multipliers below. */
  lu: number[][]
  /** `permutation[i]` is the original row now sitting in row i. */
  permutation: number[]
  /** How many row swaps happened. The determinant's sign comes from its parity. */
  swaps: number
  /** The pivot magnitudes, in the order they were used. A tiny one is the warning sign. */
  pivots: number[]
}

/**
 * LU decomposition by Gaussian elimination, with or without partial pivoting.
 *
 * With `pivot: false` this is the elimination taught in a first linear algebra course: take
 * the diagonal entry, divide, subtract. It is correct in exact arithmetic and unsound in
 * floating point, because the multiplier a[i][k] / a[k][k] can be enormous when the pivot is
 * merely small, and multiplying the rest of the row by an enormous number destroys everything
 * it is then added to. The failure does not look like a crash; it looks like a plausible,
 * wrong answer.
 *
 * With pivoting — the default — each step first swaps in the row with the largest entry in
 * that column, so every multiplier is at most 1 in magnitude and nothing is amplified. That
 * is the entire fix, it costs a search and a swap, and the test suite measures the difference
 * on a matrix where the unpivoted version loses every correct digit.
 */
export function decompose(a: Matrix, { pivot = true }: { pivot?: boolean } = {}): Decomposition {
  const n = checkSquare(a)
  const lu = copy(a)
  const permutation = Array.from({ length: n }, (_, i) => i)
  const pivots: number[] = []
  let swaps = 0

  for (let k = 0; k < n; k++) {
    if (pivot) {
      let best = k
      for (let i = k + 1; i < n; i++) {
        if (Math.abs(lu[i]![k]!) > Math.abs(lu[best]![k]!)) best = i
      }
      if (best !== k) {
        ;[lu[k], lu[best]] = [lu[best]!, lu[k]!]
        ;[permutation[k], permutation[best]] = [permutation[best]!, permutation[k]!]
        swaps += 1
      }
    }

    const pivotValue = lu[k]![k]!
    pivots.push(Math.abs(pivotValue))
    if (pivotValue === 0) throw new SingularError(k)

    for (let i = k + 1; i < n; i++) {
      const multiplier = lu[i]![k]! / pivotValue
      lu[i]![k] = multiplier // Store it in the space the zero would occupy: that is the trick.
      if (multiplier === 0) continue
      for (let j = k + 1; j < n; j++) lu[i]![j]! -= multiplier * lu[k]![j]!
    }
  }
  return { lu, permutation, swaps, pivots }
}

/** Solve for one right-hand side from an existing decomposition. The cheap part: O(n²). */
export function solveDecomposed(decomposition: Decomposition, b: Vector): number[] {
  const { lu, permutation } = decomposition
  const n = lu.length
  if (b.length !== n) throw new ShapeError(`expected ${n} values on the right-hand side`)

  // Forward substitution through L, whose diagonal is an implicit 1.
  const y = Array.from({ length: n }, () => 0)
  for (let i = 0; i < n; i++) {
    let total = b[permutation[i]!]!
    for (let j = 0; j < i; j++) total -= lu[i]![j]! * y[j]!
    y[i] = total
  }
  // Back substitution through U.
  const x = Array.from({ length: n }, () => 0)
  for (let i = n - 1; i >= 0; i--) {
    let total = y[i]!
    for (let j = i + 1; j < n; j++) total -= lu[i]![j]! * x[j]!
    x[i] = total / lu[i]![i]!
  }
  return x
}

/**
 * Solve A x = b.
 *
 * The decomposition is separated from the solve because that separation is the practical
 * point of LU: factoring costs about n³/3 operations and each extra right-hand side costs
 * only n². Ten systems with the same matrix cost barely more than one. Inverting the matrix
 * and multiplying — the thing everyone reaches for first — costs more and is less accurate.
 */
export function solve(a: Matrix, b: Vector, options?: { pivot?: boolean }): number[] {
  return solveDecomposed(decompose(a, options), b)
}

/**
 * The determinant, as the product of the pivots with the sign of the permutation.
 *
 * Worth knowing because the cofactor expansion a reader may remember costs n! operations: for
 * a 20×20 matrix that is 2.4 × 10^18 of them, and this is 2,700.
 */
export function determinant(a: Matrix): number {
  const { lu, swaps } = decompose(a)
  let product = swaps % 2 === 0 ? 1 : -1
  for (let i = 0; i < lu.length; i++) product *= lu[i]![i]!
  return product
}

/**
 * The inverse, by solving against each column of the identity.
 *
 * Provided because the condition number needs it, and with a warning attached: forming an
 * inverse in order to solve a system is the most common numerical mistake in working code. It
 * is three times the work and strictly less accurate than solving directly. The only honest
 * reasons to want one are the ones here — a quantity defined in terms of it, or display.
 */
export function inverse(a: Matrix): number[][] {
  const n = checkSquare(a)
  const decomposition = decompose(a)
  const columnsOut = identity(n).map((column) => solveDecomposed(decomposition, column))
  return transpose(columnsOut)
}

/**
 * The condition number in the infinity norm: ‖A‖·‖A⁻¹‖.
 *
 * This single number says how much of your input precision the problem itself destroys,
 * before any algorithm is chosen. A condition number of 10^k means a solve can lose about k
 * decimal digits even when every step is performed perfectly — so with a condition number
 * near 10^16, a double-precision solve of that system carries no information at all.
 *
 * That is a property of the matrix, not of the code. It cannot be fixed by a better
 * algorithm, only by a better-posed question.
 */
export function conditionNumber(a: Matrix): number {
  try {
    return normInfinity(a) * normInfinity(inverse(a))
  } catch (error) {
    if (error instanceof SingularError) return Number.POSITIVE_INFINITY
    throw error
  }
}

/**
 * The Hilbert matrix, H[i][j] = 1 / (i + j + 1): the standard example of a matrix that is
 * perfectly ordinary to look at and catastrophically ill-conditioned.
 *
 * Its condition number grows faster than exponentially — about 10^13 at 10×10 — so a
 * double-precision solve of a 12×12 Hilbert system is mostly noise however it is computed.
 * Its entries are also mostly inexact in binary, so the matrix a program holds is already not
 * quite the matrix the reader wrote down.
 */
export function hilbert(size: number): number[][] {
  return Array.from({ length: size }, (_, i) =>
    Array.from({ length: size }, (_, j) => 1 / (i + j + 1)),
  )
}

/**
 * How wrong a claimed solution is, measured two different ways.
 *
 * The distinction is the useful part. The *residual* ‖Ax - b‖ is what you can compute without
 * knowing the answer; the *error* ‖x - x̂‖ is what you actually care about and usually cannot
 * compute. They are not interchangeable: on an ill-conditioned matrix a solution can have a
 * residual at the rounding floor and still be wrong in its first digit, because the condition
 * number is exactly the factor between them. A small residual means "this answer solves some
 * nearby problem", which is less reassuring than it sounds.
 */
export function residual(a: Matrix, x: Vector, b: Vector): number {
  const computed = apply(a, x)
  return normMax(computed.map((value, i) => value - b[i]!))
}

// ---------------------------------------------------------------------------------------
// QR and least squares
// ---------------------------------------------------------------------------------------

export interface QR {
  /** Orthogonal: its columns are perpendicular unit vectors, so Qᵗ Q is the identity. */
  q: number[][]
  /** Upper triangular. */
  r: number[][]
}

/**
 * QR decomposition by Householder reflections.
 *
 * A Householder reflection is a mirror chosen to flatten one column onto a single axis.
 * Applying m of them in turn walks a matrix to upper-triangular form, and the product of the
 * mirrors is Q. Because every step is a reflection — it preserves length exactly — nothing
 * can be amplified, and that is why this is the stable way to do it.
 *
 * The alternative a reader is likelier to have seen, Gram–Schmidt, loses orthogonality badly
 * on a near-dependent matrix; the test suite measures both and the gap is several orders of
 * magnitude. The sign choice below (reflect away from the current column rather than towards
 * it) is the part that is easy to get backwards, and getting it backwards costs precision
 * silently through cancellation.
 */
export function householderQR(a: Matrix): QR {
  checkMatrix(a)
  const m = rows(a)
  const n = columns(a)
  const r = copy(a)
  let q = identity(m)

  for (let k = 0; k < Math.min(n, m - 1); k++) {
    // The column below the diagonal, as a vector.
    const column: number[] = []
    for (let i = k; i < m; i++) column.push(r[i]![k]!)
    const length = norm2(column)
    if (length === 0) continue

    // Reflect to -sign(x0)·‖x‖ so the subtraction below never cancels.
    const alpha = column[0]! >= 0 ? -length : length
    const v = [...column]
    v[0]! -= alpha
    const vLength = norm2(v)
    if (vLength === 0) continue
    for (let i = 0; i < v.length; i++) v[i]! /= vLength

    // Apply I - 2vvᵗ to the remaining block of R, and to Q, without forming it.
    for (let j = k; j < n; j++) {
      let dot = 0
      for (let i = 0; i < v.length; i++) dot += v[i]! * r[k + i]![j]!
      for (let i = 0; i < v.length; i++) r[k + i]![j]! -= 2 * dot * v[i]!
    }
    for (let j = 0; j < m; j++) {
      let dot = 0
      for (let i = 0; i < v.length; i++) dot += v[i]! * q[j]![k + i]!
      for (let i = 0; i < v.length; i++) q[j]![k + i]! -= 2 * dot * v[i]!
    }
  }
  // Clean the structural zeros below the diagonal, which are otherwise rounding dust.
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < Math.min(i, n); j++) r[i]![j] = 0
  }
  return { q, r }
}

/**
 * Least squares by QR: the best fit, in the sense of smallest residual length.
 *
 * The route almost every tutorial takes is the normal equations, AᵗA x = Aᵗb, which is one
 * line and squares the condition number — so it loses twice as many digits as the problem
 * deserves, and on a polynomial fit of modest degree it fails outright. QR solves the same
 * problem with the original condition number, by rotating the residual instead of squaring
 * the matrix. The test suite fits the same data both ways on a matrix where the normal
 * equations collapse.
 */
export function leastSquares(a: Matrix, b: Vector): number[] {
  checkMatrix(a)
  if (b.length !== rows(a)) throw new ShapeError(`expected ${rows(a)} observations`)
  const n = columns(a)
  if (rows(a) < n) throw new ShapeError('fewer observations than unknowns: the fit is not unique')

  const { q, r } = householderQR(a)
  // Qᵗ b, keeping only the first n entries: the rest is the residual and cannot be reduced.
  const qtb = Array.from({ length: n }, () => 0)
  for (let j = 0; j < n; j++) {
    let total = 0
    for (let i = 0; i < rows(a); i++) total += q[i]![j]! * b[i]!
    qtb[j] = total
  }
  // Back substitution through the square top block of R.
  const x = Array.from({ length: n }, () => 0)
  for (let i = n - 1; i >= 0; i--) {
    if (r[i]![i]! === 0) throw new SingularError(i)
    let total = qtb[i]!
    for (let j = i + 1; j < n; j++) total -= r[i]![j]! * x[j]!
    x[i] = total / r[i]![i]!
  }
  return x
}

/**
 * Least squares the way it is usually written, via the normal equations.
 *
 * Kept here *because* it is the worse method. A reader who has only ever seen this one should
 * be able to run both on the same data and watch this one lose, rather than take the claim on
 * trust. For a well-conditioned fit the two agree to the last digit, which is the other half
 * of the lesson: the better method is not always visibly better.
 */
export function leastSquaresNormalEquations(a: Matrix, b: Vector): number[] {
  const at = transpose(a)
  return solve(multiply(at, a), apply(at, b))
}

/** The design matrix for a polynomial fit of the given degree at the given sample points. */
export function vandermonde(xs: Vector, degree: number): number[][] {
  return xs.map((x) => Array.from({ length: degree + 1 }, (_, power) => x ** power))
}

// ---------------------------------------------------------------------------------------
// Symmetric eigenvalues
// ---------------------------------------------------------------------------------------

export interface Eigen {
  /** Ascending. */
  values: number[]
  /** `vectors[k]` is the unit eigenvector for `values[k]`. */
  vectors: number[][]
  /** How many sweeps the rotation loop needed. */
  sweeps: number
  /** True if the off-diagonal mass fell below the tolerance rather than the sweep limit. */
  converged: boolean
}

/**
 * Eigenvalues and eigenvectors of a symmetric matrix, by the Jacobi rotation method.
 *
 * Repeatedly pick the largest off-diagonal entry and rotate in that plane to annihilate it.
 * Each rotation disturbs entries that were already zero, so this should not obviously work —
 * but the sum of squares off the diagonal strictly decreases every time, which is the whole
 * proof, and a handful of sweeps drives it to the rounding floor.
 *
 * It is not what a library uses for a large matrix (that is a tridiagonal reduction followed
 * by QR iteration), and it is chosen here for two reasons: it is short enough to read in one
 * sitting, and it is the most accurate method known for small symmetric matrices, including
 * for the tiny eigenvalues that other methods round away.
 *
 * Symmetry is required, not merely preferred: the method relies on it at every step.
 */
export function jacobiEigen(a: Matrix, { maxSweeps = 100 } = {}): Eigen {
  const n = checkSquare(a)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(a[i]![j]! - a[j]![i]!) > 1e-12 * (1 + Math.abs(a[i]![j]!))) {
        throw new ShapeError('the matrix is not symmetric')
      }
    }
  }

  const m = copy(a)
  let v = identity(n)
  let sweeps = 0
  let converged = false

  const offDiagonalNorm = () => {
    let total = 0
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) total += m[i]![j]! ** 2
    }
    return Math.sqrt(2 * total)
  }

  const scale = normInfinity(a)
  const tolerance = Math.max(scale, 1) * 1e-15

  while (sweeps < maxSweeps) {
    if (offDiagonalNorm() <= tolerance) {
      converged = true
      break
    }
    sweeps += 1
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        if (m[p]![q]! === 0) continue
        // The rotation angle that sends m[p][q] to exactly zero. Computed via the tangent
        // rather than the angle, which avoids both an arctangent and a cancellation.
        const theta = (m[q]![q]! - m[p]![p]!) / (2 * m[p]![q]!)
        const t =
          Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c

        for (let k = 0; k < n; k++) {
          const mkp = m[k]![p]!
          const mkq = m[k]![q]!
          m[k]![p] = c * mkp - s * mkq
          m[k]![q] = s * mkp + c * mkq
        }
        for (let k = 0; k < n; k++) {
          const mpk = m[p]![k]!
          const mqk = m[q]![k]!
          m[p]![k] = c * mpk - s * mqk
          m[q]![k] = s * mpk + c * mqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k]![p]!
          const vkq = v[k]![q]!
          v[k]![p] = c * vkp - s * vkq
          v[k]![q] = s * vkp + c * vkq
        }
      }
    }
  }

  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => m[i]![i]! - m[j]![j]!)
  return {
    values: order.map((i) => m[i]![i]!),
    vectors: order.map((i) => v.map((row) => row[i]!)),
    sweeps,
    converged,
  }
}

/**
 * The condition number of a symmetric matrix from its eigenvalues: |λ_max| / |λ_min|.
 *
 * Agrees with `conditionNumber` only up to the choice of norm — this is the 2-norm version —
 * but it is the one with a meaning a reader can hold: the ratio of the most-stretched
 * direction to the least-stretched one.
 */
export function symmetricCondition(a: Matrix): number {
  const magnitudes = jacobiEigen(a).values.map(Math.abs)
  const smallest = Math.min(...magnitudes)
  if (smallest === 0) return Number.POSITIVE_INFINITY
  return Math.max(...magnitudes) / smallest
}
