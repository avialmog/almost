using Almost.Numerics;

namespace Almost.Numerics.Tests;

public class PolynomialInterpolation
{
    private static double Parabola(double x) => 2 * x * x - 3 * x + 1;
    private static Point[] Points() => Interp.Sample(Parabola, [-1, 0, 1, 2]);

    [Fact]
    public void ReproducesAPolynomialItHasEnoughPointsFor()
    {
        foreach (double x in new[] { -0.7, 0.3, 1.5 })
            Assert.Equal(Parabola(x), Interp.Neville(Points(), x).Y, 12);
    }

    [Fact]
    public void PassesThroughEverySamplePoint()
    {
        foreach (var point in Points())
            Assert.Equal(point.Y, Interp.Neville(Points(), point.X).Y, 12);
    }

    [Fact]
    public void AgreesWithTheLagrangeForm()
    {
        foreach (double x in new[] { -0.9, 0.1, 1.9 })
            Assert.Equal(Interp.Lagrange(Points(), x), Interp.Neville(Points(), x).Y, 11);
    }

    [Fact]
    public void ReportsAnErrorEstimateThatTracksTheRealError()
    {
        // Four points cannot capture a sine over a wide interval; the estimate should notice.
        var coarse = Interp.Sample(Math.Sin, [0, 1, 2, 3]);
        var (y, error) = Interp.Neville(coarse, 1.5);
        double real = Math.Abs(y - Math.Sin(1.5));
        Assert.True(error > real / 100);
        Assert.True(error < Math.Max(real, 1e-12) * 1000);
    }

    [Fact]
    public void RefusesUnsortedOrRepeatedXValues()
    {
        Assert.Throws<InterpolationException>(() =>
            Interp.Neville([new Point(1, 1), new Point(0, 0)], 0.5));
        Assert.Throws<InterpolationException>(() =>
            Interp.Neville([new Point(1, 1), new Point(1, 2)], 0.5));
    }
}

public class TheRungePhenomenon
{
    private static double ErrorWithUniformNodes(int count) => Interp.WorstError(
        x => Interp.Lagrange(Interp.Sample(Interp.Runge, Interp.UniformNodes(-1, 1, count)), x),
        Interp.Runge, -1, 1);

    [Fact]
    public void GetsWorseAsPointsAreAddedOnAPerfectlySmoothFunction()
    {
        double few = ErrorWithUniformNodes(6);
        double more = ErrorWithUniformNodes(12);
        double many = ErrorWithUniformNodes(20);
        Assert.True(more > few);
        Assert.True(many > more);
    }

    [Fact]
    public void DivergesRatherThanMerelyConvergingSlowly()
    {
        // At 24 equally spaced points the error exceeds the function's entire range, which is 1.
        Assert.True(ErrorWithUniformNodes(24) > 1);
    }

    [Fact]
    public void IsStillExactAtTheSamplePointsWhichIsWhyItFoolsPeople()
    {
        double[] nodes = Interp.UniformNodes(-1, 1, 16);
        var points = Interp.Sample(Interp.Runge, nodes);
        foreach (double node in nodes)
            Assert.Equal(Interp.Runge(node), Interp.Lagrange(points, node), 8);
    }

    [Fact]
    public void PutsItsErrorAtTheEndsNotInTheMiddle()
    {
        // Measured at 16 nodes: about 2.1 near the end against 0.024 in the middle, a factor
        // of nearly ninety. The middle is converging; it is the ends that are diverging.
        var points = Interp.Sample(Interp.Runge, Interp.UniformNodes(-1, 1, 16));
        double Interpolant(double x) => Interp.Lagrange(points, x);
        double nearEnd = Interp.WorstError(Interpolant, Interp.Runge, -1, -0.8);
        double middle = Interp.WorstError(Interpolant, Interp.Runge, -0.3, 0.3);
        Assert.True(nearEnd > middle * 50);
    }
}

public class ChebyshevNodesAreTheSamePolynomialWithBetterPoints
{
    private static double ErrorWithChebyshev(int count) => Interp.WorstError(
        x => Interp.Lagrange(Interp.Sample(Interp.Runge, Interp.ChebyshevNodes(-1, 1, count)), x),
        Interp.Runge, -1, 1);

    [Fact]
    public void ConvergesWhereEqualSpacingDiverges()
    {
        Assert.True(ErrorWithChebyshev(40) < ErrorWithChebyshev(6));
        Assert.True(ErrorWithChebyshev(40) < 1e-3);
    }

