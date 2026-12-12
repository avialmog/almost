using Almost.Numerics;

namespace Almost.Numerics.Tests;

public class BisectionCannotFail
{
    private static double Sqrt2Residual(double x) => x * x - 2;
    private static double Sqrt2Derivative(double x) => 2 * x;

    [Fact]
    public void FindsTheRootFromABracket()
    {
        var result = Roots.Bisection(Sqrt2Residual, 1, 2);
        Assert.Equal(RootStop.Tolerance, result.Stop);
        Assert.Equal(Math.Sqrt(2), result.Root, 12);
    }

    [Fact]
    public void RefusesAnIntervalWhoseEndsAgreeInSign()
    {
        var result = Roots.Bisection(Sqrt2Residual, 2, 3);
        Assert.Equal(RootStop.NotBracketed, result.Stop);
        Assert.True(double.IsNaN(result.Root));
    }

    [Fact]
    public void HalvesTheBracketExactlyEveryStep()
    {
        var result = Roots.Bisection(Sqrt2Residual, 1, 2, new RootOptions(1e-15, 30));
        double[] widths = result.Iterations
            .Select(iteration => iteration.Bracket!.Value.High - iteration.Bracket!.Value.Low)
            .ToArray();
        for (int n = 1; n < widths.Length; n++) Assert.Equal(0.5, widths[n] / widths[n - 1], 12);
    }

    [Fact]
    public void NeedsAboutOneStepPerBitSoADoubleTakesAboutFiftyTwo()
    {
        // Tolerance 0 means "run until the bracket is two adjacent doubles". This is the case
        // that loops forever if the midpoint-equals-an-end test is left out.
        var result = Roots.Bisection(Sqrt2Residual, 1, 2, new RootOptions(0, 200));
        Assert.Equal(RootStop.Tolerance, result.Stop);
        Assert.InRange(result.Iterations.Count, 45, 60);
    }

    [Fact]
    public void WorksOnAFunctionThatIsNearlyFlatNearItsRoot()
    {
        // (x-1)^5 has a quintuple root at 1 and is flat for a long way around it. Every open
        // method struggles; bisection does not care, because it only reads the sign.
        var result = Roots.Bisection(x => Math.Pow(x - 1, 5), 0, 3, new RootOptions(0, 200));
        Assert.Equal(RootStop.Tolerance, result.Stop);
        Assert.Equal(1.0, result.Root, 12);
    }

    [Fact]
    public void ShowsWhyAResidualToleranceIsTheWrongStoppingTestOnAFlatRoot()
    {
        // A trap rather than a failure of the method. A tolerance on |f(x)| is not a tolerance
        // on x: the two are related by the slope, and here the slope at the root is zero.
        // Asking for |f| < 1e-20 on (x-1)^5 stops while x is still four digits away.
        static double Flat(double x) => Math.Pow(x - 1, 5);
        var loose = Roots.Bisection(Flat, 0, 3, new RootOptions(1e-20, 200));
        Assert.True(Math.Abs(loose.Iterations[^1].Fx) < 1e-20);
        Assert.True(Math.Abs(loose.Root - 1) > 1e-5);

        var tight = Roots.Bisection(Flat, 0, 3, new RootOptions(0, 200));
        Assert.True(Math.Abs(tight.Root - 1) < 1e-12);
    }

    [Fact]
    public void NewtonConvergesQuadratically()
    {
        var result = Roots.Newton(Sqrt2Residual, Sqrt2Derivative, 2);
        Assert.Equal(RootStop.Tolerance, result.Stop);
        Assert.True(Roots.ObservedOrder(result, Math.Sqrt(2)) > 1.8);
        Assert.True(result.Iterations.Count < 7);
    }

    [Fact]
    public void NewtonDoublesItsCorrectDigitsPerStep()
    {
        var result = Roots.Newton(Sqrt2Residual, Sqrt2Derivative, 2);
        double[] errors = result.Iterations.Select(i => Math.Abs(i.X - Math.Sqrt(2))).ToArray();
        Assert.True(errors[1] < errors[0] * errors[0] * 2);
        Assert.True(errors[2] < errors[1] * errors[1] * 2);
    }

