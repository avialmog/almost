import { describe, expect, it } from 'vitest'
import {
  BignumError,
  fromDigits,
  multiplicationCost,
  multiplyByFft,
  multiplyDecimalStrings,
  multiplyLong,
  multiplyPolynomials,
  roundingMargin,
  safeDigits,
  toDigits,
} from './bignum'

/** The reference: JavaScript's own exact big integers. */
const exactProduct = (a: string, b: string) => (BigInt(a) * BigInt(b)).toString()

describe('digits in and out', () => {
  it('round-trips decimal strings', () => {
    for (const value of ['0', '7', '1000', '123456789', '9'.repeat(50)]) {
      expect(fromDigits(toDigits(value))).toBe(value)
    }
  })

  it('stores them least significant first', () => {
    expect(toDigits('1234')).toEqual([4, 3, 2, 1])
  })

  it('regroups into a larger base', () => {
    expect(toDigits('1234567', 1000)).toEqual([567, 234, 1])
    expect(fromDigits([567, 234, 1], 1000)).toBe('1234567')
  })

  it('refuses something that is not a number', () => {
    expect(() => toDigits('12a4')).toThrow(BignumError)
    expect(() => toDigits('-5')).toThrow(BignumError)
    expect(() => toDigits('')).toThrow(BignumError)
  })
})

describe('the transform multiplies exactly, not approximately', () => {
  it('matches BigInt on small products', () => {
    for (const [a, b] of [
      ['12', '34'],
      ['999', '999'],
      ['1000', '1000'],
      ['123456', '654321'],
      ['7', '1'],
    ]) {
      expect(multiplyDecimalStrings(a!, b!)).toBe(exactProduct(a!, b!))
    }
  })

  it('matches BigInt on hundred-digit products', () => {
    const a = '9'.repeat(100)
    const b = '1234567890'.repeat(10)
    expect(multiplyDecimalStrings(a, b)).toBe(exactProduct(a, b))
  })

  it('matches BigInt on a batch of random products', () => {
    let seed = 99
    const digit = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return String(Math.floor((seed / 2 ** 31) * 10))
    }
    for (let trial = 0; trial < 30; trial++) {
      const lengthA = 1 + ((trial * 7) % 60)
      const lengthB = 1 + ((trial * 11) % 60)
      let a = Array.from({ length: lengthA }, digit).join('')
      let b = Array.from({ length: lengthB }, digit).join('')
      a = a.replace(/^0+(?=\d)/, '')
      b = b.replace(/^0+(?=\d)/, '')
      expect(multiplyDecimalStrings(a, b), `${a} × ${b}`).toBe(exactProduct(a, b))
    }
  })

  it('agrees with long multiplication, digit for digit', () => {
    const a = toDigits('98765432109876543210')
    const b = toDigits('12345678901234567890')
    expect(multiplyByFft(a, b)).toEqual(multiplyLong(a, b))
  })

  it('agrees with long multiplication in a packed base too', () => {
    const a = toDigits('98765432109876543210', 1000)
    const b = toDigits('12345678901234567890', 1000)
    expect(fromDigits(multiplyByFft(a, b, 1000), 1000)).toBe(
      exactProduct('98765432109876543210', '12345678901234567890'),
    )
  })

  it('handles multiplication by zero and one', () => {
    expect(multiplyDecimalStrings('0', '12345')).toBe('0')
    expect(multiplyDecimalStrings('12345', '1')).toBe('12345')
  })

  it('and the exactness is recovered by rounding, with margin to spare', () => {
    const a = toDigits('9'.repeat(200))
    const b = toDigits('9'.repeat(200))
    const { worst, exact } = roundingMargin(a, b)
    expect(exact).toBe(true)
    // The convolution coefficients come out within a small fraction of an integer, so
    // Math.round lands on the exact value rather than near it.
    expect(worst).toBeLessThan(0.01)
  })
})

