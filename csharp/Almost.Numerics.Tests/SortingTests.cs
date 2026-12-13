using Xunit;

namespace Almost.Numerics.Tests;

public class SortingTests
{
    private static readonly double[] NanSample = [9, 8, double.NaN, 7, 6, 5, 4, 3, 2, 1, 0, double.NaN, 11, 10];

    [Fact]
    public void ThisLanguageGivesNaNAPlaceInTheOrderAndJavaScriptDoesNot()
    {
        // The TypeScript lesson's central claim is that there is no total order on the doubles that
        // contain NaN, so no comparator can sort them. C# simply decided: for comparison purposes
        // NaN is below negative infinity, and two NaNs are equal.
        Assert.Equal(-1, Sorting.CompareByDefault(double.NaN, double.NegativeInfinity));
        Assert.Equal(0, Sorting.CompareByDefault(double.NaN, double.NaN));
        Assert.Equal(0, double.NaN.CompareTo(double.NaN));

        // So the sort works, and the result is total: NaNs first, then everything in order.
        var sorted = Sorting.SortDefault(NanSample);
        Assert.True(double.IsNaN(sorted[0]));
        Assert.True(double.IsNaN(sorted[1]));
        Assert.Equal([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], sorted[2..]);
        Assert.True(Sorting.IsSorted(sorted, Sorting.CompareByDefault));
    }

    [Fact]
    public void AtThePriceOfTheLanguageDisagreeingWithItself()
    {
        // What the decision costs. Equals and == give different answers for the same pair, because
        // one implements the total order and the other implements IEEE-754. JavaScript has one rule,
        // consistently applied, which makes sorting impossible; C# has two sound rules, which make
        // sorting work and equality ambiguous.
        var nan = double.NaN;
        Assert.True(nan.Equals(double.NaN));
        Assert.False(nan == double.NaN);
        Assert.Contains(double.NaN, NanSample);
        Assert.DoesNotContain(true, NanSample.Select(value => value == double.NaN));

        // Which reaches further than it looks: a dictionary or a HashSet uses Equals, so a NaN key
        // can be found, while any `if (x == key)` written beside it cannot.
        var set = new HashSet<double>(NanSample);
        Assert.Contains(double.NaN, set);
    }

    [Fact]
    public void AndAnInconsistentComparisonIsNotReliablyDetected()
    {
        // .NET documents that Array.Sort may throw InvalidOperationException when a comparer
        // contradicts itself. Measured: on four elements with a NaN it does not — it returns the
        // array unsorted, in the original order, with no indication that it gave up.
        var blind = Sorting.SortWith([3, double.NaN, 1, 2], Sorting.CompareByOrdering);
        Assert.Equal([3, double.NaN, 1, 2], blind);
        Assert.False(Sorting.IsSorted(blind, Sorting.CompareByDefault));

        // Which is the same class of silent failure as the JavaScript one, arrived at differently:
        // there the comparator cannot express the order, here it can but this one does not, and
        // neither language reports it.
        Assert.Equal(0, Sorting.CompareByOrdering(double.NaN, 1));

        // The subtraction form does *not* behave identically, and this is the one place in the port
        // where C# is louder than JavaScript. I wrote above that it does, and the measurement said
        // otherwise: Math.Sign throws ArithmeticException on NaN — "Function does not accept
        // floating point Not-a-Number values" — so the tutorial's `a - b` idiom, which in JavaScript
        // quietly returns NaN and is quietly treated as 0, here refuses. Array.Sort wraps it in
        // InvalidOperationException ("Failed to compare two elements in the array") with the real
        // cause as the inner exception. A comparator that crashes on bad data is a better comparator
        // than one that mis-sorts on it; that it is the *naive* form which crashes is an accident.
        var thrown = Assert.Throws<ArithmeticException>(() => Sorting.CompareBySubtraction(double.NaN, 1));
        Assert.Contains("Not-a-Number", thrown.Message);
        var wrapped = Assert.Throws<InvalidOperationException>(
            () => Sorting.SortWith([3, double.NaN, 1, 2], Sorting.CompareBySubtraction));
        Assert.IsType<ArithmeticException>(wrapped.InnerException);
    }

    [Fact]
    public void AndTheFailuresAreCountableWithoutKnowingTheRightAnswer()
    {
        var failures = Sorting.CountOrderingFailures([3, double.NaN, 1, 2], Sorting.CompareByOrdering);
        Assert.True(failures.Totality > 0);
        Assert.True(failures.Transitivity > 0);
        // Antisymmetry survives: comparing NaN with anything gives 0 either way round, and 0 is its
        // own negation. The claim that breaks is totality — distinct values reported equal.
        Assert.Equal(0, failures.Antisymmetry);

        var clean = Sorting.CountOrderingFailures([3, 1, 2], Sorting.CompareByOrdering);
        Assert.Equal(new Sorting.OrderingFailures(0, 0, 0), clean);
    }

