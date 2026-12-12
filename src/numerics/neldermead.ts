/**
 * The downhill simplex method of Nelder and Mead — one of the two unrelated algorithms called
 * "the simplex method".
 *
 * The naming is a genuine trap and worth settling at the start. *This* simplex method
 * minimises an arbitrary nonlinear function of several variables, needs no derivatives, and
 * comes with no guarantee of finding the minimum. The *other* one — Dantzig's, in `linprog.ts`
 * — solves linear programs, is guaranteed to find the exact optimum, and is a completely
 * different algorithm. They share only the word "simplex", meaning a triangle generalised to
 * n dimensions, which each of them keeps for its own reasons.
 *
 * The idea here is almost tactile. Put n+1 points around the starting guess. Find the worst
 * one. Reflect it through the face formed by the others: if that lands somewhere better, try
 * going further; if it lands somewhere worse, pull in instead; and if nothing works, shrink
 * the whole shape towards the best point. The simplex crawls, stretches and contracts its way
 * downhill, and needs nothing from the function but its value.
 *
 * That is its case and its limit. No derivatives means it works on a function that is noisy,
 * kinked, or the output of a simulation — where every gradient method fails. It also means it
 * is slow, and it can and does converge to a non-minimum.
 */

/** A function of several variables to be minimised. */
export type Objective = (point: readonly number[]) => number

/** One recorded iteration, enough to animate the simplex crawling downhill. */
export interface SimplexStep {
  iteration: number
  /** The vertices, best first. */
  vertices: number[][]
  /** The objective at each vertex, in the same order. */
  values: number[]
  /** Which move was taken. The sequence of these is the algorithm's whole character. */
  move: 'reflect' | 'expand' | 'contract-outside' | 'contract-inside' | 'shrink' | 'initial'
}

export type SimplexStop = 'converged' | 'exhausted' | 'flat'

export interface SimplexResult {
  /** The best point found. Not necessarily a minimum — check `stop` and read the warning. */
  point: number[]
  value: number
  stop: SimplexStop
  iterations: SimplexStep[]
  evaluations: number
}

export interface SimplexOptions {
  /**
   * Stop when the simplex is smaller than this in every coordinate — *and* the objective
   * spread is below `valueTolerance`. Both, not either.
   *
   * Stopping on the value spread alone is the obvious reading and it is wrong, which the
   * test suite demonstrates in one dimension. A simplex straddling the minimum
   * symmetrically — vertices at 9 and 11 for a minimum at 10 — has two *equal* objective
   * values, so the spread is exactly zero while the answer is a whole unit out. The method
   * then reports convergence at a point it has not found.
   */
  sizeTolerance?: number
  /** Stop when the objective spread across the vertices is below this, and the simplex is small. */
  valueTolerance?: number
  maxIterations?: number
  /** How far from the start to place the initial simplex. Too small is the classic mistake. */
  initialSpread?: number
  /** Record every iteration. Off by default: a long run's trace is large. */
  trace?: boolean
}

const REFLECTION = 1
const EXPANSION = 2
const CONTRACTION = 0.5
const SHRINK = 0.5

/**
 * Minimise `f` starting from `start`.
 *
 * The four constants above are the standard ones and are not magic: reflect by 1, expand by 2,
 * contract by a half, shrink by a half. They have been tuned in the literature and the
 * standard values are hard to beat in general.
 *
 * `initialSpread` is the parameter that actually decides whether a run succeeds. The initial
 * simplex has to be large enough to span the scale on which the function varies — a simplex
 * much smaller than the features of the landscape sees a flat plane and converges immediately
 * to nothing. The test suite has that failure in it.
 */
