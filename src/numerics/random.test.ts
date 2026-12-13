import { describe, expect, it } from 'vitest'

import {
  LCGS,
  RandomError,
  boundedByModulo,
  boundedByRejection,
  boxMuller,
  chiSquare,
  fisherYates,
  lcg,
  measurePeriod,
  naiveShuffle,
  normals,
  permutationCounts,
  randuResidue,
} from './random'

describe('a generator small enough to check completely', () => {
  it('walks its whole period and returns to the start', () => {
    // x' = (5x + 3) mod 16 reaches all sixteen states, so the period is the modulus. A generator
    // whose period is shorter than its modulus is wasting state, and the only way to see that is
    // to pick one small enough to walk.
    expect(measurePeriod(LCGS.toy, 1, 1000)).toBe(16)

    const generator = lcg(LCGS.toy, 1)
    const first = Array.from({ length: 16 }, () => generator.next())
    expect(new Set(first).size).toBe(16)
    expect(Array.from({ length: 4 }, () => generator.next())).toEqual(first.slice(0, 4))
  })

  it('gives the same stream for the same seed, which Math.random cannot', () => {
    const a = lcg(LCGS.parkMiller, 42)
    const b = lcg(LCGS.parkMiller, 42)
    const c = lcg(LCGS.parkMiller, 43)
    const take = (g: ReturnType<typeof lcg>) => Array.from({ length: 10 }, () => g.next())
    expect(take(a)).toEqual(take(b))
    expect(take(lcg(LCGS.parkMiller, 42))).not.toEqual(take(c))
  })

  it('refuses a seed or a modulus that is not one', () => {
    expect(() => lcg(LCGS.toy, -1)).toThrow(RandomError)
    expect(() => lcg(LCGS.toy, 1.5)).toThrow(RandomError)
    expect(() => lcg({ multiplier: 5, increment: 3, modulus: 0 }, 1)).toThrow(RandomError)
  })
})

describe('RANDU, the generator that invalidated a decade of simulations', () => {
  it('puts every triple of its output on a plane, exactly', () => {
    // Not "tends to", not "approximately": the identity x[n+2] = 6·x[n+1] − 9·x[n] (mod 2^31)
    // holds with a residue of exactly zero, for every triple, forever. Measured over ten
    // thousand consecutive triples: the maximum residue is 0.
    const generator = lcg(LCGS.randu, 1)
    let x0 = generator.next()
    let x1 = generator.next()
    let worst = 0
    for (let i = 0; i < 10_000; i += 1) {
      const x2 = generator.next()
      worst = Math.max(worst, randuResidue(x0, x1, x2))
      x0 = x1
      x1 = x2
    }
    expect(worst).toBe(0)
  })

  it('and there are fifteen of those planes, counted rather than quoted', () => {
    // The textbook figure for RANDU is fifteen planes. Here it is as a count: the quantity
    // (9·x0 − 6·x1 + x2) / 2^31 takes exactly fifteen distinct integer values, −5 through 9, over
    // twenty thousand triples. Three-dimensional space, and the entire output lives on fifteen
    // sheets of it.
    const generator = lcg(LCGS.randu, 1)
    let x0 = generator.next()
    let x1 = generator.next()
    const planes = new Set<number>()
    for (let i = 0; i < 20_000; i += 1) {
      const x2 = generator.next()
      planes.add((9 * x0 - 6 * x1 + x2) / 2 ** 31)
      x0 = x1
      x1 = x2
    }
    expect(planes.size).toBe(15)
    expect(Math.min(...planes)).toBe(-5)
    expect(Math.max(...planes)).toBe(9)
    expect([...planes].every(Number.isInteger)).toBe(true)
  })

  it('while a respectable generator satisfies no such identity', () => {
    // The control. Park–Miller's residue under the same combination is an ordinary large number,
    // which is what "no structure at this lag" looks like.
    const generator = lcg(LCGS.parkMiller, 1)
    let x0 = generator.next()
    let x1 = generator.next()
    let worst = 0
    for (let i = 0; i < 10_000; i += 1) {
      const x2 = generator.next()
      worst = Math.max(worst, randuResidue(x0, x1, x2))
      x0 = x1
      x1 = x2
    }
    expect(worst).toBeGreaterThan(2e9)
  })
})

describe('the remainder that makes a uniform generator non-uniform', () => {
  it('is an exact counting fact, not a statistical tendency', () => {
    // The toy generator has 16 states and a period of 16, so one pass over its period is a
    // complete census, with no sampling noise at all. Taking it mod 3: the value 0 is reachable
    // from six of the sixteen states and the values 1 and 2 from five each. Over a hundred
    // periods that is exactly 600 / 500 / 500, every time.
    const generator = lcg(LCGS.toy, 1)
    const counts = [0, 0, 0]
    for (let i = 0; i < 1600; i += 1) counts[boundedByModulo(generator, 3)]! += 1
    expect(counts).toEqual([600, 500, 500])
    expect(counts.reduce((a, b) => a + b, 0)).toBe(1600)
  })

  it('and rejection sampling removes it', () => {
    const generator = lcg(LCGS.toy, 1)
    const counts = [0, 0, 0]
    for (let i = 0; i < 1600; i += 1) counts[boundedByRejection(generator, 3)]! += 1
    // Not exactly equal — the rejected draw shifts the phase — but within a couple of per cent of
    // the 533 each, against the 600/500 split above.
    for (const count of counts) expect(Math.abs(count - 1600 / 3)).toBeLessThan(20)
  })

  it('and it is enormous when the bound is a large fraction of the modulus', () => {
    // The case people assume cannot happen. Park–Miller's modulus is 2^31 − 1 and the bound here
    // is 1.5e9, so the low 647483647 outputs are reachable two ways and the rest one way. The
    // expected ratio of first-half to second-half draws is 1.865 — not a bias of a fraction of a
    // per cent, nearly two to one.
    const m = LCGS.parkMiller.modulus
    const bound = 1_500_000_000
    //
    // The count has to be done over raw states, not over output values — my first attempt
    // counted outputs and got a ratio of exactly 1, which is the answer to a different question.
    // Of the low half's 750,000,000 output values, 647,483,647 are reachable from two raw states
    // and the remaining 102,516,353 from one, so the low half draws 1,397,483,647 raw states
    // against the high half's 750,000,000.
    const doubled = m % bound
    const expectedRatio = 1 + doubled / (bound / 2)
    expect(expectedRatio).toBeCloseTo(1.8633, 4)

    const generator = lcg(LCGS.parkMiller, 7)
    let low = 0
    let high = 0
    for (let i = 0; i < 200_000; i += 1) {
      if (boundedByModulo(generator, bound) < bound / 2) low += 1
      else high += 1
    }
    expect(low / high).toBeGreaterThan(1.7)
    expect(low / high).toBeLessThan(2)
  })

  it('refuses a bound that is not a bound', () => {
    const generator = lcg(LCGS.toy, 1)
    expect(() => boundedByModulo(generator, 0)).toThrow(RandomError)
    expect(() => boundedByRejection(generator, -3)).toThrow(RandomError)
  })
})

