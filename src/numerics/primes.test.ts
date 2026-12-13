import { describe, expect, it } from 'vitest'

import {
  DETERMINISTIC_BASES,
  EXACT_MODULUS_LIMIT,
  PrimeError,
  WITNESS_LADDER,
  basesNeededFor,
  carmichaelNumbers,
  countBySieve,
  countByTrialDivision,
  extendedGcd,
  fermatPseudoprimes,
  fermatTest,
  gcd,
  isPrime,
  isPrimeByTrialDivision,
  millerRabin,
  modInverse,
  modPow,
  modPowAgrees,
  modPowNumber,
  sieve,
} from './primes'

describe('modular arithmetic, which stops being modular arithmetic', () => {
  it('is guaranteed exact only while (m−1)² stays under 2^53', () => {
    // The bound is ⌊√(2^53)⌋. Below it every product of two residues is exactly representable, so
    // the textbook routine is not merely usually right, it is provably right.
    expect(EXACT_MODULUS_LIMIT).toBe(94_906_265)
    expect(EXACT_MODULUS_LIMIT ** 2).toBeLessThan(2 ** 53)
    expect((EXACT_MODULUS_LIMIT + 1) ** 2).toBeGreaterThan(2 ** 53)
  })

  it('and the bound is nowhere near where it actually starts failing', () => {
    // This is the finding, and it is the same shape as the sorting lesson's comparison bound: a
    // guarantee is a statement about the worst case, not about the case in front of you. Measured:
    // of the first thousand odd moduli *above* the limit, not one gives a wrong answer for 3^101.
    // The bound has not been beaten — it has simply stopped being informative.
    let disagreements = 0
    for (let m = EXACT_MODULUS_LIMIT + 1; m < EXACT_MODULUS_LIMIT + 2001; m += 2) {
      if (!modPowAgrees(3, 101, m)) disagreements += 1
    }
    expect(disagreements).toBe(0)
    expect(modPowAgrees(3, 101, EXACT_MODULUS_LIMIT)).toBe(true)
    expect(modPowAgrees(3, 101, EXACT_MODULUS_LIMIT + 1)).toBe(true)
  })

  it('and is wrong for every modulus tried near 10^9', () => {
    // Where the real systems are. A hundred consecutive odd moduli at 10^9, a thousand-bit exponent,
    // and the textbook routine is wrong on all hundred — not approximately right, wrong.
    let disagreements = 0
    for (let m = 1_000_000_007; m < 1_000_000_207; m += 2) {
      if (!modPowAgrees(3, 1001, m)) disagreements += 1
    }
    expect(disagreements).toBe(100)
  })

  it('and gets the most-used modulus in computing wrong', () => {
    // 10^9 + 7 is prime, so Fermat's little theorem says 2^(p−1) ≡ 1. BigInt says 1. The `number`
    // routine says 486,134,763 — a residue of exactly the right size and shape, with nothing to
    // distinguish it from an answer.
    expect(isPrime(1_000_000_007n)).toBe(true)
    expect(modPow(2n, 1_000_000_006n, 1_000_000_007n)).toBe(1n)
    expect(modPowNumber(2, 1_000_000_006, 1_000_000_007)).toBe(486_134_763)
  })

  it('and refuses what it cannot answer', () => {
    expect(() => modPowNumber(2, -1, 7)).toThrow(PrimeError)
    expect(() => modPow(2n, 3n, 0n)).toThrow(PrimeError)
  })
})

describe('gcd and the inverse that sometimes is not there', () => {
  it('finds Bézout coefficients', () => {
    expect(gcd(240n, 46n)).toBe(2n)
    const { g, x, y } = extendedGcd(240n, 46n)
    expect(g).toBe(2n)
    expect(240n * x + 46n * y).toBe(g)
    expect({ x, y }).toEqual({ x: -9n, y: 47n })
  })

  it('and inverts only where the gcd is one', () => {
    expect(modInverse(3n, 11n)).toBe(4n)
    expect((3n * 4n) % 11n).toBe(1n)
    // There is no value that can stand for "no inverse", so this throws rather than returning 0 —
    // which is the one thing a caller would silently multiply by.
    expect(() => modInverse(6n, 9n)).toThrow(PrimeError)
  })
})

describe('the sieve', () => {
  it('agrees with trial division, and counts 78,498 primes below a million', () => {
    expect(countBySieve(1_000_000)).toBe(78_498)
    expect(countBySieve(100_000)).toBe(9_592)
    expect(countByTrialDivision(100_000)).toBe(9_592)
    expect(sieve(10_000)[999]).toBe(7_919)
    expect(sieve(10)).toEqual([2, 3, 5, 7])
    expect(sieve(1)).toEqual([])
  })

  it('and refuses a limit whose sieve would not fit', () => {
    // One byte per candidate is the sieve's real constraint: it is memory, not time, that stops it.
    expect(() => sieve(1e9)).toThrow(PrimeError)
    expect(() => sieve(-1)).toThrow(PrimeError)
  })
})

