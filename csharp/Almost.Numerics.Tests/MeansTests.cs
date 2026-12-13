namespace Almost.Numerics.Tests;

public class HarmonicNotAboveGeometricNotAboveArithmetic
{
    [Fact]
    public void HoldsOnEveryPositiveSampleWithEqualityOnlyWhenTheValuesAgree()
    {
        double[][] samples =
        [
            [1, 1, 1], [1, 2, 4], [1, 10, 100], [0.5, 2], [100, 101], [3, 3, 3, 3],
        ];
        foreach (double[] values in samples)
        {
            double hm = Means.Harmonic(values);
            double gm = Means.Geometric(values);
            double am = Means.Arithmetic(values);
            Assert.True(hm <= gm + 1e-12);
            Assert.True(gm <= am + 1e-12);
            bool identical = new HashSet<double>(values).Count == 1;
            Assert.Equal(identical, Math.Abs(am - gm) < 1e-12);
        }
    }

    [Fact]
    public void AndTheGapIsDrivenBySpreadNotByMagnitude()
    {
        // Two values an order of magnitude apart and two values one apart, at the same scale. The
        // arithmetic mean of [1, 10, 100] is 37 against a geometric mean of 10 — not a few per cent
        // out, a factor of 3.7. For [100, 101] the two agree to five decimal places.
        double[] spread = [1, 10, 100];
        double[] tight = [100, 101];
        Assert.Equal(3.7, Means.Arithmetic(spread) / Means.Geometric(spread), 10);
        Assert.Equal(1.000012, Means.Arithmetic(tight) / Means.Geometric(tight), 6);
        Assert.Equal(10, Means.Geometric(spread), 12);
        Assert.Equal(2.702703, Means.Harmonic(spread), 6);
    }

    [Fact]
    public void RefusesTheValuesOnWhichTheyAreUndefined()
    {
        Assert.Throws<MeanException>(() => Means.Arithmetic([]));
        Assert.Throws<MeanException>(() => Means.Geometric([1, 0, 3]));
        Assert.Throws<MeanException>(() => Means.Geometric([1, -2]));
        Assert.Throws<MeanException>(() => Means.Harmonic([]));
    }
}

public class TheGeometricMeanThroughLogsRatherThanAProduct
{
    [Fact]
    public void SurvivesAProductThatOverflowsADouble()
    {
        // Two hundred values of 1e200. Their product is 1e40000, which is Infinity, and
        // Infinity^(1/200) is Infinity. The answer is 1e200 and the direct route cannot reach it.
        double[] large = [.. Enumerable.Repeat(1e200, 200)];
        Assert.Equal(double.PositiveInfinity, Means.GeometricDirect(large));
        Assert.Equal(1, Means.Geometric(large) / 1e200, 10);
    }

    [Fact]
    public void AndOneThatUnderflowsToZero()
    {
        // The worse half, because it does not look like a failure: a portfolio average return of
        // exactly −100%, reported with no error and no warning.
        double[] small = [.. Enumerable.Repeat(1e-200, 200)];
        Assert.Equal(0, Means.GeometricDirect(small));
        Assert.Equal(1, Means.Geometric(small) / 1e-200, 10);
    }

    [Fact]
    public void AndAgreesWithTheDirectFormWhereTheDirectFormWorks()
    {
        double[] returns = [.. Enumerable.Range(0, 400).Select(i => 1 + (i % 2 == 0 ? 0.02 : -0.019))];
        Assert.Equal(Means.GeometricDirect(returns), Means.Geometric(returns), 10);
    }
}

public class TheReturnABrochurePrintsAndTheOneAnInvestorReceives
{
    [Fact]
    public void DifferByAQuarterOfTheMoneyAtFiftyPerCent()
    {
        // The clearest case in the collection. Up 50%, then down 50%: the arithmetic average return
        // is exactly zero and the investor has exactly three quarters of their money.
        double[] swing = [0.5, -0.5];
        Assert.Equal(0, Means.Arithmetic(swing));
        Assert.Equal(-0.25, Means.RealisedReturn(swing), 12);
        Assert.Equal(-0.1339746, Means.AnnualisedReturn(swing), 7);
        Assert.Equal(0.1339746, Means.VolatilityDrag(swing), 7);
    }

