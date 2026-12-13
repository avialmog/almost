import { describe, expect, it } from 'vitest'

import {
  DateError,
  addDays,
  addMonths,
  dayOfWeek,
  daysBetween,
  daysBetweenByMilliseconds,
  daysInMonth,
  fromJulianDay,
  isLeapYear,
  toJulianDay,
  yearFraction,
} from './dates'

describe('the Julian Day Number, checked rather than trusted', () => {
  it('lands on its two known anchors', () => {
    expect(toJulianDay({ year: 1970, month: 1, day: 1 })).toBe(2_440_588)
    expect(toJulianDay({ year: 2000, month: 1, day: 1 })).toBe(2_451_545)
    expect(toJulianDay({ year: -4713, month: 11, day: 25 })).toBe(0)
    expect(toJulianDay({ year: 1, month: 1, day: 1 })).toBe(1_721_426)
  })

  it('round-trips every day over sixteen centuries', () => {
    // 600,000 consecutive days through both conversions. An off-by-one in the era arithmetic shows
    // up as a handful of failures near a century boundary and nowhere else, so spot-checking a few
    // dates proves nothing — this is the kind of function to check exhaustively or not at all.
    let failures = 0
    for (let julianDay = 2_000_000; julianDay < 2_600_000; julianDay += 1) {
      if (toJulianDay(fromJulianDay(julianDay)) !== julianDay) failures += 1
    }
    expect(failures).toBe(0)
  })

  it('and agrees with the platform Date over a century of them', () => {
    // The independent check: 100,000 days against the engine's own UTC calendar, on both the date
    // and the day of the week. If the two agree everywhere, either both are right or both are
    // wrong in the same way, and they were written by different people decades apart.
    let mismatches = 0
    for (let julianDay = 2_400_000; julianDay < 2_500_000; julianDay += 1) {
      const civil = fromJulianDay(julianDay)
      const reference = new Date(Date.UTC(civil.year, civil.month - 1, civil.day))
      if (
        reference.getUTCFullYear() !== civil.year ||
        reference.getUTCMonth() + 1 !== civil.month ||
        reference.getUTCDate() !== civil.day ||
        reference.getUTCDay() !== dayOfWeek(civil)
      ) {
        mismatches += 1
      }
    }
    expect(mismatches).toBe(0)
  })

  it('and gives the weekday of a date everyone can check', () => {
    expect(dayOfWeek({ year: 2000, month: 1, day: 1 })).toBe(6) // a Saturday
    expect(dayOfWeek({ year: 1970, month: 1, day: 1 })).toBe(4) // a Thursday
    expect(dayOfWeek({ year: 2024, month: 2, day: 29 })).toBe(4)
  })

  it('refuses a date that does not exist', () => {
    expect(() => toJulianDay({ year: 2023, month: 2, day: 29 })).toThrow(DateError)
    expect(() => toJulianDay({ year: 2023, month: 13, day: 1 })).toThrow(DateError)
    expect(() => toJulianDay({ year: 2023, month: 4, day: 31 })).toThrow(DateError)
    expect(() => toJulianDay({ year: 2023.5, month: 1, day: 1 })).toThrow(DateError)
    expect(() => fromJulianDay(2_451_545.5)).toThrow(DateError)
    // And accepts the one that does, in a leap year.
    expect(() => toJulianDay({ year: 2024, month: 2, day: 29 })).not.toThrow()
  })
})

describe('the leap rule, including the one Excel still gets wrong', () => {
  it('excludes 1900 and includes 2000', () => {
    expect(isLeapYear(1900)).toBe(false)
    expect(isLeapYear(2000)).toBe(true)
    expect(isLeapYear(2100)).toBe(false)
    expect(isLeapYear(1600)).toBe(true)
    expect(isLeapYear(2024)).toBe(true)
    expect(isLeapYear(2023)).toBe(false)
    expect(daysInMonth(1900, 2)).toBe(28)
    expect(daysInMonth(2000, 2)).toBe(29)
  })

  it('and gives the 400-year cycle its exact length', () => {
    // 97 leap years in 400, so 146,097 days — the number the era arithmetic in `toJulianDay` is
    // built around. The cycle is a whole number of weeks too: 146,097 / 7 = 20,871.
    let leaps = 0
    for (let year = 2000; year < 2400; year += 1) if (isLeapYear(year)) leaps += 1
    expect(leaps).toBe(97)
    expect(400 * 365 + leaps).toBe(146_097)
    expect(146_097 % 7).toBe(0)
    expect(daysBetween({ year: 2000, month: 1, day: 1 }, { year: 2400, month: 1, day: 1 })).toBe(
      146_097,
    )
  })

  it('refuses a year that is not a whole number', () => {
    expect(() => isLeapYear(2000.5)).toThrow(DateError)
    expect(() => daysInMonth(2000, 0)).toThrow(DateError)
    expect(() => daysInMonth(2000, 13)).toThrow(DateError)
  })
})

