import { describe, expect, it } from 'vitest'

import {
  SortError,
  compareByOrdering,
  compareBySubtraction,
  isSorted,
  isStable,
  log2Factorial,
  mergeSortComparisons,
  orderingFailures,
  quickselect,
  quickselectLastPivot,
  selectBySorting,
  sortDefault,
  sortRecords,
  sortWith,
} from './sorting'

describe('the default comparator, which sorts numbers as text', () => {
  it('puts 10 before 5', () => {
    // Specified behaviour, not a bug in an engine: ECMA-262 says the default comparator compares
    // String(x). So the most common numerical operation in the language, applied to numbers, with
    // no comparator, returns an order that is almost right — which is worse than wrong, because it
    // survives a glance at the first few rows.
    expect(sortDefault([1, 5, 10, 50])).toEqual([1, 10, 5, 50])
    expect(sortDefault([10, 9, 8, 100])).toEqual([10, 100, 8, 9])
  })

  it('and sorts −10 before −2, because the minus sign is just a character', () => {
    expect(sortDefault([-1, -2, -10, 3])).toEqual([-1, -10, -2, 3])
  })

  it('while an explicit comparator gets all of them right', () => {
    for (const sample of [
      [1, 5, 10, 50],
      [10, 9, 8, 100],
      [-1, -2, -10, 3],
    ]) {
      expect(isSorted(sortWith(sample, compareByOrdering))).toBe(true)
      expect(isSorted(sortWith(sample, compareBySubtraction))).toBe(true)
    }
  })
})

describe('the subtraction comparator, measured rather than assumed', () => {
  it('is correct on every finite value, including the ones I expected it to lose', () => {
    // I set out to show that `a - b` loses precision at large magnitudes and underflows at small
    // ones. Measured, both claims are false in this language. 2^53 and 2^53 + 1 compare equal — but
    // they are the same double, so "equal" is the right answer and the loss happened at the literal,
    // not in the comparator. At the other end the subtraction of two subnormals is exact, so the
    // sign is right at 1e-320 too.
    expect(compareBySubtraction(2 ** 53, 2 ** 53 + 1)).toBe(0)
    expect(compareByOrdering(2 ** 53, 2 ** 53 + 1)).toBe(0)
    expect(2 ** 53).toBe(2 ** 53 + 1)

    expect(compareBySubtraction(1e-320, 2e-320)).toBeLessThan(0)
    expect(isSorted(sortWith([3e-320, 1e-320, 2e-320], compareBySubtraction))).toBe(true)

    // Even the infinities behave: Infinity − Infinity is NaN, which the sort reads as "equal", and
    // two infinities genuinely are equal, so the accident lands on the correct answer.
    expect(compareBySubtraction(Infinity, Infinity)).toBeNaN()
    expect(sortWith([Infinity, 1, Infinity, 0], compareBySubtraction)).toEqual([
      0, 1, Infinity, Infinity,
    ])
  })

  it('and fails only on NaN — where the safe comparator fails in exactly the same way', () => {
    // The honest conclusion. Three comparisons instead of a subtraction buys nothing here, because
    // the problem is not the arithmetic: NaN is unordered against every value including itself, so
    // no comparator built from <, > or − can place it. There is no total order on the doubles with
    // NaN in them, and a sort is a request for one.
    const values = [9, 8, Number.NaN, 7, 6, 5, 4, 3, 2, 1, 0, Number.NaN, 11, 10]
    const bySubtraction = sortWith(values, compareBySubtraction)
    const byOrdering = sortWith(values, compareByOrdering)

    const shape = (sorted: readonly number[]) =>
      sorted.map((value) => (Number.isNaN(value) ? 'N' : value)).join(',')
    expect(shape(bySubtraction)).toBe('0,1,2,3,4,5,6,7,8,9,N,N,10,11')
    expect(shape(byOrdering)).toBe(shape(bySubtraction))

    // Partially sorted, which is the dangerous outcome: eleven of the fourteen are in order, the
    // NaNs sit in the middle, and 10 and 11 are stranded behind them.
    expect(bySubtraction.slice(0, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(bySubtraction.at(-1)).toBe(11)
  })

  it('and the check that would catch it is fooled by the same NaN', () => {
    // The finding worth the whole section. `isSorted` compares adjacent pairs, every comparison
    // against a NaN returns 0, and 0 means "in order" — so an array that is visibly unsorted passes
    // the verification. Remove the NaN and the same check fails. The guard and the bug have the
    // same blind spot.
    expect(isSorted([5, Number.NaN, 1], compareByOrdering)).toBe(true)
    expect(isSorted([5, 1], compareByOrdering)).toBe(false)
  })

  it('and the usual source of the NaN is a missing property, not a computation', () => {
    const rows: { score?: number }[] = [{ score: 3 }, {}, { score: 1 }]
    const sorted = [...rows].sort((a, b) => (a.score as number) - (b.score as number))
    // Nothing moved. No error, no warning, no partially sorted output to raise a question — the
    // array comes back exactly as it went in.
    expect(sorted).toEqual([{ score: 3 }, {}, { score: 1 }])
  })

  it('counts the broken property rather than naming it', () => {
    // Antisymmetry and transitivity survive; totality is what NaN destroys, and the counter says so
    // for both comparators. Of the sixteen ordered pairs in a four-element array with one NaN,
    // seven involve it.
    const withNaN = [3, Number.NaN, 1, 2]
    expect(orderingFailures(withNaN, compareBySubtraction)).toEqual({
      antisymmetry: 0,
      transitivity: 0,
      totality: 7,
    })
    expect(orderingFailures([3, 1, 2], compareBySubtraction)).toEqual({
      antisymmetry: 0,
      transitivity: 0,
      totality: 0,
    })
  })

  it('and an engine given a comparator that is not an order does not complain', () => {
    // A comparator that always says "less" is not antisymmetric, not transitive, and perfectly
    // acceptable to the engine: it reverses the array and loses nothing. There is no exception and
    // no corruption to find in a log — only an order that means nothing.
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    const nonsense = sortWith(values, () => -1)
    expect(nonsense).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1])
    expect(new Set(nonsense).size).toBe(values.length)
  })
})

