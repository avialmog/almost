namespace Almost.Numerics;

/// <summary>
/// Sorting, where this language has decided what NaN means and JavaScript has not.
/// </summary>
/// <remarks>
/// The TypeScript module's central claim is that a sort is a request for a total order, that the
/// doubles with NaN in them have none, and that therefore no comparator can fix it. Half of that is
/// false here, and the half that is false is the interesting one.
///
/// C# defines a total order on <c>double</c> for comparison purposes. <c>Comparer&lt;double&gt;.Default</c>
/// puts NaN below negative infinity, <c>NaN.CompareTo(NaN)</c> is 0, and <c>NaN.Equals(NaN)</c> is
/// <c>true</c> — while the <c>==</c> operator still says <c>false</c>, because that follows IEEE-754.
/// So <c>Array.Sort(double[])</c> on an array containing NaN is correct and total: the NaNs come
/// first and everything else is in order.
///
/// The cost is that the language now disagrees with itself. <c>Equals</c> and <c>==</c> give
/// different answers for the same pair, which means a dictionary lookup and an <c>if</c> disagree,
/// and <c>Contains</c> finds a NaN that <c>IndexOf</c>-by-<c>==</c> would not. JavaScript has one
/// rule, consistently applied, that makes sorting impossible; C# has two rules, each sound, that
/// make sorting work and equality ambiguous.
///
/// Two smaller divergences, both measured in the tests:
///
///   - a comparison function that violates its own contract is not reliably detected. .NET documents
///     that <c>Array.Sort</c> may throw <see cref="InvalidOperationException"/> for an inconsistent
///     comparer, and on four elements it silently returns the array unsorted instead.
///   - <c>List&lt;T&gt;.Sort</c> is not stable, while <c>Array.prototype.sort</c> has been required to
///     be since ES2019. <c>Enumerable.OrderBy</c> is stable. So the same program ported from
///     JavaScript keeps working on short input and reorders equal keys on long input.
/// </remarks>
public class SortException : Exception
{
    public SortException(string message) : base(message) { }
}

public static class Sorting
{
    /// <summary>A comparison by subtraction, the idiom every tutorial shows.</summary>
    public static int CompareBySubtraction(double a, double b) => Math.Sign(a - b);

    /// <summary>A comparison by three tests, which is what the subtraction is supposed to avoid.</summary>
    public static int CompareByOrdering(double a, double b)
    {
        if (a < b) return -1;
        if (a > b) return 1;
        return 0;
    }

    /// <summary>The framework's own comparison, which is the only one here that orders NaN.</summary>
    public static int CompareByDefault(double a, double b) => Comparer<double>.Default.Compare(a, b);

    /// <summary>A copy of the input, sorted with the given comparison.</summary>
    public static double[] SortWith(IReadOnlyList<double> values, Comparison<double> comparison)
    {
        var copy = values.ToArray();
        Array.Sort(copy, comparison);
        return copy;
    }

    /// <summary>A copy sorted by the framework's default comparer.</summary>
    public static double[] SortDefault(IReadOnlyList<double> values)
    {
        var copy = values.ToArray();
        Array.Sort(copy);
        return copy;
    }

    /// <summary>Whether a sequence is in order under a comparison.</summary>
    public static bool IsSorted(IReadOnlyList<double> values, Comparison<double> comparison)
    {
        for (var i = 1; i < values.Count; i += 1)
        {
            if (comparison(values[i - 1], values[i]) > 0) return false;
        }
        return true;
    }

    public readonly record struct OrderingFailures(int Antisymmetry, int Transitivity, int Totality);

    /// <summary>
    /// How many of the three properties a comparison breaks on a given set of values.
    /// </summary>
    /// <remarks>
    /// No knowledge of the right answer is needed, which makes this runnable on real data: a
    /// comparator is a claim about antisymmetry, transitivity and totality, and these are the
    /// claim's counterexamples.
    /// </remarks>
    public static OrderingFailures CountOrderingFailures(IReadOnlyList<double> values, Comparison<double> comparison)
    {
        int antisymmetry = 0, transitivity = 0, totality = 0;
        foreach (var a in values)
        {
            foreach (var b in values)
            {
                if (comparison(a, b) != -comparison(b, a)) antisymmetry += 1;
                if (comparison(a, b) == 0 && comparison(b, a) == 0 && !a.Equals(b)) totality += 1;
                foreach (var c in values)
                {
                    if (comparison(a, b) <= 0 && comparison(b, c) <= 0 && comparison(a, c) > 0) transitivity += 1;
                }
            }
        }
        return new OrderingFailures(antisymmetry, transitivity, totality);
    }

    public readonly record struct Tagged(int Key, string Tag);

    /// <summary>Sorted by key with <c>List&lt;T&gt;.Sort</c>, which is introsort and not stable.</summary>
    public static List<Tagged> SortRecordsByList(IEnumerable<Tagged> records)
    {
        var list = records.ToList();
        list.Sort((x, y) => x.Key.CompareTo(y.Key));
        return list;
    }

    /// <summary>Sorted by key with LINQ, which is stable and documented to be.</summary>
    public static List<Tagged> SortRecordsByOrderBy(IEnumerable<Tagged> records) =>
        records.OrderBy(record => record.Key).ToList();

