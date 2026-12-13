/**
 * Pseudorandom numbers: periods, bias, and the two-line shuffle that is wrong.
 *
 * Everything in this file is deterministic. That is not a limitation of the teaching material,
 * it is the point: `Math.random()` cannot be seeded, so a bug that depends on the stream cannot
 * be reproduced, and a test that depends on the stream cannot be trusted. Every generator here
 * takes a seed and returns the same sequence for it, on every machine, forever.
 *
 * The failures worth learning are not "the numbers look non-random". They are:
 *
 *  - A generator with excellent one-dimensional statistics whose *triples* lie on 15 planes.
 *  - A uniform generator turned non-uniform by the `%` that maps it into a range.
 *  - A shuffle that visits every element and still cannot produce every permutation.
 *
 * None of the three shows up in a histogram of the raw output. All three show up in a count.
 */

export class RandomError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RandomError'
  }
}

/** A generator of uniform integers in [0, modulus). */
export interface Generator {
  /** The next raw integer. */
  next: () => number
  /** The exclusive upper bound of `next`. */
  modulus: number
}

export interface LcgParameters {
  multiplier: number
  increment: number
  modulus: number
}

/**
 * Named linear congruential generators, including two famous mistakes.
 *
 * `x' = (a·x + c) mod m`. The whole family is this one line; everything that distinguishes a
 * usable generator from a disastrous one is in the three constants.
 */
export const LCGS = {
  /**
   * RANDU: IBM's generator for the System/360, shipped in the 1960s and used for a decade of
   * published science. a = 65539 = 2^16 + 3, m = 2^31, c = 0.
   *
   * Its one-dimensional statistics are fine. Its triples satisfy
   * `x[n+2] = 6·x[n+1] − 9·x[n]` exactly, modulo m — an identity, not a tendency — so every
   * point of the sequence in three dimensions lies on one of a small number of parallel planes.
   * Any simulation whose answer depends on triples of random numbers got a wrong answer.
   */
  randu: { multiplier: 65539, increment: 0, modulus: 2 ** 31 },
  /** The ANSI C / glibc `rand` parameters. Respectable, but the low bits are notoriously weak. */
  ansiC: { multiplier: 1103515245, increment: 12345, modulus: 2 ** 31 },
  /** Numerical methods texts' minimal standard: Park–Miller, a = 16807, m = 2^31 − 1, c = 0. */
  parkMiller: { multiplier: 16807, increment: 0, modulus: 2 ** 31 - 1 },
  /** A deliberately tiny generator, so that its whole period can be walked in a test. */
  toy: { multiplier: 5, increment: 3, modulus: 16 },
} as const satisfies Record<string, LcgParameters>

/**
 * Build a linear congruential generator.
 *
 * The multiplication is the hazard: a·x for a = 1103515245 and x near 2^31 is about 2^61, past
 * the 2^53 where a double stops counting integers one at a time. The modulus is therefore taken
 * with `BigInt`, which is slower and correct — the alternative is a generator that silently
 * produces a different sequence from the one its constants name, which would make every
 * measurement in the lesson a measurement of a typo.
 */
export function lcg(parameters: LcgParameters, seed: number): Generator {
  const { multiplier, increment, modulus } = parameters
  if (modulus <= 0) throw new RandomError('the modulus must be positive')
  if (!Number.isInteger(seed) || seed < 0) throw new RandomError('the seed must be a whole number')

  let state = BigInt(seed % modulus)
  const a = BigInt(multiplier)
  const c = BigInt(increment)
  const m = BigInt(modulus)

  return {
    modulus,
    next: () => {
      state = (a * state + c) % m
      return Number(state)
    },
  }
}

/**
 * Walk a generator until its state repeats, up to `limit` steps.
 *
 * Returns the period, or `limit` when it did not repeat in time. Only usable on small moduli —
 * which is why `LCGS.toy` exists. A full-period 2^31 generator cannot be walked in a test, and
 * the point of the toy is that the thing you cannot measure at scale is the same thing.
 */
export function measurePeriod(parameters: LcgParameters, seed: number, limit = 1_000_000): number {
  const generator = lcg(parameters, seed)
  const seen = new Map<number, number>()
  for (let step = 0; step < limit; step += 1) {
    const value = generator.next()
    const earlier = seen.get(value)
    if (earlier !== undefined) return step - earlier
    seen.set(value, step)
  }
  return limit
}

/**
 * The spectral failure of RANDU, as an exact identity rather than a picture.
 *
 * For consecutive outputs x0, x1, x2 of RANDU, `(x2 − 6·x1 + 9·x0) mod 2^31` is exactly zero.
 * Returns that residue so a test can assert it, which is stronger and shorter than counting
 * planes in a scatter plot.
 */
export function randuResidue(x0: number, x1: number, x2: number): number {
  const m = BigInt(2 ** 31)
  const value = (BigInt(x2) - 6n * BigInt(x1) + 9n * BigInt(x0)) % m
  return Number(((value % m) + m) % m)
}

