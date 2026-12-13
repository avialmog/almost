import { describe, expect, it } from 'vitest'
import {
  ScaleError,
  extent,
  formatTick,
  formatValue,
  linearScale,
  linearTicks,
  logScale,
  logTicks,
  niceDomain,
  powerOfTen,
  superscriptPowerOfTen,
  tickStep,
  ticksFor,
} from './scale'

describe('the linear scale', () => {
  it('maps the domain onto the range', () => {
    const scale = linearScale([0, 10], [0, 100])
    expect(scale.at(0)).toBe(0)
    expect(scale.at(5)).toBe(50)
    expect(scale.at(10)).toBe(100)
  })

  it('runs downwards for a y axis without special handling', () => {
    // Pixel coordinates grow downwards and data grows upwards, so a y scale has a reversed
    // range. Worth a test because the alternative — negating inside the component — is the
    // standard way to end up with an upside-down chart that nobody notices until the data
    // happens to be monotonic.
    const scale = linearScale([0, 10], [200, 0])
    expect(scale.at(0)).toBe(200)
    expect(scale.at(10)).toBe(0)
    expect(scale.at(5)).toBe(100)
  })

  it('inverts, so a pointer position becomes a data value', () => {
    const scale = linearScale([-5, 15], [0, 400])
    for (const value of [-5, 0, 7.5, 15]) {
      expect(scale.invert(scale.at(value))).toBeCloseTo(value, 10)
    }
  })

  it('puts a constant series in the middle instead of painting NaN', () => {
    // The degenerate case. (value - d0) / (d1 - d0) is 0/0 for a flat series, and NaN in an
    // SVG path attribute makes the whole path vanish — a blank chart rather than an error,
    // which is the worst way for this to fail.
    const scale = linearScale([3, 3], [0, 200])
    expect(scale.at(3)).toBe(100)
    expect(Number.isNaN(scale.at(3))).toBe(false)
  })

  it('and extrapolates outside the domain rather than clamping', () => {
    // Deliberate: a point slightly outside a padded domain should be drawn slightly outside
    // the plot area and clipped by the SVG, not stacked up on the boundary where it would
    // read as a real value sitting exactly at the axis.
    //
    // And note the comparison: scale.at(11) is 110.00000000000001, because (11/10)*100 is not
    // 110 in binary. Harmless here — a hundredth of a billionth of a pixel — but it is the
    // reason nothing in a chart layer should ever compare a mapped coordinate for equality.
    const scale = linearScale([0, 10], [0, 100])
    expect(scale.at(-1)).toBeCloseTo(-10, 10)
    expect(scale.at(11)).toBeCloseTo(110, 10)
    expect(scale.at(11)).not.toBe(110)
  })
})

describe('the log scale', () => {
  it('maps each decade to an equal distance', () => {
    const scale = logScale([1, 1000], [0, 300])
    expect(scale.at(1)).toBeCloseTo(0, 10)
    expect(scale.at(10)).toBeCloseTo(100, 10)
    expect(scale.at(100)).toBeCloseTo(200, 10)
    expect(scale.at(1000)).toBeCloseTo(300, 10)
  })

  it('reports zero and negatives as undrawable rather than clamping them', () => {
    // The honest choice. A clamped zero draws a point at whatever floor the clamp picked,
    // which is a value the data does not contain. Reporting it as undefined lets the line
    // break there, which is what actually happened.
    const scale = logScale([1e-12, 1], [0, 300])
    expect(scale.defined(1e-9)).toBe(true)
    expect(scale.defined(0)).toBe(false)
    expect(scale.defined(-1)).toBe(false)
    expect(scale.defined(Number.NaN)).toBe(false)
  })

  it('refuses a domain it cannot represent, instead of returning NaNs', () => {
    expect(() => logScale([0, 10], [0, 100])).toThrow(ScaleError)
    expect(() => logScale([-1, 10], [0, 100])).toThrow(ScaleError)
  })

  it('inverts across nine decades', () => {
    const scale = logScale([1e-9, 1], [0, 450])
    for (const value of [1e-9, 1e-6, 1e-3, 1]) {
      expect(scale.invert(scale.at(value)) / value).toBeCloseTo(1, 8)
    }
  })

  it('is the scale on which a convergence order is a slope', () => {
    // The reason the log scale is here at all. A second-order method's error falls as h², so
    // on log-log axes the trace is a straight line of slope 2 — and the slope is readable off
    // the picture, which is the measurement the whole roots module is about.
    const hs = [1, 0.5, 0.25, 0.125]
    const errors = hs.map((h) => 3 * h ** 2)
    const x = logScale([0.1, 1], [0, 300])
    const y = logScale([0.01, 10], [300, 0])

    const slopes: number[] = []
    for (let i = 1; i < hs.length; i++) {
      const dx = x.at(hs[i]!) - x.at(hs[i - 1]!)
      const dy = y.at(errors[i]!) - y.at(errors[i - 1]!)
      slopes.push(dy / dx)
    }
    // Every consecutive pair gives the same slope: the trace really is straight.
    for (const slope of slopes) expect(slope).toBeCloseTo(slopes[0]!, 10)
  })
})

