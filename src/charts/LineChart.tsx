import { useId, useMemo, useRef, useState } from 'react'
import {
  DIRECT_LABEL_LIMIT,
  mayDirectLabel,
  needsLegend,
  seriesColor,
} from './palette'
import {
  type Scale,
  type ScaleKind,
  extent,
  formatTick,
  formatValue,
  makeScale,
  niceDomain,
  tickStep,
  ticksFor,
} from './scale'
import './chart.css'

export interface Point {
  x: number
  y: number
}

export interface Series {
  name: string
  points: readonly Point[]
  /**
   * Which palette slot to use. Left out, series take slots in the order they are given.
   *
   * Worth setting by hand in one case: when a filter can remove a series. Colour follows the
   * entity, never its position in the surviving list, so a chart whose series can disappear has
   * to pin its slots or the remaining lines repaint themselves when one is hidden.
   */
  slot?: number
  /** Drawn as a dashed reference line rather than a data series: an exact answer, a target. */
  reference?: boolean
}

export interface LineChartProps {
  title: string
  subtitle?: string
  series: readonly Series[]
  xLabel?: string
  yLabel?: string
  xScale?: ScaleKind
  yScale?: ScaleKind
  /** Include zero on the y axis. False by default: see `niceDomain` for why this is a choice. */
  includeZero?: boolean
  height?: number
  /** Locale for number formatting, so 1,234 and 1.234 come out right. */
  locale?: string
  /** Text for the table-view toggle and the table's own headers. */
  labels?: Partial<ChartLabels>
}

export interface ChartLabels {
  showTable: string
  hideTable: string
  tableCaption: string
  seriesColumn: string
  noData: string
  undrawable: string
}

const DEFAULT_LABELS: ChartLabels = {
  showTable: 'Show the numbers',
  hideTable: 'Hide the numbers',
  tableCaption: 'The plotted values',
  seriesColumn: 'Series',
  noData: 'Nothing to plot',
  undrawable: 'off scale',
}

const MARGIN = { top: 8, right: 76, bottom: 44, left: 64 }

/**
 * A line chart, in SVG, with its table view attached.
 *
 * The table is not an extra. Four of the eight light-mode series colours sit below a 3:1
 * contrast ratio against a white surface, which is allowed only on the condition that every
 * value is also reachable without seeing the colours — so the toggle below the chart is part of
 * the palette's licence rather than a feature. It also happens to be the thing a reader who
 * wants to check an exact figure actually uses.
 *
 * Three further decisions worth naming:
 *
 * The plot is always left-to-right, even on the Hebrew side of the site. Increasing x to the
 * right is a mathematical convention rather than a reading direction, and mirroring an axis so
 * that time runs backwards would make every graph in every textbook unreadable against this
 * one. The prose around it mirrors; the plot does not.
 *
 * A point a log scale cannot show — a zero, a negative, a NaN — breaks the line rather than
 * being clamped to the axis. Clamping draws a value the data does not contain, at whatever
 * floor the clamp picked. The table view marks those points, so they are visible rather than
 * merely absent.
 *
 * The crosshair snaps to the nearest x and reports every series at once, because a reader aims
 * at a position on the axis, not at a two-pixel line.
 */