    [Fact]
    public void ConvergesGeometricallyButSlowlyForThisFunction()
    {
        // Runge's function has poles at ±i/5, close to the interval, so the convergence factor
        // per added node is only about 1.22 — roughly a factor of 50 for each twenty nodes.
        // Chebyshev interpolation converges; it is not magic, and a function with a nearby
        // singularity is genuinely hard for any polynomial.
        double ratio = ErrorWithChebyshev(20) / ErrorWithChebyshev(40);
        Assert.InRange(ratio, 20, 200);
    }

    [Fact]
    public void BeatsEqualSpacingByOrdersOfMagnitudeAtTheSameCost()
    {
        double uniform = Interp.WorstError(
            x => Interp.Lagrange(Interp.Sample(Interp.Runge, Interp.UniformNodes(-1, 1, 20)), x),
            Interp.Runge, -1, 1);
        // Measured: 0.045 against 8.6, a factor of about 190, at exactly the same number of
        // function samples and the same arithmetic.
        Assert.True(ErrorWithChebyshev(20) < uniform / 100);
    }

    [Fact]
    public void IncludesBothEndpointsExactly()
    {
        double[] nodes = Interp.ChebyshevNodes(-2, 5, 9);
        Assert.Equal(-2, nodes[0]);
        Assert.Equal(5, nodes[^1]);
    }

    [Fact]
    public void CrowdsTowardsTheEndsWhichIsTheEntireMechanism()
    {
        double[] nodes = Interp.ChebyshevNodes(-1, 1, 11);
        double[] gaps = nodes.Skip(1).Select((x, i) => x - nodes[i]).ToArray();
        Assert.True(gaps[0] < gaps[gaps.Length / 2]);
    }

    [Fact]
    public void IsSortedAndInsideTheInterval()
    {
        double[] nodes = Interp.ChebyshevNodes(0, 10, 13);
        for (int i = 1; i < nodes.Length; i++) Assert.True(nodes[i] > nodes[i - 1]);
        foreach (double x in nodes) Assert.InRange(x, 0, 10);
    }
}

public class CubicSplines
{
    private static Point[] RungePoints() =>
        Interp.Sample(Interp.Runge, Interp.UniformNodes(-1, 1, 16));

    [Fact]
    public void PassesThroughEveryKnot()
    {
        var spline = Interp.CubicSpline(RungePoints());
        foreach (var point in RungePoints()) Assert.Equal(point.Y, spline.At(point.X), 11);
    }

    [Fact]
    public void DoesNotOscillateWhereAPolynomialDoes()
    {
        var points = RungePoints();
        var spline = Interp.CubicSpline(points);
        double byPolynomial = Interp.WorstError(x => Interp.Lagrange(points, x), Interp.Runge, -1, 1);
        double bySpline = Interp.WorstError(spline.At, Interp.Runge, -1, 1);
        Assert.True(bySpline < 0.05);
        Assert.True(bySpline < byPolynomial / 10);
    }

    [Fact]
    public void HasAContinuousSlopeAcrossEveryKnot()
    {
        var spline = Interp.CubicSpline(Interp.Sample(Math.Sin, Interp.UniformNodes(0, 6, 13)));
        foreach (var point in spline.Points.Skip(1).SkipLast(1))
        {
            const double h = 1e-7;
            Assert.Equal(spline.SlopeAt(point.X - h), spline.SlopeAt(point.X + h), 6);
        }
    }

    [Fact]
    public void HasASlopeThatMatchesAFiniteDifferenceOfItsOwnValues()
    {
        var spline = Interp.CubicSpline(Interp.Sample(Math.Sin, Interp.UniformNodes(0, 6, 13)));
        foreach (double x in new[] { 0.5, 2.2, 4.7 })
        {
            const double h = 1e-6;
            Assert.Equal((spline.At(x + h) - spline.At(x - h)) / (2 * h), spline.SlopeAt(x), 7);
        }
    }

