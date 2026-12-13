import { describe, expect, it } from 'vitest'

import {
  ParseError,
  ROUND_TRIP_DIGITS,
  coerce,
  conversionsAgree,
  convert,
  exactDecimal,
  formatForLocale,
  parseJsonNumber,
  readLocalised,
  roundToDecimals,
  roundTripsAsFixed,
  roundTripsAsString,
  roundTripsAt,
  throughJson,
  toNumber,
  toSafeInteger,
} from './parsing'

describe('four conversions that disagree about ordinary input', () => {
  it('read a prefix, a longer prefix, or the whole string', () => {
    // parseInt reads a prefix and discards the rest without a word; parseFloat reads a longer
    // prefix; Number demands all of it. None of them is wrong — they are three different functions
    // with names that suggest they are variations of one.
    expect(convert('12px')).toEqual({
      parseIntNoRadix: 12,
      parseIntBase10: 12,
      parseFloat: 12,
      number: Number.NaN,
    })
    expect(convert('1.2.3').parseFloat).toBe(1.2)
    expect(convert('1.2.3').number).toBeNaN()
    expect(convert('1e').parseFloat).toBe(1)
    expect(convert('1e').number).toBeNaN()
    expect(convert('1,000').parseFloat).toBe(1)
    expect(convert('1_000').parseFloat).toBe(1)
  })

  it('and "1e3" is a thousand to two of them and one to the other two', () => {
    // The row that breaks a CSV. Scientific notation is ordinary in exported data, and parseInt
    // reads the "1" and stops.
    const { parseIntNoRadix, parseFloat, number } = convert('1e3')
    expect(parseIntNoRadix).toBe(1)
    expect(parseFloat).toBe(1000)
    expect(number).toBe(1000)
  })

  it('and passing radix 10 changes the answer rather than clarifying it', () => {
    // "Always pass the radix" is the standard advice, and it is right — but not because the radix is
    // redundant. parseInt('0x10') is 16 and parseInt('0x10', 10) is 0: the two calls are different
    // functions of the same string, and neither reports that it ignored most of it.
    expect(convert('0x10').parseIntNoRadix).toBe(16)
    expect(convert('0x10').parseIntBase10).toBe(0)
    expect(convert('0x10').number).toBe(16)
    expect(convert('0b101').number).toBe(5)
    expect(convert('0o17').number).toBe(15)
    expect(convert('0b101').parseIntNoRadix).toBe(0)
  })

  it('and the empty string is zero to Number and NaN to the others', () => {
    // The one that reaches production. An untouched form field is "", Number("") is 0, and a
    // missing quantity has become a quantity of zero — which validates, stores and ships.
    expect(Number('')).toBe(0)
    expect(Number('   ')).toBe(0)
    expect(Number('\n\t')).toBe(0)
    expect(convert('').parseIntNoRadix).toBeNaN()
    expect(conversionsAgree('')).toBe(false)
    expect(conversionsAgree('42')).toBe(true)
    expect(conversionsAgree('1.5')).toBe(false)
  })

  it('and a non-string coerces without ever being parsed', () => {
    // Number(null) is 0 but Number(undefined) is NaN; an empty array is 0 and a one-element array is
    // its element. A missing field and an empty list both arrive as zero.
    expect(coerce(null)).toBe(0)
    expect(coerce(undefined)).toBeNaN()
    expect(coerce([])).toBe(0)
    expect(coerce([5])).toBe(5)
    expect(coerce([1, 2])).toBeNaN()
    expect(coerce(true)).toBe(1)
  })

  it('and parseInt of a small number reads its exponent as a digit', () => {
    // parseInt converts its argument to a string first. String(5e-7) is "5e-7", so parseInt returns
    // 5 — eight million times larger than the input, from a function given a number to begin with.
    expect(String(0.000_000_5)).toBe('5e-7')
    expect(Number.parseInt(String(0.000_000_5), 10)).toBe(5)
    expect(Number.parseInt(String(1e21), 10)).toBe(1)
  })
})

describe('the conversion to use instead', () => {
  it('validates first and fails loudly', () => {
    expect(toNumber('42')).toBe(42)
    expect(toNumber(' -3.5 ')).toBe(-3.5)
    expect(() => toNumber('')).toThrow(ParseError)
    expect(() => toNumber('   ')).toThrow(ParseError)
    expect(() => toNumber('12px')).toThrow(ParseError)
    expect(() => toNumber('0x10')).toThrow(ParseError)
    expect(toNumber('0x10', { allowHex: true })).toBe(16)
    expect(() => toNumber('1e3')).toThrow(ParseError)
    expect(toNumber('1e3', { allowExponent: true })).toBe(1000)
    expect(toNumber('Infinity')).toBe(Number.POSITIVE_INFINITY)
  })

  it('and refuses an integer a double cannot hold apart from its neighbour', () => {
    expect(toSafeInteger('9007199254740991')).toBe(2 ** 53 - 1)
    expect(() => toSafeInteger('9007199254740993')).toThrow(ParseError)
    expect(() => toSafeInteger('1.5')).toThrow(ParseError)
  })
})

