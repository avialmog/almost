using System.Numerics;

namespace Almost.Numerics;

/// <summary>A series or a reduction was asked for that cannot be computed as requested.</summary>
public sealed class SeriesException(string message) : Exception(message);

/// <param name="Terms">How many terms were summed before the next one stopped changing the total.</param>
/// <param name="LargestTerm">The largest magnitude any single term reached. The cancellation, in one number.</param>
public readonly record struct SeriesResult(double Value, int Terms, double LargestTerm);

/// <param name="Multiples">How many multiples of 2π were removed. The error is proportional to this.</param>
public readonly record struct Reduction(double Reduced, double Multiples);

/// <summary>
/// Evaluating a function from a series, and why the obvious way is the wrong way.
///
/// <para>A Taylor series converges to the right answer. That sentence is about mathematics, and it
/// is true; it says nothing about what a computer gets, because convergence is a statement about
/// the limit and a computer stops.</para>
///
/// <para>Three failures, all about what happens before the limit. <em>Cancellation between
/// terms</em>: the series for e^x at x = −20 has terms as large as 4.3e7 and a sum of 2e-9.
/// <em>Cancellation against 1</em>: exp(x) − 1 for small x subtracts two numbers that agree to
/// every digit the small one has. <em>Argument reduction</em>: sin(x) for large x needs x modulo
/// 2π, and π is not a double.</para>
///
/// <para>The cure for the first two is algebraic. The cure for the third is more precision than a
/// double has, which is why the runtime's own <c>Sin</c> carries hundreds of bits of π internally
/// and a hand-rolled reduction does not.</para>
/// </summary>
public static class Series
{
    /// <summary>π to 36 significant digits, for comparison against the double.</summary>
    public const string PiDigits = "3.14159265358979323846264338327950288";

    /// <summary>
    /// e^x from its Taylor series, summed until the terms stop changing the total.
    ///
    /// <para>Correct for positive x and disastrous for negative x, and the implementation is
    /// identical — which is the point. At x = −40 it sums 139 terms, the largest of them 1.5e16,
    /// and arrives at −3.17 where the answer is 4.2e-18. A negative value for e^x is not an
    /// inaccurate answer, it is an impossible one.</para>
    /// </summary>
    public static SeriesResult ExpTaylor(double x, int maxTerms = 500)
    {
        double term = 1;
        double sum = 1;
        double largestTerm = 1;
        int terms = 1;

        for (int n = 1; n < maxTerms; n++)
        {
            term = term * x / n;
            largestTerm = Math.Max(largestTerm, Math.Abs(term));
            double next = sum + term;
            terms = n + 1;
            if (next == sum) break;
            sum = next;
        }
        return new SeriesResult(sum, terms, largestTerm);
    }

    /// <summary>
    /// e^x for negative x, computed as 1 / e^|x|.
    ///
    /// <para>The whole repair: run the series where its terms all share a sign, then take a
    /// reciprocal. One division buys back every digit the cancellation was going to destroy.</para>
    /// </summary>
    public static SeriesResult ExpTaylorReflected(double x, int maxTerms = 500)
    {
        if (x >= 0) return ExpTaylor(x, maxTerms);
        SeriesResult positive = ExpTaylor(-x, maxTerms);
        return positive with { Value = 1 / positive.Value };
    }

    /// <summary>exp(x) − 1, written the way it reads. Returns exactly 0 at x = 1e-16.</summary>
    public static double Expm1Naive(double x) => Math.Exp(x) - 1;

    /// <summary>log(1 + x), written the way it reads. Returns exactly 0 at x = 1e-16.</summary>
    public static double Log1pNaive(double x) => Math.Log(1 + x);

    /// <summary>The relative error of a computed value against a reference. A value of 1 means no shared digits.</summary>
    public static double RelativeError(double computed, double exact)
    {
        if (exact == 0) return computed == 0 ? 0 : double.PositiveInfinity;
        return Math.Abs(computed - exact) / Math.Abs(exact);
    }

    /// <summary>
    /// (1 + rate)^periods, the direct way.
    ///
    /// <para>Fine at ordinary interest rates and not fine at the rates that appear in
    /// high-frequency work: at rate 1e-16 and 1e16 periods this returns exactly 1, because
    /// 1 + 1e-16 is 1. The rate did not get small, it got deleted.</para>
    /// </summary>
    public static double GrowthDirect(double rate, double periods) => Math.Pow(1 + rate, periods);

    /// <summary>
    /// The same quantity through log1p and exp.
    ///
    /// <para>Not exact — <em>well conditioned</em>: LogP1's own result carries about an ulp of
    /// relative error, and multiplying by <paramref name="periods"/> amplifies it, so at 1e9
    /// periods the answer is off by 1.4e-9 rather than 1e-15. The error stays proportional to the
    /// rounding of one operation instead of growing with the period count.</para>
    /// </summary>
    public static double GrowthViaLog1p(double rate, double periods) =>
        Expm1(periods * Log1p(rate)) + 1;