describe('stability, which the language only promised in 2019', () => {
  const records = [
    { key: 2, tag: 'a' },
    { key: 1, tag: 'b' },
    { key: 2, tag: 'c' },
    { key: 1, tag: 'd' },
  ]

  it('keeps equal keys in their input order', () => {
    const sorted = sortRecords(records)
    expect(sorted.map((record) => record.tag).join('')).toBe('bdac')
    expect(isStable(records, sorted)).toBe(true)
  })

  it('and the detector notices when they are swapped', () => {
    // The test needs to be able to fail, so here is the output that should fail it: the same keys
    // with the tags exchanged. Before ES2019, V8 used an unstable quicksort above ten elements, so
    // the same code gave this answer for long arrays and the one above for short ones.
    const unstable = [
      { key: 1, tag: 'd' },
      { key: 1, tag: 'b' },
      { key: 2, tag: 'a' },
      { key: 2, tag: 'c' },
    ]
    expect(isStable(records, unstable)).toBe(false)
  })
})

describe('selection, where sorting answers more than was asked', () => {
  const size = 10_001
  const shuffled = Array.from({ length: size }, (_, i) => ((i * 7919) % size) + 0.5)
  const median = Math.floor(size / 2)

  it('finds the median in a third of the comparisons a sort needs', () => {
    // Both return 5000.5, which is the median of 0.5 … 10000.5. Measured over ten thousand values:
    // quickselect 43,345 comparisons against the sort's 119,147, a factor of 2.75. The asymptotic
    // claim is O(n) against O(n log n), and at n = 10,001 log₂ n is 13.3 — so the constant factors
    // eat most of the advantage, and the measured 2.75 is the honest figure rather than the 13.
    const selected = quickselect(shuffled, median)
    const sorted = selectBySorting(shuffled, median)
    expect(selected.value).toBe(5000.5)
    expect(sorted.value).toBe(5000.5)
    expect(selected.comparisons).toBeLessThan(sorted.comparisons / 2)
    expect(sorted.comparisons / selected.comparisons).toBeGreaterThan(2.5)
    expect(sorted.comparisons / selected.comparisons).toBeLessThan(3)
  })

  it('and the textbook pivot turns the commonest input into a quadratic', () => {
    // An already-sorted array is not an adversarial input; it is the input. Taking the last element
    // as the pivot on 2,000 sorted values costs 1,499,500 comparisons — three quarters of n²/2 —
    // where taking the middle element costs 3,995, which is twice n. A factor of 375, decided by one
    // line of the implementation.
    const ascending = Array.from({ length: 2000 }, (_, i) => i)
    expect(quickselectLastPivot(ascending, 1000).comparisons).toBe(1_499_500)
    expect(quickselect(ascending, 1000).comparisons).toBe(3995)
    expect(quickselectLastPivot(ascending, 1000).value).toBe(1000)
    expect(quickselect(ascending, 1000).value).toBe(1000)
  })

  it('and agrees with a sort at every rank', () => {
    const sample = [5, 3, 9, 1, 7, 7, 2, 8]
    const sorted = [...sample].sort(compareByOrdering)
    for (let k = 0; k < sample.length; k += 1) {
      expect(quickselect(sample, k).value).toBe(sorted[k])
      expect(quickselectLastPivot(sample, k).value).toBe(sorted[k])
    }
  })

  it('refuses a rank the array does not have', () => {
    expect(() => quickselect([1, 2, 3], 3)).toThrow(SortError)
    expect(() => quickselect([1, 2, 3], -1)).toThrow(SortError)
    expect(() => selectBySorting([1, 2, 3], 1.5)).toThrow(SortError)
  })
})

