/**
 * Primes and modular arithmetic, where the answer is a yes or a no.
 *
 * Primality is the other kind of computation in this collection. There is no error term: the answer
 * is "prime" or "composite", and a routine that returns the wrong one is not inaccurate, it is
 * wrong. Two separate things make that happen here, and only one of them is about mathematics.
 *
 * The mathematical one is that the fast tests are not proofs. Fermat's test says that if n is prime
 * then a^(n−1) ≡ 1 (mod n); the converse is false, and the numbers that falsify it are not rare
 * curiosities — 341 is the first, and the Carmichael numbers pass for *every* base coprime to them,
 * so no amount of random bases helps.
 *
 * The engineering one is that modular arithmetic in this language is not modular arithmetic. Every
 * step computes `a * b % m`, and that product is exact only while it stays under 2^53. For a
 * modulus near 10^9 — which is where every hash, every checksum and every competitive-programming
 * problem lives — the product is around 10^18 and the result is a plausible-looking residue that is
 * simply not the right one. Nothing reports it; the test just quietly returns the wrong verdict.
 *
 * The fix for the second is BigInt, and the fix for the first is a deterministic witness ladder: for
 * inputs below a known bound, a fixed set of bases is a *proof*, not a probability.
 */

export class PrimeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PrimeError'
  }
}

/* -------------------------------------------------------------------------------------------
 * Modular arithmetic, and the modulus above which it stops being arithmetic
 * ---------------------------------------------------------------------------------------- */

/**
 * The largest modulus for which `a * b % m` is *guaranteed* exact: ⌊√(2^53)⌋ = 94,906,265.
 *
 * The product of two residues below m is at most (m−1)², and that has to stay under 2^53. Above
 * this bound the multiplication may round — and "may" is the whole difficulty, which the measured
 * behaviour in the tests makes concrete: at the bound plus one the textbook routine still happens
 * to agree, and by 10^9 it is wrong for every modulus tried.
 */
export const EXACT_MODULUS_LIMIT = 94_906_265

/** Modular exponentiation the way every textbook writes it, in `number`. */
export function modPowNumber(base: number, exponent: number, modulus: number): number {
  if (!Number.isInteger(modulus) || modulus < 1) throw new PrimeError('the modulus must be a positive integer')
  if (exponent < 0) throw new PrimeError('a negative exponent needs a modular inverse')
  let result = 1
  let b = base % modulus
  let e = exponent
  while (e > 0) {
    if (e % 2 === 1) result = (result * b) % modulus
    b = (b * b) % modulus
    e = Math.floor(e / 2)
  }
  return result
}

/** The same, in BigInt, where `a * b % m` is the operation it claims to be. */
export function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  if (modulus < 1n) throw new PrimeError('the modulus must be a positive integer')
  if (exponent < 0n) throw new PrimeError('a negative exponent needs a modular inverse')
  let result = 1n
  let b = ((base % modulus) + modulus) % modulus
  let e = exponent
  while (e > 0n) {
    if (e % 2n === 1n) result = (result * b) % modulus
    b = (b * b) % modulus
    e /= 2n
  }
  return result
}

/** Whether the `number` route and the BigInt route agree for one (base, exponent, modulus). */
export function modPowAgrees(base: number, exponent: number, modulus: number): boolean {
  const viaNumber = modPowNumber(base, exponent, modulus)
  const viaBigInt = modPow(BigInt(base), BigInt(exponent), BigInt(modulus))
  return BigInt(viaNumber) === viaBigInt
}

/** Euclid's algorithm. */
export function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a
  let y = b < 0n ? -b : b
  while (y !== 0n) [x, y] = [y, x % y]
  return x
}

/**
 * The extended algorithm: g = gcd(a, b) together with the x, y of Bézout's identity.
 *
 * The returned x is what makes a modular inverse possible, and the only reason an inverse can fail
 * to exist is that g is not 1 — which the caller has to handle, because there is no value that can
 * stand for "no inverse".
 */