    [Fact]
    public void ConvergesAtFourthOrderClampedAndOnlySecondUnclamped()
    {
        // The most practical fact in the module. A cubic spline is fourth-order accurate in its
        // interior, so halving the spacing should cut the error sixteen-fold. A *natural*
        // spline forces the wrong curvature at the two end knots, and that error is only second
        // order — and it does not stay at the ends, it sets the global maximum. Measured over
        // [0, 3] on sin: natural goes 1.0e-3 → 2.4e-4 → 6.1e-5, a ratio of about 4; clamped
        // goes 5.3e-5 → 3.3e-6 → 2.0e-7, a ratio of about 16.
        //
        // So "use a cubic spline" is not the whole advice. If the end slopes are known, clamping
        // them is worth two orders of convergence for one line of code.
        double ErrorFor(int count, bool clamped)
        {
            double[] xs = Interp.UniformNodes(0, 3, count);
            var spline = Interp.CubicSpline(Interp.Sample(Math.Sin, xs),
                clamped ? new SplineEnds.Clamped(Math.Cos(0), Math.Cos(3)) : new SplineEnds.Natural());
            return Interp.WorstError(spline.At, Math.Sin, 0, 3);
        }

        Assert.InRange(ErrorFor(9, false) / ErrorFor(17, false), 3, 6);
        Assert.InRange(ErrorFor(9, true) / ErrorFor(17, true), 12, 22);
        foreach (int count in new[] { 9, 17, 33 })
            Assert.True(ErrorFor(count, true) < ErrorFor(count, false));
    }

    [Fact]
    public void ZeroEndCurvatureIsAChoiceAndAVisiblyWrongOneForThisData()
    {
        double[] xs = Interp.UniformNodes(0, 3, 7);
        var natural = Interp.CubicSpline(Interp.Sample(Math.Sin, xs));
        var clamped = Interp.CubicSpline(Interp.Sample(Math.Sin, xs),
            new SplineEnds.Clamped(Math.Cos(0), Math.Cos(3)));

        Assert.Equal(0, natural.Curvature[^1]);
        Assert.True(Math.Abs(clamped.Curvature[^1]) > 0.01);
        Assert.True(Interp.WorstError(clamped.At, Math.Sin, 2.5, 3) <
                    Interp.WorstError(natural.At, Math.Sin, 2.5, 3));
    }

    [Fact]
    public void IsLocalSoMovingOneKnotBarelyChangesTheFarEnd()
    {
        double[] xs = Interp.UniformNodes(0, 10, 11);
        var baseline = Interp.Sample(Math.Sin, xs);
        var nudged = baseline
            .Select((point, i) => i == 1 ? new Point(point.X, point.Y + 1) : point)
            .ToArray();
        var before = Interp.CubicSpline(baseline);
        var after = Interp.CubicSpline(nudged);

        double nearChange = Math.Abs(after.At(1.5) - before.At(1.5));
        double farFromChange = Math.Abs(after.At(9.5) - before.At(9.5));
        Assert.True(nearChange > 0.1);
        Assert.True(farFromChange < nearChange / 100);
    }

    [Fact]
    public void RefusesFewerThanThreePoints() =>
        Assert.Throws<InterpolationException>(() =>
            Interp.CubicSpline(Interp.Sample(Math.Sin, [0, 1])));

    [Fact]
    public void HandlesUnevenlySpacedKnots()
    {
        double[] xs = [0, 0.1, 0.15, 1, 3, 3.2, 7];
        var spline = Interp.CubicSpline(Interp.Sample(Math.Sin, xs));
        foreach (double x in xs) Assert.Equal(Math.Sin(x), spline.At(x), 11);
    }
}

public class LinearInterpolationIsSecondOrder
{
    [Fact]
    public void HalvingTheSpacingCutsTheErrorAboutFourFold()
    {
        double ErrorFor(int count) => Interp.WorstError(
            Interp.LinearInterpolation(Interp.Sample(Math.Sin, Interp.UniformNodes(0, 3, count))),
            Math.Sin, 0, 3);
        Assert.InRange(ErrorFor(9) / ErrorFor(17), 3, 5.5);
    }

    [Fact]
    public void IsMuchWorseThanASplineAtTheSameKnots()
    {
        double[] xs = Interp.UniformNodes(0, 3, 9);
        double linear = Interp.WorstError(
            Interp.LinearInterpolation(Interp.Sample(Math.Sin, xs)), Math.Sin, 0, 3);
        var spline = Interp.CubicSpline(Interp.Sample(Math.Sin, xs));
        Assert.True(Interp.WorstError(spline.At, Math.Sin, 0, 3) < linear / 10);
    }
}
