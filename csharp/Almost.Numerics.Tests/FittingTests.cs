namespace Almost.Numerics.Tests;

public class LinearFitTests
{
    [Fact]
    public void RecoversALineFromExactData()
    {
        var data = new double[] { 0, 1, 2, 3, 4 }.Select(x => new Point(x, 5 - x)).ToList();
        Fit fit = Fitting.Polynomial(data, 1);
        Assert.Equal(5.0, fit.Parameters[0], 10);
        Assert.Equal(-1.0, fit.Parameters[1], 10);
        Assert.Equal(0.0, fit.ResidualSumOfSquares, 10);
        Assert.Equal(1.0, fit.RSquared, 12);
        Assert.Equal(FitRoute.LinearExact, fit.Route);
    }

    [Fact]
    public void NeedsNoStartingGuessAndNoIterations()
    {
        // The whole advantage of the linear route in one assertion: zero evaluations, because
        // there is nothing to search. No start, no local minima, no convergence to check.
        var data = Fitting.SyntheticData((p, x) => p[0] + p[1] * x, [5, -1], [0, 1, 2, 3, 4], 0.1);
        Assert.Equal(0, Fitting.Polynomial(data, 1).Evaluations);
    }

    [Fact]
    public void FitsACurveBecauseLinearInItsParametersIsNotAStraightLine()
    {
        // The distinction the module opens with. y = 2x² - x + 7 is a parabola and its fit is
        // exact and non-iterative, because the parameters enter linearly.
        var data = new double[] { -2, -1, 0, 1, 2, 3 }
            .Select(x => new Point(x, 2 * x * x - x + 7)).ToList();
        Fit fit = Fitting.Polynomial(data, 2);
        Assert.Equal(7.0, fit.Parameters[0], 9);
        Assert.Equal(-1.0, fit.Parameters[1], 9);
        Assert.Equal(2.0, fit.Parameters[2], 9);
        Assert.True(fit.ResidualSumOfSquares < 1e-20, $"rss {fit.ResidualSumOfSquares}");
    }

    [Fact]
    public void IsRobustToNoiseAndReportsHowMuchIsLeftOver()
    {
        var xs = Enumerable.Range(0, 30).Select(i => i / 3.0).ToArray();
        var data = Fitting.SyntheticData((p, x) => p[0] + p[1] * x, [2, 0.5], xs, 0.4, 7);
        Fit fit = Fitting.Polynomial(data, 1);

        // Explicit tolerances rather than xUnit's decimal-places form, which rounds: the fitted
        // intercept is 2.0528 and the slope 0.4888, and "within 1 decimal place" rounds the
        // first to 2.1 and fails a fit that is well inside the noise it was given.
        //
        // The sizes are worth reading. Noise of ±0.2 on thirty points moved the intercept by
        // 0.053 and the slope by 0.011 — averaging over the points recovers the parameters far
        // more precisely than any single measurement, which is the reason to fit rather than to
        // read two points off the ends.
        Assert.True(Math.Abs(fit.Parameters[0] - 2) < 0.1, $"intercept {fit.Parameters[0]}");
        Assert.True(Math.Abs(fit.Parameters[1] - 0.5) < 0.02, $"slope {fit.Parameters[1]}");
        // The standard error is the useful output: it says the typical residual is about the
        // size of the noise that was put in, which is the fit admitting what it cannot explain.
        Assert.InRange(fit.StandardError, 0.05, 0.25);
    }

    [Fact]
    public void WarnsInItsArithmeticThatAModelWithAsManyParametersAsPointsProvesNothing()
    {
        // Three points, a degree-two fit: the parabola passes through all three exactly, r² is
        // 1, and absolutely nothing has been learned. The standard error is the honest figure,
        // and with n = p it is NaN rather than zero — the arithmetic refusing to divide by the
        // zero degrees of freedom left over.
        var data = new List<Point> { new(0, 1), new(1, 4), new(2, 11) };
        Fit fit = Fitting.Polynomial(data, 2);
        Assert.True(fit.ResidualSumOfSquares < 1e-20);
        Assert.Equal(1.0, fit.RSquared, 10);
        Assert.True(double.IsNaN(fit.StandardError));
    }