export function extendedGcd(a: bigint, b: bigint): { g: bigint; x: bigint; y: bigint } {
  let [oldR, r] = [a, b]
  let [oldX, x] = [1n, 0n]
  let [oldY, y] = [0n, 1n]
  while (r !== 0n) {
    const quotient = oldR / r
    ;[oldR, r] = [r, oldR - quotient * r]
    ;[oldX, x] = [x, oldX - quotient * x]
    ;[oldY, y] = [y, oldY - quotient * y]
  }
  return { g: oldR, x: oldX, y: oldY }
}

/** The modular inverse, or a thrown error when there is not one. */
export function modInverse(a: bigint, modulus: bigint): bigint {
  if (modulus < 2n) throw new PrimeError('the modulus must be at least two')
  const { g, x } = extendedGcd(((a % modulus) + modulus) % modulus, modulus)
  if (g !== 1n) throw new PrimeError(`${a} has no inverse modulo ${modulus}`)
  return ((x % modulus) + modulus) % modulus
}

/* -------------------------------------------------------------------------------------------
 * Finding primes
 * ---------------------------------------------------------------------------------------- */

/**
 * The sieve of Eratosthenes: strike out multiples, keep what is left.
 *
 * Starting the inner loop at n² rather than 2n is not an optimisation detail — every smaller
 * multiple of n has a smaller prime factor and has already been struck. The cost is one byte per
 * candidate, which is the sieve's real limit: a sieve to 10^9 wants a gigabyte, and that, not the
 * running time, is what sends you to a segmented sieve.
 */
export function sieve(limit: number): number[] {
  if (!Number.isInteger(limit) || limit < 0) throw new PrimeError('the limit must be a non-negative integer')
  if (limit > 50_000_000) throw new PrimeError('that sieve would want more memory than a browser tab should take')
  const composite = new Uint8Array(limit + 1)
  const primes: number[] = []
  for (let n = 2; n <= limit; n += 1) {
    if (composite[n]) continue
    primes.push(n)
    for (let m = n * n; m <= limit; m += n) composite[m] = 1
  }
  return primes
}

/** How many primes there are up to a limit, by sieving. */
export function countBySieve(limit: number): number {
  return sieve(limit).length
}

/** The same count by trial division — the same answer, and the lesson is in what it costs. */
export function countByTrialDivision(limit: number): number {
  let count = 0
  for (let n = 2; n <= limit; n += 1) if (isPrimeByTrialDivision(n)) count += 1
  return count
}

/** Trial division up to √n, which is a proof and is also the slow way. */
export function isPrimeByTrialDivision(n: number): boolean {
  if (!Number.isInteger(n)) throw new PrimeError('primality is a question about integers')
  if (n < 2) return false
  if (n % 2 === 0) return n === 2
  for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false
  return true
}

/* -------------------------------------------------------------------------------------------
 * The tests that are not proofs
 * ---------------------------------------------------------------------------------------- */

/** Fermat's test: whether a^(n−1) ≡ 1 (mod n), which every prime satisfies and some composites do too. */
export function fermatTest(n: bigint, base: bigint): boolean {
  if (n < 2n) return false
  if (gcd(base, n) !== 1n) return false
  return modPow(base, n - 1n, n) === 1n
}

/** The composites that pass Fermat's test for a given base — 341 first, for base two. */
export function fermatPseudoprimes(limit: number, base = 2n): number[] {
  const found: number[] = []
  for (let n = 3; n < limit; n += 2) {
    if (isPrimeByTrialDivision(n)) continue
    if (fermatTest(BigInt(n), base)) found.push(n)
  }
  return found
}

/**
 * The Carmichael numbers: composites that pass Fermat's test for *every* base coprime to them.
 *
 * These are why Fermat's test cannot be rescued by trying more bases. 561 = 3 · 11 · 17 is the
 * first; there are infinitely many, which Alford, Granville and Pomerance proved in 1994.
 */
