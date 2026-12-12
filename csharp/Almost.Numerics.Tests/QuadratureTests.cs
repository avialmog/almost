using Almost.Numerics;

namespace Almost.Numerics.Tests;

public class TheTrapezoidRule
{
    [Fact]
    public void GetsTheRightAnswerGivenEnoughIntervals()
    {
        // A thousand intervals buys about six digits. That is the h² rate being unimpressive:
        // the error here is 1.6e-6, and ten thousand intervals would buy only two digits more.
        Assert.Equal(2.0, Quadrature.Trapezoid(Math.Sin, 0, Math.PI, 1000).Value, 5);
    }

    [Fact]
    public void ConvergesAtSecondOrderMeasured() =>
        Assert.Equal(2, Quadrature.ObservedOrder(Quadrature.Trapezoid, Math.Sin, 0, Math.PI, 2), 1);

    [Fact]
    public void IntegratesAStraightLineExactlyAndNothingHarder()
    {
        Assert.Equal(8.0, Quadrature.Trapezoid(x => 3 * x + 1, 0, 2, 1).Value, 12);
        Assert.True(Math.Abs(Quadrature.Trapezoid(x => x * x, 0, 1, 1).Value - 1.0 / 3) > 1e-6);
    }

    [Fact]
    public void IsExtraordinaryOnAPeriodicFunctionOverAWholePeriod()
    {
        // ∫₀^2π of 1/(2 + cos x) is 2π/√3. The error terms cancel for a periodic integrand and
        // convergence becomes exponential rather than h²: sixteen samples here beat a thousand
        // on the non-periodic case above.
        static double Periodic(double x) => 1 / (2 + Math.Cos(x));
        double exact = 2 * Math.PI / Math.Sqrt(3);
        var coarse = Quadrature.Trapezoid(Periodic, 0, 2 * Math.PI, 8);
        var fine = Quadrature.Trapezoid(Periodic, 0, 2 * Math.PI, 16);
        Assert.True(Math.Abs(fine.Value - exact) < 1e-8);

        // Doubling the samples divided the error by about 38,000. The h² rate would have
        // divided it by 4. Measured: 1.9e-4 at eight samples, 5.1e-9 at sixteen, 1.4e-13 at
        // twenty-four — each doubling roughly squares the accuracy instead of quadrupling it.
        Assert.True(Math.Abs(coarse.Value - exact) / Math.Abs(fine.Value - exact) > 1000);
        Assert.Equal(17, fine.Evaluations);
    }

    [Fact]
    public void RefusesZeroIntervals() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => Quadrature.Trapezoid(Math.Sin, 0, 1, 0));
}

public class SimpsonsRule
{
    [Fact]
    public void ConvergesAtFourthOrderMeasured() =>
        Assert.Equal(4, Quadrature.ObservedOrder(Quadrature.Simpson, Math.Sin, 0, Math.PI, 2), 1);

    [Fact]
    public void BeatsTheTrapezoidRuleOnIdenticalSamples()
    {
        var bySimpson = Quadrature.Simpson(Math.Sin, 0, Math.PI, 16);
        var byTrapezoid = Quadrature.Trapezoid(Math.Sin, 0, Math.PI, 16);
        Assert.Equal(byTrapezoid.Evaluations, bySimpson.Evaluations);
        Assert.True(Math.Abs(bySimpson.Value - 2) < Math.Abs(byTrapezoid.Value - 2) / 100);
    }

    [Fact]
    public void IntegratesACubicExactlyDespiteBeingBuiltFromParabolas()
    {
        // The cubic error term cancels between the two halves of each panel. Two intervals —
        // three samples — and the answer is exact to the last bit.
        double exact = 2.0 / 4 - 1.0 / 3 + 5;
        Assert.Equal(exact, Quadrature.Simpson(x => 2 * Math.Pow(x, 3) - x * x + 5, 0, 1, 2).Value, 14);
    }

