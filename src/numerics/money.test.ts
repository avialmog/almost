import { describe, expect, it } from 'vitest'

import {
  MoneyError,
  allocate,
  amortise,
  compound,
  compoundContinuous,
  effectiveAnnualRate,
  irr,
  netPresentValue,
  roundUnits,
  sumAsDoubles,
  sumAsUnits,
} from './money'

describe('decimal money in a binary float', () => {
  it('is sometimes exactly right, which is the problem', () => {
    // I expected a six-item cart to show the error. It does not: the double sum of this cart and
    // the integer-agorot sum are the *same double*, because 25.61 is itself stored as
    // 25.60999999999999943157 and the accumulated error happened to land on that same value.
    //
    // This is the finding worth keeping. A bug that always fires gets found on the first test. A
    // bug that fires on some carts and not others gets shipped, and then gets argued about.
    const cart = [0.1, 0.2, 0.3, 0.07, 19.99, 4.95]
    expect(sumAsDoubles(cart)).toBe(sumAsUnits(cart))
    expect(sumAsDoubles(cart)).toBe(25.61)
    // And 25.61 was never 25.61 to begin with:
    expect(sumAsDoubles(cart).toFixed(20)).toBe('25.60999999999999943157')
  })

  it('and sometimes off by a sixth of an agora, after a thousand additions', () => {
    const pennies = Array.from({ length: 1000 }, () => 0.01)
    expect(sumAsUnits(pennies)).toBe(10)
    expect(sumAsDoubles(pennies)).not.toBe(10)
    // Measured: 9.99999999999983124610. Not a rounding error in the display sense — a genuine
    // shortfall of 1.7e-13, which a `=== 10` check rejects and a `.toFixed(2)` display hides.
    expect(10 - sumAsDoubles(pennies)).toBeGreaterThan(1e-13)
    expect(sumAsDoubles(pennies).toFixed(2)).toBe('10.00')
  })

  it('so the display rounds the wrong way at exactly the value a rule names', () => {
    // Every tax rule that says "round half up" has this hole in it. 1.005 is not 1.005: it is
    // 1.00499999999999989342, so toFixed gives 1.00 and multiplying by 100 gives 100.49999…,
    // which floors to 100. The rule says 101. Both routes disagree with the rule, and the
    // developer who writes `Math.round(x * 100)` has no reason to suspect it.
    expect((1.005).toFixed(2)).toBe('1.00')
    expect(1.005 * 100).toBe(100.49999999999999)
    expect(Math.floor(1.005 * 100)).toBe(100)
  })
})

describe('rounding policy, measured rather than argued', () => {
  it('is not what Math.round does', () => {
    // Math.round is "half towards +∞", which is not half-up, not half-even, and not symmetric.
    expect(Math.round(0.5)).toBe(1)
    expect(Object.is(Math.round(-0.5), -0)).toBe(true)
    expect(roundUnits(-0.5, 'half-up')).toBe(-1)
    expect(roundUnits(2.5, 'half-up')).toBe(3)
    expect(roundUnits(2.5, 'half-even')).toBe(2)
    expect(roundUnits(3.5, 'half-even')).toBe(4)
    expect(roundUnits(-2.5, 'half-even')).toBe(-2)
    expect(roundUnits(2.9, 'down')).toBe(2)
    expect(roundUnits(-2.9, 'down')).toBe(-2)
  })

  it('and the bias is a measurable sum, not a worry', () => {
    // The usual claim is that banker's rounding "avoids bias". Here is the bias, counted: over
    // the thousand values 0.5, 1.5, … 999.5, half-up gains exactly 500 units — half a unit every
    // time, a thousand times — and half-even gains exactly nothing, because the ties split evenly
    // between the even and odd floors.
    let exact = 0
    let up = 0
    let even = 0
    for (let i = 0; i < 1000; i += 1) {
      const value = i + 0.5
      exact += value
      up += roundUnits(value, 'half-up')
      even += roundUnits(value, 'half-even')
    }
    expect(up - exact).toBe(500)
    expect(even - exact).toBe(0)
  })

  it('refuses to round something that is not a number', () => {
    expect(() => roundUnits(Number.NaN)).toThrow(MoneyError)
    expect(() => roundUnits(Number.POSITIVE_INFINITY)).toThrow(MoneyError)
  })
})