    /// <summary>
    /// log(1 + x) without forming 1 + x.
    ///
    /// <para>.NET does expose <c>double.LogP1</c>, from the generic-math
    /// <see cref="ILogarithmicFunctions{TSelf}"/> interface. I used it, and measuring it was the
    /// biggest surprise in this port: for <c>double</c> it returns <em>exactly</em> what
    /// <c>Math.Log(1 + x)</c> returns — <c>LogP1(1e-16)</c> is 0, where the answer is 1e-16. The
    /// interface's default implementation is the naive expression and <c>double</c> does not
    /// override it, so the method with the right name does the wrong thing, silently, in the one
    /// regime anybody calls it for. JavaScript's <c>Math.log1p</c> is the real thing; .NET's
    /// <c>LogP1</c> is a label.</para>
    ///
    /// <para>So this is Kahan's compensated form, which gets the accuracy from the ordinary
    /// logarithm: <c>u = 1 + x</c> rounds, and <c>x / (u − 1)</c> is exactly the factor by which it
    /// rounded, because <c>u − 1</c> is exact when <c>u</c> is near 1 (Sterbenz). Multiplying the
    /// two corrects the argument error to first order.</para>
    /// </summary>
    public static double Log1p(double x)
    {
        double u = 1 + x;
        if (u == 1) return x;             // 1 + x rounded to 1, so x is its own logarithm
        if (u <= 0) return Math.Log(u);   // let the ordinary log produce −∞ or NaN as it should
        return Math.Log(u) * (x / (u - 1));
    }

    /// <summary>
    /// exp(x) − 1 without forming exp(x) − 1. The same story as <see cref="Log1p"/>: .NET's
    /// <c>double.ExpM1</c> is <c>Math.Exp(x) - 1</c>, measured, and returns 0 at 1e-16.
    ///
    /// <para>The compensated form again, and the same algebra in the other direction: the relative
    /// error of <c>u − 1</c> is corrected by the ratio <c>x / log(u)</c>, which is 1 to within the
    /// error being corrected.</para>
    /// </summary>
    public static double Expm1(double x)
    {
        double u = Math.Exp(x);
        if (u == 1) return x;             // exp(x) rounded to 1, so x is its own exp(x) − 1
        if (u - 1 == -1) return -1;       // underflow at large negative x
        if (double.IsInfinity(u)) return u;
        return (u - 1) * x / Math.Log(u);
    }

    /// <summary>
    /// Reduce an angle modulo 2π using the double π, the way a hand-rolled implementation does.
    ///
    /// <para>The error is (multiples removed) × (the shortfall in 2π). At x = 1e3 that is 159
    /// multiples and no visible error; at 1e16 it is 1.6e15 multiples and the reduction returns
    /// −4.0, a value not even inside (−π, π], so it is wrong before it is inaccurate.</para>
    /// </summary>
    public static Reduction ReduceNaive(double x)
    {
        double twoPi = 2 * Math.PI;
        double multiples = Math.Round(x / twoPi, MidpointRounding.AwayFromZero);
        return new Reduction(x - multiples * twoPi, multiples);
    }

    /// <summary>
    /// The same reduction in <see cref="BigInteger"/> against 36 digits of π, as a reference.
    ///
    /// <para>This is what the runtime does with hundreds of bits of π in a table. It exists so the
    /// lesson can show the difference rather than assert it: the scaled integer arithmetic has no
    /// rounding at all, so the only error left is the final conversion back to a double. Measured,
    /// it agrees with <see cref="Math.Sin(double)"/> to ten digits at 1e8, 1e12 and 1e16, and the
    /// naive reduction agrees with neither.</para>
    /// </summary>
    public static double ReduceExact(double x)
    {
        if (x != Math.Floor(x) || !double.IsFinite(x))
            throw new SeriesException("ReduceExact works on whole-numbered angles");

        // PiDigits has one digit before the point and 35 after.
        BigInteger scale = BigInteger.Pow(10, 35);
        BigInteger piScaled = BigInteger.Parse(PiDigits.Replace(".", ""));
        BigInteger twoPiScaled = 2 * piScaled;

        BigInteger numerator = new BigInteger(x) * scale;
        BigInteger k = (2 * numerator + twoPiScaled) / (2 * twoPiScaled); // floor((n/d) + 1/2)
        BigInteger remainder = numerator - k * twoPiScaled;
        return (double)remainder / (double)scale;
    }

    /// <summary>
    /// Evaluate a polynomial by Horner's rule: nested multiplication, lowest degree last.
    ///
    /// <para><paramref name="coefficients"/>[i] multiplies x^i. Horner uses n multiplications
    /// against the naive form's n(n+1)/2 and never forms a power of x.</para>
    ///
    /// <para>It is not a cure for an ill-conditioned polynomial, and measuring that was the
    /// surprise: on (x−1)^8 expanded into its nine binomial coefficients at x = 1.001, Horner
    /// returns 8.2e-15 and the naive sum returns −1.6e-14 against a true value of 1e-24. Both are
    /// nonsense and the naive one is negative — for an eighth power. The cancellation is in the
    /// coefficients, and no evaluation order can undo it. Horner's claim is cost, not accuracy.</para>
    /// </summary>
    public static double Horner(ReadOnlySpan<double> coefficients, double x)
    {
        if (coefficients.Length == 0) throw new SeriesException("a polynomial needs a coefficient");
        double value = coefficients[^1];
        for (int i = coefficients.Length - 2; i >= 0; i--) value = value * x + coefficients[i];
        return value;
    }

    /// <summary>The same polynomial summed term by term, each as c·x^i. Kept for comparison.</summary>
    public static double NaivePolynomial(ReadOnlySpan<double> coefficients, double x)
    {
        if (coefficients.Length == 0) throw new SeriesException("a polynomial needs a coefficient");
        double value = 0;
        for (int i = 0; i < coefficients.Length; i++) value += coefficients[i] * Math.Pow(x, i);
        return value;
    }
}