    [Fact]
    public void AndTheDragFollowsSigmaSquaredOverTwoCloselyWhileTheSwingsAreSmall()
    {
        // Measured against the second-order estimate at four amplitudes. At ±1% the two agree to
        // eight decimal places; at ±50% the estimate of 0.125 is 7% away from the actual 0.134. The
        // rule of thumb is a rule of thumb, and it is a good one precisely where the drag is too
        // small to notice.
        var rows = new[] { 0.01, 0.1, 0.2, 0.5 }
            .Select(amplitude => (
                Drag: Means.VolatilityDrag([amplitude, -amplitude]),
                Estimate: amplitude * amplitude / 2))
            .ToArray();

        Assert.Equal(rows[0].Estimate, rows[0].Drag, 8);
        Assert.Equal(rows[1].Estimate, rows[1].Drag, 4);
        Assert.True(Math.Abs(rows[3].Drag - rows[3].Estimate) / rows[3].Drag > 0.06);
        Assert.All(rows, row => Assert.True(row.Drag > 0));
    }

    [Fact]
    public void AndATwoYearBoomFollowedByATwoYearBustAveragesTenPerCentAndLosesHalf()
    {
        // +80%, +80%, −60%, −60%. The arithmetic average is +10% a year. The money is down 48.2%.
        double[] cycle = [0.8, 0.8, -0.6, -0.6];
        Assert.Equal(0.1, Means.Arithmetic(cycle), 12);
        Assert.Equal(-0.4816, Means.RealisedReturn(cycle), 10);
        Assert.Equal(-0.151472, Means.AnnualisedReturn(cycle), 6);
    }

    [Fact]
    public void AndAgreeExactlyWhenEveryReturnIsTheSame()
    {
        // The equality case, which is also the only case in which quoting an average return is
        // honest.
        Assert.Equal(0.3, Means.AnnualisedReturn([0.3, 0.3]), 12);
        Assert.Equal(0, Means.VolatilityDrag([0.3, 0.3]), 12);
        Assert.Equal(0.69, Means.RealisedReturn([0.3, 0.3]), 12);
    }

    [Fact]
    public void RefusesASequenceThatEndsInNothing()
    {
        Assert.Throws<MeanException>(() => Means.RealisedReturn([0.1, -1]));
        Assert.Throws<MeanException>(() => Means.AnnualisedReturn([]));
    }
}

public class AverageSpeedWhereTheRightMeanDependsOnWhatIsHeldFixed
{
    [Fact]
    public void IsFortyOverEqualDistancesAndFortyFiveOverEqualTimes()
    {
        // 60 km/h out and 30 km/h back. Both answers are correct; they answer different questions,
        // and only one of them is the question anybody asks.
        Assert.Equal(40, Means.AverageSpeedEqualDistance([60, 30]));
        Assert.Equal(45, Means.AverageSpeedEqualTime([60, 30]));
        Assert.Equal(40, Means.AverageSpeed([60, 60], [60, 30]));
        Assert.Equal(45, Means.AverageSpeed([60, 30], [60, 30]));
    }

    [Fact]
    public void AndNeitherIsRightWhenTheLegsAreUnequal()
    {
        // 60 km out at 60 and 120 km back at 30: one hour plus four hours for 180 km, which is 36.
        // The harmonic mean says 40 and the arithmetic mean says 45, and the correct answer is
        // outside both — total distance over total time has no competitors.
        Assert.Equal(36, Means.AverageSpeed([60, 120], [60, 30]));
        Assert.True(Means.AverageSpeedEqualDistance([60, 30]) > 36);
    }