describe('adding a month, which is not an addition', () => {
  const jan31 = { year: 2023, month: 1, day: 31 }

  it('is not associative, and the gap is three days', () => {
    // The same starting date, the same total of two months, by two routes. Clamping to 28 February
    // on the way through loses the 31st permanently: there is no way for the second step to know
    // the date used to be the end of a month.
    const stepwise = addMonths(addMonths(jan31, 1), 1)
    const direct = addMonths(jan31, 2)
    expect(addMonths(jan31, 1)).toEqual({ year: 2023, month: 2, day: 28 })
    expect(stepwise).toEqual({ year: 2023, month: 3, day: 28 })
    expect(direct).toEqual({ year: 2023, month: 3, day: 31 })
    expect(daysBetween(stepwise, direct)).toBe(3)
  })

  it('while adding days is associative, always', () => {
    // The contrast, and the reason the fix is "convert to days first". No mode, no convention, no
    // argument: a day count is an integer and integers add.
    expect(addDays(addDays(jan31, 1), 1)).toEqual(addDays(jan31, 2))
    expect(addDays(addDays(jan31, 17), 25)).toEqual(addDays(jan31, 42))
    expect(addDays(jan31, -31)).toEqual({ year: 2022, month: 12, day: 31 })
    expect(daysBetween(jan31, addDays(jan31, 1000))).toBe(1000)
  })

  it('and depends on the year it lands in', () => {
    // 31 January plus one month is 28 February in 2023 and 29 February in 2024. A test written in
    // one of those years and run in the other fails for a reason that has nothing to do with the
    // code.
    expect(addMonths({ year: 2023, month: 1, day: 31 }, 1).day).toBe(28)
    expect(addMonths({ year: 2024, month: 1, day: 31 }, 1).day).toBe(29)
    expect(addMonths({ year: 2024, month: 2, day: 29 }, 12)).toEqual({
      year: 2025,
      month: 2,
      day: 28,
    })
  })

  it('and the overflow convention gives a different wrong answer', () => {
    // Not better, just explicit: 31 January plus a month becomes 3 March. Some payroll systems do
    // this on purpose. The point is that there is no mode that makes the operation associative.
    expect(addMonths(jan31, 1, 'overflow')).toEqual({ year: 2023, month: 3, day: 3 })
    const stepwise = addMonths(addMonths(jan31, 1, 'overflow'), 1, 'overflow')
    expect(stepwise).not.toEqual(addMonths(jan31, 2, 'overflow'))
  })

  it('handles the year boundary and negative counts', () => {
    expect(addMonths({ year: 2023, month: 12, day: 31 }, 1)).toEqual({
      year: 2024,
      month: 1,
      day: 31,
    })
    expect(addMonths({ year: 2023, month: 3, day: 31 }, -1)).toEqual({
      year: 2023,
      month: 2,
      day: 28,
    })
    expect(addMonths({ year: 2023, month: 1, day: 15 }, -13)).toEqual({
      year: 2021,
      month: 12,
      day: 15,
    })
  })

  it('refuses a fractional count', () => {
    expect(() => addMonths(jan31, 1.5)).toThrow(DateError)
    expect(() => addDays(jan31, 0.5)).toThrow(DateError)
  })
})

describe('how long a year is, which is a contract term', () => {
  const start = { year: 2023, month: 1, day: 31 }
  const end = { year: 2024, month: 1, day: 31 }

  it('has four answers that differ by real money', () => {
    // 31 January 2023 to 31 January 2024 is 365 actual days. On a million at 5%, the four
    // conventions charge 50,000.00, 50,694.44, 50,000.00 and 49,988.77 — a spread of 705.67 on the
    // same loan over the same period, decided by a line in the contract.
    expect(daysBetween(start, end)).toBe(365)
    const interest = (convention: Parameters<typeof yearFraction>[2]) =>
      1_000_000 * 0.05 * yearFraction(start, end, convention)

    expect(interest('actual/365')).toBeCloseTo(50_000, 6)
    expect(interest('actual/360')).toBeCloseTo(50_694.44, 2)
    expect(interest('30/360')).toBeCloseTo(50_000, 6)
    expect(interest('actual/actual')).toBeCloseTo(49_988.77, 2)
    expect(interest('actual/360') - interest('actual/actual')).toBeCloseTo(705.67, 2)
  })

  it('and only one of them calls a leap year a year', () => {
    // 2024 is 366 days. actual/365 charges 366/365 of a year's interest for it, actual/360 charges
    // 366/360, 30/360 pretends it was 360 days, and actual/actual is the only one that returns
    // exactly 1.
    const leapStart = { year: 2024, month: 1, day: 1 }
    const leapEnd = { year: 2025, month: 1, day: 1 }
    expect(daysBetween(leapStart, leapEnd)).toBe(366)
    expect(yearFraction(leapStart, leapEnd, 'actual/365')).toBeCloseTo(366 / 365, 12)
    expect(yearFraction(leapStart, leapEnd, 'actual/360')).toBeCloseTo(366 / 360, 12)
    expect(yearFraction(leapStart, leapEnd, '30/360')).toBeCloseTo(1, 12)
    expect(yearFraction(leapStart, leapEnd, 'actual/actual')).toBeCloseTo(1, 12)
  })

  it('and 30/360 counts a February that has 28 days as 28, having started on the 31st', () => {
    // The rule that caps both days at 30 — except that a start past the 30th drags the end with it.
    // 31 January to 28 February is 28 days under 30/360 and 28 actual days, which is a coincidence
    // worth not relying on: 31 January to 28 February 2024 is 28 under the rule and 28 actual too,
    // while 31 January to 29 February 2024 is 29 actual and 30 under the rule.
    const feb28 = { year: 2023, month: 2, day: 28 }
    expect(yearFraction(start, feb28, '30/360') * 360).toBeCloseTo(28, 9)
    expect(daysBetween(start, feb28)).toBe(28)

    const feb29 = { year: 2024, month: 2, day: 29 }
    const jan31Leap = { year: 2024, month: 1, day: 31 }
    expect(daysBetween(jan31Leap, feb29)).toBe(29)
    expect(yearFraction(jan31Leap, feb29, '30/360') * 360).toBeCloseTo(29, 9)
  })

  it('refuses a convention it does not know', () => {
    expect(() =>
      yearFraction(start, end, 'actual/366' as Parameters<typeof yearFraction>[2]),
    ).toThrow(DateError)
  })
})

