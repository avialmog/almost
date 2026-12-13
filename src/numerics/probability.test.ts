import { describe, expect, it } from 'vitest'

import {
  ProbabilityError,
  atLeastOnce,
  atLeastOnceNaive,
  diagnose,
  logProductViaLogs,
  logSumExp,
  logSumExpNaive,
  productDirect,
  repeatedEvent,
  sharedBirthday,
  sharedBirthdayApprox,
  sharedBirthdayNaive,
  softmax,
  softmaxNaive,
} from './probability'

describe('a product of probabilities', () => {
  it('survives three hundred terms and dies at a thousand', () => {
    // 0.1 multiplied by itself. At 300 terms the direct product is 1e-300 and fine; at 1000 it is
    // exactly 0, and the log of it is −∞ — not a small number, no number. A hidden Markov model
    // over a thousand observations is an ordinary size.
    const three = Array.from({ length: 300 }, () => 0.1)
    const thousand = Array.from({ length: 1000 }, () => 0.1)

    expect(productDirect(three)).toBeGreaterThan(0)
    expect(productDirect(thousand)).toBe(0)
    expect(Math.log(productDirect(thousand))).toBe(Number.NEGATIVE_INFINITY)

    // Summed as logs it is an ordinary number at any length, and exact to twelve digits.
    expect(logProductViaLogs(thousand)).toBeCloseTo(1000 * Math.log(0.1), 9)
    expect(logProductViaLogs(thousand)).toBeCloseTo(-2302.5851, 3)
  })
})

describe('log-sum-exp, which is one subtraction', () => {
  it('agrees with the literal form where the literal form works', () => {
    expect(logSumExp([0, 0, 0])).toBeCloseTo(Math.log(3), 12)
    expect(logSumExp([0, 0, 0])).toBeCloseTo(logSumExpNaive([0, 0, 0]), 12)
  })

  it('and answers where the literal form returns an infinity', () => {
    // Three equal log-weights of 1000: the answer is 1000 + log 3. The literal form computes
    // exp(1000) three times, gets Infinity three times, and reports Infinity. Three weights of
    // −1000 give the mirror image: three zeros, a zero sum, and −Infinity for an answer that is
    // −998.9.
    expect(logSumExpNaive([1000, 1000, 1000])).toBe(Number.POSITIVE_INFINITY)
    expect(logSumExp([1000, 1000, 1000])).toBeCloseTo(1000 + Math.log(3), 9)

    expect(logSumExpNaive([-1000, -1000, -1000])).toBe(Number.NEGATIVE_INFINITY)
    expect(logSumExp([-1000, -1000, -1000])).toBeCloseTo(-1000 + Math.log(3), 9)

    // And where one term dominates completely, the answer is that term.
    expect(logSumExp([800, -800])).toBe(800)
    expect(logSumExpNaive([800, -800])).toBe(Number.POSITIVE_INFINITY)
  })

  it('and handles the all-impossible case without a NaN', () => {
    expect(logSumExp([Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY])).toBe(
      Number.NEGATIVE_INFINITY,
    )
    expect(() => logSumExp([])).toThrow(ProbabilityError)
  })
})

describe('the softmax that produces no distribution at all', () => {
  it('gives the same answer for logits shifted by a thousand', () => {
    // Softmax is invariant under adding a constant to every logit — that is the mathematical fact
    // the shift exploits. So these three sets must give the same distribution, and the safe version
    // does: 0.0900, 0.2447, 0.6652.
    const base = softmax([1, 2, 3])
    expect(base[0]).toBeCloseTo(0.09003057, 8)
    expect(base[2]).toBeCloseTo(0.66524096, 8)
    expect(base.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)

    for (const offset of [1000, -1000, 1e5]) {
      const shifted = softmax([1 + offset, 2 + offset, 3 + offset])
      for (const [i, value] of shifted.entries()) expect(value).toBeCloseTo(base[i]!, 12)
    }
  })

  it('while the unshifted version returns NaN in both directions', () => {
    // Infinity/Infinity upward and 0/0 downward. Not a skewed distribution, not a saturated one —
    // three NaNs, which propagate into everything downstream and name nothing as their source.
    expect(softmaxNaive([1000, 1001, 1002]).every(Number.isNaN)).toBe(true)
    expect(softmaxNaive([-1000, -1001, -1002]).every(Number.isNaN)).toBe(true)
    // And it is right in the middle of the range, which is how it reaches production.
    expect(softmaxNaive([1, 2, 3])[0]).toBeCloseTo(0.09003057, 8)
  })

  it('refuses an empty distribution', () => {
    expect(() => softmax([])).toThrow(ProbabilityError)
  })
})

