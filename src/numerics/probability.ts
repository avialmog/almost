/**
 * Probability in floating point, where the numbers are small and the mistakes are large.
 *
 * Probabilities are badly suited to doubles. They live in [0, 1], where the representable numbers
 * are dense near 0 and sparse near 1 — so `1 − p` throws away everything interesting about a p
 * near 1, and a product of a thousand of them underflows to exactly 0, at which point taking a
 * logarithm gives −∞ and the model has no opinion about anything.
 *
 * Working in logs fixes the range and introduces its own problem: adding probabilities, which is
 * the operation a sum rule needs, is not an operation on logs. `log-sum-exp` is the standard
 * answer, and the whole of it is one subtraction of the maximum.
 *
 * The second half of this module is not about floating point at all. The base-rate error and the
 * independence error are arithmetic mistakes made in exact arithmetic, by experts, in court, and
 * they are worth measuring next to the rounding errors because they are larger.
 */

export class ProbabilityError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProbabilityError'
  }
}

/* -------------------------------------------------------------------------------------------
 * Working in logs
 * ---------------------------------------------------------------------------------------- */

/** The product of a list of probabilities, computed directly. Underflows. */
export function productDirect(probabilities: readonly number[]): number {
  let product = 1
  for (const p of probabilities) product *= p
  return product
}

/** The same product as a log: a sum, which cannot underflow until the sum does. */
export function logProductViaLogs(probabilities: readonly number[]): number {
  let sum = 0
  for (const p of probabilities) sum += Math.log(p)
  return sum
}

/**
 * log(Σ exp(xᵢ)), computed without ever forming exp of a large number.
 *
 * Factor out the largest term: log Σ eˣⁱ = m + log Σ e^(xᵢ − m). Every exponent is then at most
 * zero, so nothing overflows, and at least one term is exactly 1, so nothing underflows to a zero
 * sum. Three lines, and the difference between a working model and a NaN.
 */
export function logSumExp(values: readonly number[]): number {
  if (values.length === 0) throw new ProbabilityError('log-sum-exp of nothing is −∞, say so')
  const max = Math.max(...values)
  if (max === Number.NEGATIVE_INFINITY) return Number.NEGATIVE_INFINITY
  if (!Number.isFinite(max)) return max
  let sum = 0
  for (const value of values) sum += Math.exp(value - max)
  return max + Math.log(sum)
}

/** The same quantity written out literally, for comparison. Overflows and underflows. */
export function logSumExpNaive(values: readonly number[]): number {
  let sum = 0
  for (const value of values) sum += Math.exp(value)
  return Math.log(sum)
}

/**
 * Normalise log-weights into probabilities: the softmax, with the same shift.
 *
 * Logits of 1000 are not unusual in a model that has seen a lot of evidence, and `exp(1000)` is
 * Infinity. Dividing Infinity by Infinity gives NaN, so the unshifted version does not produce a
 * slightly wrong distribution — it produces no distribution.
 */
export function softmax(logits: readonly number[]): number[] {
  if (logits.length === 0) throw new ProbabilityError('a distribution needs at least one outcome')
  const max = Math.max(...logits)
  const exponentials = logits.map((logit) => Math.exp(logit - max))
  const total = exponentials.reduce((a, b) => a + b, 0)
  return exponentials.map((value) => value / total)
}

/** The softmax without the shift. Kept so the lesson can produce the NaN. */
export function softmaxNaive(logits: readonly number[]): number[] {
  const exponentials = logits.map(Math.exp)
  const total = exponentials.reduce((a, b) => a + b, 0)
  return exponentials.map((value) => value / total)
}

/**
 * The probability of at least one success in n independent trials: 1 − (1 − p)^n.
 *
 * The form to avoid at small p, because `1 − p` rounds p away. Written here through `expm1` and
 * `log1p`, which never form 1 − p: `−expm1(n · log1p(−p))`.
 */
export function atLeastOnce(p: number, n: number): number {
  if (p < 0 || p > 1) throw new ProbabilityError('a probability is between 0 and 1')
  if (n < 0) throw new ProbabilityError('a count of trials is not negative')
  if (p === 1) return n === 0 ? 0 : 1
  return -Math.expm1(n * Math.log1p(-p))
}

/** The same quantity written the way it reads. Loses small p entirely. */
export function atLeastOnceNaive(p: number, n: number): number {
  return 1 - (1 - p) ** n
}

/* -------------------------------------------------------------------------------------------
 * Errors that are not floating point
 * ---------------------------------------------------------------------------------------- */

export interface TestOutcome {
  /** P(condition | positive test): what the patient wants to know. */
  positivePredictiveValue: number
  /** P(no condition | negative test). */
  negativePredictiveValue: number
  /** The share of all tests that come back positive. */
  positiveRate: number
  /** How many of the positives are false, per true positive. */
  falsePositivesPerTruePositive: number
}

