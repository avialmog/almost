import type { ReactNode } from 'react'

/**
 * The small pieces a lesson is built from.
 *
 * Deliberately few and deliberately plain. A teaching page needs a way to show a number, a way
 * to pull out a finding, and a way to offer a control — and almost nothing else. Every extra
 * component is another thing that can look slightly different on one page than another.
 */

/** A number computed on the page, with its label and an optional note about what it means. */
export function Readout({
  label,
  value,
  note,
}: {
  label: string
  value: ReactNode
  note?: ReactNode
}) {
  return (
    <div className="readout-item">
      <span className="readout-label">{label}</span>
      {/*
        The value is forced left-to-right. A number inside right-to-left prose is laid out by the
        bidirectional algorithm, which gets "-1.5e-8" wrong in a specific and confusing way: the
        leading minus is a neutral character and ends up on the other end, so the figure reads as
        "1.5e-8-". Stamping the direction on the element is the fix.
      */}
      <span className="readout-value" dir="ltr">
        {value}
      </span>
      {note ? <span className="readout-note">{note}</span> : null}
    </div>
  )
}

export function Readouts({ children }: { children: ReactNode }) {
  return <div className="readout">{children}</div>
}

/**
 * A finding: something a measurement contradicted.
 *
 * These are marked out rather than folded into the prose because they are the most useful thing
 * on the page. A statement that turned out to be wrong, with the number that showed it, teaches
 * more than the corrected statement alone — and it is honest about where the text comes from.
 */
export function Finding({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="finding">
      <h3>{title}</h3>
      {children}
    </aside>
  )
}

/** A labelled slider that reports its own value. */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  display,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  display?: string
  onChange: (value: number) => void
}) {
  return (
    <label className="control-field">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output>{display ?? value}</output>
    </label>
  )
}

/**
 * A row of mutually exclusive choices.
 *
 * Buttons with `aria-pressed` rather than radio inputs, because these switch what the page is
 * showing rather than filling in a form — and a reader using a screen reader is told the state
 * either way.
 */
export function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="control-field">
      <span id={`${label}-label`}>{label}</span>
      <div className="choices" role="group" aria-labelledby={`${label}-label`}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Controls({ children }: { children: ReactNode }) {
  return <div className="controls">{children}</div>
}

/** A plain table, for data that is not a chart: bit patterns, operation counts, digit strings. */
export function DataTable({
  caption,
  head,
  rows,
}: {
  caption?: string
  head: readonly ReactNode[]
  rows: readonly { key: string; cells: readonly ReactNode[]; numeric?: readonly boolean[] }[]
}) {
  return (
    <table className="data-table">
      {caption ? <caption>{caption}</caption> : null}
      <thead>
        <tr>
          {head.map((cell, index) => (
            <th key={index} scope="col">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            {row.cells.map((cell, index) => (
              <td key={index} className={row.numeric?.[index] ? 'numeric' : undefined}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** A monospace span that stays left-to-right inside right-to-left prose. */
export function Mono({ children }: { children: ReactNode }) {
  return (
    <code dir="ltr" translate="no">
      {children}
    </code>
  )
}