    [Fact]
    public void IsNotExactForAQuarticWhichIsWhereTheErrorComesFrom() =>
        Assert.True(Math.Abs(Quadrature.Simpson(x => Math.Pow(x, 4), 0, 1, 2).Value - 0.2) > 1e-6);

    [Fact]
    public void RefusesAnOddNumberOfIntervals()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => Quadrature.Simpson(Math.Sin, 0, 1, 3));
        Assert.Throws<ArgumentOutOfRangeException>(() => Quadrature.Simpson(Math.Sin, 0, 1, 1));
    }
}

public class RombergExtrapolation
{
    [Fact]
    public void ReachesFullPrecisionOnASmoothIntegrand() =>
        Assert.Equal(2.0, Quadrature.Romberg(Math.Sin, 0, Math.PI).Value, 13);

    [Fact]
    public void DoesItWithAFractionOfTheSamplesSimpsonNeeds()
    {
        var byRomberg = Quadrature.Romberg(Math.Sin, 0, Math.PI, tolerance: 1e-12);
        Assert.True(Math.Abs(byRomberg.Value - 2) < 1e-12);

        int intervals = 2;
        while (Math.Abs(Quadrature.Simpson(Math.Sin, 0, Math.PI, intervals).Value - 2) > 1e-12
               && intervals < 1_000_000)
        {
            intervals *= 2;
        }
        Assert.True(byRomberg.Evaluations < intervals + 1);
    }

    [Fact]
    public void KnowsWhenItHasConverged()
    {
        var result = Quadrature.Romberg(Math.Sin, 0, Math.PI, tolerance: 1e-10);
        Assert.True(result.Estimate < 1e-9);
        // And the estimate is a real bound on the real error, not decoration.
        Assert.True(Math.Abs(result.Value - 2) < Math.Max(result.Estimate, 1e-15) * 100);
    }

    [Fact]
    public void ReusesEverySampleFromThePreviousLevel()
    {
        // Levels 0..5 use 2, then 1, 2, 4, 8, 16 new points: 33 in total.
        Assert.Equal(33, Quadrature.Romberg(Math.Exp, 0, 1, levels: 6, tolerance: 0).Evaluations);
    }

    [Fact]
    public void StillConvergesOnAFunctionSimpsonFindsAwkwardJustMoreSlowly()
    {
        // √x has an infinite derivative at 0, which breaks the error series Romberg assumes.
        // It still gets there; it just does not get there fast, and the estimate says so.
        var result = Quadrature.Romberg(Math.Sqrt, 0, 1, levels: 16, tolerance: 1e-10);
        Assert.Equal(2.0 / 3, result.Value, 5);
        Assert.True(result.Estimate > 1e-12);
    }
}

public class GaussLegendre
{
    [Fact]
    public void BuildsNodesThatAreSymmetricSortedAndInsideTheInterval()
    {
        var (nodes, weights) = Quadrature.GaussLegendreNodes(7);
        for (int i = 1; i < nodes.Length; i++) Assert.True(nodes[i] > nodes[i - 1]);
        foreach (double node in nodes) Assert.True(Math.Abs(node) < 1);
        for (int i = 0; i < nodes.Length; i++)
        {
            Assert.Equal(-nodes[^(i + 1)], nodes[i], 12);
            Assert.Equal(weights[^(i + 1)], weights[i], 12);
        }
    }

    [Fact]
    public void HasWeightsThatSumToTheLengthOfTheInterval()
    {
        foreach (int n in new[] { 1, 2, 5, 12, 40 })
            Assert.Equal(2.0, Quadrature.GaussLegendreNodes(n).Weights.Sum(), 12);
    }

    [Fact]
    public void MatchesTheTextbookTwoPointRule()
    {
        var (nodes, weights) = Quadrature.GaussLegendreNodes(2);
        Assert.Equal(-1 / Math.Sqrt(3), nodes[0], 14);
        Assert.Equal(1 / Math.Sqrt(3), nodes[1], 14);
        Assert.Equal(1.0, weights[0], 14);
    }