    [Fact]
    public void NewtonStopsHonestlyWhenTheTangentIsHorizontal()
    {
        // x² + 1 never crosses zero. From x = 0 the derivative is 0 and there is nowhere to go.
        var result = Roots.Newton(x => x * x + 1, x => 2 * x, 0);
        Assert.Equal(RootStop.Degenerate, result.Stop);
    }

    [Fact]
    public void NewtonCyclesForeverBetweenTwoPointsThatEachPointAtTheOther()
    {
        // x³ - 2x + 2 from x = 0: Newton sends 0 -> 1 -> 0 -> 1 and never leaves.
        var result = Roots.Newton(x => Math.Pow(x, 3) - 2 * x + 2, x => 3 * x * x - 2, 0,
            new RootOptions(1e-12, 20));
        Assert.Equal(RootStop.Exhausted, result.Stop);
        var visited = result.Iterations.Select(i => i.X.ToString("F12")).ToHashSet();
        Assert.Equal(2, visited.Count);
    }

    [Fact]
    public void NewtonSlidesAwayToInfinityFromTheWrongSideOfAFlatTail()
    {
        // atan has a root at 0, but outside about |x| > 1.39 the tangent overshoots further
        // than it started, every step, forever.
        var result = Roots.Newton(Math.Atan, x => 1 / (1 + x * x), 2, new RootOptions(1e-12, 40));
        Assert.NotEqual(RootStop.Tolerance, result.Stop);
        Assert.True(Math.Abs(result.Iterations[^1].X) > 100);
    }

    [Fact]
    public void NewtonDegradesToLinearAtADoubleRoot()
    {
        // (x-1)² has a double root. Newton's error halves per step: bisection's speed, without
        // bisection's bracket. This is also the test that caught the duplicated final trace
        // point, which made the ratio come out as 1 on the last step.
        var result = Roots.Newton(x => (x - 1) * (x - 1), x => 2 * (x - 1), 2,
            new RootOptions(1e-12, 60));
        double[] errors = result.Iterations
            .Select(i => Math.Abs(i.X - 1)).Where(e => e > 1e-12).ToArray();
        Assert.True(errors.Length > 5);
        for (int n = 1; n < errors.Length; n++) Assert.Equal(0.5, errors[n] / errors[n - 1], 2);
    }
}

public class TheSecantMethodTradesADerivative
{
    private static double Sqrt2Residual(double x) => x * x - 2;

    [Fact]
    public void ConvergesAtAboutTheGoldenRatioNotTwo()
    {
        var result = Roots.Secant(Sqrt2Residual, 1, 2);
        Assert.Equal(RootStop.Tolerance, result.Stop);
        double order = Roots.ObservedOrder(result, Math.Sqrt(2));
        Assert.InRange(order, 1.3, 1.9);
    }

    [Fact]
    public void CostsFewerFunctionCallsThanNewtonForTheSameAccuracy()
    {
        var bySecant = Roots.Secant(Sqrt2Residual, 1, 2);
        var byNewton = Roots.Newton(Sqrt2Residual, x => 2 * x, 2);
        Assert.Equal(Math.Sqrt(2), bySecant.Root, 12);
        Assert.Equal(Math.Sqrt(2), byNewton.Root, 12);
        // Newton pays for f and f' every step; the secant method pays for f once.
        Assert.True(bySecant.Evaluations <= byNewton.Evaluations);
    }

    [Fact]
    public void KeepsNoBracketSoItCanLeaveTheRegionEntirely()
    {
        var result = Roots.Secant(Math.Atan, 2, 3, new RootOptions(1e-12, 40));
        Assert.NotEqual(RootStop.Tolerance, result.Stop);
    }
}

public class FalsePositionIsFastThenSlow
{
    [Fact]
    public void BeatsBisectionBadlyOnANearlyStraightFunction()
    {
        static double Line(double x) => 2 * x - 3;
        Assert.True(Roots.FalsePosition(Line, 0, 10).Iterations.Count <
                    Roots.Bisection(Line, 0, 10).Iterations.Count);
    }

