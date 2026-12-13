using System.Numerics;

namespace Almost.Numerics;

/// <summary>
/// Counting, where the answer is a whole number and the computer returns a decimal.
/// </summary>
/// <remarks>
/// This port agrees with the TypeScript one almost everywhere, which is itself the finding: the
/// boundaries here are properties of IEEE-754 doubles, not of a language. The largest exactly
/// representable factorial is 22 in both, the multiplicative binomial form is exact to C(56, 28) in
/// both, and Pascal's triangle stops at row 56 in both.
///
/// What C# adds is an earlier ceiling and a louder one. A count naturally wants an integer type, and
/// <c>long</c> holds 20! and overflows at 21! — which under <c>checked</c> throws rather than
/// returning a plausible number. So the honest advice differs by language: in JavaScript the choice
/// is between a double that goes quietly wrong and BigInt; here there is a third option that fails
/// loudly at a known place, which is usually the one to want.
/// </remarks>
public class CountingException : Exception
{
    public CountingException(string message) : base(message) { }
}

public static class Counting
{
    /// <summary>The largest factorial a double holds exactly: 22, in both languages.</summary>
    public const int LargestExactFactorial = 22;

    /// <summary>The largest factorial that is finite at all: 170.</summary>
    public const int LargestFiniteFactorial = 170;

    /// <summary>The largest factorial that fits in a long: 20.</summary>
    public const int LargestLongFactorial = 20;

    /// <summary>The last Pascal row that is exact in doubles: 56.</summary>
    public const int LastExactPascalRow = 56;

    /// <summary>n! in doubles: exact to 22, finite and wrong to 170, infinite after that.</summary>
    public static double Factorial(int n)
    {
        if (n < 0) throw new CountingException("a factorial needs a non-negative integer");
        double total = 1;
        for (var i = 2; i <= n; i += 1) total *= i;
        return total;
    }

    /// <summary>n! exactly.</summary>
    public static BigInteger FactorialExact(int n)
    {
        if (n < 0) throw new CountingException("a factorial needs a non-negative integer");
        BigInteger total = 1;
        for (var i = 2; i <= n; i += 1) total *= i;
        return total;
    }

    /// <summary>Whether a double is the exact integer, not merely the nearest double to it.</summary>
    public static bool IsExactly(double value, BigInteger exact) =>
        double.IsFinite(value) && value == Math.Truncate(value) && new BigInteger(value) == exact;

    /// <summary>Stirling's approximation, whose relative error is almost exactly 1/(12n).</summary>
    public static double Stirling(double n)
    {
        if (n <= 0) throw new CountingException("Stirling needs a positive n");
        return Math.Sqrt(2 * Math.PI * n) * Math.Pow(n / Math.E, n);
    }

    /* ---------------------------------------------------------------------------------------
     * Log-gamma
     * ------------------------------------------------------------------------------------ */

    private static readonly double[] Lanczos =
    [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
        -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
        1.5056327351493116e-7,
    ];

    /// <summary>
    /// log Γ(x) by the Lanczos approximation.
    /// </summary>
    /// <remarks>
    /// .NET has no log-gamma in the base library, which is the one place this port has to supply
    /// something the TypeScript port also supplied: there is no framework function to compare
    /// against, so the tests check it against exact factorials in BigInteger instead.
    /// </remarks>
    public static double LogGamma(double x)
    {
        if (double.IsNaN(x)) throw new CountingException("log-gamma of NaN");
        if (x < 0.5) return Math.Log(Math.PI / Math.Sin(Math.PI * x)) - LogGamma(1 - x);
        var z = x - 1;
        var sum = Lanczos[0];
        for (var i = 1; i < Lanczos.Length; i += 1) sum += Lanczos[i] / (z + i);
        var t = z + 7 + 0.5;
        return 0.5 * Math.Log(2 * Math.PI) + (z + 0.5) * Math.Log(t) - t + Math.Log(sum);
    }

    public static double LogFactorial(double n)
    {
        if (n < 0) throw new CountingException("a factorial needs a non-negative integer");
        return LogGamma(n + 1);
    }

    /* ---------------------------------------------------------------------------------------
     * Binomial coefficients, three ways
     * ------------------------------------------------------------------------------------ */

    private static void CheckPair(int n, int k)
    {
        if (n < 0 || k < 0 || k > n) throw new CountingException($"C({n}, {k}) is not a count of anything");
    }

    /// <summary>The textbook formula, which is the one to avoid.</summary>
    public static double BinomialViaFactorials(int n, int k)
    {
        CheckPair(n, k);
        return Factorial(n) / (Factorial(k) * Factorial(n - k));
    }

    /// <summary>The multiplicative form, exact to C(56, 28).</summary>
    public static double BinomialMultiplicative(int n, int k)
    {
        CheckPair(n, k);
        var m = Math.Min(k, n - k);
        double result = 1;
        for (var i = 1; i <= m; i += 1) result = result * (n - m + i) / i;
        return result;
    }

    /// <summary>The same, exactly.</summary>
    public static BigInteger BinomialExact(int n, int k)
    {
        CheckPair(n, k);
        var m = Math.Min(k, n - k);
        BigInteger result = 1;
        for (var i = 1; i <= m; i += 1) result = result * (n - m + i) / i;
        return result;
    }

    /// <summary>log C(n, k), which neither overflows nor is ever exact.</summary>
    public static double LogBinomial(int n, int k)
    {
        CheckPair(n, k);
        return LogFactorial(n) - LogFactorial(k) - LogFactorial(n - k);
    }

    /// <summary>C(n, k) from its logarithm, which overflows where the other routes do.</summary>
    public static double BinomialViaLogs(int n, int k) => Math.Exp(LogBinomial(n, k));

    /// <summary>One row of Pascal's triangle, by addition only.</summary>
    public static double[] PascalRow(int n)
    {
        if (n < 0) throw new CountingException("a row index must be non-negative");
        var row = new double[] { 1 };
        for (var i = 1; i <= n; i += 1)
        {
            var next = new double[row.Length + 1];
            next[0] = 1;
            for (var j = 0; j < row.Length - 1; j += 1) next[j + 1] = row[j] + row[j + 1];
            next[^1] = 1;
            row = next;
        }
        return row;
    }

    /* ---------------------------------------------------------------------------------------
     * Two counts built on binomials
     * ------------------------------------------------------------------------------------ */

    public static double Permutations(int n, int k)
    {
        CheckPair(n, k);
        double result = 1;
        for (var i = 0; i < k; i += 1) result *= n - i;
        return result;
    }

    public static double Catalan(int n)
    {
        if (n < 0) throw new CountingException("a Catalan index must be non-negative");
        return BinomialMultiplicative(2 * n, n) / (n + 1);
    }

    public static BigInteger CatalanExact(int n)
    {
        if (n < 0) throw new CountingException("a Catalan index must be non-negative");
        return BinomialExact(2 * n, n) / (n + 1);
    }

    /// <summary>The largest n for which the double Catalan number is exact: 28.</summary>
    public static int LargestExactCatalan(int limit = 60)
    {
        var last = 0;
        for (var n = 0; n <= limit; n += 1)
        {
            if (!IsExactly(Catalan(n), CatalanExact(n))) return last;
            last = n;
        }
        return last;
    }
}