    [Fact]
    public void IntegratesPolynomialsUpToDegreeTwoNMinusOneExactly()
    {
        foreach (int n in new[] { 2, 3, 5, 8 })
        {
            int degree = 2 * n - 1; // Always odd.
            // ∫₋₁¹ x^d is 0 for odd d and 2/(d+1) for even d. The x^degree term is odd and
            // integrates to nothing; only the 3x^(degree-1) term survives, giving 6/degree.
            Assert.True(degree % 2 == 1);
            double exact = 6.0 / degree;
            double value = Quadrature.GaussLegendre(
                x => Math.Pow(x, degree) + 3 * Math.Pow(x, degree - 1), -1, 1, n).Value;
            Assert.Equal(exact, value, 11);
        }
    }

    [Fact]
    public void IsNotExactOneDegreeHigher()
    {
        const int n = 3;
        double exact = 2.0 / (2 * n + 1);
        double value = Quadrature.GaussLegendre(x => Math.Pow(x, 2 * n), -1, 1, n).Value;
        Assert.True(Math.Abs(value - exact) > 1e-8);
    }

    [Fact]
    public void BeatsSimpsonByOrdersOfMagnitudePerFunctionCall()
    {
        var byGauss = Quadrature.GaussLegendre(Math.Sin, 0, Math.PI, 8);
        var bySimpson = Quadrature.Simpson(Math.Sin, 0, Math.PI, 8);
        Assert.True(byGauss.Evaluations < bySimpson.Evaluations);
        Assert.True(Math.Abs(byGauss.Value - 2) < Math.Abs(bySimpson.Value - 2) / 1e6);
    }

    [Fact]
    public void HandlesAnIntervalThatIsNotMinusOneToOne() =>
        Assert.Equal(Math.Exp(5) - Math.Exp(2),
            Quadrature.GaussLegendre(Math.Exp, 2, 5, 10).Value, 9);

    [Fact]
    public void DegradesOnAKinkBecauseItsNodesAreFixedInAdvance()
    {
        // |x| is smooth everywhere except one point, and that is enough.
        Assert.True(Math.Abs(Quadrature.GaussLegendre(Math.Abs, -1, 1, 20).Value - 1) > 1e-4);
    }
}

public class AdaptiveSimpson
{
    private static double Spike(double x) => 1 / (1e-4 + (x - 0.7) * (x - 0.7));
    private static readonly double SpikeExact =
        (Math.Atan((1 - 0.7) / 1e-2) - Math.Atan((0 - 0.7) / 1e-2)) / 1e-2;

    [Fact]
    public void MatchesASmoothIntegralAndReportsItsCost()
    {
        var result = Quadrature.AdaptiveSimpson(Math.Sin, 0, Math.PI, 1e-12);
        Assert.Equal(2.0, result.Value, 12);
        Assert.True(result.Evaluations > 0);
        Assert.False(result.MaxDepthReached);
    }

    [Fact]
    public void ReportsAnErrorEstimateThatActuallyBoundsTheError()
    {
        foreach (double tolerance in new[] { 1e-6, 1e-8, 1e-10 })
        {
            var result = Quadrature.AdaptiveSimpson(Math.Sin, 0, Math.PI, tolerance);
            Assert.True(result.Estimate >= Math.Abs(result.Value - 2));
            // And it is not vacuous: a bound of 1 would also pass the line above.
            Assert.True(result.Estimate < tolerance * 1000);
        }
    }

    [Fact]
    public void KeepsTheErrorWithinTheToleranceItWasAskedFor()
    {
        foreach (double tolerance in new[] { 1e-4, 1e-6, 1e-8, 1e-10 })
            Assert.True(Math.Abs(Quadrature.AdaptiveSimpson(Math.Sin, 0, Math.PI, tolerance).Value - 2)
                        < tolerance);
    }