    /// <summary>Whether equal keys kept their input order.</summary>
    public static bool IsStable(IReadOnlyList<Tagged> input, IReadOnlyList<Tagged> output)
    {
        var expected = input.OrderBy(record => record.Key).Select(record => record.Tag);
        return expected.SequenceEqual(output.Select(record => record.Tag));
    }

    /* ---------------------------------------------------------------------------------------
     * Selection
     * ------------------------------------------------------------------------------------ */

    public readonly record struct SelectionResult(double Value, int Comparisons);

    /// <summary>Quickselect with a middle pivot, counting comparisons.</summary>
    /// <remarks>
    /// Hoare's two-pointer partition, not Lomuto's, and the choice is visible in the test: the two
    /// schemes are both correct and do not cost the same. Written with Lomuto first, this counted
    /// 3,975 comparisons on two thousand sorted values where the TypeScript version counted 3,995 —
    /// a 0.5% difference with no bug behind it, only a different partition. The port follows the
    /// original so that the numbers in both lessons are the same numbers.
    /// </remarks>
    public static SelectionResult Quickselect(IReadOnlyList<double> values, int rank)
    {
        if (values.Count == 0) throw new SortException("there is no rank in an empty sequence");
        if (rank < 0 || rank >= values.Count) throw new SortException($"rank {rank} is outside the sequence");

        var items = values.ToArray();
        var comparisons = 0;
        var low = 0;
        var high = items.Length - 1;

        while (low < high)
        {
            var pivot = items[low + ((high - low) >> 1)];
            var i = low;
            var j = high;
            while (i <= j)
            {
                for (; ; )
                {
                    comparisons += 1;
                    if (items[i] >= pivot) break;
                    i += 1;
                }
                for (; ; )
                {
                    comparisons += 1;
                    if (items[j] <= pivot) break;
                    j -= 1;
                }
                if (i <= j)
                {
                    (items[i], items[j]) = (items[j], items[i]);
                    i += 1;
                    j -= 1;
                }
            }
            if (rank <= j) high = j;
            else if (rank >= i) low = i;
            else break;
        }

        return new SelectionResult(items[rank], comparisons);
    }

    /// <summary>The same with the last element as pivot — the textbook version.</summary>
    public static SelectionResult QuickselectLastPivot(IReadOnlyList<double> values, int rank)
    {
        if (values.Count == 0) throw new SortException("there is no rank in an empty sequence");
        if (rank < 0 || rank >= values.Count) throw new SortException($"rank {rank} is outside the sequence");

        var items = values.ToArray();
        var comparisons = 0;
        var low = 0;
        var high = items.Length - 1;

        while (low < high)
        {
            var pivot = items[high];
            var store = low;
            for (var i = low; i < high; i += 1)
            {
                comparisons += 1;
                if (items[i] < pivot)
                {
                    (items[i], items[store]) = (items[store], items[i]);
                    store += 1;
                }
            }
            (items[store], items[high]) = (items[high], items[store]);

            if (rank == store) break;
            if (rank < store) high = store - 1;
            else low = store + 1;
        }

        return new SelectionResult(items[rank], comparisons);
    }

    /// <summary>The same answer by sorting, which answers the question for every element.</summary>
    public static SelectionResult SelectBySorting(IReadOnlyList<double> values, int rank)
    {
        if (rank < 0 || rank >= values.Count) throw new SortException($"rank {rank} is outside the sequence");
        var comparisons = 0;
        var copy = values.ToArray();
        Array.Sort(copy, (a, b) =>
        {
            comparisons += 1;
            return a.CompareTo(b);
        });
        return new SelectionResult(copy[rank], comparisons);
    }

    /* ---------------------------------------------------------------------------------------
     * The comparison bound
     * ------------------------------------------------------------------------------------ */

    /// <summary>log₂(n!) by Stirling's series: the comparisons a sort needs in the worst case.</summary>
    public static double Log2Factorial(int n)
    {
        if (n < 0) throw new SortException("a factorial needs a non-negative integer");
        if (n < 2) return 0;
        var logGamma = Counting.LogFactorial(n);
        return logGamma / Math.Log(2);
    }

    public readonly record struct MergeResult(double[] Sorted, int Comparisons);

    /// <summary>A merge sort that counts its comparisons, to compare against the bound.</summary>
    public static MergeResult MergeSortComparisons(IReadOnlyList<double> values)
    {
        var comparisons = 0;
        var sorted = Merge(values.ToArray());
        return new MergeResult(sorted, comparisons);

        double[] Merge(double[] items)
        {
            if (items.Length <= 1) return items;
            var middle = items.Length / 2;
            var left = Merge(items[..middle]);
            var right = Merge(items[middle..]);
            var result = new double[items.Length];
            int i = 0, j = 0, k = 0;
            while (i < left.Length && j < right.Length)
            {
                comparisons += 1;
                if (left[i] <= right[j]) result[k++] = left[i++];
                else result[k++] = right[j++];
            }
            while (i < left.Length) result[k++] = left[i++];
            while (j < right.Length) result[k++] = right[j++];
            return result;
        }
    }
}
