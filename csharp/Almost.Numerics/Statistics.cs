namespace Almost.Numerics;

/// <summary>A statistic was asked for on data that cannot support it.</summary>
public sealed class StatisticsException(string message) : Exception(message);

/// <param name="Count">How many values.</param>
/// <param name="SampleVariance">Divided by n − 1: the estimate of a population's variance from a sample of it.</param>
/// <param name="PopulationVariance">Divided by n: the variance of the numbers in hand, treated as the whole population.</param>
public readonly record struct Summary(
    int Count,
    double Mean,
    double SampleVariance,
    double PopulationVariance,
    double StandardDeviation,
    double Minimum,
    double Maximum);

/// <summary>Which of the competing definitions of a quantile to use.</summary>
public enum QuantileMethod
{
    /// <summary>Linear interpolation between order statistics. R type 7, NumPy's default, Excel's PERCENTILE.INC.</summary>
    Linear,

    /// <summary>Excel's PERCENTILE.EXC and R type 6: the sample is treated as n + 1 intervals.</summary>
    Exclusive,

    /// <summary>The nearest observation, no interpolation. R type 3.</summary>
    Nearest,

    /// <summary>The midpoint of the two straddling observations.</summary>
    Midpoint,
}

/// <param name="Name">"I" through "IV".</param>
public sealed record AnscombeSet(string Name, double[] Xs, double[] Ys);

/// <param name="Slope">The gradient of the least-squares line.</param>
public readonly record struct Line(double Slope, double Intercept);

/// <summary>
/// Summary statistics, and the four that are quietly computed wrong.
///
/// <para>A variance is a sum of squares divided by a count, and a sum of squares cannot be
/// negative. The formula in almost every textbook returns a negative variance on entirely
/// ordinary data. That is not an inaccurate answer, it is an impossible one, and the difference
/// between those two words is the subject here.</para>
///
/// <para>The other three: a quantile has no single definition and the choice changes the number;
/// a mean of eleven salaries can be larger than ten of them; and four datasets can agree on every
/// summary statistic and look nothing alike.</para>
/// </summary>
public static class Statistics
{
    /// <summary>
    /// Mean, variance, spread and range in one pass, by Welford's recurrence.
    ///
    /// <para>Both variances are reported because the choice between them is the caller's and a
    /// silent default is how a standard error ends up off by a factor of sqrt(n/(n−1)). For a
    /// single value the sample variance is NaN rather than 0: one observation carries no
    /// information about spread, and NaN is the honest way to say so.</para>
    /// </summary>
    public static Summary Summarise(ReadOnlySpan<double> values)
    {
        if (values.Length == 0) throw new StatisticsException("the summary of an empty sample is not defined");

        double mean = 0;
        double m2 = 0;
        double minimum = double.PositiveInfinity;
        double maximum = double.NegativeInfinity;

        for (int i = 0; i < values.Length; i++)
        {
            double value = values[i];
            double delta = value - mean;
            mean += delta / (i + 1);
            m2 += delta * (value - mean);
            minimum = Math.Min(minimum, value);
            maximum = Math.Max(maximum, value);
        }

        int n = values.Length;
        double population = m2 / n;
        double sample = n > 1 ? m2 / (n - 1) : double.NaN;
        // The standard deviation reported is the square root of the *sample* variance, matching the
        // TypeScript port. Which of the two a tool reports is the most common silent disagreement
        // between two tools asked the same question — and this port quietly reported the other one
        // until the test above compared them.
        return new Summary(n, mean, sample, population, Math.Sqrt(sample), minimum, maximum);
    }

    /// <summary>
    /// The quantile at probability <paramref name="p"/>, under an explicitly named definition.
    ///
    /// <para>There is no default. R ships nine definitions, Excel two that disagree with each
    /// other, NumPy another; on the same data they give different numbers and all are correct.
    /// A report quoting "the lower quartile" without naming its definition is not reproducible,
    /// even with the data attached, so the method is a required argument.</para>
    /// </summary>
    public static double Quantile(ReadOnlySpan<double> values, double p, QuantileMethod method = QuantileMethod.Linear)
    {
        if (values.Length == 0) throw new StatisticsException("the quantile of an empty sample is not defined");
        if (double.IsNaN(p) || p < 0 || p > 1) throw new StatisticsException("a probability is between 0 and 1");

        double[] sorted = values.ToArray();
        Array.Sort(sorted);
        int n = sorted.Length;
        if (n == 1) return sorted[0];

        double position = method switch
        {
            QuantileMethod.Exclusive => p * (n + 1) - 1,
            _ => p * (n - 1),
        };

        if (position <= 0) return sorted[0];
        if (position >= n - 1) return sorted[n - 1];

        int below = (int)Math.Floor(position);
        int above = below + 1;
        double fraction = position - below;

        return method switch
        {
            QuantileMethod.Nearest => sorted[(int)Math.Round(position, MidpointRounding.AwayFromZero)],
            QuantileMethod.Midpoint => fraction == 0 ? sorted[below] : (sorted[below] + sorted[above]) / 2,
            _ => sorted[below] + fraction * (sorted[above] - sorted[below]),
        };
    }

