/**
 * Fitting a model to data — where the optimiser, the linear solver and the condition number
 * all turn out to be the same subject.
 *
 * The question is always the same: given measurements and a model with adjustable parameters,
 * which parameters? And the answer splits in two, which is the most useful thing in this file:
 *
 *   • If the model is *linear in its parameters* — a polynomial, a sum of fixed basis functions
 *     — there is a formula. One QR decomposition, no iteration, no starting guess, and the
 *     answer is the exact minimiser. Use it whenever it applies.
 *   • If it is not — a decaying exponential, a peak of unknown width, a rate constant inside an
 *     exponent — there is no formula, and fitting becomes minimising a sum of squares with a
 *     general-purpose optimiser, with everything that implies: a starting guess, local minima,
 *     and no certificate at the end.
 *
 * "Nonlinear model" does not mean a curved graph. x² is a curve and is linear in its
 * parameters; a·e^(-kx) is linear in a and nonlinear in k. The distinction is about the
 * parameters, not the picture, and it decides which half of this module applies.
 */

import { leastSquares, vandermonde } from '../numerics/linalg'
import { nelderMead, nelderMeadMultiStart, sumOfSquares } from '../numerics/neldermead'

export interface Observation {
  x: number
  y: number
}

/** A model: parameters in, predicted y out. */
export type Model = (parameters: readonly number[], x: number) => number

export interface Fit {
  parameters: number[]
  /** The sum of squared residuals at the fitted parameters. */
  residualSumOfSquares: number
  /** √(RSS / (n - p)): the typical size of a residual, corrected for the parameters spent. */
  standardError: number
  /** 1 - RSS/TSS. Reported with the warning attached below. */
  rSquared: number
  /** How the fit was obtained, since the two routes come with different guarantees. */
  route: 'linear-exact' | 'nonlinear-search'
  /** For the iterative route: how many objective evaluations it cost. */
  evaluations: number
}

export class FitError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FitError'
  }
}

function summarise(
  parameters: number[],
  model: Model,
  data: readonly Observation[],
  route: Fit['route'],
  evaluations: number,
): Fit {
  const n = data.length
  const p = parameters.length
  const rss = data.reduce((total, { x, y }) => total + (model(parameters, x) - y) ** 2, 0)
  const mean = data.reduce((total, { y }) => total + y, 0) / n
  const tss = data.reduce((total, { y }) => total + (y - mean) ** 2, 0)
  return {
    parameters,
    residualSumOfSquares: rss,
    // The n - p rather than n is not pedantry: a model with as many parameters as data points
    // fits perfectly and tells you nothing, and this is the arithmetic that says so.
    standardError: n > p ? Math.sqrt(rss / (n - p)) : Number.NaN,
    rSquared: tss === 0 ? Number.NaN : 1 - rss / tss,
    route,
    evaluations,
  }
}

/**
 * Fit a polynomial of the given degree. Exact, non-iterative, no starting guess.
 *
 * Goes through QR rather than the normal equations, for the reason measured in the linear
 * algebra module: the normal equations square the condition number, and a Vandermonde matrix
 * has a bad one to begin with. The practical consequence is a degree limit — above about eight
 * on un-normalised data the fit degrades regardless of the method, because the columns 1, x,
 * x², … become nearly parallel. The cure is a different basis (Chebyshev), not a better solver.
 */
export function fitPolynomial(data: readonly Observation[], degree: number): Fit {
  if (degree < 0) throw new FitError('the degree must be at least zero')
  if (data.length < degree + 1) {
    throw new FitError(`a degree-${degree} fit needs at least ${degree + 1} points`)
  }
  const design = vandermonde(
    data.map(({ x }) => x),
    degree,
  )
  const coefficients = leastSquares(
    design,
    data.map(({ y }) => y),
  )
  const model: Model = (parameters, x) =>
    parameters.reduce((total, c, power) => total + c * x ** power, 0)
  return summarise(coefficients, model, data, 'linear-exact', 0)
}

/** Evaluate a fitted polynomial, by Horner's rule rather than by powers. */
export function evaluatePolynomial(coefficients: readonly number[], x: number): number {
  let total = 0
  for (let i = coefficients.length - 1; i >= 0; i--) total = total * x + coefficients[i]!
  return total
}