    [Fact]
    public void RefusesAFitWithFewerPointsThanParameters()
    {
        var data = new List<Point> { new(0, 1), new(1, 2) };
        Assert.Throws<FitException>(() => Fitting.Polynomial(data, 5));
        Assert.Throws<FitException>(() => Fitting.Polynomial(data, -1));
    }

    [Fact]
    public void EvaluatesByHornersRuleAgreeingWithTheDirectPowers()
    {
        // Horner's rule is not only faster — it is more accurate, because it never forms a
        // large power that then has to cancel against another. On well-scaled input the two
        // agree; the reason to prefer it shows up at larger x.
        double[] coefficients = [1, -2, 0.5, 3];
        foreach (double x in new[] { -3.0, -0.5, 0, 1.25, 7 })
        {
            double direct = 0;
            for (int power = 0; power < coefficients.Length; power++)
                direct += coefficients[power] * Math.Pow(x, power);
            Assert.Equal(direct, Fitting.EvaluatePolynomial(coefficients, x), 10);
        }
    }
}

public class NonlinearFitTests
{
    private static readonly double[] Xs = Enumerable.Range(0, 15).Select(i => i * 0.25).ToArray();

    [Fact]
    public void RecoversADecayingExponentialFromExactData()
    {
        var data = Fitting.SyntheticData(Fitting.ExponentialDecay, [3, 0.8], Xs);
        Fit fit = Fitting.Nonlinear(data, Fitting.ExponentialDecay, [1, 1]);
        Assert.Equal(3.0, fit.Parameters[0], 5);
        Assert.Equal(0.8, fit.Parameters[1], 5);
        Assert.Equal(FitRoute.NonlinearSearch, fit.Route);
    }

    [Fact]
    public void CostsHundredsOfEvaluationsWhereTheLinearRouteCostsNone()
    {
        var data = Fitting.SyntheticData(Fitting.ExponentialDecay, [3, 0.8], Xs);
        Fit fit = Fitting.Nonlinear(data, Fitting.ExponentialDecay, [1, 1]);
        Assert.True(fit.Evaluations > 100, $"only {fit.Evaluations} evaluations");
    }

    [Fact]
    public void RecoversAGaussianPeakHeightCentreAndWidthTogether()
    {
        // Three parameters, two of them inside the exponent, and a landscape where a bad start
        // sees a flat plain. The start here is deliberately rough rather than near-perfect.
        var xs = Enumerable.Range(0, 40).Select(i => i * 0.25).ToArray();
        var data = Fitting.SyntheticData(Fitting.GaussianPeak, [2.5, 4, 0.9], xs);
        Fit fit = Fitting.Nonlinear(data, Fitting.GaussianPeak, [1, 3, 2],
            initialSpread: 0.4);

        Assert.Equal(2.5, fit.Parameters[0], 4);
        Assert.Equal(4.0, fit.Parameters[1], 4);
        Assert.Equal(0.9, Math.Abs(fit.Parameters[2]), 4);
    }

    [Fact]
    public void RecoversASaturationCurve()
    {
        var xs = new double[] { 0.1, 0.25, 0.5, 1, 2, 4, 8, 16 };
        var data = Fitting.SyntheticData(Fitting.Saturating, [12, 1.5], xs);
        Fit fit = Fitting.Nonlinear(data, Fitting.Saturating, [5, 1]);
        Assert.Equal(12.0, fit.Parameters[0], 4);
        Assert.Equal(1.5, fit.Parameters[1], 4);
    }