    [Fact]
    public void AndTheSecondLapCannotSaveTheFirstAtAnySpeed()
    {
        // The classic puzzle, as a limit. One lap at 30 km/h, and you want 60 km/h over two laps:
        // the first lap has already used the entire time budget. At a second-lap speed of 1e9 the
        // average is 59.9999982 and at 1e15 it is 59.9999999999982. It approaches 60 and never
        // arrives, which is what "impossible" looks like when you compute it instead of arguing
        // about it.
        Assert.True(Means.AverageSpeedEqualDistance([30, 1e9]) < 60);
        Assert.True(Means.AverageSpeedEqualDistance([30, 1e15]) < 60);
        Assert.Equal(59.9999982, Means.AverageSpeedEqualDistance([30, 1e9]), 6);
        Assert.Equal(60, Means.AverageSpeedEqualDistance([30, 1e15]), 11);
        Assert.NotEqual(60, Means.AverageSpeedEqualDistance([30, 1e15]));
    }

    [Fact]
    public void RefusesAJourneyItCannotAverage()
    {
        Assert.Throws<MeanException>(() => Means.AverageSpeed([1, 2], [60]));
        Assert.Throws<MeanException>(() => Means.AverageSpeed([1], [0]));
        Assert.Throws<MeanException>(() => Means.AverageSpeed([0], [60]));
        Assert.Throws<MeanException>(() => Means.AverageSpeed([-1, 2], [60, 30]));
    }
}

public class CompoundGrowthRatesAndTheDivisionThatHappensTooEarly
{
    [Fact]
    public void RecoversTheEndValueItWasDerivedFrom()
    {
        double rate = Means.CompoundAnnualGrowthRate(100, 200, 10);
        Assert.Equal(0.071773462536, rate, 12);
        Assert.Equal(200, 100 * Math.Pow(1 + rate, 10), 10);
    }

    [Fact]
    public void AndKeepsEveryDigitOfASmallGrowthThatTheDirectFormLoses()
    {
        // 1e9 growing to 1e9 + 1 is a growth of exactly 1e-9. The direct form computes end/start
        // first, which rounds, and reports 1.0000000827e-9 — wrong in the eighth digit before the
        // power is even taken. At 1e12 the direct form is out by 8.9e-5 relative, and at 1e15 by
        // 11 per cent.
        // The TypeScript port returns 1e-9 exactly here; this one returns 9.999999999999999e-10,
        // one unit in the last place short, because the compensated log1p is a correction and not
        // an oracle. One ulp against the direct form's eight-digit miss is the comparison.
        Assert.True(Series.RelativeError(Means.CompoundAnnualGrowthRate(1e9, 1e9 + 1, 1), 1e-9) < 1e-15);
        Assert.True(Series.RelativeError(
            Means.CompoundAnnualGrowthRateDirect(1e9, 1e9 + 1, 1), 1.0000000827e-9) < 1e-9);

        double Relative(double start, double end)
        {
            double good = Means.CompoundAnnualGrowthRate(start, end, 1);
            return Math.Abs(Means.CompoundAnnualGrowthRateDirect(start, end, 1) - good) / good;
        }

        Assert.Equal(8.27e-8, Relative(1e9, 1e9 + 1), 9);
        Assert.Equal(8.89e-5, Relative(1e12, 1e12 + 1), 6);
        Assert.True(Relative(1e15, 1e15 + 1) > 0.1);
    }

    [Fact]
    public void AndAgreesWithTheDirectFormAtOrdinarySizesToTheLastDigit()
    {
        // The other half, again: where the ratio is not near 1, the two forms are the same
        // calculation.
        double a = Means.CompoundAnnualGrowthRate(100, 200, 10);
        double b = Means.CompoundAnnualGrowthRateDirect(100, 200, 10);
        Assert.True(Math.Abs(a - b) / a < 1e-15);
    }

    [Fact]
    public void RefusesTheInputsOnWhichAGrowthRateIsNotDefined()
    {
        Assert.Throws<MeanException>(() => Means.CompoundAnnualGrowthRate(0, 100, 10));
        Assert.Throws<MeanException>(() => Means.CompoundAnnualGrowthRate(100, -5, 10));
        Assert.Throws<MeanException>(() => Means.CompoundAnnualGrowthRate(100, 200, 0));
    }
}
