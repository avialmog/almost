/**
 * Scales and axis ticks.
 *
 * The part of a chart that is actually arithmetic, and the part that goes wrong quietly. A
 * scale is a map from data to pixels; a tick generator has to pick round numbers in the data's
 * units, which is a different problem and the one with all the edge cases — an axis from 0 to
 * 0.0003, an axis from -7 to 7, an axis with every value equal, a log axis spanning nine
 * decades.
 *
 * Everything here is pure, so it is testable without a DOM, which is why it lives apart from
 * the component that draws with it.
 */

export type ScaleKind = 'linear' | 'log'

export interface Scale {
  kind: ScaleKind
  /** The data range this scale covers, after any padding. */
  domain: readonly [number, number]
  /** The pixel range, which may run downwards — a y axis usually does. */
  range: readonly [number, number]
  /** Data to pixels. */
  at: (value: number) => number
  /** Pixels back to data, for reading a pointer position. */
  invert: (pixel: number) => number
  /** Whether a value can be drawn at all: a log scale cannot show zero or a negative. */
  defined: (value: number) => boolean
}

export class ScaleError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ScaleError'
  }
}

/**
 * A linear scale.
 *
 * The degenerate case is the one worth writing down: when the domain has zero width every
 * value maps to the same pixel, and the naive formula divides by zero and paints NaN — which
 * in SVG means the path silently disappears. A constant series is a perfectly ordinary thing
 * to plot (a conserved quantity, a converged residual), so it is handled rather than rejected:
 * the value goes to the middle of the range.
 */
export function linearScale(
  domain: readonly [number, number],
  range: readonly [number, number],
): Scale {
  const [d0, d1] = domain
  const [r0, r1] = range
  const width = d1 - d0
  const at = (value: number) =>
    width === 0 ? (r0 + r1) / 2 : r0 + ((value - d0) / width) * (r1 - r0)
  const invert = (pixel: number) =>
    r1 === r0 ? d0 : d0 + ((pixel - r0) / (r1 - r0)) * width
  return { kind: 'linear', domain, range, at, invert, defined: Number.isFinite }
}

/**
 * A logarithmic scale, base 10.
 *
 * Needed far more often than it is offered, because most of this site's interesting quantities
 * are errors, and an error plotted linearly is a flat line along the axis with one spike at the
 * left. On a log axis the *order* of a method is visible as a slope, which is the whole point of
 * measuring it.
 *
 * Zero and negatives have no logarithm, so `defined` reports false for them and the drawing
 * code breaks the line there rather than clamping. Clamping would be the tempting fix and it
 * would be a lie — it draws a point where there is no point, at whatever floor the clamp chose.
 */
export function logScale(
  domain: readonly [number, number],
  range: readonly [number, number],
): Scale {
  const [d0, d1] = domain
  if (!(d0 > 0 && d1 > 0)) {
    throw new ScaleError(`a log scale needs a positive domain, got [${d0}, ${d1}]`)
  }
  const l0 = Math.log10(d0)
  const l1 = Math.log10(d1)
  const [r0, r1] = range
  const width = l1 - l0
  const at = (value: number) =>
    width === 0 ? (r0 + r1) / 2 : r0 + ((Math.log10(value) - l0) / width) * (r1 - r0)
  const invert = (pixel: number) =>
    10 ** (r1 === r0 ? l0 : l0 + ((pixel - r0) / (r1 - r0)) * width)
  return {
    kind: 'log',
    domain,
    range,
    at,
    invert,
    defined: (value: number) => Number.isFinite(value) && value > 0,
  }
}

export function makeScale(
  kind: ScaleKind,
  domain: readonly [number, number],
  range: readonly [number, number],
): Scale {
  return kind === 'log' ? logScale(domain, range) : linearScale(domain, range)
}

/**
 * The extent of some numbers, ignoring the ones that cannot be drawn.
 *
 * Returns undefined rather than [Infinity, -Infinity] when nothing is drawable, because
 * [Infinity, -Infinity] is what `Math.min`/`Math.max` of an empty list gives and it reaches the
 * scale as a domain that produces NaN everywhere. A missing extent is a case the caller has to
 * handle; a poisoned one is a case the caller does not notice.
 */
export function extent(
  values: readonly number[],
  predicate: (value: number) => boolean = Number.isFinite,
): [number, number] | undefined {
  let low = Number.POSITIVE_INFINITY
  let high = Number.NEGATIVE_INFINITY
  let any = false
  for (const value of values) {
    if (!predicate(value)) continue
    any = true
    if (value < low) low = value
    if (value > high) high = value
  }
  return any ? [low, high] : undefined
}