/**
 * Bayes' rule for a diagnostic test, stated in the terms people actually confuse.
 *
 * `sensitivity` is P(positive | condition) and `specificity` is P(negative | no condition). Those
 * are properties of the test. The patient is asking about P(condition | positive), which is a
 * property of the test *and the population*, and the gap between the two is the base-rate error:
 * a 99%-sensitive, 95%-specific test for a condition that one person in a thousand has returns
 * about twenty false positives for every true one.
 *
 * No approximation is involved. This is exact arithmetic, and the answer is still the opposite of
 * what intuition supplies, which is why it is here.
 */
export function diagnose(
  prevalence: number,
  sensitivity: number,
  specificity: number,
): TestOutcome {
  for (const [name, value] of [
    ['prevalence', prevalence],
    ['sensitivity', sensitivity],
    ['specificity', specificity],
  ] as const) {
    if (value < 0 || value > 1) throw new ProbabilityError(`${name} must be between 0 and 1`)
  }

  const truePositive = prevalence * sensitivity
  const falsePositive = (1 - prevalence) * (1 - specificity)
  const trueNegative = (1 - prevalence) * specificity
  const falseNegative = prevalence * (1 - sensitivity)

  const positiveRate = truePositive + falsePositive
  return {
    positivePredictiveValue: positiveRate === 0 ? Number.NaN : truePositive / positiveRate,
    negativePredictiveValue:
      trueNegative + falseNegative === 0 ? Number.NaN : trueNegative / (trueNegative + falseNegative),
    positiveRate,
    falsePositivesPerTruePositive: truePositive === 0 ? Number.POSITIVE_INFINITY : falsePositive / truePositive,
  }
}

/**
 * The probability of a repeated event, under independence and under a shared cause.
 *
 * The arithmetic behind a miscarriage of justice. In 1999 an expert witness told an English court
 * that two cot deaths in one family had a probability of 1 in 73 million, obtained by squaring a
 * single-death rate of about 1 in 8,500. Squaring assumes the two events are independent, and
 * whatever else is true of two deaths in the same family, in the same house, with the same
 * genetics, they are not independent.
 *
 * `correlation` here is the simplest possible model of that: P(second | first) = base^(1 −
 * correlation), so 0 reproduces the independence assumption and 1 says the first event makes the
 * second certain. The point is not that any particular value is right — it is that the answer
 * moves by orders of magnitude across the range, so the assumption is doing all the work.
 */
export function repeatedEvent(base: number, correlation = 0): number {
  if (base <= 0 || base > 1) throw new ProbabilityError('a base rate must be in (0, 1]')
  if (correlation < 0 || correlation > 1) throw new ProbabilityError('correlation must be in [0, 1]')
  const conditional = base ** (1 - correlation)
  return base * conditional
}

/**
 * The probability that two of `people` share a birthday.
 *
 * Computed as 1 − P(all distinct), with the product taken in logs — and measuring it corrected
 * what I was going to write about it. I expected the direct product of 365 shrinking factors to
 * underflow. It does not: the smallest value it ever reaches, at 365 people, is 1.455e-157, which
 * is nowhere near the 1e-308 where doubles give up. The naive form is sound for this problem.
 *
 * What the log form does buy is the final subtraction. At two people the exact answer is 1/365;
 * the log form returns it to the last bit and the naive `1 − distinct` is off by 1.1e-17. That is
 * the small-probability failure that runs through this whole file, and here it costs one bit —
 * which is the honest size of it, and worth saying, because the famous problem is the one where
 * the careful version matters least.
 */
export function sharedBirthday(people: number, days = 365): number {
  if (!Number.isInteger(people) || people < 0)
    throw new ProbabilityError('a number of people is a non-negative whole number')
  if (people > days) return 1
  let logDistinct = 0
  for (let i = 0; i < people; i += 1) logDistinct += Math.log1p(-i / days)
  // −expm1(0) is −0, and a probability of −0 is the kind of thing that passes every test except
  // the one that uses Object.is. Adding 0 normalises it.
  return -Math.expm1(logDistinct) + 0
}

/**
 * The same probability from the closed-form approximation 1 − exp(−n(n−1)/2d).
 *
 * Σ log1p(−i/d) is −n(n−1)/2d to first order, so this is the exact calculation with the series
 * truncated. It exists because the exact loop runs once per person, and the interesting cases for
 * hash collisions have a hundred million people: measured, the exact form takes 14 seconds at
 * n = 1e8 and this takes no time at all, and the two agree to seven digits at n = 1e6.
 */
export function sharedBirthdayApprox(people: number, days = 365): number {
  if (people < 0) throw new ProbabilityError('a number of people is not negative')
  if (people > days) return 1
  return -Math.expm1((-people * (people - 1)) / (2 * days)) + 0
}

/** The same, by the direct product and a subtraction from 1. Kept for comparison. */
export function sharedBirthdayNaive(people: number, days = 365): number {
  let distinct = 1
  for (let i = 0; i < people; i += 1) distinct *= 1 - i / days
  return 1 - distinct
}