export function LineChart({
  title,
  subtitle,
  series,
  xLabel,
  yLabel,
  xScale = 'linear',
  yScale = 'linear',
  includeZero = false,
  height = 320,
  locale = 'en',
  labels,
}: LineChartProps) {
  const text = { ...DEFAULT_LABELS, ...labels }
  const id = useId()
  const [showTable, setShowTable] = useState(false)
  const [hover, setHover] = useState<number | undefined>(undefined)
  const frame = useRef<SVGSVGElement | null>(null)
  const width = 720

  const plot = {
    left: MARGIN.left,
    right: width - MARGIN.right,
    top: MARGIN.top,
    bottom: height - MARGIN.bottom,
  }

  const prepared = useMemo(
    () =>
      prepare(series, {
        xScale,
        yScale,
        includeZero,
        range: plot,
      }),
    [series, xScale, yScale, includeZero, plot.left, plot.right, plot.top, plot.bottom],
  )

  if (!prepared) {
    return (
      <figure className="chart" dir="ltr">
        <figcaption className="chart-caption">
          <h3 className="chart-title">{title}</h3>
          {subtitle ? <p className="chart-subtitle">{subtitle}</p> : null}
        </figcaption>
        <p className="chart-empty">{text.noData}</p>
      </figure>
    )
  }

  const { x, y, xs, drawn } = prepared
  const xStep = tickStep(x.domain[0], x.domain[1], 5)
  const yStep = tickStep(y.domain[0], y.domain[1], 5)
  const xTicks = ticksFor(x, 5)
  const yTicks = ticksFor(y, 5)

  const hovered = hover !== undefined ? xs[hover] : undefined

  function pointerToIndex(event: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) {
    const svg = frame.current
    if (!svg) return
    const box = svg.getBoundingClientRect()
    // The SVG is scaled by CSS, so a client coordinate has to come back through the viewBox
    // before it means anything in plot units. Using event.offsetX directly is the usual bug
    // and it is invisible until the chart is displayed at a size other than its intrinsic one.
    const scaled = ((event.clientX - box.left) / box.width) * width
    const value = x.invert(scaled)
    let best = 0
    let bestDistance = Number.POSITIVE_INFINITY
    for (let i = 0; i < xs.length; i++) {
      const distance = Math.abs(xs[i]! - value)
      if (distance < bestDistance) {
        bestDistance = distance
        best = i
      }
    }
    setHover(best)
  }

  return (
    <figure className="chart" dir="ltr">
      <figcaption className="chart-caption">
        <h3 className="chart-title">{title}</h3>
        {subtitle ? <p className="chart-subtitle">{subtitle}</p> : null}
      </figcaption>

      {needsLegend(drawn.length) ? (
        <ul className="chart-legend">
          {drawn.map((entry) => (
            <li key={entry.name} className="chart-legend-item">
              <span
                className={entry.reference ? 'chart-key chart-key-reference' : 'chart-key'}
                style={{ background: entry.color }}
                aria-hidden="true"
              />
              {entry.name}
            </li>
          ))}
        </ul>
      ) : null}

      <svg
        ref={frame}
        className="chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby={`${id}-title`}
        onPointerMove={pointerToIndex}
        onPointerLeave={() => setHover(undefined)}
      >
        <title id={`${id}-title`}>{subtitle ? `${title}. ${subtitle}` : title}</title>

        {/* Gridlines first, so every mark sits on top of them. */}
        <g className="chart-grid">
          {yTicks.map((tick) => (
            <line
              key={`y${tick}`}
              x1={plot.left}
              x2={plot.right}
              y1={y.at(tick)}
              y2={y.at(tick)}
            />
          ))}
        </g>

        <g className="chart-axis">
          <line x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} />
          <line x1={plot.left} x2={plot.left} y1={plot.top} y2={plot.bottom} />
        </g>

        <g className="chart-tick-labels">
          {xTicks.map((tick) => (
            <text key={`xt${tick}`} x={x.at(tick)} y={plot.bottom + 18} textAnchor="middle">
              {formatTick(tick, xStep, locale)}
            </text>
          ))}
          {yTicks.map((tick) => (
            <text
              key={`yt${tick}`}
              x={plot.left - 10}
              y={y.at(tick) + 4}
              textAnchor="end"
            >
              {formatTick(tick, yStep, locale)}
            </text>
          ))}
        </g>

        {xLabel ? (
          <text
            className="chart-axis-title"
            x={(plot.left + plot.right) / 2}
            y={height - 6}
            textAnchor="middle"
          >
            {xLabel}
          </text>
        ) : null}
        {yLabel ? (
          <text
            className="chart-axis-title"
            x={0}
            y={0}
            textAnchor="middle"
            transform={`translate(14 ${(plot.top + plot.bottom) / 2}) rotate(-90)`}
          >
            {yLabel}
          </text>
        ) : null}

        {hovered !== undefined ? (
          <line
            className="chart-crosshair"
            x1={x.at(hovered)}
            x2={x.at(hovered)}
            y1={plot.top}
            y2={plot.bottom}
          />
        ) : null}

        {drawn.map((entry) => (
          <g key={entry.name}>
            {entry.segments.map((segment, index) => (
              <path
                key={index}
                className={entry.reference ? 'chart-line chart-line-reference' : 'chart-line'}
                d={segment}
                stroke={entry.color}
                fill="none"
              />
            ))}
          </g>
        ))}

        {/* End markers and direct labels, above the lines so the surface ring works. */}
        {mayDirectLabel(drawn.length)
          ? drawn.map((entry) =>
              entry.last ? (
                <g key={`end${entry.name}`}>
                  <circle
                    className="chart-end-dot"
                    cx={entry.last.px}
                    cy={entry.last.py}
                    r={4}
                    fill={entry.color}
                  />
                  <text
                    className="chart-end-label"
                    x={entry.last.px + 10}
                    y={entry.last.py + 4}
                  >
                    {entry.name}
                  </text>
                </g>
              ) : null,
            )
          : null}

        {hover !== undefined
          ? drawn.map((entry) => {
              const point = entry.at[hover]
              return point ? (
                <circle
                  key={`hv${entry.name}`}
                  className="chart-hover-dot"
                  cx={point.px}
                  cy={point.py}
                  r={4}
                  fill={entry.color}
                />
              ) : null
            })
          : null}
      </svg>

      {hover !== undefined && hovered !== undefined ? (
        <div className="chart-tooltip" role="status">
          <span className="chart-tooltip-x">
            {xLabel ? `${xLabel} ` : ''}
            {formatValue(hovered, 4, locale)}
          </span>
          <ul>
            {drawn.map((entry) => (
              <li key={`tt${entry.name}`}>
                <span
                  className="chart-tooltip-key"
                  style={{ background: entry.color }}
                  aria-hidden="true"
                />
                <span className="chart-tooltip-value">
                  {entry.at[hover]
                    ? formatValue(entry.at[hover]!.y, 4, locale)
                    : text.undrawable}
                </span>
                <span className="chart-tooltip-name">{entry.name}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="chart-actions">
        <button type="button" className="chart-toggle" onClick={() => setShowTable(!showTable)}>
          {showTable ? text.hideTable : text.showTable}
        </button>
      </div>

      {showTable ? (
        <ChartTable
          xs={xs}
          xLabel={xLabel ?? 'x'}
          drawn={drawn}
          caption={text.tableCaption}
          undrawable={text.undrawable}
          locale={locale}
        />
      ) : null}
    </figure>
  )
}

interface DrawnPoint {
  x: number
  y: number
  px: number
  py: number
}

interface DrawnSeries {
  name: string
  color: string
  reference: boolean
  segments: string[]
  /** Indexed by position in the shared x list, so the crosshair can look a series up. */
  at: (DrawnPoint | undefined)[]
  last: DrawnPoint | undefined
}

interface Prepared {
  x: Scale
  y: Scale
  xs: number[]
  drawn: DrawnSeries[]
}

/**
 * Turn series into paths.
 *
 * Separated from the component so it can be tested without rendering anything, which matters
 * because the interesting behaviour is here: which points are drawable, where the line breaks,
 * and what the shared x list is.
 */
export function prepare(
  series: readonly Series[],
  {
    xScale,
    yScale,
    includeZero,
    range,
  }: {
    xScale: ScaleKind
    yScale: ScaleKind
    includeZero: boolean
    range: { left: number; right: number; top: number; bottom: number }
  },
): Prepared | undefined {
  const xDrawable = xScale === 'log' ? positive : Number.isFinite
  const yDrawable = yScale === 'log' ? positive : Number.isFinite

  const everyX: number[] = []
  for (const entry of series) {
    for (const point of entry.points) {
      if (xDrawable(point.x) && yDrawable(point.y)) everyX.push(point.x)
    }
  }
  const allY: number[] = []
  for (const entry of series) {
    for (const point of entry.points) {
      if (xDrawable(point.x) && yDrawable(point.y)) allY.push(point.y)
    }
  }

  const xExtent = extent(everyX, xDrawable)
  const yExtent = extent(allY, yDrawable)
  if (!xExtent || !yExtent) return undefined

  // A log axis is never "niced" outwards to a round number: on a log scale the round number is
  // the decade, and padding a domain of [1e-14, 1] out to [1e-15, 10] wastes a fifth of the
  // width on empty space.
  const xDomain = xScale === 'log' ? xExtent : niceDomain(xExtent, { count: 5 })
  const yDomain =
    yScale === 'log' ? yExtent : niceDomain(yExtent, { count: 5, includeZero })

  const x = makeScale(xScale, xDomain, [range.left, range.right])
  const y = makeScale(yScale, yDomain, [range.bottom, range.top])

  const xs = [...new Set(everyX)].sort((a, b) => a - b)
  const index = new Map(xs.map((value, i) => [value, i]))

  const drawn = series.map((entry, position) => {
    const slot = entry.slot ?? position
    const color = seriesColor(slot)
    const at: (DrawnPoint | undefined)[] = xs.map(() => undefined)

    const segments: string[] = []
    let current: string[] = []
    let last: DrawnPoint | undefined
    for (const point of entry.points) {
      if (!xDrawable(point.x) || !yDrawable(point.y)) {
        // The break. A line that jumps a gap implies data across it.
        if (current.length > 1) segments.push(current.join(' '))
        current = []
        continue
      }
      const px = x.at(point.x)
      const py = y.at(point.y)
      const drawnPoint: DrawnPoint = { x: point.x, y: point.y, px, py }
      last = drawnPoint
      const slotIndex = index.get(point.x)
      if (slotIndex !== undefined) at[slotIndex] = drawnPoint
      current.push(`${current.length === 0 ? 'M' : 'L'}${round(px)} ${round(py)}`)
    }
    if (current.length > 1) segments.push(current.join(' '))

    return {
      name: entry.name,
      color,
      reference: entry.reference ?? false,
      segments,
      at,
      last,
    }
  })

  return { x, y, xs, drawn }
}

function positive(value: number): boolean {
  return Number.isFinite(value) && value > 0
}

/** Two decimals of a pixel. More is wasted bytes; fewer is a visibly kinked line. */
function round(value: number): number {
  return Math.round(value * 100) / 100
}

function ChartTable({
  xs,
  xLabel,
  drawn,
  caption,
  undrawable,
  locale,
}: {
  xs: readonly number[]
  xLabel: string
  drawn: readonly DrawnSeries[]
  caption: string
  undrawable: string
  locale: string
}) {
  return (
    <div className="chart-table-wrap">
      <table className="chart-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{xLabel}</th>
            {drawn.map((entry) => (
              <th key={entry.name} scope="col">
                <span
                  className="chart-key"
                  style={{ background: entry.color }}
                  aria-hidden="true"
                />
                {entry.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {xs.map((value, i) => (
            <tr key={value}>
              <th scope="row">{formatValue(value, 4, locale)}</th>
              {drawn.map((entry) => (
                <td key={entry.name}>
                  {entry.at[i] ? formatValue(entry.at[i]!.y, 6, locale) : undrawable}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export { DIRECT_LABEL_LIMIT }
