using System.Numerics;

namespace Almost.Numerics;

/// <summary>
/// Whole numbers, which this language does have — and which overflow.
/// </summary>
/// <remarks>
/// The TypeScript module this is a port of is about a language with no integer type at all: every
/// "integer" there is a double, and it stops counting at 2^53 without a sound. C# has <c>int</c> and
/// <c>long</c>, so the failure is a different one, and in one respect a worse one.
///
/// In JavaScript, <c>low + high</c> past 2^53 loses precision: the midpoint comes back one too high,
/// which is a wrong answer inside the array. In C# it wraps to a negative number, so the midpoint of
/// 1,500,000,000 and 2,000,000,000 is −397,483,648 — an index no array has. That is Joshua Bloch's
/// 2006 bug exactly as he found it in <c>java.util.Arrays.binarySearch</c>, reproducible here and not
/// reproducible in the TypeScript version.
///
/// The compiler will catch it if asked. Arithmetic is <c>unchecked</c> by default, and the same
/// expression under <c>checked</c> throws <see cref="OverflowException"/> at the instruction that
/// overflows. That switch is the whole difference between a silent wrong index and a stack trace,
/// and it is off unless a project turns it on.
/// </remarks>
public class IntegerException : Exception
{
    public IntegerException(string message) : base(message) { }
}

public static class Integers
{
    /// <summary>2^53 − 1: the ceiling the TypeScript port lives under, kept for comparison.</summary>
    public const long JavaScriptSafeLimit = 9_007_199_254_740_991L;

    /// <summary>Whether a long is still exactly representable as a double.</summary>
    public static bool IsSafeInJavaScript(long value) => Math.Abs(value) <= JavaScriptSafeLimit;

    /// <summary>
    /// The smallest positive integer a double cannot represent, found by search rather than quoted.
    /// </summary>
    public static double FindIntegerCeiling(double start = 1L << 40)
    {
        var candidate = start;
        while (candidate + 1 != candidate)
        {
            candidate *= 2;
            if (!double.IsFinite(candidate)) throw new IntegerException("no ceiling found below infinity");
        }
        return candidate;
    }

    /// <summary>How far apart the representable integers are at a given magnitude.</summary>
    public static double IntegerSpacing(double magnitude)
    {
        if (!double.IsFinite(magnitude) || magnitude <= 0)
        {
            throw new IntegerException("a magnitude must be finite and positive");
        }
        if (magnitude < 9_007_199_254_740_992.0) return 1;
        return Math.Pow(2, Math.Floor(Math.Log2(magnitude)) - 52);
    }

    /// <summary>Add one to a double repeatedly and report where the count stops advancing.</summary>
    public static (double Reached, int StuckAfter) CountUntilStuck(double from, int attempts)
    {
        var value = from;
        for (var i = 0; i < attempts; i += 1)
        {
            var next = value + 1;
            if (next == value) return (value, i);
            value = next;
        }
        return (value, attempts);
    }

    /* ---------------------------------------------------------------------------------------
     * Overflow, which is this language's version of the same problem
     * ------------------------------------------------------------------------------------ */

    /// <summary>int arithmetic as the language does it by default: wrapping, silently.</summary>
    public static int AddUnchecked(int a, int b)
    {
        unchecked { return a + b; }
    }

    /// <summary>The same addition with the overflow check the compiler can insert.</summary>
    public static int AddChecked(int a, int b)
    {
        checked { return a + b; }
    }

    /// <summary>Casting a double too large for int, which is not a wrap and not an exception.</summary>
    public static int NarrowToInt(double value)
    {
        unchecked { return (int)value; }
    }

    /// <summary>1 &lt;&lt; bits, where the shift count is taken modulo 32.</summary>
    public static int ShiftLeft(int bits) => 1 << bits;

    /// <summary>Division truncating towards zero and flooring towards −∞.</summary>
    public static (int Truncated, int Floored) Divide(int numerator, int denominator)
    {
        if (denominator == 0) throw new IntegerException("division by zero");
        var truncated = numerator / denominator;
        var floored = (int)Math.Floor((double)numerator / denominator);
        return (truncated, floored);
    }

    /// <summary>The remainder under each convention.</summary>
    public static (int Remainder, int Modulo) Remainders(int numerator, int denominator)
    {
        if (denominator == 0) throw new IntegerException("division by zero");
        var remainder = numerator % denominator;
        var modulo = (remainder + denominator) % denominator;
        return (remainder, modulo);
    }

    /* ---------------------------------------------------------------------------------------
     * The binary search that was wrong for twenty years
     * ------------------------------------------------------------------------------------ */

    /// <summary>The midpoint everybody writes, which overflows for real here.</summary>
    public static int MidpointNaive(int low, int high)
    {
        unchecked { return (low + high) / 2; }
    }

    /// <summary>The midpoint that cannot overflow: low + (high − low) / 2.</summary>
    public static int MidpointSafe(int low, int high) => low + (high - low) / 2;

    /// <summary>The naive midpoint with the check turned on, which throws instead of wrapping.</summary>
    public static int MidpointChecked(int low, int high)
    {
        checked { return (low + high) / 2; }
    }

    public readonly record struct SearchResult(int Index, int Steps);

    /// <summary>Binary search with the midpoint rule supplied.</summary>
    public static SearchResult BinarySearch(IReadOnlyList<int> sorted, int target, Func<int, int, int> midpoint)
    {
        var low = 0;
        var high = sorted.Count - 1;
        var steps = 0;

        while (low <= high)
        {
            steps += 1;
            if (steps > 200) throw new IntegerException("the search did not terminate");
            var middle = midpoint(low, high);
            if (middle < 0 || middle >= sorted.Count)
            {
                throw new IntegerException($"the midpoint rule produced index {middle}");
            }
            var value = sorted[middle];
            if (value == target) return new SearchResult(middle, steps);
            if (value < target) low = middle + 1;
            else high = middle - 1;
        }
        return new SearchResult(-1, steps);
    }

    /* ---------------------------------------------------------------------------------------
     * The exact type
     * ------------------------------------------------------------------------------------ */

    /// <summary>Summation in BigInteger, where there is no ceiling at all.</summary>
    public static BigInteger ExactSum(IEnumerable<BigInteger> values)
    {
        var total = BigInteger.Zero;
        foreach (var value in values) total += value;
        return total;
    }

    /// <summary>A BigInteger through double and back, which is where it stops being exact.</summary>
    public static BigInteger ThroughDouble(BigInteger value) => new((double)value);

    /// <summary>Whether a BigInteger survives a round trip through a double.</summary>
    public static bool SurvivesDouble(BigInteger value)
    {
        var asDouble = (double)value;
        return double.IsFinite(asDouble) && ThroughDouble(value) == value;
    }

    /// <summary>
    /// The largest factorial that fits in a long, which is a ceiling the TypeScript port does not
    /// have: 20! fits and 21! throws under <c>checked</c>, while in JavaScript both are doubles and
    /// 21! is merely inexact.
    /// </summary>
    public static long FactorialChecked(int n)
    {
        checked
        {
            long total = 1;
            for (var i = 2; i <= n; i += 1) total *= i;
            return total;
        }
    }
}