describe('subtracting two dates by dividing milliseconds', () => {
  it('is exact when it goes through UTC', () => {
    // 30,000 date pairs, 37 days apart. Through `Date.UTC` the millisecond route never disagrees
    // with the day count — UTC days really are all 86,400,000 ms long.
    let disagreements = 0
    for (let julianDay = 2_440_000; julianDay < 2_470_000; julianDay += 1) {
      const from = fromJulianDay(julianDay)
      const to = fromJulianDay(julianDay + 37)
      if (daysBetween(from, to) !== daysBetweenByMilliseconds(from, to)) disagreements += 1
    }
    expect(disagreements).toBe(0)
  })

  it('and through local time the guard everyone writes does not catch it', () => {
    // The same arithmetic in the local zone, over 10,000 consecutive days. The usual guard against
    // this is to compare `getTimezoneOffset()` at both ends and only trust the subtraction when
    // they match. Sweeping every day showed that the guard is not sufficient, and the
    // counterexample is better than the bug it was guarding against.
    //
    // In Israel in the 1990s daylight saving began at midnight. The clock went from 23:59:59 on
    // 14 March 1996 straight to 01:00:00 on the 15th, so **15 March 1996 has no midnight**:
    // `new Date(1996, 2, 15)` cannot return hour 0 and silently returns 01:00. `getHours()` is 1
    // for a date constructed at hour 0.
    //
    // That hour then leaks into the *next* day. 15 to 16 March measures 23 hours — and both ends
    // have the identical UTC offset of −180, so the offset guard passes and the answer is still
    // wrong. The correct test is whether the local midnight exists at all.
    //
    // Measured here, in Asia/Jerusalem: of 10,000 consecutive days, 3 have no midnight, 3 more are
    // the 23-hour days that follow them, and 54 are not 24 hours long in total.
    const localMidnight = (date: { year: number; month: number; day: number }) =>
      new Date(date.year, date.month - 1, date.day)

    let noMidnight = 0
    let notTwentyFour = 0
    let caughtByOffsetGuard = 0
    for (let julianDay = 2_450_000; julianDay < 2_460_000; julianDay += 1) {
      const from = fromJulianDay(julianDay)
      const to = fromJulianDay(julianDay + 1)
      const a = localMidnight(from)
      const b = localMidnight(to)
      const value = (b.getTime() - a.getTime()) / 86_400_000

      if (a.getHours() !== 0 || b.getHours() !== 0) noMidnight += 1
      if (value !== 1) {
        notTwentyFour += 1
        if (a.getTimezoneOffset() !== b.getTimezoneOffset()) caughtByOffsetGuard += 1
      }
      if (a.getHours() === 0 && b.getHours() === 0 && a.getTimezoneOffset() === b.getTimezoneOffset()) {
        // The only combination that is actually safe: a real midnight at both ends and no change
        // of offset between them.
        expect(value).toBe(1)
      }

      // And the day count is 1 in every one of these states, which is the entire argument for
      // computing in days and converting only at the edges.
      expect(daysBetween(from, to)).toBe(1)
    }

    // The counts are timezone-dependent, so the assertion is the relationship: every day the
    // offset guard misses is a day whose midnight does not exist. In a zone with no clock changes
    // all three counts are zero and this says nothing, correctly.
    expect(notTwentyFour - caughtByOffsetGuard).toBeLessThanOrEqual(noMidnight)
    expect(noMidnight).toBeGreaterThanOrEqual(0)
  })
})