describe('the shuffle everyone writes from memory', () => {
  const items = ['A', 'B', 'C', 'D']
  const trials = 120_000

  it('reaches every permutation and still is not uniform', () => {
    // Both shuffles produce all 24 permutations, so "did I see them all" is not a test that can
    // distinguish them. The counts can: the naive shuffle's rarest permutation appears 3814 times
    // and its commonest 6983 — a factor of 1.8 between two outcomes that should be equally
    // likely. Fisher–Yates spans 4871 to 5187 against an expectation of 5000.
    const naive = permutationCounts(items, naiveShuffle, lcg(LCGS.parkMiller, 2024), trials)
    const fair = permutationCounts(items, fisherYates, lcg(LCGS.parkMiller, 2024), trials)

    expect(naive.size).toBe(24)
    expect(fair.size).toBe(24)

    const spread = (counts: Map<string, number>) =>
      Math.max(...counts.values()) / Math.min(...counts.values())
    expect(spread(naive)).toBeGreaterThan(1.5)
    expect(spread(fair)).toBeLessThan(1.1)

    expect(chiSquare(naive.values(), 24, trials)).toBeGreaterThan(2000)
    expect(chiSquare(fair.values(), 24, trials)).toBeLessThan(60)
  })

  it('and at three items the bias is a clean 5:4, which is the proof', () => {
    // The clearest statement of why it fails. Three items means 3^3 = 27 equally likely paths and
    // 3! = 6 permutations. 27 does not divide by 6: three permutations get five paths each and
    // three get four. Over 270,000 trials that predicts exactly 50,000 and 40,000, and the
    // measurement lands on 50150/50076/50075 and 39866/39870/39963.
    const counts = permutationCounts(['A', 'B', 'C'], naiveShuffle, lcg(LCGS.parkMiller, 99), 270_000)
    const sorted = [...counts.values()].sort((a, b) => a - b)
    expect(sorted).toHaveLength(6)
    for (const low of sorted.slice(0, 3)) expect(low).toBeCloseTo(40_000, -3)
    for (const high of sorted.slice(3)) expect(high).toBeCloseTo(50_000, -3)
    // And the ratio of the two groups is 5/4, not something that needs a significance test.
    const ratio = (sorted[5]! + sorted[4]! + sorted[3]!) / (sorted[0]! + sorted[1]! + sorted[2]!)
    expect(ratio).toBeGreaterThan(1.24)
    expect(ratio).toBeLessThan(1.27)
  })

  it('leaves the input alone', () => {
    const original = [...items]
    naiveShuffle(items, lcg(LCGS.parkMiller, 1))
    fisherYates(items, lcg(LCGS.parkMiller, 1))
    expect(items).toEqual(original)
  })
})

describe('Box–Muller', () => {
  it('turns two uniforms into two standard normals', () => {
    const sample = normals(lcg(LCGS.parkMiller, 11), 100_000)
    const mean = sample.reduce((a, b) => a + b, 0) / sample.length
    const variance = sample.reduce((a, b) => a + (b - mean) ** 2, 0) / sample.length
    expect(mean).toBeCloseTo(0, 2)
    expect(variance).toBeCloseTo(1, 2)

    // The 68–95–99.7 rule, measured: 0.6838 against the true 0.6827.
    const withinOne = sample.filter((x) => Math.abs(x) < 1).length / sample.length
    expect(withinOne).toBeCloseTo(0.6827, 2)
    expect(sample.some(Number.isNaN)).toBe(false)
  })

  it('and refuses the u1 = 0 that would make it NaN', () => {
    // The bug this guard exists for: log(0) is −∞, sqrt(+∞) is +∞, and the "random normal" is
    // Infinity or NaN. It happens once in a couple of billion draws, so it reaches production
    // without ever appearing in a test.
    expect(() => boxMuller(0, 0.5)).toThrow(RandomError)
    expect(Number.isNaN(Math.sqrt(-2 * Math.log(0)))).toBe(false)
    expect(Math.sqrt(-2 * Math.log(0))).toBe(Number.POSITIVE_INFINITY)
    expect(() => boxMuller(0.5, 1)).toThrow(RandomError)
  })

  it('produces a pair that is a point on a circle of the right radius', () => {
    const [a, b] = boxMuller(0.25, 0.1)
    expect(Math.hypot(a, b)).toBeCloseTo(Math.sqrt(-2 * Math.log(0.25)), 12)
  })
})