describe('the probability of at least one, at small p', () => {
  it('converges to 1 − 1/e when p·n is held at 1', () => {
    // The limit everybody knows. The careful form holds it at every scale; the naive form drifts
    // from the eighth digit at p = 1e-9 and is wrong in the fourth at p = 1e-15.
    const limit = 1 - 1 / Math.E
    for (const exponent of [3, 9, 15, 17, 18]) {
      const p = 10 ** -exponent
      expect(atLeastOnce(p, 10 ** exponent)).toBeCloseTo(limit, 3)
    }
    expect(atLeastOnce(1e-15, 1e15)).toBeCloseTo(limit, 12)
    expect(atLeastOnceNaive(1e-9, 1e9)).toBeCloseTo(0.632120548608, 10)
    expect(Math.abs(atLeastOnceNaive(1e-15, 1e15) - limit)).toBeGreaterThan(1e-4)
  })

  it('and the naive form reaches exactly zero while the answer is 63 per cent', () => {
    // p = 1e-17: `1 − p` rounds to 1, 1 to any power is 1, and 1 − 1 is 0. A billion-fold more
    // trials does not help, because the probability was deleted before the power was taken.
    expect(atLeastOnceNaive(1e-17, 1e17)).toBe(0)
    expect(atLeastOnceNaive(1e-18, 1e18)).toBe(0)
    expect(atLeastOnce(1e-17, 1e17)).toBeCloseTo(1 - 1 / Math.E, 12)

    // And a single trial at p = 1e-18 has probability 1e-18, not 0.
    expect(atLeastOnceNaive(1e-18, 1)).toBe(0)
    expect(atLeastOnce(1e-18, 1)).toBe(1e-18)
    expect(atLeastOnce(1e-18, 10)).toBeCloseTo(1e-17, 25)
  })

  it('and gets the certain and impossible cases right', () => {
    expect(atLeastOnce(0, 1000)).toBe(0)
    expect(atLeastOnce(1, 1)).toBe(1)
    expect(atLeastOnce(1, 0)).toBe(0)
    expect(atLeastOnce(0.5, 0)).toBe(0)
    expect(atLeastOnce(0.5, 1)).toBeCloseTo(0.5, 12)
    expect(() => atLeastOnce(1.5, 1)).toThrow(ProbabilityError)
    expect(() => atLeastOnce(0.5, -1)).toThrow(ProbabilityError)
  })
})

describe('the base-rate error, in exact arithmetic', () => {
  it('turns a 99% accurate test into a 16% answer', () => {
    // Sensitivity 99%, specificity 95%, prevalence 1%. The patient hears "99% accurate" and the
    // probability that a positive result means anything is 16.7% — because the 5% of the healthy
    // 99% outnumber the 99% of the sick 1%, five to one. The ratio is exactly 5.
    const result = diagnose(0.01, 0.99, 0.95)
    expect(result.positivePredictiveValue).toBeCloseTo(0.166667, 6)
    expect(result.falsePositivesPerTruePositive).toBeCloseTo(5, 10)
    expect(result.negativePredictiveValue).toBeCloseTo(0.999894, 6)
    expect(result.positiveRate).toBeCloseTo(0.0594, 6)
  })

  it('and gets worse as the condition gets rarer, in exact proportion', () => {
    // The same test across four prevalences. Nothing about the test changed; the answer moved from
    // 1.9% to 95.2%. This is why screening a whole population and testing a symptomatic patient are
    // different acts with the same instrument.
    const rows = [0.001, 0.01, 0.1, 0.5].map((prevalence) => diagnose(prevalence, 0.99, 0.95))
    expect(rows[0]!.positivePredictiveValue).toBeCloseTo(0.01943, 5)
    expect(rows[1]!.positivePredictiveValue).toBeCloseTo(0.16667, 5)
    expect(rows[2]!.positivePredictiveValue).toBeCloseTo(0.6875, 4)
    expect(rows[3]!.positivePredictiveValue).toBeCloseTo(0.95192, 5)
    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i]!.positivePredictiveValue).toBeGreaterThan(rows[i - 1]!.positivePredictiveValue)
    }
    expect(rows[0]!.falsePositivesPerTruePositive).toBeCloseTo(50.455, 3)
  })

  it('and twenty times the specificity still only reaches a coin flip', () => {
    // Taking specificity from 95% to 99.9% — a twenty-fold reduction in false positives — brings
    // the one-in-a-thousand case from 1.9% to 49.8%. Still a coin flip. The base rate is not
    // something a better test overcomes; it is something a second test overcomes.
    const better = diagnose(0.001, 0.99, 0.999)
    expect(better.positivePredictiveValue).toBeCloseTo(0.49774, 5)
    expect(better.falsePositivesPerTruePositive).toBeCloseTo(1.009, 3)
  })

  it('refuses a probability outside [0, 1]', () => {
    expect(() => diagnose(1.5, 0.99, 0.95)).toThrow(ProbabilityError)
    expect(() => diagnose(0.01, -0.1, 0.95)).toThrow(ProbabilityError)
    expect(() => diagnose(0.01, 0.99, 2)).toThrow(ProbabilityError)
    // A test on a condition nobody has has no predictive value, and says NaN rather than 0.
    expect(Number.isNaN(diagnose(0, 0.99, 1).positivePredictiveValue)).toBe(true)
  })
})