/**
 * Round a domain outwards to the nearest round numbers, so the axis ends on a tick.
 *
 * `includeZero` is the one that matters for honesty. A bar chart must include zero — a bar
 * whose baseline is 95 exaggerates every difference, which is the most common deceptive chart
 * there is. A line chart of a quantity that varies by a percent should *not* include zero, or
 * the variation it exists to show becomes invisible. So this is a parameter with a correct
 * answer per chart type rather than a default to be applied everywhere.
 */
export function niceDomain(
  domain: readonly [number, number],
  { count = 5, includeZero = false }: { count?: number; includeZero?: boolean } = {},
): [number, number] {
  let [low, high] = domain
  if (includeZero) {
    low = Math.min(low, 0)
    high = Math.max(high, 0)
  }
  if (low === high) {
    // A constant series. Give it a unit of room either side so the line is visible in the
    // middle of a box rather than drawn along one edge.
    const pad = low === 0 ? 1 : Math.abs(low) * 0.1
    return [low - pad, high + pad]
  }
  const step = tickStep(low, high, count)
  return [Math.floor(low / step) * step, Math.ceil(high / step) * step]
}

/**
 * Ten to a power, without the rounding error that `10 ** power` carries.
 *
 * Found by a failing test, and worth the detour. `10 ** -5` is computed through exponentials
 * and comes out as 0.000009999999999999999 — one ulp below the double that the literal `1e-5`
 * denotes. So an axis tick built as `10 ** power` is *not* the same number as the one the data
 * was written with, and a chart whose data contains exactly 1e-5 draws its point a hair off the
 * gridline that is supposed to mark it.
 *
 * Dividing instead fixes it: 1e5 is exactly representable, and IEEE division is correctly
 * rounded, so `1 / 1e5` is the nearest double to 1e-5 — which is what `1e-5` means.
 */
export function powerOfTen(power: number): number {
  if (power >= 0) return 10 ** power
  return 1 / 10 ** -power
}

/**
 * The step between ticks: a round number of the form 1, 2, 5 or 10 times a power of ten.
 *
 * The 1-2-5 sequence rather than anything cleverer because those are the numbers people add in
 * their heads. A tick step of 3 or 7 is arithmetically fine and makes a reader do division to
 * answer "what is halfway".
 *
 * The thresholds are the geometric means of the choices — √2, √10, √50 — rather than the
 * halfway points 1.5, 3 and 7 that look more natural. On a multiplicative sequence the
 * geometric mean is the midpoint: it is the value equally far from 1 and 2 *as a ratio*, which
 * is the sense in which a step of 1 and a step of 2 are equally wrong for a rough step of 1.41.
 * Using 3 instead of √10 puts a range of 12 asked for 4 ticks onto a step of 5 and gives three
 * ticks where seven were wanted, which is how this was noticed.
 */
export function tickStep(low: number, high: number, count = 5): number {
  return tickStepParts(low, high, count).step
}

/**
 * The step, kept in the two pieces it is made of.
 *
 * `nice` is 1, 2, 5 or 10 and `exponent` is a power of ten, and keeping them apart is what lets
 * the tick values be computed exactly — see `linearTicks`.
 */
export function tickStepParts(
  low: number,
  high: number,
  count = 5,
): { nice: number; exponent: number; step: number } {
  const rough = Math.abs(high - low) / Math.max(1, count)
  if (!(rough > 0)) return { nice: 1, exponent: 0, step: 1 }
  const exponent = Math.floor(Math.log10(rough))
  const normalised = rough / powerOfTen(exponent)
  const nice =
    normalised >= Math.sqrt(50) ? 10 : normalised >= Math.sqrt(10) ? 5 : normalised >= Math.SQRT2 ? 2 : 1
  return { nice, exponent, step: nice * powerOfTen(exponent) }
}

/**
 * Ticks for a linear axis, at round multiples of the step, inside the domain.
 *
 * Two float traps here, both found by a test rather than by reading the code.
 *
 * The first is the tick *values*. Multiplying the index by the step is already better than
 * accumulating it, and it is still not enough: with a step of 0.1, `3 * 0.1` is
 * 0.30000000000000004, which arrives on the axis as a label with seventeen digits. The fix is
 * to do the integer part of the multiplication in integers — index × nice, which is exact —
 * and only then apply the power of ten, as a single correctly-rounded division.
 *
 * The second is the *count*. `Math.floor(1 / 0.1)` is 9, not 10, because 0.1 is a shade above
 * one tenth so the quotient is a shade below ten. The last tick of the axis therefore goes
 * missing — on a 0-to-1 axis, the label "1" — which looks like a design choice rather than an
 * arithmetic accident. A relative tolerance in the floor and the ceiling fixes it.
 */
