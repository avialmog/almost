/**
 * Dantzig's simplex method for linear programming — the *other* simplex method.
 *
 * Nothing here is related to the downhill simplex of `neldermead.ts` beyond the word. That one
 * wanders downhill on an arbitrary function and hopes. This one solves a precisely specified
 * problem — maximise a linear function subject to linear constraints — and finds the exact
 * optimum, in exact arithmetic, every time.
 *
 * The geometry explains both the algorithm and its guarantee. Linear constraints cut out a
 * convex polyhedron, and a linear objective on a convex polyhedron always attains its maximum
 * at a corner. So the whole problem is: which corner? The simplex method starts at one, walks
 * to an adjacent corner that improves the objective, and repeats. When no neighbour improves
 * it, convexity means no corner anywhere is better, and the answer is proved optimal rather
 * than merely not-yet-improved. Very few numerical methods can say that.
 *
 * This implementation solves the standard form: maximise cᵗx subject to Ax ≤ b, x ≥ 0, with
 * b ≥ 0 — which is enough for the production-planning and resource-allocation problems that
 * are its most common use, and keeps the code readable. A general solver needs a second phase
 * to find a starting corner when b has negative entries.
 */

export type Pivoting =
  /** Steepest ascent: the entering column with the best objective coefficient. Fast, and can cycle. */
  | 'dantzig'
  /** Bland's rule: the lowest-indexed eligible column. Slower, and provably cannot cycle. */
  | 'bland'

export interface LinearProgram {
  /** The objective's coefficients: maximise c · x. */
  objective: readonly number[]
  /** The constraint matrix, one row per constraint. */
  constraints: readonly (readonly number[])[]
  /** The right-hand sides. Must all be at least zero in this form. */
  limits: readonly number[]
}

export type LinprogStop =
  /** An optimal corner was found and proved optimal. */
  | 'optimal'
  /** The objective can be increased without bound: the constraints do not close off. */
  | 'unbounded'
  /** The iteration limit ran out — only reachable with 'dantzig' pivoting, and then only on a cycling problem. */
  | 'exhausted'

/** One pivot, recorded. The sequence is a walk from corner to corner of the polyhedron. */
export interface Pivot {
  iteration: number
  /** Which variable entered the basis (became nonzero). */
  entering: number
  /** Which variable left. */
  leaving: number
  /** The objective value after this pivot. It never decreases. */
  objective: number
  /** The full solution at this corner, for the animation. */
  point: number[]
}

export interface LinprogResult {
  /** The optimal x, or the best found. Zeros if the problem was unbounded from the start. */
  point: number[]
  /** The objective there. */
  value: number
  stop: LinprogStop
  pivots: Pivot[]
  /** Which constraints are tight at the optimum — the ones actually limiting the answer. */
  binding: number[]
  /**
   * The shadow price of each constraint: how much the objective would improve per unit of
   * extra capacity. Usually the most *useful* output of a linear program and routinely
   * ignored. A constraint that is not binding has a shadow price of zero — more of something
   * you are not short of is worth nothing.
   */
  shadowPrices: number[]
}

export class LinprogError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LinprogError'
  }
}

/**
 * Solve a linear program by the simplex method on a tableau.
 *
 * The tableau is the constraints plus one slack variable per constraint, with the objective
 * row along the bottom. A pivot is one step of Gaussian elimination chosen to keep every
 * variable non-negative: the entering column is one that improves the objective, and the
 * leaving row is chosen by the *minimum ratio test*, which is the clause that enforces
 * feasibility and is where a naive implementation goes wrong.
 *
 * Partial pivoting is not used and must not be: the choice of pivot here is dictated by the
 * problem's logic, not by numerical magnitude. That makes the simplex method one of the few
 * places where the previous modules' advice about pivoting does not apply — a reminder that
 * numerical rules have reasons rather than being rituals.
 */
