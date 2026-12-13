/**
 * Dates, which are not numbers and are usually treated as though they were.
 *
 * Every other module here studies real arithmetic approximated by floating point. This one
 * studies arithmetic that is *exact* and still wrong, because the operations do not obey the laws
 * their notation implies:
 *
 *  - Adding a month is not associative. (31 Jan + 1 month) + 1 month is 28 February; 31 Jan +
 *    2 months is 31 March. Three days apart, from the same starting point, by the same total
 *    addition.
 *  - Subtracting two dates is not a subtraction. Days are not all 86,400 seconds long, and a
 *    difference computed by dividing milliseconds is off by one across a daylight-saving change.
 *  - A year is not 365 days, and the convention that says how long it is changes the interest on
 *    a loan by real money. There are at least four conventions in daily use and they disagree.
 *
 * The fix for all three is the same: convert to a count of whole days — the Julian Day Number —
 * do the arithmetic there, and convert back. A JDN is an integer, integers are associative, and
 * the only hard part is the conversion, which is a known closed form and is implemented here
 * rather than guessed at.
 */

export class DateError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DateError'
  }
}

export interface CivilDate {
  year: number
  /** 1 to 12. */
  month: number
  /** 1 to 31, and whatever the month actually has. */
  day: number
}

/**
 * The proleptic Gregorian leap rule: divisible by 4, except centuries, except multiples of 400.
 *
 * 1900 is not a leap year and 2000 is. Lotus 1-2-3 got 1900 wrong in 1983, Excel copied the bug
 * deliberately for compatibility in 1987, and it is still there: Excel's day 60 is 29 February
 * 1900, a date that did not exist. Every spreadsheet date before 1 March 1900 is off by one, and
 * every library that reads spreadsheet serial numbers has to decide whether to reproduce the bug.
 */
export function isLeapYear(year: number): boolean {
  if (!Number.isInteger(year)) throw new DateError('a year is a whole number')
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

/** How many days the given month has, in the given year. */
export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12)
    throw new DateError('a month is 1 through 12')
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month === 2 && isLeapYear(year)) return 29
  return lengths[month - 1]!
}

function validate(date: CivilDate): void {
  const { year, month, day } = date
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day))
    throw new DateError('a date is three whole numbers')
  if (month < 1 || month > 12) throw new DateError(`there is no month ${month}`)
  if (day < 1 || day > daysInMonth(year, month))
    throw new DateError(`there is no ${day} in month ${month} of ${year}`)
}

/**
 * The Julian Day Number of a civil date: a count of whole days on a continuous scale.
 *
 * Anchored by its two fixed points, both checked in the tests: 1 January 1970 is 2,440,588 and
 * 1 January 2000 is 2,451,545. Day zero is 25 November −4713 in astronomical year numbering,
 * which is 4714 BC; the tests assert that rather than this comment.
 *
 * Howard Hinnant's `days_from_civil`, which is the algorithm the C++ standard committee adopted,
 * expressed with an era of 400 years — the period over which the Gregorian calendar repeats
 * exactly, 146,097 days. It is exact for every year a double can hold as an integer, and it has
 * no loops, no tables and no special case for February: shifting the year to start in March puts
 * the variable-length month at the end, where it cannot disturb anything.
 */
export function toJulianDay(date: CivilDate): number {
  validate(date)
  const { month, day } = date
  const year = date.year - (month <= 2 ? 1 : 0)
  const era = Math.floor((year >= 0 ? year : year - 399) / 400)
  const yearOfEra = year - era * 400 // 0 … 399
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1 // 0 … 365
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear
  return era * 146_097 + dayOfEra - 719_468 + 2_440_588
}

/** The inverse: the civil date of a Julian Day Number. */
export function fromJulianDay(julianDay: number): CivilDate {
  if (!Number.isInteger(julianDay)) throw new DateError('a Julian Day Number is a whole number')
  const z = julianDay - 2_440_588 + 719_468
  const era = Math.floor((z >= 0 ? z : z - 146_096) / 146_097)
  const dayOfEra = z - era * 146_097 // 0 … 146096
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146_096)) / 365,
  )
  const year = yearOfEra + era * 400
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100))
  const mp = Math.floor((5 * dayOfYear + 2) / 153) // 0 … 11, March-based
  const day = dayOfYear - Math.floor((153 * mp + 2) / 5) + 1
  const month = mp + (mp < 10 ? 3 : -9)
  return { year: year + (month <= 2 ? 1 : 0), month, day }
}

/** The exact number of days between two dates: a subtraction of integers, and nothing else. */
export function daysBetween(from: CivilDate, to: CivilDate): number {
  return toJulianDay(to) - toJulianDay(from)
}