export function nelderMead(
  f: Objective,
  start: readonly number[],
  options: SimplexOptions = {},
): SimplexResult {
  const {
    sizeTolerance = 1e-10,
    valueTolerance = 1e-12,
    maxIterations = 2000,
    initialSpread = 1,
    trace = false,
  } = options

  const n = start.length
  if (n === 0) throw new RangeError('nothing to minimise: the starting point is empty')
  let evaluations = 0
  const call = (point: readonly number[]) => {
    evaluations += 1
    const value = f(point)
    // A NaN would silently win every comparison it takes part in; treat it as the worst
    // possible value instead, so the simplex moves away from it rather than anchoring to it.
    return Number.isNaN(value) ? Number.POSITIVE_INFINITY : value
  }

  // The initial simplex: the starting point, then one step along each axis.
  const vertices: number[][] = [[...start]]
  for (let i = 0; i < n; i++) {
    const vertex = [...start]
    vertex[i]! += initialSpread * (vertex[i] === 0 ? 1 : Math.abs(vertex[i]!))
    vertices.push(vertex)
  }
  let values = vertices.map(call)
  const iterations: SimplexStep[] = []

  const sortVertices = () => {
    const order = values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!)
    const sortedVertices = order.map((i) => vertices[i]!)
    const sortedValues = order.map((i) => values[i]!)
    for (let i = 0; i <= n; i++) {
      vertices[i] = sortedVertices[i]!
      values[i] = sortedValues[i]!
    }
  }
  const record = (iteration: number, move: SimplexStep['move']) => {
    if (!trace) return
    iterations.push({
      iteration,
      vertices: vertices.map((vertex) => [...vertex]),
      values: [...values],
      move,
    })
  }

  sortVertices()
  record(0, 'initial')

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const spread = values[n]! - values[0]!
    const size = Math.max(
      ...vertices
        .slice(1)
        .map((vertex) => Math.max(...vertex.map((value, i) => Math.abs(value - vertices[0]![i]!)))),
    )
    if (size <= sizeTolerance && Math.abs(spread) <= valueTolerance) {
      return {
        point: [...vertices[0]!],
        value: values[0]!,
        stop: 'converged',
        iterations,
        evaluations,
      }
    }

    // The centroid of every vertex but the worst.
    const centroid = Array.from({ length: n }, () => 0)
    for (let v = 0; v < n; v++) {
      for (let i = 0; i < n; i++) centroid[i]! += vertices[v]![i]! / n
    }

    const worst = vertices[n]!
    const reflected = centroid.map((value, i) => value + REFLECTION * (value - worst[i]!))
    const reflectedValue = call(reflected)

    if (reflectedValue < values[0]!) {
      // Better than the best: try going twice as far in the same direction.
      const expanded = centroid.map((value, i) => value + EXPANSION * (value - worst[i]!))
      const expandedValue = call(expanded)
      if (expandedValue < reflectedValue) {
        vertices[n] = expanded
        values[n] = expandedValue
        sortVertices()
        record(iteration, 'expand')
        continue
      }
      vertices[n] = reflected
      values[n] = reflectedValue
      sortVertices()
      record(iteration, 'reflect')
      continue
    }

    if (reflectedValue < values[n - 1]!) {
      vertices[n] = reflected
      values[n] = reflectedValue
      sortVertices()
      record(iteration, 'reflect')
      continue
    }

    // The reflection was no good. Contract — outside if the reflection at least beat the
    // worst point, inside if it did not.
    if (reflectedValue < values[n]!) {
      const contracted = centroid.map(
        (value, i) => value + CONTRACTION * (reflected[i]! - value),
      )
      const contractedValue = call(contracted)
      if (contractedValue <= reflectedValue) {
        vertices[n] = contracted
        values[n] = contractedValue
        sortVertices()
        record(iteration, 'contract-outside')
        continue
      }
    } else {
      const contracted = centroid.map((value, i) => value + CONTRACTION * (worst[i]! - value))
      const contractedValue = call(contracted)
      if (contractedValue < values[n]!) {
        vertices[n] = contracted
        values[n] = contractedValue
        sortVertices()
        record(iteration, 'contract-inside')
        continue
      }
    }

    // Nothing worked: pull every vertex halfway towards the best one.
    const best = vertices[0]!
    for (let v = 1; v <= n; v++) {
      vertices[v] = vertices[v]!.map((value, i) => best[i]! + SHRINK * (value - best[i]!))
    }
    values = vertices.map(call)
    sortVertices()
    record(iteration, 'shrink')
  }

  return {
    point: [...vertices[0]!],
    value: values[0]!,
    stop: 'exhausted',
    iterations,
    evaluations,
  }
}

/**
 * Run the simplex from several starting points and keep the best result.
 *
 * Not a refinement but an admission: the method has no way to tell a local minimum from a
 * global one, so the only honest response to a landscape with several valleys is to start in
 * several places. The test suite uses a function where a single run lands in the wrong valley
 * and this one does not — and it is worth being clear that this still proves nothing. More
 * starts make a wrong answer less likely; nothing here makes it impossible.
 */
export function nelderMeadMultiStart(
  f: Objective,
  starts: readonly (readonly number[])[],
  options: SimplexOptions = {},
): SimplexResult {
  if (starts.length === 0) throw new RangeError('need at least one starting point')
  let best: SimplexResult | undefined
  let evaluations = 0
  for (const start of starts) {
    const result = nelderMead(f, start, options)
    evaluations += result.evaluations
    if (!best || result.value < best.value) best = result
  }
  return { ...best!, evaluations }
}

// ---------------------------------------------------------------------------------------
// Test landscapes
// ---------------------------------------------------------------------------------------

/**
 * Rosenbrock's function: a narrow parabolic valley with the minimum at (1, 1).
 *
 * The standard hard case for optimisers. The valley floor is nearly flat along its length and
 * steep across it, so a method that follows the steepest descent zig-zags across the valley
 * and creeps along it. It is smooth and has one minimum — the difficulty is entirely in the
 * shape, which is the point of it.
 */
export function rosenbrock(point: readonly number[]): number {
  const [x = 0, y = 0] = point
  return (1 - x) ** 2 + 100 * (y - x * x) ** 2
}

/**
 * Himmelblau's function: four equally deep minima, so there is no single right answer.
 *
 * Used here for the local-minimum lesson. An optimiser that reports one of the four is
 * correct; an optimiser that reports it as *the* minimum is overstating what it knows.
 */
export function himmelblau(point: readonly number[]): number {
  const [x = 0, y = 0] = point
  return (x * x + y - 11) ** 2 + (x + y * y - 7) ** 2
}

/** The four minima of Himmelblau's function, to four decimals. */
export const HIMMELBLAU_MINIMA: readonly (readonly [number, number])[] = [
  [3, 2],
  [-2.805118, 3.131312],
  [-3.779310, -3.283186],
  [3.584428, -1.848126],
]

/**
 * A sum of squared residuals: the bridge from optimisation to curve fitting.
 *
 * Fitting a model to data *is* minimising this function of the model's parameters, and when
 * the model is nonlinear there is no formula for the answer — which is how a general-purpose
 * minimiser ends up at the centre of data analysis. The applications layer builds on this.
 */
export function sumOfSquares(
  model: (parameters: readonly number[], x: number) => number,
  data: readonly { x: number; y: number }[],
): Objective {
  return (parameters: readonly number[]) =>
    data.reduce((total, { x, y }) => total + (model(parameters, x) - y) ** 2, 0)
}