    [Fact]
    public void DependsOnTheStartingGuessWhichTheLinearRouteDoesNot()
    {
        // The price of the iterative route, demonstrated rather than asserted. A sinusoid of
        // unknown frequency has a local minimum at every wrong frequency that happens to line
        // up with some of the data, so the fit from a bad start is confidently wrong.
        var xs = Enumerable.Range(0, 60).Select(i => i * 0.1).ToArray();
        var data = Fitting.SyntheticData(Fitting.Sinusoid, [2, 1.5, 0.5, 1], xs);

        Fit good = Fitting.Nonlinear(data, Fitting.Sinusoid, [2, 1.4, 0.4, 1],
            initialSpread: 0.2);
        Fit bad = Fitting.Nonlinear(data, Fitting.Sinusoid, [1, 8, 0, 0], initialSpread: 0.2);

        Assert.True(good.ResidualSumOfSquares < 1e-8, $"good rss {good.ResidualSumOfSquares}");
        Assert.True(bad.ResidualSumOfSquares > 1, $"bad rss {bad.ResidualSumOfSquares}");
        // And nothing in the bad fit's own report says it failed. r² is the only hint, and the
        // next test block shows why that is not enough either.
        Assert.Equal(FitRoute.NonlinearSearch, bad.Route);
    }

    [Fact]
    public void AndMultiStartMakesTheWrongValleyLessLikelyWithoutRulingItOut()
    {
        var xs = Enumerable.Range(0, 60).Select(i => i * 0.1).ToArray();
        var data = Fitting.SyntheticData(Fitting.Sinusoid, [2, 1.5, 0.5, 1], xs);

        Fit multi = Fitting.NonlinearMultiStart(data, Fitting.Sinusoid,
            [[1, 0.5, 0, 0], [2, 1.4, 0.4, 1], [1, 3, 1, 0], [1, 8, 0, 0]],
            initialSpread: 0.2);
        Fit single = Fitting.Nonlinear(data, Fitting.Sinusoid, [1, 8, 0, 0], initialSpread: 0.2);

        Assert.True(multi.ResidualSumOfSquares < single.ResidualSumOfSquares);
        // And it costs the sum of every run, which is the trade stated in numbers.
        Assert.True(multi.Evaluations > single.Evaluations);
    }

    [Fact]
    public void RefusesFewerObservationsThanParameters()
    {
        var data = new List<Point> { new(0, 1), new(1, 2) };
        Assert.Throws<FitException>(() =>
            Fitting.Nonlinear(data, Fitting.Sinusoid, [1, 1, 1, 1]));
    }
}

public class LogTransformTests
{
    private static readonly double[] Xs = Enumerable.Range(0, 15).Select(i => i * 0.25).ToArray();

    [Fact]
    public void AgreesCloselyWithTheDirectFitOnCleanData()
    {
        var data = Fitting.SyntheticData(Fitting.ExponentialDecay, [4, 1.2], Xs);
        Fit byLogs = Fitting.ExponentialByLogs(data);
        Fit bySearch = Fitting.Nonlinear(data, Fitting.ExponentialDecay, [4, 1.2],
            initialSpread: 0.2);
        Assert.Equal(bySearch.Parameters[0], byLogs.Parameters[0], 6);
        Assert.Equal(bySearch.Parameters[1], byLogs.Parameters[1], 6);
    }

    [Fact]
    public void CostsNothingBecauseItIsALinearFitInDisguise()
    {
        var data = Fitting.SyntheticData(Fitting.ExponentialDecay, [4, 1.2], Xs);
        Fit byLogs = Fitting.ExponentialByLogs(data);
        Assert.Equal(0, byLogs.Evaluations);
        Assert.Equal(FitRoute.LinearExact, byLogs.Route);
    }

    [Fact]
    public void IsPulledByNoiseOnTheSmallValuesBecauseItMinimisesRelativeError()
    {
        // Constant absolute noise is enormous *relatively* where the curve has decayed to near
        // zero, and the log fit weights those points as heavily as the large ones. The two fits
        // part company, and neither is wrong — they answer different questions.
        var noisy = Fitting.SyntheticData(Fitting.ExponentialDecay, [4, 1.2], Xs, 0.05, 23)
            .Select(point => new Point(point.X, Math.Max(point.Y, 1e-4))).ToList();

        Fit byLogs = Fitting.ExponentialByLogs(noisy);
        Fit bySearch = Fitting.Nonlinear(noisy, Fitting.ExponentialDecay, [4, 1.2],
            initialSpread: 0.2);

        Assert.True(Math.Abs(byLogs.Parameters[1] - bySearch.Parameters[1]) > 0.05,
            $"logs {byLogs.Parameters[1]} vs search {bySearch.Parameters[1]}");
        // The direct fit wins on the sum of squared *absolute* residuals, which is the thing it
        // was asked to minimise. That is not evidence that it is the better fit — only that the
        // two are optimal for different loss functions.
        Assert.True(bySearch.ResidualSumOfSquares < byLogs.ResidualSumOfSquares);
    }

