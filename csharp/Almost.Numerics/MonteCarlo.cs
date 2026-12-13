namespace Almost.Numerics;

/// <summary>
/// Monte Carlo, and the square root that will not go away.
/// </summary>
/// <remarks>
/// The error of an average of n independent samples falls as 1/√n, so a hundred times more work buys
/// one more correct digit. That is not a property of a language, and this port reproduces the
/// TypeScript one exactly — because the generator is reproduced exactly.
///
/// That is the interesting part of porting this module. <see cref="Mulberry32"/> is thirty-two-bit
/// integer arithmetic, which JavaScript expresses through <c>Math.imul</c> and the <c>&gt;&gt;&gt;</c>
/// operator and C# expresses with <c>unchecked</c> <c>uint</c>; both are the same bits, so the two
/// implementations emit identical sequences. Measured: seed 42 gives 0.6011037519201636 in both, and
/// ten thousand darts at seed 7919 land 7,786 inside the quarter circle in both.
///
/// A port of a randomised algorithm is usually impossible to check — two runs disagree and there is
/// no way to tell a bug from the noise. Here it is checkable to the last bit, and the only reason is
/// that the generator was written out rather than taken from the platform. <c>System.Random</c>
/// would have made the two languages incomparable, and would also have changed its own answers
/// between .NET versions.
/// </remarks>
public class SamplingException : Exception
{
    public SamplingException(string message) : base(message) { }
}

public static class MonteCarlo
{
    /// <summary>
    /// Mulberry32, bit-for-bit identical to the JavaScript implementation.
    /// </summary>
    /// <remarks>
    /// The casts are the whole translation: JavaScript's <c>Math.imul</c> is a wrapping 32-bit
    /// multiply, which is what <c>unchecked</c> gives here, and <c>&gt;&gt;&gt;</c> is a logical shift,
    /// which is a shift of a <c>uint</c>.
    /// </remarks>
    public static Func<double> Mulberry32(uint seed)
    {
        var a = seed;
        return () =>
        {
            unchecked
            {
                a += 0x6d2b79f5u;
                var t = a ^ (a >> 15);
                t *= 1u | a;
                t = (t + ((t ^ (t >> 7)) * (61u | t))) ^ t;
                return (t ^ (t >> 14)) / 4294967296.0;
            }
        };
    }

    public readonly record struct DartResult(double Estimate, int Inside, int Thrown, double Error);

    /// <summary>Throw n darts at the unit square and count the ones inside the quarter circle.</summary>
    public static DartResult DartsForPi(int n, uint seed)
    {
        if (n < 1) throw new SamplingException("a dart count must be a positive integer");
        var random = Mulberry32(seed);
        var inside = 0;
        for (var i = 0; i < n; i += 1)
        {
            var x = random();
            var y = random();
            if (x * x + y * y <= 1) inside += 1;
        }
        var estimate = 4.0 * inside / n;
        return new DartResult(estimate, inside, n, Math.Abs(estimate - Math.PI));
    }

    /// <summary>The mean absolute error over several seeds — one run is noise, not a measurement.</summary>
    public static double MeanDartError(int n, int runs = 20)
    {
        double total = 0;
        for (var run = 1; run <= runs; run += 1) total += DartsForPi(n, (uint)(run * 7919)).Error;
        return total / runs;
    }

    /// <summary>The exponent fitted to two (n, error) points. The theory says −0.5.</summary>
    public static double FittedExponent(double n1, double error1, double n2, double error2)
    {
        if (n1 <= 0 || n2 <= 0 || error1 <= 0 || error2 <= 0)
        {
            throw new SamplingException("an exponent fit needs positive sizes and errors");
        }
        return Math.Log(error2 / error1) / Math.Log(n2 / n1);
    }

    /// <summary>How many samples a target error needs, extrapolated by the 1/√n law.</summary>
    public static double SamplesForError(double measuredError, double atSize, double target)
    {
        if (target <= 0) throw new SamplingException("a target error must be positive");
        return Math.Pow(measuredError / target, 2) * atSize;
    }

    /* ---------------------------------------------------------------------------------------
     * Integration, three samplings
     * ------------------------------------------------------------------------------------ */

    /// <summary>Plain Monte Carlo: the mean of f at n independent uniform points of [0, 1].</summary>
    public static double Plain(Func<double, double> f, int n, uint seed)
    {
        var random = Mulberry32(seed);
        double total = 0;
        for (var i = 0; i < n; i += 1) total += f(random());
        return total / n;
    }

    /// <summary>Antithetic variates: each u paired with 1 − u. A constant factor, for a monotone f.</summary>
    public static double Antithetic(Func<double, double> f, int n, uint seed)
    {
        if (n % 2 != 0) throw new SamplingException("antithetic sampling needs an even count");
        var random = Mulberry32(seed);
        double total = 0;
        for (var i = 0; i < n / 2; i += 1)
        {
            var u = random();
            total += (f(u) + f(1 - u)) / 2;
        }
        return total / (n / 2);
    }

    /// <summary>
    /// Stratified sampling: one sample inside each of n equal boxes.
    /// </summary>
    /// <remarks>
    /// This is the one that changes the exponent rather than the constant, and the reason is that it
    /// is barely random — a grid with jittered points. Which also says where it stops: in d
    /// dimensions it needs k^d boxes.
    /// </remarks>
    public static double Stratified(Func<double, double> f, int n, uint seed)
    {
        var random = Mulberry32(seed);
        double total = 0;
        for (var i = 0; i < n; i += 1) total += f((i + random()) / n);
        return total / n;
    }