    [Fact]
    public void HandlesASpikeThatDefeatsAUniformRuleAtTheSameBudget()
    {
        var adaptive = Quadrature.AdaptiveSimpson(Spike, 0, 1, 1e-4);

        // Simpson with the same number of samples, spread evenly, is seventy times worse:
        // measured, 7.4e-7 against 5.4e-5 at 477 samples each.
        int even = adaptive.Evaluations - adaptive.Evaluations % 2;
        var uniform = Quadrature.Simpson(Spike, 0, 1, even);
        Assert.True(Math.Abs(uniform.Value - SpikeExact) >
                    Math.Abs(adaptive.Value - SpikeExact) * 50);

        // At a small budget the uniform rule is not merely worse, it is useless: 160 intervals
        // give an error of about 1.4 on an integral of about 314, because the spike falls
        // between samples and the rule never sees it.
        Assert.True(Math.Abs(Quadrature.Simpson(Spike, 0, 1, 160).Value - SpikeExact) > 1);

        // And the honest other half: once the budget reaches a few thousand samples the
        // uniform rule resolves the spike too. Adaptivity buys accuracy early, not forever.
        Assert.True(Math.Abs(Quadrature.Simpson(Spike, 0, 1, 4592).Value - SpikeExact) < 1e-10);
    }

    [Fact]
    public void ConcentratesItsSamplesSoAFlatFunctionCostsAlmostNothing()
    {
        var flat = Quadrature.AdaptiveSimpson(_ => 3, 0, 1, 1e-12);
        var wiggly = Quadrature.AdaptiveSimpson(x => Math.Sin(50 * x), 0, 1, 1e-12);
        Assert.Equal(3.0, flat.Value, 14);
        Assert.True(flat.Evaluations < 10);
        Assert.True(wiggly.Evaluations > flat.Evaluations * 10);
    }

    [Fact]
    public void StopsAtTheDepthLimitInsteadOfExhaustingTheStack()
    {
        // 1/√x is integrable but has a singularity at the endpoint: no tolerance can be met by
        // subdividing, so without the limit this recurses forever.
        var result = Quadrature.AdaptiveSimpson(x => x == 0 ? 0 : 1 / Math.Sqrt(x), 0, 1, 1e-12, 20);
        Assert.True(result.MaxDepthReached);
        Assert.True(double.IsFinite(result.Value));
        Assert.Equal(2.0, result.Value, 2);
    }

    [Fact]
    public void TighteningTheToleranceCostsMoreSamplesAndDeliversMoreAccuracy()
    {
        var loose = Quadrature.AdaptiveSimpson(Math.Sin, 0, Math.PI, 1e-4);
        var tight = Quadrature.AdaptiveSimpson(Math.Sin, 0, Math.PI, 1e-12);
        Assert.True(tight.Evaluations > loose.Evaluations);
        Assert.True(Math.Abs(tight.Value - 2) < Math.Abs(loose.Value - 2));
    }
}

public class TheMethodsDisagreeInAWayWorthSeeing
{
    [Fact]
    public void AllFiveAgreeOnASmoothIntegral()
    {
        double[] values =
        [
            Quadrature.Trapezoid(Math.Sin, 0, Math.PI, 8192).Value,
            Quadrature.Simpson(Math.Sin, 0, Math.PI, 128).Value,
            Quadrature.Romberg(Math.Sin, 0, Math.PI).Value,
            Quadrature.GaussLegendre(Math.Sin, 0, Math.PI, 12).Value,
            Quadrature.AdaptiveSimpson(Math.Sin, 0, Math.PI).Value,
        ];
        foreach (double value in values) Assert.Equal(2.0, value, 7);
    }

    [Fact]
    public void AndTheRankingByCostIsTheLesson()
    {
        int CostFor(double accuracy)
        {
            int intervals = 2;
            while (Math.Abs(Quadrature.Trapezoid(Math.Sin, 0, Math.PI, intervals).Value - 2) > accuracy)
                intervals *= 2;
            return intervals + 1;
        }
        // For eight digits the trapezoid rule needs thousands of samples; Gauss needs twelve.
        Assert.True(CostFor(1e-8) > 1000);
        Assert.True(Math.Abs(Quadrature.GaussLegendre(Math.Sin, 0, Math.PI, 12).Value - 2) < 1e-8);
    }
}