/**
 * The day of the week, 0 = Sunday.
 *
 * Falls out of the Julian Day Number for free, which is a small piece of evidence that the
 * conversion is the right thing to have built.
 */
export function dayOfWeek(date: CivilDate): number {
  return (((toJulianDay(date) + 1) % 7) + 7) % 7
}

/* -------------------------------------------------------------------------------------------
 * Month arithmetic
 * ---------------------------------------------------------------------------------------- */

/** What to do when the target month has no such day. */
export type ClampMode =
  /** 31 January + 1 month → 28 February. What almost every library does. */
  | 'clamp'
  /** 31 January + 1 month → 3 March. What a naive day-count overflow does. */
  | 'overflow'

/**
 * Add months to a date.
 *
 * There is no correct answer here, only a documented one. The operation is not associative under
 * either mode — that is a property of the calendar, not of the implementation — so the only thing
 * an implementation can do is be explicit, and the only thing a caller can do is never add months
 * twice when it meant to add them once.
 */
export function addMonths(date: CivilDate, months: number, mode: ClampMode = 'clamp'): CivilDate {
  validate(date)
  if (!Number.isInteger(months)) throw new DateError('a month count is a whole number')

  const total = date.year * 12 + (date.month - 1) + months
  const year = Math.floor(total / 12)
  const month = (((total % 12) + 12) % 12) + 1
  const limit = daysInMonth(year, month)

  if (date.day <= limit) return { year, month, day: date.day }
  if (mode === 'clamp') return { year, month, day: limit }
  return fromJulianDay(toJulianDay({ year, month, day: limit }) + (date.day - limit))
}

/** Add whole days. Always associative, always exactly what it says. */
export function addDays(date: CivilDate, days: number): CivilDate {
  if (!Number.isInteger(days)) throw new DateError('a day count is a whole number')
  return fromJulianDay(toJulianDay(date) + days)
}

/* -------------------------------------------------------------------------------------------
 * Day-count conventions
 * ---------------------------------------------------------------------------------------- */

/** The conventions that decide how much a year of interest is. */
export type DayCount =
  /** Actual days over 365. The simplest, and it makes a leap year pay 366/365 of a year. */
  | 'actual/365'
  /** Actual days over 360. The US money-market convention; a year pays 365/360 of a year. */
  | 'actual/360'
  /** Every month is 30 days and every year is 360. The bond convention, and it is not days. */
  | '30/360'
  /** Actual days over the actual length of the year. The only one that calls a year a year. */
  | 'actual/actual'

/**
 * The year fraction between two dates under a given convention.
 *
 * Four answers to "how much of a year is this", differing by up to one and a half per cent of the
 * interest on the period. None is more correct than the others — the convention is part of the
 * contract — and a system that quietly uses a different one from the contract is not slightly
 * inaccurate, it is in breach.
 */
export function yearFraction(from: CivilDate, to: CivilDate, convention: DayCount): number {
  validate(from)
  validate(to)
  switch (convention) {
    case 'actual/365':
      return daysBetween(from, to) / 365
    case 'actual/360':
      return daysBetween(from, to) / 360
    case '30/360': {
      // The 30/360 US rule: the day of month is capped at 30 on both ends, and a start on the 31st
      // drags the end with it. This is arithmetic on a calendar that does not exist.
      const d1 = Math.min(from.day, 30)
      const d2 = from.day >= 30 ? Math.min(to.day, 30) : to.day
      return ((to.year - from.year) * 360 + (to.month - from.month) * 30 + (d2 - d1)) / 360
    }
    case 'actual/actual': {
      // Split the span at each year boundary and divide each piece by that year's own length.
      let total = 0
      for (let year = from.year; year <= to.year; year += 1) {
        const start = year === from.year ? from : { year, month: 1, day: 1 }
        const end = year === to.year ? to : { year: year + 1, month: 1, day: 1 }
        total += daysBetween(start, end) / (isLeapYear(year) ? 366 : 365)
      }
      return total
    }
    default:
      throw new DateError(`unknown day-count convention: ${String(convention)}`)
  }
}

/**
 * The number of days between two dates computed the way most code computes it: milliseconds.
 *
 * Kept so the lesson can break it. `Date.UTC` is safe; the local-time constructor is not, because
 * a day that contains a daylight-saving change is 23 or 25 hours long, and dividing by 86,400,000
 * and flooring then loses or gains a day. This function takes the UTC route deliberately, so the
 * comparison against `daysBetween` isolates the convention rather than the time zone.
 */
export function daysBetweenByMilliseconds(from: CivilDate, to: CivilDate): number {
  const ms = Date.UTC(to.year, to.month - 1, to.day) - Date.UTC(from.year, from.month - 1, from.day)
  return ms / 86_400_000
}
