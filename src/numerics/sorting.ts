/**
 * Sorting and selection, where the arithmetic is in the comparator.
 *
 * Every other module here is about the value a computation returns. This one is about an
 * *ordering*, which is a different kind of object: a comparator is a claim that three properties
 * hold — antisymmetry, transitivity, and totality — and a sort is only as correct as that claim.
 * Break it and nothing reports an error, because there is nothing to compare the output against.
 *
 * The three failures measured here:
 *
 *  - The default comparator in JavaScript sorts numbers as text, so 10 comes before 9. This is not
 *    a quirk; it is specified, and it is the single most common numerical bug in the language.
 *  - `(a, b) => a - b` is a subtraction, and subtractions overflow, lose precision, and return NaN.
 *    A comparator that returns NaN is read as "equal", and the sort silently does nothing.
 *  - Finding the median by sorting is O(n log n) for an answer that costs O(n). The interesting
 *    part is that the O(n) algorithm is slower in practice until n is large, and the crossover is
 *    worth measuring rather than assuming.
 */

export class SortError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SortError'
  }
}

/* -------------------------------------------------------------------------------------------
 * Comparators, and the claims they make
 * ---------------------------------------------------------------------------------------- */

/**
 * `Array.prototype.sort` with no comparator: every element is converted to a string.
 *
 * Specified behaviour, not an implementation detail — ECMA-262 says the default comparator
 * compares the UTF-16 code units of `String(x)`. So [1, 5, 10, 50] sorts to [1, 10, 5, 50], and a
 * list of prices or ids sorts into an order that looks almost right, which is worse than looking
 * wrong.
 */
export function sortDefault(values: readonly number[]): number[] {
  return [...values].sort()
}

/** The comparator everyone writes: a subtraction. Correct for ordinary numbers, and only those. */
export function compareBySubtraction(a: number, b: number): number {
  return a - b
}

/**
 * The comparator that cannot overflow, cannot round, and cannot return NaN for two real numbers.
 *
 * Three comparisons instead of one subtraction. The cost is a branch; the benefit is that it is a
 * total order on every finite double, including the ones a subtraction cannot distinguish.
 */
export function compareByOrdering(a: number, b: number): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

/** Sort with an explicit comparator. */
export function sortWith(
  values: readonly number[],
  compare: (a: number, b: number) => number,
): number[] {
  return [...values].sort(compare)
}

/**
 * Whether a comparator is a total order on the given values, checked by exhaustion.
 *
 * O(n³) for transitivity, so it is a test tool rather than a runtime guard — but it is the only
 * honest way to answer the question, and running it on a comparator before trusting it to sort a
 * million rows is a trade worth making.
 */
export function orderingFailures(
  values: readonly number[],
  compare: (a: number, b: number) => number,
): { antisymmetry: number; transitivity: number; totality: number } {
  let antisymmetry = 0
  let transitivity = 0
  let totality = 0

  for (const a of values) {
    for (const b of values) {
      const ab = compare(a, b)
      const ba = compare(b, a)
      if (Number.isNaN(ab)) totality += 1
      else if (Math.sign(ab) !== -Math.sign(ba)) antisymmetry += 1
    }
  }

  for (const a of values) {
    for (const b of values) {
      for (const c of values) {
        if (compare(a, b) <= 0 && compare(b, c) <= 0 && compare(a, c) > 0) transitivity += 1
      }
    }
  }

  return { antisymmetry, transitivity, totality }
}

/** Whether an array is sorted under a comparator — the only check that can be run on real output. */
export function isSorted(
  values: readonly number[],
  compare: (a: number, b: number) => number = compareByOrdering,
): boolean {
  for (let i = 1; i < values.length; i += 1) {
    if (compare(values[i - 1]!, values[i]!) > 0) return false
  }
  return true
}

/* -------------------------------------------------------------------------------------------
 * Stability
 * ---------------------------------------------------------------------------------------- */

/** A row with a sort key and an identity, so that equal keys can be told apart afterwards. */
export interface Tagged {
  readonly key: number
  readonly tag: string
}

/**
 * Sort records by key alone, and report whether equal keys kept their original order.
 *
 * `Array.prototype.sort` has been required to be stable since ES2019; before that V8 used an
 * unstable quicksort for arrays longer than 10, so the same code gave different answers on short
 * and long inputs. Code written against the old behaviour is still in production, and code written
 * against the new one does not say that it depends on it.
 */
export function sortRecords(records: readonly Tagged[]): Tagged[] {
  return [...records].sort((a, b) => compareByOrdering(a.key, b.key))
}

/** Whether records with equal keys appear in their input order. */
export function isStable(before: readonly Tagged[], after: readonly Tagged[]): boolean {
  const position = new Map(before.map((record, index) => [record.tag, index]))
  for (let i = 1; i < after.length; i += 1) {
    const previous = after[i - 1]!
    const current = after[i]!
    if (previous.key === current.key && position.get(previous.tag)! > position.get(current.tag)!) {
      return false
    }
  }
  return true
}