    [Fact]
    public void AndListSortIsNotStableWhileJavaScriptsSortIsRequiredToBe()
    {
        // Array.prototype.sort has been required to be stable since ES2019. List<T>.Sort is
        // introsort and is documented as unstable; OrderBy is stable. So a program ported from
        // JavaScript keeps working on short input — four elements come out in input order here — and
        // reorders equal keys once the input is long enough to leave insertion sort.
        Sorting.Tagged[] four =
        [
            new(2, "a"), new(1, "b"), new(2, "c"), new(1, "d"),
        ];
        Assert.True(Sorting.IsStable(four, Sorting.SortRecordsByList(four)));
        Assert.True(Sorting.IsStable(four, Sorting.SortRecordsByOrderBy(four)));

        var forty = Enumerable.Range(0, 40).Select(i => new Sorting.Tagged(i % 2, i.ToString())).ToArray();
        Assert.False(Sorting.IsStable(forty, Sorting.SortRecordsByList(forty)));
        Assert.True(Sorting.IsStable(forty, Sorting.SortRecordsByOrderBy(forty)));
    }

    [Fact]
    public void SelectionBeatsSortingByAFactorOfAboutThree()
    {
        var sample = Enumerable.Range(0, 10_001).Select(i => (double)(i * 7919 % 10_001) + 0.5).ToArray();
        var rank = sample.Length / 2;
        var selected = Sorting.Quickselect(sample, rank);
        var sorted = Sorting.SelectBySorting(sample, rank);
        Assert.Equal(sorted.Value, selected.Value);
        Assert.True(selected.Comparisons < sorted.Comparisons);
        var ratio = (double)sorted.Comparisons / selected.Comparisons;
        Assert.True(ratio is > 1.5 and < 6);
        Assert.Throws<SortException>(() => Sorting.Quickselect([], 0));
        Assert.Throws<SortException>(() => Sorting.Quickselect([1, 2], 5));
    }

    [Fact]
    public void AndTheWorstInputForTheTextbookPivotIsTheCommonestInput()
    {
        // A sorted array is not an adversarial input, it is *the* input. The last element as pivot
        // costs three quarters of n²/2 on two thousand sorted values; the middle element costs twice
        // n. The same factor as the TypeScript port, because it is the same algorithm.
        var sortedInput = Enumerable.Range(0, 2000).Select(i => (double)i).ToArray();
        var lastPivot = Sorting.QuickselectLastPivot(sortedInput, 1000).Comparisons;
        var middlePivot = Sorting.Quickselect(sortedInput, 1000).Comparisons;
        Assert.Equal(1_499_500, lastPivot);
        Assert.Equal(3_995, middlePivot);
        Assert.True((double)lastPivot / middlePivot > 300);
    }

    [Fact]
    public void AndALowerBoundOnTheWorstCaseIsNotABoundOnThisCase()
    {
        // log₂(1000!) is 8,529: every comparison sort needs at least that many comparisons for
        // *some* input. Merge sort on a sorted array of a thousand uses 4,932 — well below it, and no
        // violation, because the bound says nothing about any particular input.
        var bound = Sorting.Log2Factorial(1000);
        Assert.Equal(8529.4, bound, 1);

        var ascending = Enumerable.Range(0, 1000).Select(i => (double)i).ToArray();
        var identical = Enumerable.Repeat(7.0, 1000).ToArray();
        var structured = Enumerable.Range(0, 1000).Select(i => (double)(i * 7919 % 1000)).ToArray();

        Assert.Equal(4932, Sorting.MergeSortComparisons(ascending).Comparisons);
        Assert.Equal(4932, Sorting.MergeSortComparisons(identical).Comparisons);
        Assert.Equal(8415, Sorting.MergeSortComparisons(structured).Comparisons);
        Assert.True(Sorting.MergeSortComparisons(ascending).Comparisons < bound);
        Assert.Equal(0.578, Sorting.MergeSortComparisons(ascending).Comparisons / bound, 3);

        // And it really sorts, which is the assertion that keeps the counts honest.
        Assert.True(Sorting.IsSorted(Sorting.MergeSortComparisons(structured).Sorted, Sorting.CompareByDefault));
        Assert.Equal(0.0, Sorting.Log2Factorial(1));
        Assert.Throws<SortException>(() => Sorting.Log2Factorial(-1));
    }
}
