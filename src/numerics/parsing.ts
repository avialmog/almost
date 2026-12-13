/**
 * Reading a number from text, and writing it back.
 *
 * Every number that reaches a program from outside — a form, a CSV, a query string, an API — arrives
 * as text and is converted. This language offers four conversions that disagree with each other on
 * ordinary input, and none of them reports a failure the way a failure should be reported:
 *
 *   - `parseInt` reads a prefix and ignores the rest, so "12px" is 12 and "1e3" is 1;
 *   - `parseFloat` reads a longer prefix, so "1.2.3" is 1.2 and "1e" is 1;
 *   - `Number` demands the whole string and returns NaN otherwise — except that "" is 0;
 *   - the unary `+` is `Number` under another spelling, which is why it is not the safe one either.
 *
 * The honest conversion is none of these: it is a validation followed by a conversion, and that is
 * what `toNumber` here does. It is twelve lines, and the reason to write them is that every
 * shortcut above turns a malformed input into a plausible number.
 *
 * Writing is the same problem reversed. `toFixed` does not round the number you typed, because the
 * number you typed is not the number stored: 1.005 is really 1.0049999999999998934, so
 * `(1.005).toFixed(2)` is "1.00" and is correct. And a value written with `toFixed` does not
 * generally read back as itself, while `String` always does — measured below.
 */

export class ParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ParseError'
  }
}

/* -------------------------------------------------------------------------------------------
 * The four conversions
 * ---------------------------------------------------------------------------------------- */

export interface Conversions {
  /** `parseInt(text)` with no radix. */
  parseIntNoRadix: number
  /** `parseInt(text, 10)`, which is a different function, not a clarification. */
  parseIntBase10: number
  parseFloat: number
  /** `Number(text)`, which is also what unary `+` does. */
  number: number
}

/** All four conversions of one string, so they can be compared rather than described. */
export function convert(text: string): Conversions {
  return {
    parseIntNoRadix: Number.parseInt(text),
    parseIntBase10: Number.parseInt(text, 10),
    parseFloat: Number.parseFloat(text),
    number: Number(text),
  }
}

/** Whether all four conversions agree (NaN counting as agreeing with NaN). */
export function conversionsAgree(text: string): boolean {
  const { parseIntNoRadix, parseIntBase10, parseFloat, number } = convert(text)
  const same = (a: number, b: number) => (Number.isNaN(a) && Number.isNaN(b)) || a === b
  return same(parseIntNoRadix, parseIntBase10) && same(parseIntBase10, parseFloat) && same(parseFloat, number)
}

/**
 * The conversion to use: validate the whole string, then convert, or fail loudly.
 *
 * `Number` already rejects a malformed string — its one hole is that "" and "   " are 0, which is
 * how an empty form field becomes a zero quantity. Everything else here is about refusing input a
 * caller did not mean to allow: hex and binary literals, an exponent when an integer was wanted, a
 * value outside the safe integer range.
 */
export function toNumber(
  text: string,
  options: { allowExponent?: boolean; allowHex?: boolean } = {},
): number {
  if (typeof text !== 'string') throw new ParseError('a number must be read from a string')
  const trimmed = text.trim()
  if (trimmed === '') throw new ParseError('an empty string is not a number, and is not zero either')
  if (!options.allowHex && /^[+-]?0[xbo]/i.test(trimmed)) {
    throw new ParseError(`"${text}" is a radix literal, which is probably not what this field means`)
  }
  if (!options.allowExponent && /e/i.test(trimmed) && !/^[+-]?(infinity)$/i.test(trimmed)) {
    throw new ParseError(`"${text}" has an exponent`)
  }
  const value = Number(trimmed)
  if (Number.isNaN(value)) throw new ParseError(`"${text}" is not a number`)
  return value
}

/** The same, restricted to integers a double can still distinguish from their neighbours. */
export function toSafeInteger(text: string): number {
  const value = toNumber(text)
  if (!Number.isInteger(value)) throw new ParseError(`"${text}" is not an integer`)
  if (!Number.isSafeInteger(value)) throw new ParseError(`"${text}" is past the safe integer range`)
  return value
}

/**
 * What a non-string coerces to, which is the part nobody checks.
 *
 * `Number(null)` is 0 and `Number(undefined)` is NaN; `Number([])` is 0, `Number([5])` is 5 and
 * `Number([1, 2])` is NaN. A missing field and an empty array both become zero, which is how a
 * missing quantity becomes a free order.
 */