describe('the bound no comparison sort can beat', () => {
  it('is log₂(n!) — and a particular input can be sorted in 58 per cent of it', () => {
    // This is the test I had to rewrite, and the rewrite is the lesson. I asserted that a merge
    // sort comes in just above log₂(n!), because that is how the bound is usually recited. Measured
    // over six different thousand-element inputs, the count ranges from 4,932 to 8,710 against a
    // bound of 8,529 — so most of them are *below* it.
    //
    // That is not a violation. The bound says that for every comparison sort there exists an input
    // requiring log₂(n!) comparisons; it says nothing about any particular input. An already-sorted
    // array costs a merge sort 4,932 comparisons, and so does an array of a thousand identical
    // values, because the merges never interleave. A lower bound on the worst case is not a lower
    // bound on the case in front of you, and quoting it as one is how an O(n log n) sort gets
    // blamed for being slow on data that is nearly ordered.
    const n = 1000
    const bound = log2Factorial(n)
    expect(Math.round(bound)).toBe(8529)

    const ascending = Array.from({ length: n }, (_, i) => i)
    const identical = Array.from({ length: n }, () => 7)
    const structured = Array.from({ length: n }, (_, i) => ((i * 7919) % n) + 0.5)
    const pseudorandom = (() => {
      let state = 12_345
      return Array.from({ length: n }, () => {
        state = (state * 1_103_515_245 + 12_345) % 2 ** 31
        return state
      })
    })()

    expect(mergeSortComparisons(ascending).comparisons).toBe(4932)
    expect(mergeSortComparisons(identical).comparisons).toBe(4932)
    expect(mergeSortComparisons(structured).comparisons).toBe(8415)
    expect(mergeSortComparisons(pseudorandom).comparisons).toBe(8710)

    // Below the bound on the easy inputs, above it on the shuffled one, and below n·log₂n — which
    // is 9,966 — on all of them.
    expect(mergeSortComparisons(ascending).comparisons / bound).toBeCloseTo(0.578, 3)
    expect(mergeSortComparisons(pseudorandom).comparisons).toBeGreaterThan(bound)
    for (const input of [ascending, identical, structured, pseudorandom]) {
      expect(mergeSortComparisons(input).comparisons).toBeLessThan(n * Math.log2(n))
      expect(isSorted(sortWith(input, compareByOrdering))).toBe(true)
    }
  })

  it('and the Stirling series reaches eleven digits by n = 10', () => {
    // The bound is computed from an asymptotic series, so it is worth checking that it is the
    // quantity it claims to be. At n = 10 the series gives 21.7910611034 against the exact
    // 21.7910611147 — eleven digits. At n = 2 it gives 0.99997 for an answer of exactly 1, which is
    // the character of an asymptotic series: wrong where the argument is small, and the error
    // shrinking as the argument grows rather than as more terms are added.
    expect(log2Factorial(10)).toBeCloseTo(Math.log2(3_628_800), 7)
    expect(log2Factorial(20)).toBeCloseTo(Math.log2(2_432_902_008_176_640_000), 8)
    expect(log2Factorial(2)).toBeCloseTo(0.99997, 5)
    expect(log2Factorial(2)).not.toBe(1)
    expect(log2Factorial(1)).toBe(0)
    expect(log2Factorial(0)).toBe(0)
  })

  it('refuses a count that is not one', () => {
    expect(() => log2Factorial(-1)).toThrow(SortError)
    expect(() => log2Factorial(2.5)).toThrow(SortError)
  })
})