/* -------------------------------------------------------------------------------------------
 * Selection: the median without the sort
 * ---------------------------------------------------------------------------------------- */

export interface SelectionResult {
  /** The value at the requested rank. */
  value: number
  /** How many element comparisons it took to get there. */
  comparisons: number
}

/**
 * The k-th smallest element by Hoare's quickselect: partition, then recurse into one side only.
 *
 * Expected O(n), worst case O(n²) — and the worst case is not exotic. A pivot taken from the end
 * of an already-sorted array gives exactly the quadratic behaviour, which is why the pivot here is
 * the middle element rather than the last: the common input is the sorted one.
 */
export function quickselect(values: readonly number[], k: number): SelectionResult {
  if (!Number.isInteger(k) || k < 0 || k >= values.length) {
    throw new SortError(`there is no element of rank ${k} in ${values.length} values`)
  }

  const working = [...values]
  let comparisons = 0
  let low = 0
  let high = working.length - 1

  while (low < high) {
    const pivot = working[(low + high) >> 1]!
    let i = low
    let j = high
    while (i <= j) {
      for (;;) {
        comparisons += 1
        if (working[i]! >= pivot) break
        i += 1
      }
      for (;;) {
        comparisons += 1
        if (working[j]! <= pivot) break
        j -= 1
      }
      if (i <= j) {
        ;[working[i], working[j]] = [working[j]!, working[i]!]
        i += 1
        j -= 1
      }
    }
    if (k <= j) high = j
    else if (k >= i) low = i
    else break
  }

  return { value: working[k]!, comparisons }
}

/**
 * The same rank by sorting the whole array. Correct, and does more work than the question needs.
 *
 * Counted in comparisons so the two can be compared on something other than a clock: the engine's
 * sort is compiled and quickselect is not, so wall time measures the implementations and
 * comparison counts measure the algorithms.
 */
export function selectBySorting(values: readonly number[], k: number): SelectionResult {
  if (!Number.isInteger(k) || k < 0 || k >= values.length) {
    throw new SortError(`there is no element of rank ${k} in ${values.length} values`)
  }
  let comparisons = 0
  const sorted = [...values].sort((a, b) => {
    comparisons += 1
    return compareByOrdering(a, b)
  })
  return { value: sorted[k]!, comparisons }
}

/**
 * Quickselect's worst case, constructed: a sorted array and a pivot that is always an extreme.
 *
 * This variant takes the last element as its pivot, which is the version in most textbooks and the
 * version that turns a sorted input into n²/2 comparisons.
 */
export function quickselectLastPivot(values: readonly number[], k: number): SelectionResult {
  const working = [...values]
  let comparisons = 0
  let low = 0
  let high = working.length - 1

  while (low < high) {
    const pivot = working[high]!
    let store = low
    for (let i = low; i < high; i += 1) {
      comparisons += 1
      if (working[i]! < pivot) {
        ;[working[i], working[store]] = [working[store]!, working[i]!]
        store += 1
      }
    }
    ;[working[store], working[high]] = [working[high]!, working[store]!]
    if (store === k) break
    if (k < store) high = store - 1
    else low = store + 1
  }

  return { value: working[k]!, comparisons }
}

/* -------------------------------------------------------------------------------------------
 * What a sort cannot do faster than
 * ---------------------------------------------------------------------------------------- */

/** log₂(n!) by Stirling's series: the information-theoretic lower bound on comparison sorts. */
export function log2Factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new SortError('a count is a non-negative whole number')
  if (n < 2) return 0
  // lgamma via Stirling with the 1/(12n) and −1/(360n³) corrections; exact enough that the test can
  // check it against a direct product at small n.
  const logFactorial =
    n * Math.log(n) - n + 0.5 * Math.log(2 * Math.PI * n) + 1 / (12 * n) - 1 / (360 * n ** 3)
  return logFactorial / Math.LN2
}

/** Merge sort with a comparison counter, to compare the count against the bound. */
export function mergeSortComparisons(values: readonly number[]): SelectionResult {
  let comparisons = 0

  const merge = (left: number[], right: number[]): number[] => {
    const out: number[] = []
    let i = 0
    let j = 0
    while (i < left.length && j < right.length) {
      comparisons += 1
      if (left[i]! <= right[j]!) out.push(left[i++]!)
      else out.push(right[j++]!)
    }
    while (i < left.length) out.push(left[i++]!)
    while (j < right.length) out.push(right[j++]!)
    return out
  }

  const sort = (slice: number[]): number[] => {
    if (slice.length < 2) return slice
    const middle = slice.length >> 1
    return merge(sort(slice.slice(0, middle)), sort(slice.slice(middle)))
  }

  const sorted = sort([...values])
  return { value: sorted[0] ?? Number.NaN, comparisons }
}