export function linearTicks(
  domain: readonly [number, number],
  count = 5,
): number[] {
  const [low, high] = domain[0] <= domain[1] ? domain : [domain[1], domain[0]]
  if (low === high) return [low]
  const { nice, exponent, step } = tickStepParts(low, high, count)
  const scale = powerOfTen(exponent)

  const first = Math.ceil(low / step - 1e-9)
  const last = Math.floor(high / step + 1e-9)
  const ticks: number[] = []
  for (let i = first; i <= last; i++) {
    const integer = i * nice
    const tick = exponent >= 0 ? integer * scale : integer / powerOfTen(-exponent)
    // Adding zero, which is not a no-op: it turns -0 into +0.
    //
    // The tolerance above means `Math.ceil(0 / 2 - 1e-9)` is `Math.ceil(-1e-9)`, and that is
    // negative zero rather than zero. It prints as "0" and compares equal to 0 with ==, so it
    // is invisible until something divides by it and gets -Infinity, or a test uses Object.is.
    // A tick of -0 on the x axis of a log-scaled chart is exactly that kind of silent wrong.
    ticks.push(tick + 0)
  }
  return ticks
}

/**
 * Ticks for a log axis: the powers of ten, thinned when there are too many.
 *
 * Over a wide range the decades themselves are the ticks. Over a narrow one — less than two
 * decades, which happens on a zoomed error plot — the decades alone give one or two labels and
 * the axis reads as blank, so the 2 and 5 subdivisions are added.
 */
export function logTicks(domain: readonly [number, number], count = 6): number[] {
  const [low, high] = domain[0] <= domain[1] ? domain : [domain[1], domain[0]]
  if (!(low > 0 && high > 0)) throw new ScaleError('log ticks need a positive domain')

  const first = Math.floor(Math.log10(low))
  const last = Math.ceil(Math.log10(high))
  const decades = last - first

  const inside = (value: number) => value >= low * (1 - 1e-12) && value <= high * (1 + 1e-12)

  if (decades <= 2) {
    const ticks: number[] = []
    for (let power = first; power <= last; power++) {
      for (const multiple of [1, 2, 5]) {
        const value = multiple * powerOfTen(power)
        if (inside(value)) ticks.push(value)
      }
    }
    return ticks
  }

  // One tick per decade, or every second/third decade when there are more decades than the
  // axis has room for labels.
  const stride = Math.max(1, Math.ceil(decades / count))
  const ticks: number[] = []
  for (let power = first; power <= last; power += stride) {
    const value = powerOfTen(power)
    if (inside(value)) ticks.push(value)
  }
  return ticks
}

export function ticksFor(scale: Scale, count = 5): number[] {
  return scale.kind === 'log' ? logTicks(scale.domain, count) : linearTicks(scale.domain, count)
}

/**
 * Format a tick label.
 *
 * Three jobs that look like one: keep the digits a reader needs, drop the ones they do not, and
 * never print 0.30000000000000004. The last is why this rounds to the step's own precision
 * rather than to a fixed number of decimals.
 */
export function formatTick(value: number, step: number, locale = 'en'): string {
  if (value === 0) return '0'
  const magnitude = Math.abs(value)

  // Powers of ten on a log axis read better as 10⁻⁶ than as 0.000001.
  if (magnitude !== 0 && (magnitude >= 1e5 || magnitude < 1e-3)) {
    const power = Math.log10(magnitude)
    if (Number.isInteger(power)) return superscriptPowerOfTen(power, value < 0)
    return value.toExponential(1)
  }

  const decimals = Math.max(0, -Math.floor(Math.log10(Math.abs(step))))
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: Math.min(20, decimals + 1),
  }).format(value)
}

const SUPERSCRIPTS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹']

/** 10⁻⁶ rather than 1e-6: the same information, read by more people without a pause. */
export function superscriptPowerOfTen(power: number, negative = false): string {
  const digits = Math.abs(power)
    .toString()
    .split('')
    .map((character) => SUPERSCRIPTS[Number(character)] ?? character)
    .join('')
  return `${negative ? '−' : ''}10${power < 0 ? '⁻' : ''}${digits}`
}

/**
 * Format a value for a tooltip or a table cell: enough digits to be useful, not all of them.
 *
 * A tooltip showing 0.6931471805599453 is showing off. Four significant digits is the amount a
 * reader can hold, and the table view carries the same number so nothing is hidden behind a
 * hover — the precision that matters lives in the code, not in the chart.
 */
export function formatValue(value: number, significant = 4, locale = 'en'): string {
  if (!Number.isFinite(value)) return value > 0 ? '∞' : Number.isNaN(value) ? '—' : '−∞'
  if (value === 0) return '0'
  const magnitude = Math.abs(value)
  if (magnitude >= 1e6 || magnitude < 1e-4) {
    return value.toExponential(Math.max(0, significant - 1)).replace('e', '×10^')
  }
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: significant }).format(value)
}