    [Fact]
    public void RefusesDataItCannotTakeTheLogarithmOf()
    {
        var data = new List<Point> { new(0, -1), new(1, 0) };
        Assert.Throws<FitException>(() => Fitting.ExponentialByLogs(data));
    }
}

public class GoodnessOfFitTests
{
    [Fact]
    public void ReportsRSquaredNearOneForAGoodFitAndLowForABadOne()
    {
        var curved = new double[] { -2, -1, 0, 1, 2, 3, 4 }
            .Select(x => new Point(x, x * x + 1)).ToList();
        Assert.Equal(1.0, Fitting.Polynomial(curved, 2).RSquared, 10);
        Assert.True(Fitting.Polynomial(curved, 1).RSquared < 0.97,
            $"r² {Fitting.Polynomial(curved, 1).RSquared}");
    }

    [Fact]
    public void AndAHighRSquaredDoesNotMeanTheModelIsRightWhichIsTheWholeWarning()
    {
        // A straight line through a quadratic's data over a short interval has r² above 0.999
        // and is the wrong model: it extrapolates to nonsense. r² measures fit, not truth, and
        // this is the single most over-read number in applied statistics.
        var xs = Enumerable.Range(0, 20).Select(i => 10 + i / 10.0).ToArray();
        var data = xs.Select(x => new Point(x, x * x)).ToList();
        Fit line = Fitting.Polynomial(data, 1);
        Assert.True(line.RSquared > 0.999, $"r² {line.RSquared}");

        // At x = 50 the truth is 2500 and the line predicts something far lower, because a
        // line fitted on [10, 12] knows nothing about curvature it was never shown.
        double predicted = Fitting.EvaluatePolynomial(line.Parameters, 50);
        Assert.True(predicted < 1500, $"predicted {predicted}, truth 2500");

        // The quadratic, fitted to the same twenty points, extrapolates exactly.
        Fit quadratic = Fitting.Polynomial(data, 2);
        Assert.Equal(2500.0, Fitting.EvaluatePolynomial(quadratic.Parameters, 50), 3);
    }

    [Fact]
    public void AndRSquaredIsNotDefinedWhenThereIsNothingToExplain()
    {
        // Every y identical: the total sum of squares is zero, so 1 - RSS/TSS divides by zero.
        // NaN is the right answer — a fit to constant data has explained no variation because
        // there was none — and returning 1 or 0 here would be a quiet lie either way.
        var flat = new List<Point> { new(0, 3), new(1, 3), new(2, 3) };
        Fit fit = Fitting.Polynomial(flat, 1);
        Assert.True(double.IsNaN(fit.RSquared));
        Assert.True(fit.ResidualSumOfSquares < 1e-20);
    }
}

public class SyntheticDataTests
{
    [Fact]
    public void IsDeterministicSoAReaderCanTrustWhatTheyAreSeeing()
    {
        var first = Fitting.SyntheticData(Fitting.ExponentialDecay, [2, 1], [0, 1, 2], 0.3, 42);
        var second = Fitting.SyntheticData(Fitting.ExponentialDecay, [2, 1], [0, 1, 2], 0.3, 42);
        Assert.Equal(first, second);

        var different = Fitting.SyntheticData(Fitting.ExponentialDecay, [2, 1], [0, 1, 2], 0.3, 43);
        Assert.NotEqual(first, different);
    }

    [Fact]
    public void AndAddsNoNoiseWhenNoneIsAsked()
    {
        var clean = Fitting.SyntheticData(Fitting.ExponentialDecay, [2, 1], [0, 1, 2]);
        Assert.Equal(2.0, clean[0].Y, 12);
        Assert.Equal(2 * Math.Exp(-1), clean[1].Y, 12);
    }
}
