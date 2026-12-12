namespace Almost.Numerics;

/// <summary>Thrown when the sample points cannot define an interpolant.</summary>
public sealed class InterpolationException(string message) : Exception(message);

/// <summary>A point to interpolate through.</summary>
public readonly record struct Point(double X, double Y);

/// <summary>How to pin down the two free constants at the ends of a cubic spline.</summary>
public abstract record SplineEnds
{
    /// <summary>
    /// Zero curvature at both ends.
    ///
    /// <para>The usual default, and wrong for most real data: it shows as a visible flattening at
    /// the ends, and it costs two orders of convergence. The test suite measures that.</para>
    /// </summary>
    public sealed record Natural : SplineEnds;

    /// <summary>End slopes supplied by the caller. Right when they are known, and worth knowing.</summary>
    public sealed record Clamped(double StartSlope, double EndSlope) : SplineEnds;
}

/// <summary>
/// Interpolation: drawing a curve through points, and the surprising ways that goes wrong.
///
/// <para>The naive expectation is that more data gives a better curve. The central result here is
/// that it does not: a polynomial through n equally spaced points gets <em>worse</em> as n grows on
/// perfectly smooth functions, with the error concentrated at the ends and growing without bound.
/// That is the Runge phenomenon, and it is not a rounding artefact — it is exact-arithmetic
/// behaviour, measurable here.</para>
///
/// <para>Two different fixes exist and are worth distinguishing. Keep the polynomial and move the
/// points (Chebyshev nodes), or keep the points and abandon the single polynomial for pieces of low
/// degree (splines). Production code almost always picks the second.</para>
/// </summary>
public static class Interp
{
    private static void CheckPoints(IReadOnlyList<Point> points, int minimum)
    {
        if (points.Count < minimum)
            throw new InterpolationException($"need at least {minimum} points, got {points.Count}");
        for (int i = 1; i < points.Count; i++)
            if (points[i].X <= points[i - 1].X)
                throw new InterpolationException("the points must be sorted by x, with no repeats");
    }

    /// <summary>
    /// Neville's algorithm: the value at x of the unique polynomial through all the points, with an
    /// error estimate thrown in for free.
    ///
    /// <para>The polynomial is never built. The table of interpolants is filled in by degree — first
    /// the lines through adjacent pairs, then the parabolas through adjacent triples — each row
    /// built from the one before. The last correction applied is a usable estimate of the error,
    /// which is the practical reason to prefer this over evaluating the Lagrange form: it says
    /// whether to believe the answer.</para>
    /// </summary>
    public static (double Y, double Error) Neville(IReadOnlyList<Point> points, double x)
    {
        CheckPoints(points, 1);
        int n = points.Count;
        double[] current = points.Select(point => point.Y).ToArray();
        double[] previous = (double[])current.Clone();
        double error = double.PositiveInfinity;

        for (int degree = 1; degree < n; degree++)
        {
            for (int i = 0; i < n - degree; i++)
            {
                double left = points[i].X;
                double right = points[i + degree].X;
                double width = left - right;
                if (width == 0) throw new InterpolationException("two points share an x");
                double blended = ((x - right) * current[i] - (x - left) * current[i + 1]) / width;
                previous[i] = current[i];
                current[i] = blended;
            }
            error = Math.Abs(current[0] - previous[0]);
        }
        return (current[0], error);
    }

    /// <summary>
    /// The Lagrange form, written out directly.
    ///
    /// <para>Mathematically identical to Neville, and here to be compared with it rather than used:
    /// it costs the same, carries no error estimate, and each basis polynomial is a product of
    /// differences that can overflow or lose precision for closely spaced points.</para>
    /// </summary>
    public static double Lagrange(IReadOnlyList<Point> points, double x)
    {
        CheckPoints(points, 1);
        double total = 0;
        for (int i = 0; i < points.Count; i++)
        {
            double basis = 1;
            for (int j = 0; j < points.Count; j++)
            {
                if (i == j) continue;
                basis *= (x - points[j].X) / (points[i].X - points[j].X);
            }
            total += points[i].Y * basis;
        }
        return total;
    }

