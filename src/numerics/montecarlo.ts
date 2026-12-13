/**
 * Monte Carlo, and the square root that will not go away.
 *
 * Throwing darts at a quarter circle to find π is the first thing anyone is shown about random
 * methods, and it is also the worst advertisement for them: the error falls as 1/√n, so a hundred
 * times more darts buys one more correct digit. Six digits of π need something like 10^12 throws.
 * Measured here rather than asserted, because the measurement has a second lesson in it — with
 * twenty independent runs per size, the fitted exponent comes out anywhere between −0.30 and −0.64,
 * and only the fit across the whole range lands near −0.5. The rate is a statement about the
 * variance of an average, and estimating it needs its own sample size.
 *
 * So the interesting question is never "random or not" but "what changes the rate". Two classical
 * answers, and they are not equal:
 *
 *   - antithetic variates pair each sample u with 1−u. For a monotone integrand the two errors
 *     cancel, and the measured gain is a factor of about five — at every n. A constant.
 *   - stratification puts one sample in each of n equal boxes. The measured gain is 1,000× at
 *     n = 1,000 and 100,000× at n = 100,000 — because it changes the exponent, not the constant.
 *
 * That is the division worth remembering: a method that improves the constant is an optimisation,
 * and a method that improves the exponent is a different algorithm.
 *
 * And the honest case for Monte Carlo is not one dimension at all. A grid of k points per axis costs
 * k^d, so its error per unit of work collapses as d grows while Monte Carlo's does not care about d
 * at all. The crossover is measured in the tests: at a budget of ten thousand evaluations, the grid
 * wins up to five dimensions and loses from six.
 */

export class SamplingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SamplingError'
  }
}

/**
 * Mulberry32: a small, fast, fully deterministic generator.
 *
 * Every number in this module and its lesson is reproducible from a seed, which is not a detail —
 * an unseeded Monte Carlo result cannot be checked, and "it was about right when I ran it" is not a
 * measurement. This is the same reasoning as the random-numbers lesson: the generator is a choice,
 * and a hidden one is a choice too.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

/* -------------------------------------------------------------------------------------------
 * π by darts
 * ---------------------------------------------------------------------------------------- */

export interface DartResult {
  /** The estimate of π. */
  estimate: number
  /** How many darts landed inside the quarter circle. */
  inside: number
  /** How many were thrown. */
  thrown: number
  /** |estimate − π|. */
  error: number
}

/** Throw n darts at the unit square and count the ones inside the quarter circle. */
export function dartsForPi(n: number, seed: number): DartResult {
  if (!Number.isInteger(n) || n < 1) throw new SamplingError('a dart count must be a positive integer')
  const random = mulberry32(seed)
  let inside = 0
  for (let i = 0; i < n; i += 1) {
    const x = random()
    const y = random()
    if (x * x + y * y <= 1) inside += 1
  }
  const estimate = (4 * inside) / n
  return { estimate, inside, thrown: n, error: Math.abs(estimate - Math.PI) }
}

/** The mean absolute error over several seeds — one run is noise, not a measurement. */
export function meanDartError(n: number, runs = 20): number {
  let total = 0
  for (let run = 1; run <= runs; run += 1) total += dartsForPi(n, run * 7919).error
  return total / runs
}

/**
 * The exponent fitted to two (n, error) points.
 *
 * The theory says −0.5. Any single pair of measurements says something else, and that disagreement
 * is the point rather than a defect in the measurement.
 */
export function fittedExponent(n1: number, error1: number, n2: number, error2: number): number {
  if (n1 <= 0 || n2 <= 0 || error1 <= 0 || error2 <= 0) {
    throw new SamplingError('an exponent fit needs positive sizes and errors')
  }
  return Math.log(error2 / error1) / Math.log(n2 / n1)
}

/** How many samples a target error needs, extrapolated from a measured one by the 1/√n law. */
export function samplesForError(measuredError: number, atSize: number, target: number): number {
  if (target <= 0) throw new SamplingError('a target error must be positive')
  return (measuredError / target) ** 2 * atSize
}