export function simplex(
  program: LinearProgram,
  { pivoting = 'bland', maxIterations = 10000 }: { pivoting?: Pivoting; maxIterations?: number } = {},
): LinprogResult {
  const { objective, constraints, limits } = program
  const m = constraints.length
  const n = objective.length

  if (m === 0) throw new LinprogError('no constraints: the problem is unbounded by construction')
  if (limits.length !== m) throw new LinprogError('one limit per constraint, please')
  for (const row of constraints) {
    if (row.length !== n) throw new LinprogError('every constraint needs one coefficient per variable')
  }
  for (const limit of limits) {
    if (limit < 0) {
      throw new LinprogError(
        'this form needs non-negative limits; a negative one means the origin is not a feasible corner, which takes a second phase to fix',
      )
    }
  }

  // The tableau: m rows of [constraints | slacks | limit], plus the objective row.
  const width = n + m + 1
  const tableau: number[][] = constraints.map((row, i) => {
    const line = Array.from({ length: width }, () => 0)
    for (let j = 0; j < n; j++) line[j] = row[j]!
    line[n + i] = 1
    line[width - 1] = limits[i]!
    return line
  })
  const objectiveRow = Array.from({ length: width }, () => 0)
  for (let j = 0; j < n; j++) objectiveRow[j] = -objective[j]!
  tableau.push(objectiveRow)

  // Which variable each row's basic variable is. Initially the slacks.
  const basis = Array.from({ length: m }, (_, i) => n + i)
  const pivots: Pivot[] = []

  const readPoint = (): number[] => {
    const point = Array.from({ length: n }, () => 0)
    for (let i = 0; i < m; i++) {
      if (basis[i]! < n) point[basis[i]!] = tableau[i]![width - 1]!
    }
    return point
  }

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    // Choose the entering column.
    let entering = -1
    if (pivoting === 'bland') {
      // The lowest index with a negative objective coefficient. This is the rule that makes
      // cycling impossible — it is slower in practice and it always terminates.
      for (let j = 0; j < n + m; j++) {
        if (tableau[m]![j]! < -1e-12) {
          entering = j
          break
        }
      }
    } else {
      let best = -1e-12
      for (let j = 0; j < n + m; j++) {
        if (tableau[m]![j]! < best) {
          best = tableau[m]![j]!
          entering = j
        }
      }
    }

    if (entering === -1) {
      // No column improves the objective. By convexity this corner is optimal, and that is
      // a proof rather than a stopping heuristic.
      const point = readPoint()
      return {
        point,
        value: tableau[m]![width - 1]!,
        stop: 'optimal',
        pivots,
        binding: bindingConstraints(constraints, limits, point),
        shadowPrices: Array.from({ length: m }, (_, i) => tableau[m]![n + i]!),
      }
    }

    // The minimum ratio test: of the rows that constrain this column, the one that runs out
    // of slack first. Rows with a non-positive entry do not constrain it at all.
    let leavingRow = -1
    let bestRatio = Number.POSITIVE_INFINITY
    for (let i = 0; i < m; i++) {
      const coefficient = tableau[i]![entering]!
      if (coefficient <= 1e-12) continue
      const ratio = tableau[i]![width - 1]! / coefficient
      if (ratio < bestRatio - 1e-12) {
        bestRatio = ratio
        leavingRow = i
        continue
      }
      // The tie-break is the other half of Bland's rule, and it is not decoration: ties in
      // the ratio test are exactly the degenerate corners where cycling happens. Choosing
      // the lowest *variable* index among the tied rows is what makes termination provable.
      // Under 'dantzig' the naive choice is kept — the first tied row — because that is the
      // behaviour that actually cycles, and the test suite needs to show it cycling.
      if (
        pivoting === 'bland' &&
        leavingRow !== -1 &&
        Math.abs(ratio - bestRatio) <= 1e-12 &&
        basis[i]! < basis[leavingRow]!
      ) {
        bestRatio = ratio
        leavingRow = i
      }
    }

    if (leavingRow === -1) {
      // Nothing stops this variable growing: the objective is unbounded.
      return {
        point: readPoint(),
        value: Number.POSITIVE_INFINITY,
        stop: 'unbounded',
        pivots,
        binding: [],
        shadowPrices: Array.from({ length: m }, () => 0),
      }
    }

    // Pivot: normalise the chosen row, then eliminate the column from every other row.
    const pivotValue = tableau[leavingRow]![entering]!
    for (let j = 0; j < width; j++) tableau[leavingRow]![j]! /= pivotValue
    for (let i = 0; i <= m; i++) {
      if (i === leavingRow) continue
      const factor = tableau[i]![entering]!
      if (factor === 0) continue
      for (let j = 0; j < width; j++) {
        tableau[i]![j]! -= factor * tableau[leavingRow]![j]!
      }
    }

    const leaving = basis[leavingRow]!
    basis[leavingRow] = entering
    pivots.push({
      iteration,
      entering,
      leaving,
      objective: tableau[m]![width - 1]!,
      point: readPoint(),
    })
  }

  const point = readPoint()
  return {
    point,
    value: tableau[m]![width - 1]!,
    stop: 'exhausted',
    pivots,
    binding: bindingConstraints(constraints, limits, point),
    shadowPrices: Array.from({ length: m }, (_, i) => tableau[m]![n + i]!),
  }
}

/** Which constraints are satisfied with equality at a point: the ones that bind. */
function bindingConstraints(
  constraints: readonly (readonly number[])[],
  limits: readonly number[],
  point: readonly number[],
): number[] {
  const binding: number[] = []
  for (let i = 0; i < constraints.length; i++) {
    const used = constraints[i]!.reduce((total, value, j) => total + value * point[j]!, 0)
    const scale = Math.max(1, Math.abs(limits[i]!))
    if (Math.abs(used - limits[i]!) <= 1e-9 * scale) binding.push(i)
  }
  return binding
}

