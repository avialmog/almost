/**
 * Counting, where the answer is a whole number and the computer returns a decimal.
 *
 * A binomial coefficient is a count of subsets. It is an integer by construction, and there is no
 * such thing as 155,117,519.99999997 of anything — yet that is what the textbook formula
 * n! / (k!(n−k)!) returns for C(30, 15), because it divides one rounded double by another.
 *
 * Three routes to the same count, each failing differently:
 *
 *   - via factorials: dies first, at 171! = Infinity, having already returned non-integers and
 *     then plausible integers that are wrong;
 *   - multiplicative, one factor at a time: every intermediate stays an exact integer far longer,
 *     and it is exact up to C(56, 28);
 *   - in logs, via log-gamma: never overflows and is never exact — a relative error around 10^-15
 *     and a result that must stay in logs, because exponentiating it back overflows at exactly the
 *     point the other two routes do.
 *
 * The honest conclusion is that there is no "best" one. There is an exact route (BigInt), a route
 * that is exact over the range that fits (multiplicative), and a route for when the number is
 * wanted as a logarithm anyway — which, for a probability, it usually is.
 */

export class CountingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CountingError'
  }
}

/* -------------------------------------------------------------------------------------------
 * Factorials
 * ---------------------------------------------------------------------------------------- */

/**
 * The largest factorial a double holds exactly: 22.
 *
 * Not the last one below 2^53 — 22! is 1.12 × 10^21, which is 125 times larger. A factorial
 * accumulates factors of two (22! has nineteen of them), and a double with trailing zero bits
 * represents a much larger integer exactly. Measured rather than derived, because the derivation is
 * easy to get wrong in the direction that sounds right.
 */
export const LARGEST_EXACT_FACTORIAL = 22

/** The largest factorial that is finite at all: 170. 171! overflows to Infinity. */
export const LARGEST_FINITE_FACTORIAL = 170

/** n! in doubles: exact to 22, finite and wrong to 170, Infinity after that. */
export function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new CountingError('a factorial needs a non-negative integer')
  let total = 1
  for (let i = 2; i <= n; i += 1) total *= i
  return total
}

/** n! exactly. */
export function factorialExact(n: bigint): bigint {
  if (n < 0n) throw new CountingError('a factorial needs a non-negative integer')
  let total = 1n
  for (let i = 2n; i <= n; i += 1n) total *= i
  return total
}

/** Whether a double is the exact integer, not merely the nearest double to it. */
export function isExactly(value: number, exact: bigint): boolean {
  return Number.isFinite(value) && Number.isInteger(value) && BigInt(value) === exact
}

/**
 * Stirling's approximation, √(2πn)(n/e)^n.
 *
 * Its relative error is almost exactly 1/(12n) — the first term of the asymptotic series — which
 * the tests check against the measured error rather than asserting a tolerance. At n = 170 that is
 * 4.9 × 10^-4: four correct digits for a number with 307 of them.
 */
export function stirling(n: number): number {
  if (n <= 0) throw new CountingError('Stirling needs a positive n')
  return Math.sqrt(2 * Math.PI * n) * (n / Math.E) ** n
}

/* -------------------------------------------------------------------------------------------
 * Log-gamma
 * ---------------------------------------------------------------------------------------- */

const LANCZOS = [
  0.999_999_999_999_809_93, 676.520_368_121_885_1, -1259.139_216_722_402_8, 771.323_428_777_653_13,
  -176.615_029_162_140_6, 12.507_343_278_686_905, -0.138_571_095_265_720_12,
  9.984_369_578_019_572e-6, 1.505_632_735_149_311_6e-7,
]

/**
 * log Γ(x), by the Lanczos approximation with g = 7.
 *
 * log Γ(n+1) = log n!, so this is the factorial of a number that has no factorial, and the route
 * every statistical library takes. The reflection formula handles x < ½, where Γ has poles.
 */
export function logGamma(x: number): number {
  if (Number.isNaN(x)) throw new CountingError('log-gamma of NaN')
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x)
  const z = x - 1
  let sum = LANCZOS[0]!
  for (let i = 1; i < LANCZOS.length; i += 1) sum += LANCZOS[i]! / (z + i)
  const t = z + 7 + 0.5
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum)
}