describe('extents', () => {
  it('finds the range of some numbers', () => {
    expect(extent([3, -1, 7, 0])).toEqual([-1, 7])
  })

  it('reports nothing rather than an inverted infinity when there is nothing to find', () => {
    // Math.min of an empty list is Infinity and Math.max is -Infinity, so the obvious
    // implementation returns [Infinity, -Infinity] — a domain that poisons every scale built
    // from it with NaN. Undefined forces the caller to decide what an empty chart looks like.
    expect(extent([])).toBeUndefined()
    expect(extent([Number.NaN, Number.POSITIVE_INFINITY])).toBeUndefined()
  })

  it('takes a predicate, so a log chart can ignore its undrawable points', () => {
    const positive = (value: number) => Number.isFinite(value) && value > 0
    expect(extent([0, -5, 2, 8], positive)).toEqual([2, 8])
  })
})

describe('tick steps', () => {
  it('picks 1, 2 or 5 times a power of ten', () => {
    // The whole 1-2-5 point: a reader can halve and double these in their head.
    expect(tickStep(0, 10, 5)).toBe(2)
    expect(tickStep(0, 100, 5)).toBe(20)
    expect(tickStep(0, 1, 5)).toBe(0.2)
    expect(tickStep(0, 50, 5)).toBe(10)
    expect(tickStep(0, 7, 5)).toBe(1)
  })

  it('works on tiny and enormous ranges alike', () => {
    expect(tickStep(0, 3e-7, 5)).toBeCloseTo(5e-8, 20)
    expect(tickStep(0, 4e9, 5)).toBe(1e9)
  })

  it('and survives a zero-width range', () => {
    expect(tickStep(5, 5, 5)).toBe(1)
    expect(Number.isFinite(tickStep(0, 0, 5))).toBe(true)
  })
})