    /// <summary>The median: the linear quantile at one half.</summary>
    public static double Median(ReadOnlySpan<double> values) => Quantile(values, 0.5);

    /// <summary>
    /// The mean of the values left after discarding a fraction from each end.
    ///
    /// <para>A dial between the mean and the median rather than a third thing: at 0 it is the
    /// mean and at 0.5 it is the median.</para>
    /// </summary>
    public static double TrimmedMean(ReadOnlySpan<double> values, double fraction)
    {
        if (values.Length == 0) throw new StatisticsException("the mean of an empty sample is not defined");
        if (fraction < 0 || fraction >= 0.5) throw new StatisticsException("the trimming fraction is in [0, 0.5)");

        double[] sorted = values.ToArray();
        Array.Sort(sorted);
        int drop = (int)Math.Floor(sorted.Length * fraction);
        int kept = sorted.Length - 2 * drop;
        if (kept <= 0) return Median(values);

        double total = 0;
        for (int i = drop; i < drop + kept; i++) total += sorted[i];
        return total / kept;
    }

    /// <summary>The one-pass covariance, kept so a test can break it the way it breaks variance.</summary>
    public static double CovarianceOnePass(ReadOnlySpan<double> xs, ReadOnlySpan<double> ys)
    {
        RequirePairs(xs, ys);
        double sumX = 0, sumY = 0, sumXy = 0;
        for (int i = 0; i < xs.Length; i++)
        {
            sumX += xs[i];
            sumY += ys[i];
            sumXy += xs[i] * ys[i];
        }
        int n = xs.Length;
        return (sumXy - sumX * sumY / n) / (n - 1);
    }

    /// <summary>
    /// The sample covariance, by the co-moment recurrence: the two-variable Welford.
    ///
    /// <para>Divided by n − 1, to agree with <see cref="Summarise"/> about what a sample is.</para>
    /// </summary>
    public static double Covariance(ReadOnlySpan<double> xs, ReadOnlySpan<double> ys)
    {
        RequirePairs(xs, ys);
        double meanX = 0, meanY = 0, comoment = 0;
        for (int i = 0; i < xs.Length; i++)
        {
            double deltaX = xs[i] - meanX;
            meanX += deltaX / (i + 1);
            meanY += (ys[i] - meanY) / (i + 1);
            comoment += deltaX * (ys[i] - meanY);
        }
        return comoment / (xs.Length - 1);
    }

    /// <summary>
    /// Pearson's correlation, clamped to [−1, 1].
    ///
    /// <para>The clamp is not cosmetic: on perfectly collinear data the unclamped quotient can
    /// come out as 1.0000000000000002, and a reader who sees a correlation above one stops
    /// trusting the whole table. The n/(n−1) factor converts the population variances that
    /// <see cref="Float.VarianceWelford"/> returns into the sample variances the covariance is
    /// measured against.</para>
    /// </summary>
    public static double Correlation(ReadOnlySpan<double> xs, ReadOnlySpan<double> ys)
    {
        double covariance = Covariance(xs, ys);
        double spread = Math.Sqrt(Float.VarianceWelford(xs) * Float.VarianceWelford(ys));
        if (spread == 0) return double.NaN;
        int n = xs.Length;
        double scaled = covariance / (spread * ((double)n / (n - 1)));
        return Math.Min(1, Math.Max(-1, scaled));
    }

    /// <summary>The least-squares line through the points, via the same QR path as the fitting module.</summary>
    public static Line Regression(double[] xs, double[] ys)
    {
        RequirePairs(xs, ys);
        double[] coefficients = Linalg.LeastSquares(Linalg.Vandermonde(xs, 1), ys);
        return new Line(coefficients[1], coefficients[0]);
    }

    /// <summary>
    /// Anscombe's quartet: four datasets agreeing on every summary statistic here.
    ///
    /// <para>Published in 1973 to make exactly one point, and it has not needed restating since:
    /// the summary is not the data.</para>
    /// </summary>
    public static readonly AnscombeSet[] Anscombe =
    [
        new("I",
            [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5],
            [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]),
        new("II",
            [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5],
            [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74]),
        new("III",
            [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5],
            [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]),
        new("IV",
            [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8],
            [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89]),
    ];

    /// <summary>The same spread, moved bodily to a large offset. The variance does not change; the computed one does.</summary>
    public static double[] OffsetSample(double offset, ReadOnlySpan<double> spread)
    {
        double[] shifted = new double[spread.Length];
        for (int i = 0; i < spread.Length; i++) shifted[i] = offset + spread[i];
        return shifted;
    }

    private static void RequirePairs(ReadOnlySpan<double> xs, ReadOnlySpan<double> ys)
    {
        if (xs.Length != ys.Length) throw new StatisticsException("the two samples must be the same length");
        if (xs.Length < 2) throw new StatisticsException("this statistic needs at least two pairs");
    }
}