export function coerce(value: unknown): number {
  return Number(value)
}

/* -------------------------------------------------------------------------------------------
 * Writing
 * ---------------------------------------------------------------------------------------- */

/**
 * The exact decimal value of a double, to as many digits as it takes.
 *
 * `toPrecision(20)` is enough to see past the shortest representation — which is what shows that
 * 1.005 is 1.0049999999999998934 and that `toFixed(2)` giving "1.00" is correct rounding of the
 * value that is actually there.
 */
export function exactDecimal(value: number): string {
  if (!Number.isFinite(value)) return String(value)
  return value.toPrecision(20)
}

/** Whether a value survives a round trip through a given number of significant digits. */
export function roundTripsAt(value: number, digits: number): boolean {
  return Number(value.toPrecision(digits)) === value
}

/** Whether `String(value)` reads back as the same double. It always does; the test proves it. */
export function roundTripsAsString(value: number): boolean {
  return Number(String(value)) === value
}

/** Whether `toFixed(digits)` reads back as the same double. It almost never does. */
export function roundTripsAsFixed(value: number, digits: number): boolean {
  return Number(value.toFixed(digits)) === value
}

/** The smallest number of significant digits at which every double round-trips: 17. */
export const ROUND_TRIP_DIGITS = 17

/* -------------------------------------------------------------------------------------------
 * Money, which is where this stops being academic
 * ---------------------------------------------------------------------------------------- */

/**
 * Rounding to a number of decimals the way most code does it, and the way that is right.
 *
 * `Math.round(x * 100) / 100` is the common one and it fails for 1.005, because 1.005 · 100 is
 * 100.49999999999999. `toFixed` is correct rounding of the stored value, which means it also returns
 * "1.00" — the two agree, and both are "wrong" only against the decimal the user typed, which was
 * never in the program. The fix is not a better rounding function: it is to not have converted the
 * decimal to a double in the first place.
 */
export function roundToDecimals(value: number, decimals: number): { viaMultiply: number; viaFixed: number } {
  if (!Number.isInteger(decimals) || decimals < 0) throw new ParseError('decimals must be a non-negative integer')
  const scale = 10 ** decimals
  return {
    viaMultiply: Math.round(value * scale) / scale,
    viaFixed: Number(value.toFixed(decimals)),
  }
}

/* -------------------------------------------------------------------------------------------
 * JSON
 * ---------------------------------------------------------------------------------------- */

export interface JsonRoundTrip {
  /** What `JSON.stringify` produced. */
  written: string
  /** What reading it back gives. */
  read: unknown
  /** Whether the value survived. */
  survived: boolean
}

/**
 * A value through JSON, which is where Infinity and NaN quietly become null.
 *
 * `JSON.stringify(Infinity)` is the string "null", and so is `JSON.stringify(NaN)`. There is no
 * error and no warning: a failed computation serialises as an absent value, and the receiver cannot
 * tell it from a field that was never set. Large integers lose their last digits by the same
 * silence — `JSON.parse("9007199254740993")` is 9007199254740992.
 */
export function throughJson(value: number): JsonRoundTrip {
  const written = JSON.stringify(value)
  const read: unknown = JSON.parse(written)
  return { written, read, survived: Object.is(read, value) }
}

/** What `JSON.parse` makes of a numeric literal, which is a double like any other. */
export function parseJsonNumber(literal: string): number {
  const value: unknown = JSON.parse(literal)
  if (typeof value !== 'number') throw new ParseError(`${literal} is not a JSON number`)
  return value
}

/* -------------------------------------------------------------------------------------------
 * Locale
 * ---------------------------------------------------------------------------------------- */

/**
 * The same number written for two locales, and read back by a parser that knows neither.
 *
 * German writes 1.234,5 where English writes 1,234.5. `Number` rejects both, which is the honest
 * answer; `parseFloat` reads the German form as 1.234, which is the same number off by a factor of
 * a thousand. A number formatted for display and then read back is the most common way a thousands
 * separator becomes a decimal point.
 */
export function formatForLocale(value: number, locale: string): string {
  return value.toLocaleString(locale)
}

/** Reading a localised string back with each of the conversions, none of which is locale-aware. */
export function readLocalised(value: number, locale: string): Conversions & { text: string } {
  const text = formatForLocale(value, locale)
  return { text, ...convert(text) }
}
