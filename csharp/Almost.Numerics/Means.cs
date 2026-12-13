namespace Almost.Numerics;

/// <summary>A mean was asked for on data it is not defined on.</summary>
public sealed class MeanException(string message) : Exception(message);

/// <summary>
/// Three averages, and the question each of them answers.
///
/// <para>"Average" is not one operation. The arithmetic mean answers <em>what total would give the
/// same sum</em>; the geometric mean answers <em>what rate would give the same product</em>; the
/// harmonic mean answers <em>what rate would take the same time</em>. Using one where another
/// belongs is not a precision problem and no amount of floating-point care touches it.</para>
///
/// <para>HM ≤ GM ≤ AM holds for any positive data, with equality only when every value is
/// identical. So reaching for the arithmetic mean out of habit does not produce a random error: it
/// produces an overestimate, every time, by an amount that grows with the spread.</para>
/// </summary>
public static class Means
{
    /// <summary>The sum divided by the count. The one everybody means by "average".</summary>
    public static double Arithmetic(ReadOnlySpan<double> values)
    {
        if (values.Length == 0) throw new MeanException("the mean of an empty list is not defined");
        double total = 0;
        foreach (double value in values) total += value;
        return total / values.Length;
    }

    /// <summary>
    /// The nth root of the product — computed through logarithms, which is not an optimisation.
    ///
    /// <para>The direct product of two hundred values of 1e200 is Infinity, and of two hundred
    /// values of 1e-200 is zero, at which point the average return on a portfolio is reported as
    /// −100%. Of the two directions, the sink to zero is the dangerous one: an infinity in the
    /// output raises suspicion, and a zero looks like an answer.</para>
    /// </summary>
    public static double Geometric(ReadOnlySpan<double> values)
    {
        RequirePositive(values, "the geometric mean");
        double sum = 0;
        foreach (double value in values) sum += Math.Log(value);
        return Math.Exp(sum / values.Length);
    }

    /// <summary>The geometric mean by the direct product, kept so the lesson can overflow it.</summary>
    public static double GeometricDirect(ReadOnlySpan<double> values)
    {
        RequirePositive(values, "the geometric mean");
        double product = 1;
        foreach (double value in values) product *= value;
        return Math.Pow(product, 1.0 / values.Length);
    }

    /// <summary>
    /// The reciprocal of the mean of the reciprocals.
    ///
    /// <para>The average for rates measured per unit of something you spend a fixed amount of:
    /// kilometres per hour over a fixed distance, price per share over a fixed budget.</para>
    /// </summary>
    public static double Harmonic(ReadOnlySpan<double> values)
    {
        RequirePositive(values, "the harmonic mean");
        double sum = 0;
        foreach (double value in values) sum += 1 / value;
        return values.Length / sum;
    }

    /// <summary>
    /// The compound annual growth rate implied by a start, an end and a span.
    ///
    /// <para>Written through <see cref="Series.Log1p"/> of the <em>relative change</em>, not <c>Log</c> of the
    /// ratio. My first version used the ratio, and measuring it showed why that is not enough: for
    /// 1e9 growing to 1e9 + 1 the division has already rounded before any logarithm sees it, and
    /// the answer comes out 1.0000000827e-9 where the exact value is 1e-9. At 1e15 the direct form
    /// is out by 11 per cent.</para>
    /// </summary>
    public static double CompoundAnnualGrowthRate(double start, double end, double years)
    {
        if (start <= 0) throw new MeanException("a growth rate needs a positive starting value");
        if (end <= 0) throw new MeanException("a growth rate needs a positive ending value");
        if (years <= 0) throw new MeanException("a growth rate needs a positive span");
        return Series.Expm1(Series.Log1p((end - start) / start) / years);
    }

    /// <summary>The same rate by the direct ratio-and-power route, kept so the lesson can compare them.</summary>
    public static double CompoundAnnualGrowthRateDirect(double start, double end, double years)
    {
        if (start <= 0 || end <= 0 || years <= 0) throw new MeanException("a growth rate needs positives");
        return Math.Pow(end / start, 1 / years) - 1;
    }