describe('linear ticks', () => {
  it('lands on round numbers inside the domain', () => {
    expect(linearTicks([0, 10], 5)).toEqual([0, 2, 4, 6, 8, 10])
  })

  it('never produces 0.30000000000000004', () => {
    // Two bugs lived here, and a test caught both.
    //
    // Accumulating the step prints float noise on the axis, and multiplying the index by the
    // step — the obvious repair — still does: 3 * 0.1 is 0.30000000000000004. Only doing the
    // integer part in integers and then applying the power of ten gives the double that the
    // literal 0.3 denotes.
    //
    // And the last tick used to be missing, because Math.floor(1 / 0.1) is 9: 0.1 sits a shade
    // above a tenth, so the quotient sits a shade below ten. On a 0-to-1 axis that silently
    // dropped the label "1".
    const ticks = linearTicks([0, 1], 10)
    expect(ticks).toContain(0.3)
    expect(ticks[0]).toBe(0)
    expect(ticks.at(-1)).toBe(1)
    expect(ticks).toHaveLength(11)
    for (const tick of ticks) {
      expect(formatTick(tick, 0.1)).not.toMatch(/0{6}|9{6}/)
    }
  })

  it('handles a domain that straddles zero', () => {
    expect(linearTicks([-6, 6], 4)).toEqual([-6, -4, -2, 0, 2, 4, 6])
  })

  it('and a tick at zero is positive zero, which took a third attempt', () => {
    // The tolerance that fixed the missing last tick introduced this one: Math.ceil(0/2 - 1e-9)
    // is Math.ceil(-1e-9), which is -0. It prints as "0", compares equal to 0 with ==, and
    // survives JSON — so it is invisible until something divides by it and gets -Infinity.
    // Adding zero is the fix, and is not the no-op it looks like.
    const ticks = linearTicks([0, 10], 5)
    expect(Object.is(ticks[0], 0)).toBe(true)
    expect(Object.is(ticks[0], -0)).toBe(false)
    expect(1 / ticks[0]!).toBe(Number.POSITIVE_INFINITY)
  })

  it('and the 1-2-5 thresholds are geometric means, which is not a detail', () => {
    // A range of 12 asked for 4 ticks has a rough step of 3. With the halfway thresholds
    // 1.5 / 3 / 7 that rounds *up* to 5 and the axis gets three ticks instead of seven.
    // √2, √10 and √50 are the midpoints in the sense that matters for a multiplicative
    // sequence — equally far from each choice as a ratio — and 3 is below √10, so it rounds
    // down to 2. This test exists because the halfway version was written first.
    expect(tickStep(-6, 6, 4)).toBe(2)
    expect(tickStep(0, 7, 5)).toBe(1) // rough 1.4, just below √2.
    expect(tickStep(0, 7.5, 5)).toBe(2) // rough 1.5, just above it.
  })

  it('accepts a reversed domain', () => {
    expect(linearTicks([10, 0], 5)).toEqual([0, 2, 4, 6, 8, 10])
  })

  it('returns a single tick for a constant domain rather than looping forever', () => {
    expect(linearTicks([4, 4], 5)).toEqual([4])
  })
})

describe('log ticks', () => {
  it('uses one tick per decade over a wide range', () => {
    expect(logTicks([1e-6, 1], 6)).toEqual([1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1])
  })

  it('and its decades are the same doubles the data is written with', () => {
    // The finding that produced powerOfTen. `10 ** -5` goes through exponentials and lands on
    // 0.000009999999999999999 — one ulp below the double the literal 1e-5 denotes. A gridline
    // drawn there is a hair away from the data point it is supposed to mark, and every
    // comparison against the tick is off by one ulp.
    //
    // The division route is exact: 1e5 is representable and IEEE division is correctly
    // rounded, so 1 / 1e5 is the nearest double to 1e-5, which is what 1e-5 means.
    expect(10 ** -5).not.toBe(1e-5)
    expect(powerOfTen(-5)).toBe(1e-5)
    for (const power of [-12, -9, -5, -3, -1, 0, 3, 7]) {
      expect(powerOfTen(power)).toBe(Number(`1e${power}`))
    }
    expect(logTicks([1e-9, 1e-6], 6)).toEqual([1e-9, 1e-8, 1e-7, 1e-6])
  })

  it('thins the decades when there are more than the axis can label', () => {
    const ticks = logTicks([1e-16, 1], 6)
    expect(ticks.length).toBeLessThanOrEqual(7)
    expect(ticks[0]).toBeCloseTo(1e-16, 20)
    // Still evenly spaced in the exponent, so the axis stays readable.
    const powers = ticks.map((tick) => Math.round(Math.log10(tick)))
    const gaps = powers.slice(1).map((power, i) => power - powers[i]!)
    for (const gap of gaps) expect(gap).toBe(gaps[0])
  })

  it('subdivides when the range is narrow, so the axis is not nearly blank', () => {
    // 3 to 40 covers barely more than one decade. Decades alone would give a single tick at
    // 10, and an axis with one label is not an axis.
    const ticks = logTicks([3, 40], 6)
    expect(ticks.length).toBeGreaterThan(2)
    expect(ticks).toContain(5)
    expect(ticks).toContain(10)
    expect(ticks).toContain(20)
  })

  it('keeps every tick inside the domain', () => {
    for (const domain of [[1e-7, 3e-2], [2, 900], [0.5, 1.5]] as const) {
      for (const tick of logTicks(domain, 6)) {
        expect(tick).toBeGreaterThanOrEqual(domain[0] * (1 - 1e-9))
        expect(tick).toBeLessThanOrEqual(domain[1] * (1 + 1e-9))
      }
    }
  })

  it('refuses a domain with no logarithm', () => {
    expect(() => logTicks([0, 10])).toThrow(ScaleError)
  })
})