/* -------------------------------------------------------------------------------------------
 * Mapping into a range
 * ---------------------------------------------------------------------------------------- */

/**
 * The obvious way to get a number in [0, n): take the remainder. It is not uniform.
 *
 * If the generator's modulus m is not a multiple of n, the values 0 … (m mod n − 1) are each
 * reachable from one more raw value than the rest. The bias is about n/m, which is invisible for
 * a dice roll from a 2^31 generator and glaring for anything whose range is a decent fraction of
 * its source — a shuffle of a large deck, a sample from a small generator, a lottery.
 */
export function boundedByModulo(generator: Generator, bound: number): number {
  if (bound <= 0) throw new RandomError('the bound must be positive')
  return generator.next() % bound
}

/**
 * Rejection sampling: discard the raw values in the short tail, so every output is equally
 * likely. The cost is an unbounded number of draws, which is the trade nobody wants to make and
 * everybody should: the expected number of draws is below 2 for any bound.
 */
export function boundedByRejection(generator: Generator, bound: number): number {
  if (bound <= 0) throw new RandomError('the bound must be positive')
  const limit = generator.modulus - (generator.modulus % bound)
  for (;;) {
    const value = generator.next()
    if (value < limit) return value % bound
  }
}

/* -------------------------------------------------------------------------------------------
 * Shuffling
 * ---------------------------------------------------------------------------------------- */

/**
 * The shuffle people write from memory: for each position, swap it with *any* position.
 *
 * It looks symmetric, it touches every element, and it is wrong. It performs n swaps each with n
 * choices, so it takes one of n^n equally likely paths; the number of permutations is n!, which
 * does not divide n^n for n > 2. Some permutations are therefore reachable by more paths than
 * others, and no amount of extra passes fixes it.
 */
export function naiveShuffle<T>(items: readonly T[], generator: Generator): T[] {
  const result = [...items]
  for (let i = 0; i < result.length; i += 1) {
    const j = boundedByRejection(generator, result.length)
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

/**
 * Fisher–Yates: walk from the end, swapping each position with one at or before it.
 *
 * The difference from the naive version is one character — the upper bound of the draw — and it
 * is the difference between a uniform shuffle and a biased one. Here the number of paths is
 * n·(n−1)·…·1 = n!, one per permutation, so each is reached exactly once.
 */
export function fisherYates<T>(items: readonly T[], generator: Generator): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = boundedByRejection(generator, i + 1)
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

/** Count how often each permutation of `items` appears over `trials` shuffles. */
export function permutationCounts<T>(
  items: readonly T[],
  shuffle: (items: readonly T[], generator: Generator) => T[],
  generator: Generator,
  trials: number,
): Map<string, number> {
  const counts = new Map<string, number>()
  for (let trial = 0; trial < trials; trial += 1) {
    const key = shuffle(items, generator).join('')
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/**
 * The chi-square statistic of observed counts against a uniform expectation.
 *
 * Reported rather than compared to a table, because the lesson is about the size of the number,
 * not about a p-value: a fair shuffle of four items over 120,000 trials gives a statistic in the
 * tens, and the naive shuffle gives thousands. No critical value is needed to tell those apart.
 */
export function chiSquare(counts: Iterable<number>, categories: number, trials: number): number {
  const expected = trials / categories
  let statistic = 0
  let seen = 0
  for (const observed of counts) {
    statistic += (observed - expected) ** 2 / expected
    seen += 1
  }
  // Permutations that never appeared contribute their full expected count.
  statistic += (categories - seen) * expected
  return statistic
}

/* -------------------------------------------------------------------------------------------
 * Other distributions
 * ---------------------------------------------------------------------------------------- */

/**
 * Box–Muller: two uniforms in, two independent standard normals out.
 *
 * The failure mode is `Math.log(0)`. A uniform on [0, 1) includes 0, and a generator with zero
 * increment can and does return a raw 0, so the log is −∞ and the normal is NaN — once in every
 * couple of billion draws, which means once a week in production and never in a test. The guard
 * is to draw u1 from (0, 1], not [0, 1).
 */
export function boxMuller(u1: number, u2: number): [number, number] {
  if (u1 <= 0 || u1 > 1) throw new RandomError('u1 must be in (0, 1]')
  if (u2 < 0 || u2 >= 1) throw new RandomError('u2 must be in [0, 1)')
  const radius = Math.sqrt(-2 * Math.log(u1))
  const angle = 2 * Math.PI * u2
  return [radius * Math.cos(angle), radius * Math.sin(angle)]
}

/** A stream of standard normals from a generator, via Box–Muller. */
export function normals(generator: Generator, count: number): number[] {
  const out: number[] = []
  while (out.length < count) {
    // (0, 1] rather than [0, 1): the +1 is the guard described on boxMuller.
    const u1 = (generator.next() + 1) / generator.modulus
    const u2 = generator.next() / generator.modulus
    const [a, b] = boxMuller(Math.min(u1, 1), u2)
    out.push(a)
    if (out.length < count) out.push(b)
  }
  return out
}