    [Fact]
    public void IsSlowerThanBisectionWhenOneEndIsVerySteep()
    {
        // x^20 - 1 is flat near 0 and explodes near 1.2: the right end is retained again and
        // again, the bracket never shrinks from that side, and progress crawls.
        static double Steep(double x) => Math.Pow(x, 20) - 1;
        var options = new RootOptions(1e-10, 300);
        Assert.True(Roots.FalsePosition(Steep, 0, 1.2, options).Iterations.Count >
                    Roots.Bisection(Steep, 0, 1.2, options).Iterations.Count);
    }

    [Fact]
    public void KeepsItsBracketEvenWhileItCrawls()
    {
        var result = Roots.FalsePosition(x => Math.Pow(x, 20) - 1, 0, 1.2,
            new RootOptions(1e-10, 300));
        Assert.Equal(RootStop.Tolerance, result.Stop);
        Assert.Equal(1.0, result.Root, 8);
    }
}

public class BrentIsTheOneToShip
{
    private static double Sqrt2Residual(double x) => x * x - 2;

    [Fact]
    public void FindsTheRootWithABracketAndNoDerivative()
    {
        var result = Roots.Brent(Sqrt2Residual, 1, 2);
        Assert.Equal(RootStop.Tolerance, result.Stop);
        Assert.Equal(Math.Sqrt(2), result.Root, 12);
    }

    [Fact]
    public void NeedsFarFewerEvaluationsThanBisection()
    {
        static double Steep(double x) => Math.Pow(x, 20) - 1;
        var options = new RootOptions(1e-12, 300);
        var byBrent = Roots.Brent(Steep, 0, 1.2, options);
        Assert.Equal(RootStop.Tolerance, byBrent.Stop);
        Assert.True(byBrent.Evaluations < Roots.Bisection(Steep, 0, 1.2, options).Evaluations);
    }

    [Fact]
    public void SurvivesTheFunctionsThatDefeatNewton()
    {
        var result = Roots.Brent(Math.Atan, -2, 3);
        Assert.Equal(RootStop.Tolerance, result.Stop);
        Assert.Equal(0.0, result.Root, 10);
    }

    [Fact]
    public void NeverLeavesItsBracket()
    {
        var result = Roots.Brent(x => Math.Cos(x) - x, 0, 2);
        foreach (var iteration in result.Iterations)
        {
            Assert.InRange(iteration.X, iteration.Bracket!.Value.Low, iteration.Bracket!.Value.High);
        }
    }
}

public class ANumericalDerivativeCostsNewtonItsLastDigits
{
    private static double Sqrt2Residual(double x) => x * x - 2;

    [Fact]
    public void StillFindsTheRoot()
    {
        var result = Roots.Newton(Sqrt2Residual, Roots.NumericalDerivative(Sqrt2Residual), 2);
        Assert.Equal(Math.Sqrt(2), result.Root, 10);
    }

    [Fact]
    public void ApproximatesTheTrueDerivativeToAboutTenDigitsNotSixteen()
    {
        double approximate = Roots.NumericalDerivative(Sqrt2Residual)(3);
        double relative = Math.Abs((approximate - 6) / 6);
        Assert.True(relative < 1e-9);
        // And not better than that: this is the ε^(2/3) floor, not a bug.
        Assert.True(relative > 0);
    }
}

public class ObservedOrderIsHonestAboutWhatItKnows
{
    [Fact]
    public void HasNothingToSayAboutARunThatConvergedImmediately()
    {
        var result = Roots.Newton(x => x * x - 2, x => 2 * x, Math.Sqrt(2));
        Assert.True(double.IsNaN(Roots.ObservedOrder(result, Math.Sqrt(2))));
    }

    [Fact]
    public void SeparatesTheMethodsOnTheSameProblem()
    {
        static double F(double x) => x * x - 2;
        double byBisection = Roots.ObservedOrder(
            Roots.Bisection(F, 1, 2, new RootOptions(1e-13, 100)), Math.Sqrt(2));
        double byNewton = Roots.ObservedOrder(Roots.Newton(F, x => 2 * x, 2), Math.Sqrt(2));
        Assert.True(byBisection < byNewton);
    }
}
