import { describe, expect, it } from 'vitest'
import { prepare, type Series } from './LineChart'
import { PaletteError, mayDirectLabel, needsLegend, seriesColor } from './palette'

const range = { left: 60, right: 660, top: 10, bottom: 280 }

const prepared = (series: readonly Series[], options: Partial<Parameters<typeof prepare>[1]> = {}) =>
  prepare(series, {
    xScale: 'linear',
    yScale: 'linear',
    includeZero: false,
    range,
    ...options,
  })

describe('preparing the paths', () => {
  it('draws one path for a continuous series', () => {
    const result = prepared([
      { name: 'error', points: [{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: 8 }] },
    ])
    expect(result).toBeDefined()
    expect(result!.drawn[0]!.segments).toHaveLength(1)
    expect(result!.drawn[0]!.segments[0]).toMatch(/^M/)
  })

  it('breaks the line where a point cannot be drawn, rather than jumping the gap', () => {
    // A line drawn across a gap asserts data that is not there. Two paths say "measured here,
    // measured there, nothing in between", which is the truth.
    const result = prepared(
      [
        {
          name: 'residual',
          points: [
            { x: 1, y: 1e-3 },
            { x: 2, y: 1e-6 },
            { x: 3, y: 0 }, // No logarithm: the method reached exactly zero.
            { x: 4, y: 1e-9 },
            { x: 5, y: 1e-12 },
          ],
        },
      ],
      { yScale: 'log' },
    )
    expect(result!.drawn[0]!.segments).toHaveLength(2)
  })

  it('and a single drawable point either side of a gap draws no stub', () => {
    // A one-point path is an invisible zero-length line that still costs a DOM node, and an
    // M with no L is a path the browser renders as nothing. Dropping it keeps the SVG honest
    // about what is actually drawn.
    const result = prepared(
      [
        {
          name: 'spiky',
          points: [
            { x: 1, y: 5 },
            { x: 2, y: 0 },
            { x: 3, y: 7 },
            { x: 4, y: 0 },
          ],
        },
      ],
      { yScale: 'log' },
    )
    expect(result!.drawn[0]!.segments).toHaveLength(0)
  })

  it('returns nothing when there is nothing drawable, instead of an empty chart frame', () => {
    expect(prepared([])).toBeUndefined()
    expect(prepared([{ name: 'all zero', points: [{ x: 1, y: 0 }] }], { yScale: 'log' })).toBeUndefined()
    expect(prepared([{ name: 'nan', points: [{ x: 1, y: Number.NaN }] }])).toBeUndefined()
  })

  it('shares one sorted x list across every series', () => {
    // The crosshair reports every series at one x, so the x positions have to be a single
    // sorted list rather than per-series. Unsorted input is normal — a trace recorded by an
    // adaptive method arrives in time order, which is sorted, but a comparison chart stitches
    // several together.
    const result = prepared([
      { name: 'a', points: [{ x: 3, y: 1 }, { x: 1, y: 2 }] },
      { name: 'b', points: [{ x: 2, y: 3 }, { x: 1, y: 4 }] },
    ])
    expect(result!.xs).toEqual([1, 2, 3])
  })

  it('and indexes each series against that list, with holes where it has no point', () => {
    const result = prepared([
      { name: 'dense', points: [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }] },
      { name: 'sparse', points: [{ x: 1, y: 9 }, { x: 3, y: 7 }] },
    ])
    const sparse = result!.drawn[1]!
    expect(sparse.at[0]?.y).toBe(9)
    expect(sparse.at[1]).toBeUndefined() // No point at x = 2.
    expect(sparse.at[2]?.y).toBe(7)
  })

  it('takes palette slots in order unless a series pins its own', () => {
    // Pinning matters when a filter can hide a series: colour follows the entity, never its
    // position in the surviving list. Without pinned slots, hiding the first series repaints
    // every other one, and a reader who learned "orange is RK4" is now reading a lie.
    const unpinned = prepared([
      { name: 'first', points: [{ x: 1, y: 1 }] },
      { name: 'second', points: [{ x: 1, y: 2 }, { x: 2, y: 3 }] },
    ])
    expect(unpinned!.drawn[0]!.color).toBe('var(--series-1)')
    expect(unpinned!.drawn[1]!.color).toBe('var(--series-2)')

    const pinned = prepared([
      { name: 'second only', points: [{ x: 1, y: 2 }, { x: 2, y: 3 }], slot: 1 },
    ])
    expect(pinned!.drawn[0]!.color).toBe('var(--series-2)')
  })

  it('remembers each series last drawable point, for the end label', () => {
    const result = prepared(
      [
        {
          name: 'decaying',
          points: [
            { x: 1, y: 1 },
            { x: 2, y: 0.5 },
            { x: 3, y: 0 }, // Undrawable on a log axis, so not the last *drawable* point.
          ],
        },
      ],
      { yScale: 'log' },
    )
    expect(result!.drawn[0]!.last?.x).toBe(2)
  })
})

