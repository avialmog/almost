/**
 * Money, interest and the arithmetic of debt.
 *
 * The other modules here study errors that are small and get amplified. Money is the opposite
 * case: the errors are small and *stay* small, and that is exactly what makes them intolerable.
 * Nobody cares that a trajectory is off by half a metre after a million steps. Everybody cares
 * about half a cent, because half a cent means the ledger does not balance, and a ledger that
 * does not balance is not a slightly wrong ledger — it is not a ledger.
 *
 * Two separate ideas live here, and they are often confused:
 *
 *  - **Representation.** 0.1 is not representable in binary. Decimal money in a `double` is
 *    approximate from the first assignment, before any arithmetic happens.
 *  - **Rounding policy.** Even in exact arithmetic, 1/3 of a shekel has no exact answer in
 *    agorot. Something must be rounded, and *which way* is a decision with a measurable bias.
 *
 * The first is a bug to be removed, by holding money as an integer count of the smallest unit.
 * The second cannot be removed, only chosen deliberately and then made to sum back to the total.
 */

import { brent } from './roots'

export class MoneyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MoneyError'
  }
}

/* -------------------------------------------------------------------------------------------
 * Representation
 * ---------------------------------------------------------------------------------------- */

/**
 * Add a list of decimal amounts as doubles, the obvious way.
 *
 * Kept as a named function so the lesson can measure it instead of asserting that it is wrong.
 * The interesting part is not that the sum is inexact; it is that the inexactness is invisible
 * at two decimal places, so it survives every display and every eyeball check, and surfaces
 * only when something compares the total to a figure computed by a different route.
 */
export function sumAsDoubles(amounts: readonly number[]): number {
  let total = 0
  for (const amount of amounts) total += amount
  return total
}

/**
 * Add the same amounts as integer units (agorot, cents, pence).
 *
 * `Math.round` on entry is doing real work: the input `0.07` is already not 0.07, so scaling it
 * by 100 gives 7.000000000000001, and truncation would give 7 here but 6 for a value that
 * happened to land below. Rounding at the boundary of the system — once, on the way in — is the
 * whole discipline. After that the arithmetic is exact up to 2^53 units, which is about 90
 * trillion shekels: enough for a national budget, not enough for a hyperinflation.
 */
export function sumAsUnits(amounts: readonly number[], unitsPerWhole = 100): number {
  let total = 0
  for (const amount of amounts) total += Math.round(amount * unitsPerWhole)
  return total / unitsPerWhole
}

/* -------------------------------------------------------------------------------------------
 * Rounding policy
 * ---------------------------------------------------------------------------------------- */

/** The three policies that appear in real rules, plus the one JavaScript gives you by default. */
export type RoundingMode =
  /** Away from zero at .5 — the rule taught in school, and the one most tax codes specify. */
  | 'half-up'
  /** To the nearest even digit at .5 — "banker's rounding"; IEEE-754's own default. */
  | 'half-even'
  /** Always down. Used where a fee must never exceed a cap. */
  | 'down'

/**
 * Round a value to a whole number of units under an explicit policy.
 *
 * `Math.round` is not any of these: it rounds half *towards positive infinity*, so it rounds
 * 0.5 up to 1 and −0.5 up to −0. On a column that contains refunds, that is a systematic drift
 * in the customer's favour on debits and the house's favour on credits, which is the kind of
 * asymmetry an auditor finds and a developer cannot explain.
 */
export function roundUnits(value: number, mode: RoundingMode = 'half-up'): number {
  if (!Number.isFinite(value)) throw new MoneyError('cannot round a non-finite amount')
  if (mode === 'down') return Math.sign(value) * Math.floor(Math.abs(value))

  const magnitude = Math.abs(value)
  const floor = Math.floor(magnitude)
  const fraction = magnitude - floor

  let rounded: number
  if (fraction > 0.5) rounded = floor + 1
  else if (fraction < 0.5) rounded = floor
  else if (mode === 'half-up') rounded = floor + 1
  else rounded = floor % 2 === 0 ? floor : floor + 1

  return Math.sign(value) * rounded
}

/**
 * Split a total into parts in the given proportions, so that the parts sum to the total exactly.
 *
 * This is the function most billing systems are missing. Rounding each share independently
 * leaves a remainder of a unit or two, and the usual repair — giving the difference to the last
 * row — puts the entire error on one party every time. The largest-remainder method instead
 * hands the leftover units to the shares that were cut by the most, one unit each, so the error
 * is at most one unit per party and it lands where the rounding actually hurt.
 *
 * `total` is in whole units (agorot) and so is the result: this function does no decimal
 * arithmetic at all, which is why it can promise the sum.
 */
export function allocate(total: number, weights: readonly number[]): number[] {
  if (!Number.isInteger(total)) throw new MoneyError('allocate works in whole units')
  if (weights.length === 0) throw new MoneyError('nothing to allocate to')
  if (weights.some((w) => w < 0)) throw new MoneyError('a negative weight has no meaning here')

  const weightTotal = weights.reduce((a, b) => a + b, 0)
  if (weightTotal === 0) throw new MoneyError('the weights sum to zero')

  const exact = weights.map((w) => (total * w) / weightTotal)
  const shares = exact.map(Math.floor)
  let remaining = total - shares.reduce((a, b) => a + b, 0)

  // Hand out the leftover units to the largest fractional parts first. Ties go to the earlier
  // index, which is arbitrary but deterministic — and determinism is the point: the same bill
  // split twice must produce the same split, or reconciliation fails.
  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index)

  for (const { index } of order) {
    if (remaining <= 0) break
    shares[index]! += 1
    remaining -= 1
  }
  return shares
}