/**
 * Check a claimed solution against the constraints, independently of the solver.
 *
 * Worth having for the same reason a residual is worth having: a solver's own report that it
 * succeeded is not evidence. This recomputes feasibility and the objective from the original
 * numbers.
 */
export function verify(
  program: LinearProgram,
  point: readonly number[],
  tolerance = 1e-9,
): { feasible: boolean; objective: number; violations: number[] } {
  const violations: number[] = []
  for (let i = 0; i < program.constraints.length; i++) {
    const used = program.constraints[i]!.reduce((total, value, j) => total + value * point[j]!, 0)
    if (used > program.limits[i]! + tolerance * Math.max(1, Math.abs(program.limits[i]!))) {
      violations.push(i)
    }
  }
  for (let j = 0; j < point.length; j++) {
    if (point[j]! < -tolerance) violations.push(-(j + 1))
  }
  return {
    feasible: violations.length === 0,
    objective: program.objective.reduce((total, value, j) => total + value * point[j]!, 0),
    violations,
  }
}

/**
 * Exhaustive search over every corner, by solving each square subsystem.
 *
 * The reference implementation, and the measure of what the simplex method saves. A problem
 * with n variables and m constraints has up to C(n+m, n) corners — for ten variables and ten
 * constraints that is 184,756, and the simplex method typically visits a dozen or two. This is
 * usable up to about six variables and is here so the simplex answer can be confirmed against
 * brute force rather than against itself.
 */
export function bruteForceCorners(program: LinearProgram): { point: number[]; value: number } {
  const { objective, constraints, limits } = program
  const n = objective.length
  if (n > 6) throw new LinprogError('refusing to enumerate corners above six variables')

  // Every corner is the intersection of n of the (m + n) bounding planes.
  const planes: { coefficients: number[]; limit: number }[] = [
    ...constraints.map((row, i) => ({ coefficients: [...row], limit: limits[i]! })),
    ...Array.from({ length: n }, (_, j) => ({
      coefficients: Array.from({ length: n }, (_, k) => (k === j ? -1 : 0)),
      limit: 0,
    })),
  ]

  let best = { point: Array.from({ length: n }, () => 0), value: Number.NEGATIVE_INFINITY }
  const indices = Array.from({ length: n }, () => 0)

  const choose = (start: number, depth: number): void => {
    if (depth === n) {
      const a = indices.map((i) => [...planes[i]!.coefficients])
      const b = indices.map((i) => planes[i]!.limit)
      const point = solveExact(a, b)
      if (!point) return
      const check = verify(program, point, 1e-7)
      if (check.feasible && check.objective > best.value) best = { point, value: check.objective }
      return
    }
    for (let i = start; i < planes.length; i++) {
      indices[depth] = i
      choose(i + 1, depth + 1)
    }
  }
  choose(0, 0)
  if (best.value === Number.NEGATIVE_INFINITY) {
    const origin = Array.from({ length: n }, () => 0)
    return { point: origin, value: 0 }
  }
  return best
}

/** A small Gaussian solve that returns null rather than throwing on a singular system. */
function solveExact(a: number[][], b: number[]): number[] | null {
  const n = b.length
  const m = a.map((row, i) => [...row, b[i]!])
  for (let k = 0; k < n; k++) {
    let best = k
    for (let i = k + 1; i < n; i++) {
      if (Math.abs(m[i]![k]!) > Math.abs(m[best]![k]!)) best = i
    }
    if (Math.abs(m[best]![k]!) < 1e-10) return null
    ;[m[k], m[best]] = [m[best]!, m[k]!]
    for (let i = k + 1; i < n; i++) {
      const factor = m[i]![k]! / m[k]![k]!
      for (let j = k; j <= n; j++) m[i]![j]! -= factor * m[k]![j]!
    }
  }
  const x = Array.from({ length: n }, () => 0)
  for (let i = n - 1; i >= 0; i--) {
    let total = m[i]![n]!
    for (let j = i + 1; j < n; j++) total -= m[i]![j]! * x[j]!
    x[i] = total / m[i]![i]!
  }
  return x
}

/**
 * Beale's problem: the classic example on which steepest-ascent pivoting cycles forever.
 *
 * Three variables, three constraints, and with Dantzig's rule the tableau returns to a state
 * it has already visited and loops. It is not a contrived curiosity — degeneracy of this kind
 * is common in real problems with symmetric data — and it is the reason Bland's rule exists
 * and is the default here. The test suite runs both rules on it.
 */
export const BEALE_CYCLE: LinearProgram = {
  objective: [0.75, -150, -0.02, 6],
  constraints: [
    [0.25, -60, -0.04, 9],
    [0.5, -90, -0.02, 3],
    [0, 0, 1, 0],
  ],
  limits: [0, 0, 1],
}