describe('the axis domains', () => {
  it('rounds a linear axis outwards to round numbers', () => {
    const result = prepared([{ name: 'a', points: [{ x: 0.3, y: 2.7 }, { x: 9.1, y: 41 }] }])
    expect(result!.x.domain).toEqual([0, 10])
    expect(result!.y.domain[0]).toBeLessThanOrEqual(2.7)
    expect(result!.y.domain[1]).toBeGreaterThanOrEqual(41)
  })

  it('and leaves a log axis exactly on its data', () => {
    // Niceing a log domain is the wrong instinct: the round number on a log scale is the
    // decade, so padding [1e-14, 1] out to the enclosing decades gives [1e-14, 10] and throws
    // away a fifteenth of the width on a decade with nothing in it.
    const result = prepared(
      [{ name: 'error', points: [{ x: 1, y: 1e-14 }, { x: 2, y: 1 }] }],
      { yScale: 'log' },
    )
    expect(result!.y.domain).toEqual([1e-14, 1])
  })

  it('includes zero only when asked', () => {
    const points = [{ x: 1, y: 95 }, { x: 2, y: 99 }]
    expect(prepared([{ name: 'a', points }])!.y.domain[0]).toBeGreaterThan(90)
    expect(
      prepared([{ name: 'a', points }], { includeZero: true })!.y.domain[0],
    ).toBe(0)
  })

  it('ignores undrawable points when working out the domain', () => {
    // A zero in the data must not drag a log domain down to zero, and a NaN must not make the
    // whole domain NaN — which is what Math.min over the raw values would do.
    const result = prepared(
      [
        {
          name: 'mixed',
          points: [
            { x: 1, y: 1e-6 },
            { x: 2, y: 0 },
            { x: 3, y: Number.NaN },
            { x: 4, y: 1e-3 },
          ],
        },
      ],
      { yScale: 'log' },
    )
    expect(result!.y.domain).toEqual([1e-6, 1e-3])
  })

  it('maps the y range downwards, so larger values sit higher', () => {
    const result = prepared([{ name: 'a', points: [{ x: 0, y: 0 }, { x: 1, y: 10 }] }])
    expect(result!.y.at(result!.y.domain[0])).toBeGreaterThan(result!.y.at(result!.y.domain[1]))
  })
})

describe('the palette rules', () => {
  it('names slots as CSS variables, so dark mode needs no re-render', () => {
    expect(seriesColor(0)).toBe('var(--series-1)')
    expect(seriesColor(7)).toBe('var(--series-8)')
  })

  it('refuses a ninth series instead of cycling back to blue', () => {
    // Cycling is the default in most chart libraries and it is a silent lie: two series the
    // same colour, in a chart whose entire identity channel is colour. There is no safe ninth
    // hue beside these eight, so the caller has to choose — fold the tail into one group, or
    // split into small multiples.
    expect(() => seriesColor(8)).toThrow(PaletteError)
    expect(() => seriesColor(-1)).toThrow(PaletteError)
    expect(() => seriesColor(1.5)).toThrow(PaletteError)

    const message = (() => {
      try {
        seriesColor(8)
        return ''
      } catch (error) {
        return (error as Error).message
      }
    })()
    expect(message).toContain('small multiples')
  })

  it('requires a legend for two series and forbids one for a single series', () => {
    expect(needsLegend(1)).toBe(false)
    expect(needsLegend(2)).toBe(true)
    expect(needsLegend(8)).toBe(true)
  })

  it('allows direct end-labels up to four series and not past', () => {
    // Past four, end labels at the right edge start colliding, and nudging them apart detaches
    // them from their lines. The legend takes over.
    expect(mayDirectLabel(1)).toBe(true)
    expect(mayDirectLabel(4)).toBe(true)
    expect(mayDirectLabel(5)).toBe(false)
    expect(mayDirectLabel(0)).toBe(false)
  })
})

describe('the path strings themselves', () => {
  it('start with a move and continue with lines', () => {
    const result = prepared([
      { name: 'a', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 4 }] },
    ])
    const path = result!.drawn[0]!.segments[0]!
    expect(path.startsWith('M')).toBe(true)
    expect(path.split('L')).toHaveLength(3)
  })

  it('and carry no more precision than a pixel can show', () => {
    // Two decimals of a pixel. Full double precision in a path attribute is about four times
    // the bytes for a difference no display can render — and it makes the markup unreadable
    // when something does go wrong.
    const result = prepared([
      { name: 'a', points: [{ x: 1 / 3, y: 1 / 7 }, { x: 2 / 3, y: 2 / 7 }] },
    ])
    for (const number of result!.drawn[0]!.segments[0]!.match(/-?\d+\.?\d*/g) ?? []) {
      const decimals = number.split('.')[1]?.length ?? 0
      expect(decimals).toBeLessThanOrEqual(2)
    }
  })
})