    /// <summary>n equally spaced points across [a, b], inclusive of both ends.</summary>
    public static double[] UniformNodes(double a, double b, int count)
    {
        if (count < 2) throw new InterpolationException("need at least two nodes");
        return Enumerable.Range(0, count).Select(i => a + (b - a) * i / (count - 1)).ToArray();
    }

    /// <summary>
    /// Chebyshev nodes across [a, b]: points spaced evenly around a semicircle, projected onto the
    /// axis, so they crowd towards the ends.
    ///
    /// <para>This is the fix that keeps the single polynomial. The crowding is exactly what
    /// counteracts the error growth at the ends, and with these nodes polynomial interpolation of a
    /// smooth function converges — the opposite behaviour to equal spacing, from the same algorithm
    /// with different x values.</para>
    ///
    /// <para>These are the second-kind (extremal) nodes, which include the endpoints; that matters
    /// when the values at the ends are the ones being asked about.</para>
    /// </summary>
    public static double[] ChebyshevNodes(double a, double b, int count)
    {
        if (count < 2) throw new InterpolationException("need at least two nodes");
        var nodes = Enumerable.Range(0, count)
            .Select(i => (a + b) / 2 + (b - a) / 2 * -Math.Cos(Math.PI * i / (count - 1)))
            .ToArray();
        // Force the ends to be exactly a and b: cos(π) is -1 only up to rounding.
        nodes[0] = a;
        nodes[count - 1] = b;
        return nodes;
    }

    /// <summary>Runge's function, 1/(1 + 25x²) on [-1, 1]: smooth, bounded, and the standard counterexample.</summary>
    public static double Runge(double x) => 1 / (1 + 25 * x * x);

    /// <summary>
    /// The largest interpolation error on a fine grid: the number the Runge lesson plots.
    ///
    /// <para>Measured rather than bounded. A theoretical bound would have to be believed; this
    /// samples the difference at a thousand points and reports the worst.</para>
    /// </summary>
    public static double WorstError(Func<double, double> interpolant, Func<double, double> truth,
        double a, double b, int samples = 1001)
    {
        double worst = 0;
        for (int i = 0; i < samples; i++)
        {
            double x = a + (b - a) * i / (samples - 1);
            worst = Math.Max(worst, Math.Abs(interpolant(x) - truth(x)));
        }
        return worst;
    }

    /// <summary>Sample a function at given x values.</summary>
    public static Point[] Sample(Func<double, double> f, IReadOnlyList<double> xs) =>
        xs.Select(x => new Point(x, f(x))).ToArray();

    /// <summary>
    /// A cubic spline: a separate cubic on each interval, joined so that value, slope and curvature
    /// all match at every knot.
    ///
    /// <para>This is what "a smooth curve through points" means in practice, and the reason it beats
    /// a single polynomial is local control. A polynomial of degree 20 ties every point to every
    /// other, so moving one point changes the curve everywhere; a spline's cubics are joined only
    /// through the curvature system, so a moved point barely disturbs the far end. It also cannot
    /// oscillate: each piece is a cubic over a short interval.</para>
    ///
    /// <para>The construction reduces to a tridiagonal system in the curvatures, solved by the
    /// Thomas algorithm in O(n) rather than by a general matrix solve in O(n³). The system is
    /// diagonally dominant, so it needs no pivoting — one of the rare cases where the unpivoted
    /// elimination of <see cref="Linalg"/> is provably safe.</para>
    /// </summary>
    public sealed class Spline
    {
        private readonly Point[] points;
        private readonly double[] widths;
        private readonly double[] slopes;

        /// <summary>The knots, in order.</summary>
        public IReadOnlyList<Point> Points => points;

        /// <summary>The second derivative at each knot: the quantity the construction solves for.</summary>
        public IReadOnlyList<double> Curvature { get; }