/* -------------------------------------------------------------------------------------------
 * Integration, three samplings
 * ---------------------------------------------------------------------------------------- */

/** Plain Monte Carlo: the mean of f at n independent uniform points of [0, 1]. */
export function plainMonteCarlo(f: (x: number) => number, n: number, seed: number): number {
  const random = mulberry32(seed)
  let total = 0
  for (let i = 0; i < n; i += 1) total += f(random())
  return total / n
}

/**
 * Antithetic variates: each u is paired with 1 − u, and the pair's errors partly cancel.
 *
 * Only for a monotone integrand, and only a constant factor — measured at about five for e^x. For a
 * symmetric integrand the pairing does nothing at all, and for one with a peak in the middle it can
 * make the variance worse, which is why this is a choice about the function and not a default.
 */
export function antitheticMonteCarlo(f: (x: number) => number, n: number, seed: number): number {
  if (n % 2 !== 0) throw new SamplingError('antithetic sampling needs an even count')
  const random = mulberry32(seed)
  let total = 0
  for (let i = 0; i < n / 2; i += 1) {
    const u = random()
    total += (f(u) + f(1 - u)) / 2
  }
  return total / (n / 2)
}

/**
 * Stratified sampling: one sample uniformly inside each of n equal boxes.
 *
 * This is the one that changes the exponent, and the reason is that it is barely random any more —
 * it is a grid with the grid points jittered. That also says exactly where it stops working: in d
 * dimensions it needs k^d boxes, so it inherits the grid's curse of dimensionality along with the
 * grid's accuracy.
 */
export function stratifiedMonteCarlo(f: (x: number) => number, n: number, seed: number): number {
  const random = mulberry32(seed)
  let total = 0
  for (let i = 0; i < n; i += 1) total += f((i + random()) / n)
  return total / n
}

/** The mean absolute error of one sampling scheme over several seeds. */
export function meanIntegrationError(
  scheme: (f: (x: number) => number, n: number, seed: number) => number,
  f: (x: number) => number,
  truth: number,
  n: number,
  runs = 40,
): number {
  let total = 0
  for (let run = 1; run <= runs; run += 1) total += Math.abs(scheme(f, n, run * 104_729) - truth)
  return total / runs
}

/* -------------------------------------------------------------------------------------------
 * Where Monte Carlo actually wins: dimension
 * ---------------------------------------------------------------------------------------- */

/** ∫ over [0,1]^d of exp(Σxᵢ) = (e−1)^d — a test integral whose exact value is known in every d. */
export function exponentialSumIntegral(d: number): number {
  return (Math.E - 1) ** d
}

/** The midpoint rule on a full d-dimensional grid of k points per axis: k^d evaluations. */
export function gridIntegral(d: number, pointsPerAxis: number): number {
  if (d < 1 || pointsPerAxis < 1) throw new SamplingError('a grid needs at least one point per axis')
  const total = pointsPerAxis ** d
  if (total > 2e6) throw new SamplingError('that grid would need more evaluations than a page should run')
  let sum = 0
  for (let i = 0; i < total; i += 1) {
    let coordinateSum = 0
    let rest = i
    for (let k = 0; k < d; k += 1) {
      coordinateSum += ((rest % pointsPerAxis) + 0.5) / pointsPerAxis
      rest = Math.floor(rest / pointsPerAxis)
    }
    sum += Math.exp(coordinateSum)
  }
  return sum / total
}

/** The same integral by Monte Carlo, with the same number of evaluations. */
export function monteCarloIntegral(d: number, n: number, seed: number): number {
  const random = mulberry32(seed)
  let sum = 0
  for (let i = 0; i < n; i += 1) {
    let coordinateSum = 0
    for (let k = 0; k < d; k += 1) coordinateSum += random()
    sum += Math.exp(coordinateSum)
  }
  return sum / n
}

