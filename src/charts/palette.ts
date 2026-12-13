/**
 * The series palette, as roles rather than colours.
 *
 * The hex values live in `tokens.css`; this module only knows the slot order and the rules
 * about it, so a component asks for "series 3" and gets whatever the current theme has in that
 * slot. Nothing here reads a colour out of the DOM — the chart sets `stroke: var(--series-3)`
 * and the browser resolves it, which is also how dark mode works without a re-render.
 */

/** How many categorical slots exist. There is no ninth, and that is a decision, not a gap. */
export const SERIES_SLOTS = 8

/**
 * The all-pairs cap.
 *
 * A line chart compares *neighbouring* colours — a reader follows one line and reads its key —
 * and the eight-slot order is chosen to keep every adjacent pair separable, including under the
 * common forms of colour blindness. A scatter plot is different: any two of its colours can end
 * up side by side, so every one of the 28 pairs has to be separable, and only the first three
 * slots clear that. Past three, a scatter has to become small multiples or fold its tail into
 * one "other" group.
 *
 * Both numbers were produced by running the palette through a validator rather than by looking
 * at it, which is the only reliable way to know. Worst adjacent separation is 11.8 in light and
 * 10.1 in dark against a target of 8; the first three slots reach 12.6 and 12.8 on all pairs.
 */
export const SCATTER_SLOTS = 3

export class PaletteError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PaletteError'
  }
}

/**
 * The CSS variable for a series slot, counted from zero.
 *
 * Throws past the eighth rather than wrapping. Cycling is the tempting behaviour and it is a
 * silent lie: two different series drawn in the same colour, in a chart whose whole claim is
 * that colour identifies the series. The caller has to decide what to do with a ninth, and the
 * answer is never "draw it in blue again".
 */
export function seriesColor(index: number): string {
  if (!Number.isInteger(index) || index < 0) {
    throw new PaletteError(`a series index must be a non-negative integer, got ${index}`)
  }
  if (index >= SERIES_SLOTS) {
    throw new PaletteError(
      `only ${SERIES_SLOTS} categorical slots exist and this is series ${index + 1}; ` +
        'fold the tail into one "other" series, or split the chart into small multiples — ' +
        'cycling the palette would give two series the same colour',
    )
  }
  return `var(--series-${index + 1})`
}

/** Every slot, in order. For a legend that lists the palette rather than a chart's own series. */
export function allSeriesColors(): string[] {
  return Array.from({ length: SERIES_SLOTS }, (_, index) => seriesColor(index))
}

/**
 * Whether a chart with this many series may use direct end-labels.
 *
 * Direct labels work because they are sparing. Past about four lines the labels at the right
 * edge start colliding, and nudging them apart detaches them from their lines and reads as
 * noise — so beyond four, identity goes through the legend and the table instead.
 */
export const DIRECT_LABEL_LIMIT = 4

export function mayDirectLabel(seriesCount: number): boolean {
  return seriesCount >= 1 && seriesCount <= DIRECT_LABEL_LIMIT
}

/**
 * Whether a legend is required.
 *
 * Two or more series: always, because colour-matching from memory is not an identity channel. A
 * single series: never — there is one colour, so the title already says what is plotted, and a
 * box with one swatch in it restates the title and costs space.
 */
export function needsLegend(seriesCount: number): boolean {
  return seriesCount >= 2
}