describe('Fermat’s test, which is not a proof', () => {
  it('is passed by 341, the first composite that does', () => {
    expect(isPrimeByTrialDivision(341)).toBe(false)
    expect(341).toBe(11 * 31)
    expect(fermatTest(341n, 2n)).toBe(true)
    // And base 3 catches it, which is exactly the reasoning that leads to trying more bases.
    expect(fermatTest(341n, 3n)).toBe(false)
  })

  it('and by twenty-two composites below ten thousand', () => {
    expect(fermatPseudoprimes(2000)).toEqual([341, 561, 645, 1105, 1387, 1729, 1905])
    expect(fermatPseudoprimes(10_000)).toHaveLength(22)
  })

  it('and by the Carmichael numbers for every base at once', () => {
    // The reason more bases cannot rescue it. 561 = 3 · 11 · 17 passes for every base coprime to it,
    // so a random-base Fermat test on a Carmichael number returns "probably prime" with probability
    // 1 − φ(n)/n of being honest about it, which for 561 means it almost never is.
    expect(carmichaelNumbers(3000)).toEqual([561, 1105, 1729, 2465, 2821])
    expect(561).toBe(3 * 11 * 17)
    for (let a = 2; a < 561; a += 1) {
      if (gcd(BigInt(a), 561n) !== 1n) continue
      expect(fermatTest(561n, BigInt(a))).toBe(true)
    }
    // Miller–Rabin, which adds the square-root condition, is not fooled by any of them.
    for (const n of carmichaelNumbers(3000)) {
      expect(millerRabin(BigInt(n), [2n])).toBe(false)
    }
  })
})

describe('the Miller–Rabin witness ladder', () => {
  it('has a smallest surviving composite at every rung, and each is caught by the next base', () => {
    // These bounds are not probabilities: each rung's bound is exactly its smallest survivor, found
    // by exhaustive search. Verified here rather than quoted — every survivor passes its own rung's
    // bases and is caught when the next prime is added.
    for (const rung of WITNESS_LADDER.slice(0, 6)) {
      const nextPrime = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n][rung.bases.length]!
      expect(millerRabin(rung.smallestSurvivor, rung.bases)).toBe(true)
      expect(millerRabin(rung.smallestSurvivor, [...rung.bases, nextPrime])).toBe(false)
      expect(rung.smallestSurvivor).toBe(rung.below)
    }
  })

  it('except the last, where adding base 19 buys nothing at all', () => {
    // The correction the measurement forced. I wrote the test above expecting it to hold for every
    // rung, and 341,550,071,728,321 is a strong pseudoprime to all of the first *eight* prime bases
    // — base 19 adds no new rung, and base 23 is the first witness against it. That is why the
    // published tables jump from seven bases straight to nine: the eighth is free and worthless.
    const n = 341_550_071_728_321n
    expect(n).toBe(10_670_053n * 32_010_157n)
    expect(millerRabin(n, DETERMINISTIC_BASES)).toBe(true)
    expect(millerRabin(n, [...DETERMINISTIC_BASES, 19n])).toBe(true)
    expect(millerRabin(n, [...DETERMINISTIC_BASES, 19n, 23n])).toBe(false)
    expect(millerRabin(n, [23n])).toBe(false)
  })

  it('and the survivors are composite, with factors a sieve would never reach', () => {
    expect(2_152_302_898_747n).toBe(6_763n * 318_246_769n)
    expect(3_474_749_660_383n).toBe(1_303n * 2_666_730_361n)
  })

  it('and isPrime refuses to guess above the bound it can prove', () => {
    expect(isPrime(1_000_000_007n)).toBe(true)
    expect(isPrime(1_000_000_009n)).toBe(true)
    expect(isPrime(1_000_000_011n)).toBe(false)
    expect(isPrime(2n)).toBe(true)
    expect(isPrime(1n)).toBe(false)
    // The line between a proof and a probability, made into a thrown error rather than a comment.
    expect(() => isPrime(341_550_071_728_321n)).toThrow(PrimeError)
    expect(basesNeededFor(1_000_000_007n)).toEqual([2n, 3n, 5n, 7n])
    expect(basesNeededFor(1000n)).toEqual([2n])
  })

  it('and agrees with trial division over a range small enough to check both ways', () => {
    for (let n = 2; n < 5000; n += 1) {
      expect(isPrime(BigInt(n))).toBe(isPrimeByTrialDivision(n))
    }
  })
})