export function carmichaelNumbers(limit: number): number[] {
  const found: number[] = []
  for (let n = 3; n < limit; n += 2) {
    if (isPrimeByTrialDivision(n)) continue
    let all = true
    for (let a = 2; a < n && all; a += 1) {
      if (gcd(BigInt(a), BigInt(n)) !== 1n) continue
      if (modPow(BigInt(a), BigInt(n) - 1n, BigInt(n)) !== 1n) all = false
    }
    if (all) found.push(n)
  }
  return found
}

/**
 * Miller–Rabin: Fermat's test plus the fact that the only square roots of 1 modulo a prime are ±1.
 *
 * Write n − 1 = d · 2^r. A base is a witness against n unless a^d ≡ ±1 or some a^(d·2^i) ≡ −1.
 * The extra condition is what makes a Carmichael number fail, and it is why this test has no
 * analogue of a Carmichael number: for every odd composite, at least three quarters of the bases
 * are witnesses.
 */
export function millerRabin(n: bigint, bases: readonly bigint[]): boolean {
  if (n < 2n) return false
  if (n % 2n === 0n) return n === 2n
  let d = n - 1n
  let r = 0n
  while (d % 2n === 0n) {
    d /= 2n
    r += 1n
  }
  outer: for (const a of bases) {
    if (a % n === 0n) continue
    let x = modPow(a, d, n)
    if (x === 1n || x === n - 1n) continue
    for (let i = 1n; i < r; i += 1n) {
      x = (x * x) % n
      if (x === n - 1n) continue outer
    }
    return false
  }
  return true
}

/**
 * The witness ladder, and the bound each rung is a proof below.
 *
 * Each entry says: using these bases, every composite below `below` is detected. These bounds are
 * not probabilistic — they are the result of an exhaustive search for the smallest composite that
 * survives each set, and that smallest composite is the entry below it. Quoting them without the
 * bound is where "probabilistic primality test" becomes a wrong answer with no warning.
 */
export const WITNESS_LADDER: readonly { bases: readonly bigint[]; below: bigint; smallestSurvivor: bigint }[] = [
  { bases: [2n], below: 2_047n, smallestSurvivor: 2_047n },
  { bases: [2n, 3n], below: 1_373_653n, smallestSurvivor: 1_373_653n },
  { bases: [2n, 3n, 5n], below: 25_326_001n, smallestSurvivor: 25_326_001n },
  { bases: [2n, 3n, 5n, 7n], below: 3_215_031_751n, smallestSurvivor: 3_215_031_751n },
  { bases: [2n, 3n, 5n, 7n, 11n], below: 2_152_302_898_747n, smallestSurvivor: 2_152_302_898_747n },
  { bases: [2n, 3n, 5n, 7n, 11n, 13n], below: 3_474_749_660_383n, smallestSurvivor: 3_474_749_660_383n },
  {
    bases: [2n, 3n, 5n, 7n, 11n, 13n, 17n],
    below: 341_550_071_728_321n,
    smallestSurvivor: 341_550_071_728_321n,
  },
]

/** The first seven prime bases, a proof of primality for everything below 3.4 × 10^14. */
export const DETERMINISTIC_BASES: readonly bigint[] = [2n, 3n, 5n, 7n, 11n, 13n, 17n]

/**
 * Primality, decided rather than estimated, for any n below 3.4 × 10^14.
 *
 * Above that bound this function throws instead of guessing, which is the honest behaviour: the
 * bases are a proof below the bound and a probability above it, and silently crossing from one to
 * the other is the mistake the whole module is about.
 */
export function isPrime(n: bigint): boolean {
  if (n < 2n) return false
  for (const small of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]) {
    if (n === small) return true
    if (n % small === 0n) return false
  }
  if (n >= 341_550_071_728_321n) {
    throw new PrimeError('above 341550071728321 these bases are a probability, not a proof')
  }
  return millerRabin(n, DETERMINISTIC_BASES)
}

/** The smallest set of ladder bases that proves primality for n, or nothing if n is out of range. */
export function basesNeededFor(n: bigint): readonly bigint[] | undefined {
  return WITNESS_LADDER.find((rung) => n < rung.below)?.bases
}