    /// <summary>
    /// The value a sequence of returns actually multiplies to, minus one.
    ///
    /// <para>Returns are fractions: 0.5 for +50%, −0.2 for −20%. This is the number an investor
    /// receives, and <see cref="Arithmetic"/> is the number a brochure prints. Up 50% then down 50%
    /// is an arithmetic average of exactly zero and exactly three quarters of the money.</para>
    /// </summary>
    public static double RealisedReturn(ReadOnlySpan<double> returns)
    {
        RequireReturns(returns);
        double logSum = 0;
        foreach (double r in returns) logSum += Series.Log1p(r);
        return Series.Expm1(logSum);
    }

    /// <summary>The per-period return that would have produced the same final value: the geometric average.</summary>
    public static double AnnualisedReturn(ReadOnlySpan<double> returns)
    {
        RequireReturns(returns);
        double logSum = 0;
        foreach (double r in returns) logSum += Series.Log1p(r);
        return Series.Expm1(logSum / returns.Length);
    }

    /// <summary>
    /// The gap between the arithmetic average of returns and the one actually earned.
    ///
    /// <para>Volatility drag. To second order it is σ²/2, and measuring that estimate is worth the
    /// space: at ±1% it agrees to eight decimal places, and at ±50% it is 7% out. The rule of thumb
    /// is accurate precisely where the drag is too small to notice, and starts lying precisely when
    /// the drag begins to matter.</para>
    /// </summary>
    public static double VolatilityDrag(ReadOnlySpan<double> returns) =>
        Arithmetic(returns) - AnnualisedReturn(returns);

    /// <summary>
    /// The average speed over legs of equal distance.
    ///
    /// <para>The textbook trap, and the reason the harmonic mean has a name: sixty kilometres out
    /// at 60 km/h and back at 30 km/h is not an average of 45. One hour out and two hours back
    /// covers 120 km in three hours, which is 40.</para>
    /// </summary>
    public static double AverageSpeedEqualDistance(ReadOnlySpan<double> speeds) => Harmonic(speeds);

    /// <summary>The average speed over legs of equal <em>duration</em>, where the arithmetic mean is correct.</summary>
    public static double AverageSpeedEqualTime(ReadOnlySpan<double> speeds) => Arithmetic(speeds);

    /// <summary>
    /// The genuinely correct average speed: total distance over total time.
    ///
    /// <para>Both of the above are special cases of this one and only correct under their stated
    /// assumption. This is the version with no assumption: 60 km at 60 and 120 km at 30 is 36 km/h,
    /// which neither of the other two reaches.</para>
    /// </summary>
    public static double AverageSpeed(ReadOnlySpan<double> distances, ReadOnlySpan<double> speeds)
    {
        if (distances.Length != speeds.Length) throw new MeanException("one speed per leg, please");
        RequirePositive(speeds, "an average speed");

        double distance = 0;
        double time = 0;
        for (int i = 0; i < distances.Length; i++)
        {
            if (distances[i] < 0) throw new MeanException("a negative distance is not a leg");
            distance += distances[i];
            time += distances[i] / speeds[i];
        }
        if (time == 0) throw new MeanException("a journey of no distance has no average speed");
        return distance / time;
    }

    private static void RequirePositive(ReadOnlySpan<double> values, string what)
    {
        if (values.Length == 0) throw new MeanException($"{what} of an empty list is not defined");
        foreach (double value in values)
            if (value <= 0) throw new MeanException($"{what} needs strictly positive values");
    }

    private static void RequireReturns(ReadOnlySpan<double> returns)
    {
        if (returns.Length == 0) throw new MeanException("no returns to compound");
        foreach (double r in returns)
            if (r <= -1) throw new MeanException("a return of −100% ends the sequence");
    }
}