describe('splitting a total so that the parts sum to it', () => {
  it('gives the leftover unit to one party, not to nobody', () => {
    // Rounding each third of 100 agorot independently gives 33 + 33 + 33 = 99. The missing agora
    // does not appear anywhere in the output, which is how it gets shipped.
    expect([1, 1, 1].map(() => Math.round(100 / 3))).toEqual([33, 33, 33])
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33])
    expect(allocate(100, [1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(100)
  })

  it('and spreads several leftover units instead of dumping them on the last row', () => {
    // 10000 among seven: four shares of 1429 and three of 1428. The four extra units go to the
    // first four indices because the fractional parts are all equal and ties break by index —
    // arbitrary, but identical every time the same bill is split.
    const seven = allocate(10000, Array.from({ length: 7 }, () => 1))
    expect(seven).toEqual([1429, 1429, 1429, 1429, 1428, 1428, 1428])
    expect(seven.reduce((a, b) => a + b, 0)).toBe(10000)
    expect(Math.max(...seven) - Math.min(...seven)).toBe(1)
  })

  it('holds the promise on uneven weights too', () => {
    expect(allocate(8731, [3, 1, 1])).toEqual([5239, 1746, 1746])
    expect(allocate(8731, [3, 1, 1]).reduce((a, b) => a + b, 0)).toBe(8731)
  })

  it('sums to the total for every total it is given', () => {
    const weights = [5, 3, 3, 1]
    for (let total = 0; total < 400; total += 1) {
      const shares = allocate(total, weights)
      expect(shares.reduce((a, b) => a + b, 0)).toBe(total)
      expect(shares.every((s) => s >= 0)).toBe(true)
    }
  })

  it('refuses the cases that cannot be split', () => {
    expect(() => allocate(100.5, [1, 1])).toThrow(MoneyError)
    expect(() => allocate(100, [])).toThrow(MoneyError)
    expect(() => allocate(100, [0, 0])).toThrow(MoneyError)
    expect(() => allocate(100, [1, -1])).toThrow(MoneyError)
  })
})

describe('what a quoted interest rate actually means', () => {
  it('depends entirely on the compounding frequency', () => {
    // The same headline 12% on 1000, for one year, under four different quotes.
    expect(compound(1000, 0.12, 1, 1)).toBeCloseTo(1120, 6)
    expect(compound(1000, 0.12, 12, 1)).toBeCloseTo(1126.82503, 4)
    expect(compound(1000, 0.12, 365, 1)).toBeCloseTo(1127.474616, 4)
    expect(compoundContinuous(1000, 0.12, 1)).toBeCloseTo(1127.496852, 4)
  })

  it('and the effective rate converges to the continuous one from below', () => {
    const rates = [1, 2, 12, 365, 8760].map((n) => effectiveAnnualRate(0.12, n))
    for (let i = 1; i < rates.length; i += 1) expect(rates[i]!).toBeGreaterThan(rates[i - 1]!)
    const limit = Math.expm1(0.12)
    for (const rate of rates) expect(rate).toBeLessThan(limit)
    // Measured: hourly compounding reaches 12.749592% against a limit of 12.749685%. The whole
    // distance from annual to continuous is 0.75 of a percentage point, and 93% of it is already
    // covered by compounding monthly. "Continuously compounded" is a convenience, not a yield.
    expect(effectiveAnnualRate(0.12, 8760)).toBeCloseTo(0.12749592, 8)
    expect(limit).toBeCloseTo(0.12749685, 8)
    expect((effectiveAnnualRate(0.12, 12) - 0.12) / (limit - 0.12)).toBeGreaterThan(0.9)
  })

  it('refuses a frequency that is not a frequency', () => {
    expect(() => compound(1000, 0.05, 0, 1)).toThrow(MoneyError)
    expect(() => effectiveAnnualRate(0.05, -12)).toThrow(MoneyError)
  })
})

describe('a loan schedule that ends at zero', () => {
  // A million shekels at 5% over thirty years, held in agorot throughout.
  const mortgage = amortise(100_000_000, 0.05, 360)

  it('ends at exactly zero, which is the only acceptable ending', () => {
    expect(mortgage.rows.at(-1)!.balance).toBe(0)
    expect(mortgage.rows).toHaveLength(360)
  })

  it('does not pay the same amount every month, and says so', () => {
    // Measured: the level payment is 536822 agorot and the final one is 536490 — 332 agorot
    // less. That 3.32 shekels is the accumulated rounding of 360 monthly interest figures. A
    // schedule that reports one payment and 360 identical rows is off by exactly this much.
    expect(mortgage.payment).toBe(536_822)
    expect(mortgage.finalPayment).toBe(536_490)
    expect(mortgage.payment - mortgage.finalPayment).toBe(332)

    const actuallyPaid = mortgage.rows.reduce((sum, row) => sum + row.payment, 0)
    expect(mortgage.payment * 360 - actuallyPaid).toBe(332)
  })

  it('and the interest is very nearly the loan again', () => {
    // 932,555.88 shekels of interest on a million borrowed. Not a rounding lesson — the reason
    // the schedule is worth printing at all.
    expect(mortgage.totalInterest).toBe(93_255_588)
    expect(mortgage.totalInterest / 100_000_000).toBeCloseTo(0.9326, 4)

    const paid = mortgage.rows.reduce((sum, row) => sum + row.payment, 0)
    expect(paid).toBe(100_000_000 + mortgage.totalInterest)
  })

  it('splits the first payment almost entirely into interest', () => {
    const first = mortgage.rows[0]!
    const last = mortgage.rows.at(-1)!
    expect(first.interest / first.payment).toBeGreaterThan(0.75)
    expect(last.interest / last.payment).toBeLessThan(0.01)
  })

  it('handles a short loan and a zero rate', () => {
    const small = amortise(100_000, 0.1, 12)
    expect(small.rows.at(-1)!.balance).toBe(0)
    expect(small.payment).toBe(8792)
    expect(small.finalPayment).toBe(8787)
    expect(small.totalInterest).toBe(5499)

    const free = amortise(1200, 0, 12)
    expect(free.payment).toBe(100)
    expect(free.totalInterest).toBe(0)
    expect(free.rows.at(-1)!.balance).toBe(0)
  })

  it('refuses a loan it cannot schedule', () => {
    expect(() => amortise(1000.5, 0.05, 12)).toThrow(MoneyError)
    expect(() => amortise(1000, 0.05, 0)).toThrow(MoneyError)
    expect(() => amortise(1000, -0.05, 12)).toThrow(MoneyError)
  })
})

describe('internal rate of return, which is root-finding', () => {
  it('finds the rate that makes the project worth nothing', () => {
    const project = [-1000, 300, 420, 680]
    const result = irr(project)
    expect(result.found).toBe(true)
    expect(result.signChanges).toBe(1)
    expect(result.rate).toBeCloseTo(0.16340560068898927, 10)
    expect(netPresentValue(result.rate, project)).toBeCloseTo(0, 9)
    // Undiscounted, the project returns 400 on 1000. The IRR is 16.3% a year, not 40%, because
    // the money comes back over three years — the arithmetic everyone agrees with and nobody
    // does in their head.
    expect(netPresentValue(0, project)).toBe(400)
  })

  it('reports a negative return rather than failing on a bad project', () => {
    const bad = irr([-1000, 100, 100, 100])
    expect(bad.found).toBe(true)
    expect(bad.rate).toBeCloseTo(-0.4244174438316308, 10)
  })

  it('and admits that a project with two sign changes has no single answer', () => {
    // The case the single-number API cannot express. These flows have roots at exactly 20% and
    // exactly 40% — both are "the" IRR, and nothing in the cash flows prefers either.
    const twice = [-1000, 2600, -1680]
    expect(netPresentValue(0.2, twice)).toBeCloseTo(0, 9)
    expect(netPresentValue(0.4, twice)).toBeCloseTo(0, 9)

    const result = irr(twice)
    expect(result.signChanges).toBe(2)
    // Measured, and the right behaviour: the NPV is negative at both ends of the search range
    // (−143000 at −90%, −778 at 1000%) and positive only in the bubble between the two roots, so
    // a bracketing method correctly refuses. Returning 20% here would be the bug — it would hide
    // a question that has two answers behind a function that can only give one.
    expect(result.found).toBe(false)
    expect(Number.isNaN(result.rate)).toBe(true)
    expect(netPresentValue(-0.9, twice)).toBeLessThan(0)
    expect(netPresentValue(10, twice)).toBeLessThan(0)
    expect(netPresentValue(0.3, twice)).toBeGreaterThan(0)
  })

  it('refuses a discount rate that wipes out the denominator', () => {
    expect(() => netPresentValue(-1, [-100, 200])).toThrow(MoneyError)
    expect(() => irr([-100])).toThrow(MoneyError)
  })
})