describe('toFixed, which rounds the number that is there', () => {
  it('gives "1.00" for 1.005, and is right', () => {
    // Not a bug and not a rounding-mode choice: 1.005 is stored as 1.0049999999999998934, so
    // rounding it to two decimals is 1.00. The complaint "toFixed rounds down" is really the
    // complaint that the decimal typed in the source was never in the program.
    expect((1.005).toFixed(2)).toBe('1.00')
    expect(exactDecimal(1.005)).toBe('1.0049999999999998934')
    expect((8.575).toFixed(2)).toBe('8.57')
    expect(exactDecimal(8.575)).toBe('8.5749999999999992895')
    // And it rounds *up* wherever the stored value really is above the half, so there is no rule
    // like "always down" to work around: 1.55 is stored slightly high.
    expect((1.55).toFixed(1)).toBe('1.6')
    expect((1.45).toFixed(1)).toBe('1.4')
    expect((2.5).toFixed(0)).toBe('3')
  })

  it('and the multiply-and-round idiom fails on the same value, for the same reason', () => {
    // Math.round(x * 100) / 100 is the common hand-rolled version. 1.005 · 100 is 100.49999999999999,
    // so it rounds to 100 and the result is 1. Both routes agree, and the fix is neither of them.
    expect(1.005 * 100).toBe(100.499_999_999_999_99)
    expect(roundToDecimals(1.005, 2)).toEqual({ viaMultiply: 1, viaFixed: 1 })
    expect(roundToDecimals(1.235, 2).viaFixed).toBe(1.24)
    expect(() => roundToDecimals(1, -1)).toThrow(ParseError)
  })
})

describe('round trips, measured', () => {
  it('always survive String and never survive toFixed(6)', () => {
    // String produces the shortest decimal that reads back as the same double — which is a promise,
    // not a coincidence. toFixed(6) produces six decimals, which for a value with more information
    // than that is a lossy conversion every single time.
    let stringFailures = 0
    let fixedFailures = 0
    const generator = (() => {
      let state = 123_456_789
      return () => {
        state = (state * 1_103_515_245 + 12_345) % 2 ** 31
        return state / 2 ** 31
      }
    })()
    for (let i = 0; i < 20_000; i += 1) {
      const value = generator() * 1000
      if (!roundTripsAsString(value)) stringFailures += 1
      if (!roundTripsAsFixed(value, 6)) fixedFailures += 1
    }
    expect(stringFailures).toBe(0)
    expect(fixedFailures).toBe(20_000)
  })

  it('and need seventeen significant digits, not fifteen and not sixteen', () => {
    // Measured, because this is the number that gets quoted wrongly. A double carries about 15.95
    // decimal digits, and "about 15" is the figure in most places — but 16 digits loses roughly a
    // quarter of all values and 15 loses most of them. Seventeen is exact for every double there is.
    let at15 = 0
    let at16 = 0
    let at17 = 0
    const generator = (() => {
      let state = 987_654_321
      return () => {
        state = (state * 1_103_515_245 + 12_345) % 2 ** 31
        return state / 2 ** 31
      }
    })()
    for (let i = 0; i < 20_000; i += 1) {
      const value = generator() * 1_000_000
      if (!roundTripsAt(value, 15)) at15 += 1
      if (!roundTripsAt(value, 16)) at16 += 1
      if (!roundTripsAt(value, 17)) at17 += 1
    }
    expect(at17).toBe(0)
    expect(at16).toBeGreaterThan(1000)
    expect(at15).toBeGreaterThan(at16)
    expect(ROUND_TRIP_DIGITS).toBe(17)
  })
})

describe('JSON, where a failed computation becomes an absent field', () => {
  it('writes Infinity and NaN as null', () => {
    // No error and no warning. The receiver sees a null and cannot tell it from a field that was
    // never set — so a division by zero upstream arrives as missing data downstream.
    expect(JSON.stringify(Number.POSITIVE_INFINITY)).toBe('null')
    expect(JSON.stringify(Number.NaN)).toBe('null')
    expect(JSON.stringify({ a: Number.POSITIVE_INFINITY })).toBe('{"a":null}')
    expect(throughJson(Number.NaN)).toEqual({ written: 'null', read: null, survived: false })
    expect(throughJson(1.5)).toEqual({ written: '1.5', read: 1.5, survived: true })
  })

  it('and reads a large integer as a different integer', () => {
    expect(parseJsonNumber('9007199254740993')).toBe(9_007_199_254_740_992)
    expect(parseJsonNumber('1e400')).toBe(Number.POSITIVE_INFINITY)
    expect(parseJsonNumber('0.1') + parseJsonNumber('0.2')).toBe(0.300_000_000_000_000_04)
    expect(() => parseJsonNumber('"5"')).toThrow(ParseError)
  })
})

describe('locale, and a thousands separator that becomes a decimal point', () => {
  it('formats one number two ways and parses neither back', () => {
    expect(formatForLocale(1234.5, 'en-US')).toBe('1,234.5')
    expect(formatForLocale(1234.5, 'de-DE')).toBe('1.234,5')
    // Number refuses both, which is honest. parseFloat reads the German form as 1.234 — the right
    // digits, a thousand times too small, and no indication that anything happened.
    const german = readLocalised(1234.5, 'de-DE')
    expect(german.number).toBeNaN()
    expect(german.parseFloat).toBe(1.234)
    const english = readLocalised(1234.5, 'en-US')
    expect(english.number).toBeNaN()
    expect(english.parseFloat).toBe(1)
  })
})