describe('nice domains', () => {
  it('rounds outwards so the axis ends on a tick', () => {
    expect(niceDomain([0.3, 9.1], { count: 5 })).toEqual([0, 10])
  })

  it('includes zero only when asked, because the right answer differs by chart type', () => {
    // A bar chart must include zero — a baseline of 95 exaggerates every difference and is
    // the most common deceptive chart there is. A line chart of a quantity varying by a
    // percent must not, or the variation it exists to show disappears.
    expect(niceDomain([95, 99], { count: 4, includeZero: true })[0]).toBe(0)
    expect(niceDomain([95, 99], { count: 4 })[0]).toBeGreaterThan(90)
  })

  it('gives a constant series room instead of drawing it along an edge', () => {
    const [low, high] = niceDomain([7, 7])
    expect(low).toBeLessThan(7)
    expect(high).toBeGreaterThan(7)
  })

  it('and handles a constant zero', () => {
    const [low, high] = niceDomain([0, 0])
    expect(low).toBe(-1)
    expect(high).toBe(1)
  })
})

describe('formatting', () => {
  it('prints powers of ten as powers of ten', () => {
    expect(superscriptPowerOfTen(-6)).toBe('10⁻⁶')
    expect(superscriptPowerOfTen(12)).toBe('10¹²')
    expect(formatTick(1e-9, 1e-9)).toBe('10⁻⁹')
  })

  it('prints ordinary numbers as ordinary numbers', () => {
    expect(formatTick(0, 1)).toBe('0')
    expect(formatTick(2, 1)).toBe('2')
    expect(formatTick(0.4, 0.2)).toBe('0.4')
    expect(formatTick(-3, 1)).toBe('-3')
  })

  it('keeps a tick label to the precision of its own step', () => {
    // A step of 0.25 wants two decimals; a step of 100 wants none. Fixing the decimals
    // instead gives either 0.00 on a coarse axis or 0 on a fine one.
    expect(formatTick(0.25, 0.25)).toBe('0.25')
    expect(formatTick(400, 100)).toBe('400')
  })

  it('shows four significant digits in a tooltip, not seventeen', () => {
    expect(formatValue(Math.LN2)).toBe('0.6931')
    expect(formatValue(1 / 3)).toBe('0.3333')
    expect(formatValue(1234.5678)).toBe('1,235')
  })

  it('and says plainly when a value is not a number', () => {
    // A tooltip reading "NaN" looks like a bug in the page. It is usually a true statement
    // about the data — a residual at a point the method could not reach — and saying so with
    // an em dash is both honest and calm.
    expect(formatValue(Number.NaN)).toBe('—')
    expect(formatValue(Number.POSITIVE_INFINITY)).toBe('∞')
    expect(formatValue(Number.NEGATIVE_INFINITY)).toBe('−∞')
  })

  it('and uses exponential form where a decimal would be unreadable', () => {
    expect(formatValue(2.5e-9)).toContain('×10^')
    expect(formatValue(0)).toBe('0')
  })
})

describe('ticksFor dispatches on the scale', () => {
  it('gives linear ticks for a linear scale and decades for a log one', () => {
    expect(ticksFor(linearScale([0, 10], [0, 100]), 5)).toEqual([0, 2, 4, 6, 8, 10])
    expect(ticksFor(logScale([1e-3, 1], [0, 100]), 5)).toEqual([1e-3, 1e-2, 1e-1, 1])
  })
})