/* -------------------------------------------------------------------------------------------
 * Interest
 * ---------------------------------------------------------------------------------------- */

/**
 * Grow a principal at a nominal annual rate, compounded a given number of times a year.
 *
 * The nominal rate is a quote, not a quantity: 12% compounded monthly and 12% compounded daily
 * are different amounts of money under the same headline. `effectiveAnnualRate` is the number
 * that can actually be compared.
 */
export function compound(
  principal: number,
  annualRate: number,
  periodsPerYear: number,
  years: number,
): number {
  if (periodsPerYear <= 0) throw new MoneyError('periods per year must be positive')
  return principal * (1 + annualRate / periodsPerYear) ** (periodsPerYear * years)
}

/** Continuous compounding: the limit of `compound` as the periods per year go to infinity. */
export function compoundContinuous(principal: number, annualRate: number, years: number): number {
  return principal * Math.exp(annualRate * years)
}

/**
 * The effective annual rate behind a nominal rate and a compounding frequency.
 *
 * Written with `expm1`/`log1p` in mind but deliberately left in the direct form, because at
 * ordinary interest rates the direct form is fine and the lesson about `expm1` belongs to the
 * series module, where the rates are small enough for it to matter.
 */
export function effectiveAnnualRate(annualRate: number, periodsPerYear: number): number {
  if (periodsPerYear <= 0) throw new MoneyError('periods per year must be positive')
  return (1 + annualRate / periodsPerYear) ** periodsPerYear - 1
}

export interface PaymentRow {
  period: number
  /** What the borrower pays this period, in whole units. */
  payment: number
  interest: number
  principal: number
  /** What is still owed after this payment, in whole units. Ends at exactly 0. */
  balance: number
}

export interface Amortisation {
  /** The level payment, in whole units. Every row but possibly the last pays this. */
  payment: number
  rows: readonly PaymentRow[]
  totalInterest: number
  /** The last payment, which absorbs the accumulated rounding. */
  finalPayment: number
}

/**
 * The payment schedule for a loan: level payments, in whole units, that end at a zero balance.
 *
 * The closed-form payment `P·i/(1−(1+i)^−n)` is almost never an exact number of agorot, so a
 * schedule built by repeating it does not end at zero — it ends a few units either side, and
 * which side depends on the rounding of the interest in every row before it. Real lenders
 * handle this by adjusting the final payment, and so does this function: the last row pays
 * whatever is left. That is why `finalPayment` is reported separately. A schedule that claims
 * every payment is identical is either lying or not balancing.
 */
export function amortise(principal: number, annualRate: number, months: number): Amortisation {
  if (!Number.isInteger(principal)) throw new MoneyError('amortise works in whole units')
  if (months <= 0) throw new MoneyError('a loan needs at least one period')
  if (annualRate < 0) throw new MoneyError('a negative rate needs a different schedule')

  const monthly = annualRate / 12
  const exactPayment =
    monthly === 0 ? principal / months : (principal * monthly) / (1 - (1 + monthly) ** -months)
  const payment = roundUnits(exactPayment, 'half-up')

  const rows: PaymentRow[] = []
  let balance = principal
  let totalInterest = 0

  for (let period = 1; period <= months; period += 1) {
    const interest = roundUnits(balance * monthly, 'half-up')
    const last = period === months
    // The final row pays the balance off whatever it has become, which is the only way the
    // schedule can be guaranteed to end at zero.
    const due = last ? balance + interest : Math.min(payment, balance + interest)
    const toPrincipal = due - interest
    balance -= toPrincipal
    totalInterest += interest
    rows.push({ period, payment: due, interest, principal: toPrincipal, balance })
  }

  return { payment, rows, totalInterest, finalPayment: rows.at(-1)!.payment }
}

/* -------------------------------------------------------------------------------------------
 * Return
 * ---------------------------------------------------------------------------------------- */

/** Net present value of a series of cash flows, one per period, discounted at `rate`. */
export function netPresentValue(rate: number, cashflows: readonly number[]): number {
  if (rate <= -1) throw new MoneyError('a discount rate at or below −100% has no present value')
  let value = 0
  for (const [period, flow] of cashflows.entries()) value += flow / (1 + rate) ** period
  return value
}

export interface IrrResult {
  /** The rate at which the NPV is zero, or NaN when the search did not find one. */
  rate: number
  /** How many sign changes the cash flows contain. More than one means more than one root. */
  signChanges: number
  /** False when the flows do not bracket a root in the searched range, or there is no root. */
  found: boolean
}

/**
 * The internal rate of return: the discount rate at which the cash flows are worth nothing.
 *
 * IRR is a root-finding problem wearing a finance hat, which is why it lives next to `brent`
 * rather than next to a formula. It is also the clearest example in this collection of a
 * question that can have several right answers: Descartes' rule bounds the number of positive
 * roots by the number of sign changes in the coefficients, so a project that goes out, comes
 * back, and goes out again has up to two IRRs and no basis for preferring either. The function
 * reports the count, because a single returned number cannot.
 */
export function irr(cashflows: readonly number[], guessRange: [number, number] = [-0.9, 10]): IrrResult {
  if (cashflows.length < 2) throw new MoneyError('an IRR needs at least two cash flows')

  let signChanges = 0
  let previous = 0
  for (const flow of cashflows) {
    if (flow === 0) continue
    const sign = Math.sign(flow)
    if (previous !== 0 && sign !== previous) signChanges += 1
    previous = sign
  }

  const result = brent((rate) => netPresentValue(rate, cashflows), guessRange[0], guessRange[1], {
    tolerance: 1e-12,
  })
  const found = result.stop === 'tolerance'
  return { rate: found ? result.root : Number.NaN, signChanges, found }
}