describe('the independence assumption that reached a courtroom', () => {
  it('reproduces the 1-in-73-million figure exactly', () => {
    // A single-cot-death rate of 1 in 8,543, squared, is 1 in 72,983,000 — the figure given to an
    // English court in 1999. The arithmetic is right. The assumption behind the squaring is the
    // part that was never tested.
    const base = 1 / 8543
    expect(1 / repeatedEvent(base, 0)).toBeCloseTo(72_982_849, 0)
    expect(repeatedEvent(base, 0)).toBeCloseTo(base * base, 15)
  })

  it('and moves by four orders of magnitude across the assumption', () => {
    // From 1 in 73 million at perfect independence to 1 in 8,543 at perfect dependence, through
    // 1 in 790,000 at the halfway point. The uncertainty in the model dwarfs every other
    // uncertainty in the problem, which means the single number was never the evidence it was
    // presented as.
    const base = 1 / 8543
    const odds = [0, 0.25, 0.5, 0.75, 1].map((c) => 1 / repeatedEvent(base, c))
    expect(odds[0]!).toBeCloseTo(7.2983e7, -4)
    expect(odds[2]!).toBeCloseTo(7.8962e5, -2)
    expect(odds[4]!).toBeCloseTo(8543, 0)
    for (let i = 1; i < odds.length; i += 1) expect(odds[i]!).toBeLessThan(odds[i - 1]!)
    expect(odds[0]! / odds[4]!).toBeCloseTo(8543, 0)
  })

  it('refuses a base rate or a correlation outside its range', () => {
    expect(() => repeatedEvent(0)).toThrow(ProbabilityError)
    expect(() => repeatedEvent(1.5)).toThrow(ProbabilityError)
    expect(() => repeatedEvent(0.5, 1.5)).toThrow(ProbabilityError)
    expect(repeatedEvent(1, 0)).toBe(1)
  })
})

describe('the birthday problem, where the careful version matters least', () => {
  it('crosses a half at 23 people', () => {
    expect(sharedBirthday(23)).toBeCloseTo(0.5072972343, 10)
    expect(sharedBirthday(22)).toBeLessThan(0.5)
    expect(sharedBirthday(50)).toBeCloseTo(0.9703735796, 10)
    expect(sharedBirthday(70)).toBeCloseTo(0.9991595760, 10)
    expect(sharedBirthday(0)).toBe(0)
    expect(sharedBirthday(1)).toBe(0)
    expect(sharedBirthday(366)).toBe(1)
  })

  it('and the direct product does not underflow, which is what I expected it to do', () => {
    // The measurement that corrected the lesson. I wrote that the direct product underflows for
    // large groups; it does not. The smallest value it reaches, at 365 people, is 1.455e-157 —
    // 150 orders of magnitude of headroom. The naive form is correct for this problem and the two
    // agree to ten digits at every size.
    let product = 1
    let smallest = 1
    for (let i = 0; i < 365; i += 1) {
      product *= 1 - i / 365
      if (product > 0) smallest = product
    }
    expect(smallest).toBeGreaterThan(1e-160)
    expect(smallest).toBeLessThan(1e-150)

    for (const people of [2, 10, 23, 50, 100, 200]) {
      expect(sharedBirthdayNaive(people)).toBeCloseTo(sharedBirthday(people), 10)
    }
  })

  it('and the log form buys exactly one bit, at two people', () => {
    // What the careful version is actually worth here. With two people the answer is 1/365; the log
    // form returns that double exactly and the naive `1 − distinct` is 1.1e-17 below it. One bit,
    // which is the honest size of the win — stating it as an underflow would have been a better
    // story and a false one.
    expect(sharedBirthday(2)).toBe(1 / 365)
    expect(sharedBirthdayNaive(2)).not.toBe(1 / 365)
    expect(Math.abs(sharedBirthdayNaive(2) - 1 / 365)).toBeCloseTo(1.1276e-17, 20)
  })

  it('and generalises to hash collisions, where the group is millions', () => {
    // The same formula with days = 2^53. The chance that two of a hundred million 53-bit hashes
    // collide is 42.6% — the reason a 53-bit identifier is not a unique identifier.
    //
    // The exact loop runs once per person, so at a hundred million it takes 14 seconds; this is
    // where the closed form earns its place. The two are compared at a million, where both are
    // cheap, and they agree to ten digits.
    expect(sharedBirthday(1e6, 2 ** 53)).toBeCloseTo(5.550956e-5, 10)
    expect(sharedBirthdayApprox(1e6, 2 ** 53)).toBeCloseTo(sharedBirthday(1e6, 2 ** 53), 10)
    expect(sharedBirthdayApprox(1e8, 2 ** 53)).toBeCloseTo(0.4259917, 7)

    // And at ordinary birthday sizes the approximation is good to three digits and no further: at
    // 23 people it says 0.5000 against the exact 0.5073.
    expect(sharedBirthdayApprox(23)).toBeCloseTo(0.5, 3)
    expect(Math.abs(sharedBirthdayApprox(23) - sharedBirthday(23))).toBeGreaterThan(0.005)
  })

  it('refuses a group that is not a group', () => {
    expect(() => sharedBirthday(-1)).toThrow(ProbabilityError)
    expect(() => sharedBirthday(2.5)).toThrow(ProbabilityError)
  })
})