/** log n!, for any n a double can hold. */
export function logFactorial(n: number): number {
  if (n < 0) throw new CountingError('a factorial needs a non-negative integer')
  return logGamma(n + 1)
}

/* -------------------------------------------------------------------------------------------
 * Binomial coefficients, three ways
 * ---------------------------------------------------------------------------------------- */

function checkPair(n: number, k: number): void {
  if (!Number.isInteger(n) || !Number.isInteger(k)) throw new CountingError('n and k must be integers')
  if (n < 0 || k < 0 || k > n) throw new CountingError(`C(${n}, ${k}) is not a count of anything`)
}

/** The textbook formula, n! / (k!(n−k)!), which is the one to avoid. */
export function binomialViaFactorials(n: number, k: number): number {
  checkPair(n, k)
  return factorial(n) / (factorial(k) * factorial(n - k))
}

/**
 * The multiplicative form, multiplying and dividing in step.
 *
 * result = result · (n−k+i) / i for i = 1…k. Each intermediate is itself a binomial coefficient —
 * C(n−k+i, i) — so every division is exact in the integers, which is why this stays exact for so
 * much longer than it looks like it should. Taking k as the smaller of k and n−k halves the work
 * and keeps the intermediates smaller.
 */
export function binomialMultiplicative(n: number, k: number): number {
  checkPair(n, k)
  const m = Math.min(k, n - k)
  let result = 1
  for (let i = 1; i <= m; i += 1) result = (result * (n - m + i)) / i
  return result
}

/** The same, exactly. */
export function binomialExact(n: bigint, k: bigint): bigint {
  if (n < 0n || k < 0n || k > n) throw new CountingError(`C(${n}, ${k}) is not a count of anything`)
  const m = k < n - k ? k : n - k
  let result = 1n
  for (let i = 1n; i <= m; i += 1n) result = (result * (n - m + i)) / i
  return result
}

/** log C(n, k), which neither overflows nor is ever exact. */
export function logBinomial(n: number, k: number): number {
  checkPair(n, k)
  return logFactorial(n) - logFactorial(k) - logFactorial(n - k)
}

/**
 * C(n, k) from its logarithm — kept so the lesson can show where this route also dies.
 *
 * The logarithm is finite for every n a double can hold; the exponential of it is not. Returning to
 * linear space throws away the only advantage the log route had, and it overflows at the same place
 * the multiplicative form does.
 */
export function binomialViaLogs(n: number, k: number): number {
  return Math.exp(logBinomial(n, k))
}

/** One row of Pascal's triangle, by addition only. */
export function pascalRow(n: number): number[] {
  if (!Number.isInteger(n) || n < 0) throw new CountingError('a row index must be a non-negative integer')
  let row = [1]
  for (let i = 1; i <= n; i += 1) {
    const next = [1]
    for (let j = 0; j < row.length - 1; j += 1) next.push(row[j]! + row[j + 1]!)
    next.push(1)
    row = next
  }
  return row
}

/** The last Pascal row that is exact in doubles: 56 — the same boundary the multiplicative form hits. */
export const LAST_EXACT_PASCAL_ROW = 56

/* -------------------------------------------------------------------------------------------
 * Two counts built on binomials
 * ---------------------------------------------------------------------------------------- */

/** Permutations: n!/(n−k)!, the multiplicative way. */
export function permutations(n: number, k: number): number {
  checkPair(n, k)
  let result = 1
  for (let i = 0; i < k; i += 1) result *= n - i
  return result
}

/** The nth Catalan number, C(2n, n)/(n+1). */
export function catalan(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new CountingError('a Catalan index must be a non-negative integer')
  return binomialMultiplicative(2 * n, n) / (n + 1)
}

/** The same, exactly. */
export function catalanExact(n: bigint): bigint {
  if (n < 0n) throw new CountingError('a Catalan index must be a non-negative integer')
  return binomialExact(2n * n, n) / (n + 1n)
}

/**
 * The largest n for which the double Catalan number is exact.
 *
 * C(2n, n) is a central binomial coefficient, so this is the same boundary as everything else in
 * this file, divided by n+1 — which can make an inexact value land back on an integer and look fine.
 */
export function largestExactCatalan(limit = 60): number {
  let last = 0
  for (let n = 0; n <= limit; n += 1) {
    if (!isExactly(catalan(n), catalanExact(BigInt(n)))) return last
    last = n
  }
  return last
}