export interface DimensionRow {
  dimension: number
  pointsPerAxis: number
  /** The grid's size, which is the budget both methods are given. */
  evaluations: number
  gridError: number
  monteCarloError: number
  /** Which one is closer at this dimension. */
  winner: 'grid' | 'monte carlo'
}

/**
 * The comparison at one dimension, at a matched budget.
 *
 * The grid gets k points per axis for the largest k whose k^d fits the budget, and Monte Carlo gets
 * exactly k^d samples — so neither is given more work than the other. The crossover this finds is
 * for *this* integrand and *this* budget; it is not a universal constant, and the lesson is the
 * shape of the two curves rather than the number where they cross.
 */
export function compareAtDimension(d: number, budget = 10_000, runs = 10): DimensionRow {
  const pointsPerAxis = Math.max(2, Math.floor(budget ** (1 / d)))
  const evaluations = pointsPerAxis ** d
  const truth = exponentialSumIntegral(d)
  const gridError = Math.abs(gridIntegral(d, pointsPerAxis) - truth) / truth
  let monteCarloError = 0
  for (let run = 1; run <= runs; run += 1) {
    monteCarloError += Math.abs(monteCarloIntegral(d, evaluations, run * 7919) - truth) / truth
  }
  monteCarloError /= runs
  return {
    dimension: d,
    pointsPerAxis,
    evaluations,
    gridError,
    monteCarloError,
    winner: gridError < monteCarloError ? 'grid' : 'monte carlo',
  }
}

/* -------------------------------------------------------------------------------------------
 * Buffon's needle
 * ---------------------------------------------------------------------------------------- */

/**
 * Buffon's needle: drop a needle of length ℓ on lines ℓ apart and π ≈ 2n/hits.
 *
 * Two things are wrong with it as a way to find π, and only one is about variance. The estimator
 * divides by the hit count, so a run with no hits has no answer at all — which is why this returns
 * NaN rather than Infinity, and why a routine that silently reports it would be reporting a division
 * by zero as a measurement. The other: at a million throws it is measurably *worse* than the darts,
 * because π appears in the denominator and the relative error of a ratio is larger than that of a
 * mean.
 */
export function buffonNeedle(n: number, seed: number): number {
  if (!Number.isInteger(n) || n < 1) throw new SamplingError('a throw count must be a positive integer')
  const random = mulberry32(seed)
  let hits = 0
  for (let i = 0; i < n; i += 1) {
    const centre = random() * 0.5
    const angle = random() * Math.PI
    if (centre <= 0.5 * Math.sin(angle)) hits += 1
  }
  if (hits === 0) return Number.NaN
  return (2 * n) / hits
}

/** The mean absolute error of Buffon's estimate over several seeds. */
export function meanBuffonError(n: number, runs = 20): number {
  let total = 0
  for (let run = 1; run <= runs; run += 1) total += Math.abs(buffonNeedle(n, run * 7919) - Math.PI)
  return total / runs
}

/* -------------------------------------------------------------------------------------------
 * Saying how uncertain the answer is
 * ---------------------------------------------------------------------------------------- */

export interface Interval {
  mean: number
  /** The standard error of the mean, σ/√n — the only honest summary of a Monte Carlo answer. */
  standardError: number
  low: number
  high: number
}

/**
 * The mean of a sample with its 95 % interval.
 *
 * A Monte Carlo result without one of these is not a result. The estimate alone looks like a number
 * of unlimited precision; it is a draw from a distribution, and the interval is the part that says
 * so. Note that this uses the *sample* variance (n − 1), the same choice the statistics lesson had
 * to make explicit.
 */
export function confidenceInterval(samples: readonly number[]): Interval {
  if (samples.length < 2) throw new SamplingError('an interval needs at least two samples')
  const n = samples.length
  const mean = samples.reduce((total, value) => total + value, 0) / n
  const variance = samples.reduce((total, value) => total + (value - mean) ** 2, 0) / (n - 1)
  const standardError = Math.sqrt(variance / n)
  return { mean, standardError, low: mean - 1.96 * standardError, high: mean + 1.96 * standardError }
}