        internal Spline(IReadOnlyList<Point> knots, SplineEnds ends)
        {
            CheckPoints(knots, 3);
            points = knots.ToArray();
            int n = points.Length;
            widths = new double[n - 1];
            slopes = new double[n - 1];
            for (int i = 0; i < n - 1; i++)
            {
                widths[i] = points[i + 1].X - points[i].X;
                slopes[i] = (points[i + 1].Y - points[i].Y) / widths[i];
            }

            var lower = new double[n];
            var diagonal = new double[n];
            var upper = new double[n];
            var right = new double[n];

            for (int i = 1; i < n - 1; i++)
            {
                lower[i] = widths[i - 1];
                diagonal[i] = 2 * (widths[i - 1] + widths[i]);
                upper[i] = widths[i];
                right[i] = 6 * (slopes[i] - slopes[i - 1]);
            }

            if (ends is SplineEnds.Clamped clamped)
            {
                diagonal[0] = 2 * widths[0];
                upper[0] = widths[0];
                right[0] = 6 * (slopes[0] - clamped.StartSlope);
                lower[n - 1] = widths[n - 2];
                diagonal[n - 1] = 2 * widths[n - 2];
                right[n - 1] = 6 * (clamped.EndSlope - slopes[n - 2]);
            }
            else
            {
                diagonal[0] = 1;
                diagonal[n - 1] = 1;
            }

            // Thomas algorithm: one forward sweep, one back.
            var c = new double[n];
            var d = new double[n];
            c[0] = upper[0] / diagonal[0];
            d[0] = right[0] / diagonal[0];
            for (int i = 1; i < n; i++)
            {
                double denominator = diagonal[i] - lower[i] * c[i - 1];
                c[i] = upper[i] / denominator;
                d[i] = (right[i] - lower[i] * d[i - 1]) / denominator;
            }
            var curvature = new double[n];
            curvature[n - 1] = d[n - 1];
            for (int i = n - 2; i >= 0; i--) curvature[i] = d[i] - c[i] * curvature[i + 1];
            Curvature = curvature;
        }

        /// <summary>Which interval x falls in, by binary search; clamped to the ends for extrapolation.</summary>
        private int IntervalFor(double x)
        {
            int low = 0, high = points.Length - 2;
            while (low < high)
            {
                int mid = (low + high + 1) / 2;
                if (points[mid].X <= x) low = mid;
                else high = mid - 1;
            }
            return low;
        }

        /// <summary>Evaluate the spline. Outside the knot range it extrapolates along the end cubic.</summary>
        public double At(double x)
        {
            int i = IntervalFor(x);
            double width = widths[i];
            double a = (points[i + 1].X - x) / width;
            double b = (x - points[i].X) / width;
            return a * points[i].Y + b * points[i + 1].Y
                 + ((a * a * a - a) * Curvature[i] + (b * b * b - b) * Curvature[i + 1])
                   * width * width / 6;
        }

        /// <summary>The slope. Continuous across every knot, which is the spline's defining property.</summary>
        public double SlopeAt(double x)
        {
            int i = IntervalFor(x);
            double width = widths[i];
            double a = (points[i + 1].X - x) / width;
            double b = (x - points[i].X) / width;
            return slopes[i]
                 + (-(3 * a * a - 1) * Curvature[i] + (3 * b * b - 1) * Curvature[i + 1]) * width / 6;
        }
    }

    public static Spline CubicSpline(IReadOnlyList<Point> points, SplineEnds? ends = null) =>
        new(points, ends ?? new SplineEnds.Natural());

    /// <summary>
    /// Linear interpolation, for comparison.
    ///
    /// <para>Continuous but with a visible kink at every knot, which is exactly where its error
    /// lives. Its error falls off as h², against h⁴ for a cubic spline — so halving the spacing buys
    /// four times the accuracy here and sixteen times there. The test suite measures both rates
    /// rather than asserting them.</para>
    /// </summary>
    public static Func<double, double> LinearInterpolation(IReadOnlyList<Point> points)
    {
        CheckPoints(points, 2);
        var knots = points.ToArray();
        return x =>
        {
            int i = 0;
            while (i < knots.Length - 2 && knots[i + 1].X < x) i++;
            double t = (x - knots[i].X) / (knots[i + 1].X - knots[i].X);
            return knots[i].Y + t * (knots[i + 1].Y - knots[i].Y);
        };
    }
}