/**
 * Fit an arbitrary model by minimising the sum of squared residuals.
 *
 * Everything the optimiser cannot promise, this cannot promise either: the result depends on
 * the starting guess, a different guess may give a different answer, and nothing in the output
 * certifies a global best. `fitNonlinearMultiStart` below reduces the risk and does not remove
 * it.
 *
 * The scaling of the parameters matters more here than anywhere else in the course. The simplex
 * takes steps of comparable size in every direction, so a model with one parameter near 1e6 and
 * another near 1e-6 is being searched on a landscape stretched by twelve orders of magnitude,
 * and it will crawl. Fitting in units where the parameters are of order one is not tidiness —
 * it is the difference between converging and not.
 */
export function fitNonlinear(
  data: readonly Observation[],
  model: Model,
  start: readonly number[],
  options: { maxIterations?: number; initialSpread?: number } = {},
): Fit {
  if (data.length < start.length) {
    throw new FitError('fewer observations than parameters: the fit is not determined')
  }
  const objective = sumOfSquares(model, data)
  const result = nelderMead(objective, start, {
    maxIterations: options.maxIterations ?? 5000,
    initialSpread: options.initialSpread ?? 0.5,
  })
  return summarise([...result.point], model, data, 'nonlinear-search', result.evaluations)
}

/** The same, from several starting guesses, keeping the best. */
export function fitNonlinearMultiStart(
  data: readonly Observation[],
  model: Model,
  starts: readonly (readonly number[])[],
  options: { maxIterations?: number; initialSpread?: number } = {},
): Fit {
  const objective = sumOfSquares(model, data)
  const result = nelderMeadMultiStart(objective, starts, {
    maxIterations: options.maxIterations ?? 5000,
    initialSpread: options.initialSpread ?? 0.5,
  })
  return summarise([...result.point], model, data, 'nonlinear-search', result.evaluations)
}

// ---------------------------------------------------------------------------------------
// Models worth having
// ---------------------------------------------------------------------------------------

/** a·e^(-k x): linear in a, nonlinear in k. The canonical case for the iterative route. */
export const exponentialDecay: Model = ([a = 0, k = 0], x) => a * Math.exp(-k * x)

/** A Gaussian peak: height, centre, width. Three parameters, one of them inside an exponent. */
export const gaussianPeak: Model = ([height = 0, centre = 0, width = 1], x) =>
  height * Math.exp(-((x - centre) ** 2) / (2 * width * width))

/** A·sin(ωx + φ) + c. Nonlinear in ω and φ, and a landscape full of local minima. */
export const sinusoid: Model = ([amplitude = 0, frequency = 0, phase = 0, offset = 0], x) =>
  amplitude * Math.sin(frequency * x + phase) + offset

/** Michaelis–Menten saturation, from enzyme kinetics: v = Vmax·x/(K + x). */
export const saturating: Model = ([vmax = 0, k = 1], x) => (vmax * x) / (k + x)

/**
 * The log-transform trick, and why it is not free.
 *
 * Taking logs turns a·e^(-kx) into ln a - kx, which is linear — so a nonlinear fit becomes a
 * one-line exact one. It is a genuinely useful move and it changes the problem: least squares
 * on the logarithms minimises *relative* error rather than absolute, which weights the small
 * measurements far more heavily. With clean data the two agree closely; with noise on the small
 * values, the log fit is visibly pulled by them, and the test suite shows that happening.
 *
 * Neither answer is wrong. They are fits to different questions, and knowing which question
 * you asked is the part that cannot be automated.
 */
export function fitExponentialByLogs(data: readonly Observation[]): Fit {
  const positive = data.filter(({ y }) => y > 0)
  if (positive.length < 2) throw new FitError('need at least two positive observations')
  const linear = fitPolynomial(
    positive.map(({ x, y }) => ({ x, y: Math.log(y) })),
    1,
  )
  const parameters = [Math.exp(linear.parameters[0]!), -linear.parameters[1]!]
  return summarise(parameters, exponentialDecay, data, 'linear-exact', 0)
}

/**
 * Generate noisy observations from a known truth, deterministically.
 *
 * Deterministic on purpose. A fitting demonstration with real randomness gives a different
 * answer on every page load, so a reader cannot tell whether a surprising result is the
 * method's or the dice's. The same seed gives the same data, and the lesson is reproducible.
 */
export function syntheticData(
  model: Model,
  parameters: readonly number[],
  xs: readonly number[],
  noise = 0,
  seed = 1,
): Observation[] {
  let state = seed
  const next = () => {
    state = (state * 1103515245 + 12345) % 2 ** 31
    return state / 2 ** 31 - 0.5
  }
  return xs.map((x) => ({ x, y: model(parameters, x) + noise * next() }))
}