describe('the limit of the method, computed rather than hoped for', () => {
  it('shrinks as the base grows: a faster base is a smaller safe size', () => {
    const base10 = safeDigits(10)
    const base1000 = safeDigits(1000)
    const base100000 = safeDigits(100000)
    expect(base10).toBeGreaterThan(base1000)
    expect(base1000).toBeGreaterThan(base100000)
    // Base 10 is safe well past any size this page will compute.
    expect(base10).toBeGreaterThan(1e6)
  })

  it('refuses a product too large for its base instead of returning a wrong one', () => {
    // Base 100,000 packs five digits per coefficient and is exactly roundable only for
    // short numbers. Asked for a long one, it says so.
    const limit = safeDigits(100000)
    const long = Array.from({ length: limit * 4 }, () => 99999)
    expect(() => multiplyByFft(long, long, 100000)).toThrow(BignumError)
  })

  it('and the refusal is not over-cautious: just inside the limit, it is exact', () => {
    const a = toDigits('1234567890'.repeat(3), 100000)
    const b = toDigits('9876543210'.repeat(3), 100000)
    expect(fromDigits(multiplyByFft(a, b, 100000), 100000)).toBe(
      exactProduct('1234567890'.repeat(3), '9876543210'.repeat(3)),
    )
  })

  it('can be told to skip the check, and then the answer can be wrong', () => {
    // The point of the check, demonstrated. With a base far past its exact range and the
    // guard turned off, the product is close to right and not right — which is the silent
    // failure the guard exists to prevent.
    const base = 2 ** 20
    const size = 4096
    const a = Array.from({ length: size }, () => base - 1)
    const b = Array.from({ length: size }, () => base - 1)
    const { exact } = roundingMargin(a, b)
    expect(exact).toBe(false)

    expect(() => multiplyByFft(a, b, base)).toThrow(BignumError)
    expect(() => multiplyByFft(a, b, base, { checkExactness: false })).not.toThrow()
  })

  it('and random digits of the same length come out right, which is what makes it dangerous', () => {
    // Found while porting this module to C#, and it changes how the failure should be thought
    // about. Same base, same length, sixteen times over the stated limit — with random digits
    // instead of all ones short of the base, the product is *exactly* correct, and the rounding
    // margin is nowhere near the half that would break it.
    //
    // The bound is a worst case and the worst case is every digit at its maximum, which makes
    // every convolution coefficient as large as it can be at once. Random coefficients average
    // about a third of that and their errors do not line up, so a test suite that multiplies
    // random numbers will never find this failure however large it goes. The guard has to come
    // from the arithmetic, because measurement will not supply it.
    const base = 2 ** 20
    const size = 1024
    let state = 77
    const digits = Array.from({ length: size }, () => {
      state = (state * 1103515245 + 12345) % 2 ** 31
      return Math.floor((state / 2 ** 31) * base)
    })
    digits[size - 1] = Math.max(1, digits[size - 1]!)

    const margin = roundingMargin(digits, digits)
    expect(margin.exact).toBe(true)
    expect(margin.worst).toBeLessThan(0.2)

    // Verified against BigInt, which does no rounding: reconstruct both numbers from their
    // digits and compare the products exactly.
    const asBigInt = (coefficients: readonly number[]) => {
      const big = BigInt(base)
      let value = 0n
      for (let i = coefficients.length - 1; i >= 0; i--) {
        value = value * big + BigInt(coefficients[i]!)
      }
      return value
    }
    const product = multiplyByFft(digits, digits, base, { checkExactness: false })
    const truth = asBigInt(digits)
    expect(asBigInt(product)).toBe(truth * truth)
  })
})

describe('polynomials, which is the same operation without the carrying', () => {
  it('multiplies two polynomials', () => {
    // (1 + 2x + 3x²)(4 + 5x) = 4 + 13x + 22x² + 15x³
    const product = multiplyPolynomials([1, 2, 3], [4, 5]).map((value) => Math.round(value))
    expect(product).toEqual([4, 13, 22, 15])
  })

  it('returns exactly the right number of coefficients', () => {
    expect(multiplyPolynomials([1, 1, 1], [1, 1])).toHaveLength(4)
    expect(multiplyPolynomials([1], [1])).toHaveLength(1)
  })

  it('agrees with the direct double sum', () => {
    const a = [3, -1, 4, 1, -5]
    const b = [9, 2, -6, 5]
    const direct = Array.from({ length: a.length + b.length - 1 }, () => 0)
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) direct[i + j]! += a[i]! * b[j]!
    }
    const byTransform = multiplyPolynomials(a, b)
    for (let i = 0; i < direct.length; i++) expect(byTransform[i]!).toBeCloseTo(direct[i]!, 9)
  })

  it('handles negative coefficients, which the integer version cannot', () => {
    const product = multiplyPolynomials([1, -1], [1, 1]).map((value) => Math.round(value))
    expect(product).toEqual([1, 0, -1]) // (x - 1)(x + 1) = x² - 1, written low-first
  })
})

describe('the crossover, which is where the method starts earning its keep', () => {
  it('long multiplication is cheaper for small numbers', () => {
    const small = multiplicationCost(8)
    expect(small.long).toBeLessThan(small.transform)
  })

  it('and far more expensive for large ones', () => {
    // At a hundred thousand digits: 1.0e10 digit products against 1.4e7 butterflies, a
    // factor of about 690. At a million digits the factor is nearer six thousand — the gap
    // widens with every digit, which is why this is the method and not an optimisation.
    const large = multiplicationCost(100000)
    expect(large.transform).toBeLessThan(large.long / 500)
    const huge = multiplicationCost(1000000)
    expect(huge.long / huge.transform).toBeGreaterThan(large.long / large.transform)
    expect(huge.long / huge.transform).toBeGreaterThan(4000)
  })

  it('crosses over somewhere in the low hundreds of digits', () => {
    let crossover = 1
    while (
      crossover < 1e6 &&
      multiplicationCost(crossover).long < multiplicationCost(crossover).transform
    ) {
      crossover += 1
    }
    expect(crossover).toBeGreaterThan(30)
    expect(crossover).toBeLessThan(500)
  })

  it('and long multiplication still gives the same answer, just slower', () => {
    const a = toDigits('8'.repeat(120))
    const b = toDigits('3'.repeat(120))
    expect(fromDigits(multiplyLong(a, b))).toBe(exactProduct('8'.repeat(120), '3'.repeat(120)))
  })
})