    /// <summary>The mean absolute error of one sampling scheme over several seeds.</summary>
    public static double MeanIntegrationError(
        Func<Func<double, double>, int, uint, double> scheme,
        Func<double, double> f,
        double truth,
        int n,
        int runs = 40)
    {
        double total = 0;
        for (var run = 1; run <= runs; run += 1) total += Math.Abs(scheme(f, n, (uint)(run * 104_729)) - truth);
        return total / runs;
    }

    /* ---------------------------------------------------------------------------------------
     * Where Monte Carlo wins: dimension
     * ------------------------------------------------------------------------------------ */

    /// <summary>∫ over [0,1]^d of exp(Σxᵢ) = (e−1)^d, exact in every dimension.</summary>
    public static double ExponentialSumIntegral(int d) => Math.Pow(Math.E - 1, d);

    /// <summary>The midpoint rule on a full d-dimensional grid: k^d evaluations.</summary>
    public static double GridIntegral(int d, int pointsPerAxis)
    {
        if (d < 1 || pointsPerAxis < 1) throw new SamplingException("a grid needs at least one point per axis");
        var total = Math.Pow(pointsPerAxis, d);
        if (total > 2e6) throw new SamplingException("that grid would need more evaluations than this should run");
        var count = (long)total;
        double sum = 0;
        for (long i = 0; i < count; i += 1)
        {
            double coordinateSum = 0;
            var rest = i;
            for (var k = 0; k < d; k += 1)
            {
                coordinateSum += (rest % pointsPerAxis + 0.5) / pointsPerAxis;
                rest /= pointsPerAxis;
            }
            sum += Math.Exp(coordinateSum);
        }
        return sum / count;
    }

    /// <summary>The same integral by Monte Carlo, with the same number of evaluations.</summary>
    public static double MonteCarloIntegral(int d, long n, uint seed)
    {
        var random = Mulberry32(seed);
        double sum = 0;
        for (long i = 0; i < n; i += 1)
        {
            double coordinateSum = 0;
            for (var k = 0; k < d; k += 1) coordinateSum += random();
            sum += Math.Exp(coordinateSum);
        }
        return sum / n;
    }

    public readonly record struct DimensionRow(
        int Dimension,
        int PointsPerAxis,
        long Evaluations,
        double GridError,
        double MonteCarloError,
        string Winner);

    /// <summary>The comparison at one dimension, at a matched budget.</summary>
    public static DimensionRow CompareAtDimension(int d, int budget = 10_000, int runs = 10)
    {
        var pointsPerAxis = Math.Max(2, (int)Math.Floor(Math.Pow(budget, 1.0 / d)));
        var evaluations = (long)Math.Pow(pointsPerAxis, d);
        var truth = ExponentialSumIntegral(d);
        var gridError = Math.Abs(GridIntegral(d, pointsPerAxis) - truth) / truth;
        double monteCarloError = 0;
        for (var run = 1; run <= runs; run += 1)
        {
            monteCarloError += Math.Abs(MonteCarloIntegral(d, evaluations, (uint)(run * 7919)) - truth) / truth;
        }
        monteCarloError /= runs;
        return new DimensionRow(
            d,
            pointsPerAxis,
            evaluations,
            gridError,
            monteCarloError,
            gridError < monteCarloError ? "grid" : "monte carlo");
    }

    /* ---------------------------------------------------------------------------------------
     * Buffon's needle
     * ------------------------------------------------------------------------------------ */

    /// <summary>
    /// Buffon's needle: π ≈ 2n/hits, which is worse than the darts twice over.
    /// </summary>
    /// <remarks>
    /// The estimator is a ratio, so its relative error takes a contribution from both counts; and it
    /// divides by a hit count that can be zero, in which case there is no answer at all. Returning
    /// NaN is the honest report — returning infinity would be a division by zero dressed as a
    /// measurement.
    /// </remarks>
    public static double BuffonNeedle(int n, uint seed)
    {
        if (n < 1) throw new SamplingException("a throw count must be a positive integer");
        var random = Mulberry32(seed);
        var hits = 0;
        for (var i = 0; i < n; i += 1)
        {
            var centre = random() * 0.5;
            var angle = random() * Math.PI;
            if (centre <= 0.5 * Math.Sin(angle)) hits += 1;
        }
        return hits == 0 ? double.NaN : 2.0 * n / hits;
    }

    public static double MeanBuffonError(int n, int runs = 20)
    {
        double total = 0;
        for (var run = 1; run <= runs; run += 1) total += Math.Abs(BuffonNeedle(n, (uint)(run * 7919)) - Math.PI);
        return total / runs;
    }

    /* ---------------------------------------------------------------------------------------
     * Saying how uncertain the answer is
     * ------------------------------------------------------------------------------------ */

    public readonly record struct Interval(double Mean, double StandardError, double Low, double High);

    /// <summary>
    /// The mean of a sample with its 95 % interval.
    /// </summary>
    /// <remarks>
    /// A Monte Carlo result without one of these is not a result. Uses the *sample* variance (n − 1),
    /// the same choice the statistics module had to make explicit — and the one this port got wrong
    /// the first time round in <c>Statistics.Summarise</c>.
    /// </remarks>
    public static Interval ConfidenceInterval(IReadOnlyList<double> samples)
    {
        if (samples.Count < 2) throw new SamplingException("an interval needs at least two samples");
        var n = samples.Count;
        var mean = samples.Sum() / n;
        var variance = samples.Sum(value => (value - mean) * (value - mean)) / (n - 1);
        var standardError = Math.Sqrt(variance / n);
        return new Interval(mean, standardError, mean - 1.96 * standardError, mean + 1.96 * standardError);
    }
}
