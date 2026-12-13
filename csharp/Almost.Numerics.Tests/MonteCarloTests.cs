using Xunit;

namespace Almost.Numerics.Tests;

public class MonteCarloTests
{
    private static readonly int[] Sizes = [100, 1_000, 10_000, 100_000, 1_000_000];

    [Fact]
    public void TheGeneratorIsBitIdenticalToTheJavaScriptOne()
    {
        // The reason this module can be ported and checked at all. Mulberry32 is 32-bit integer
        // arithmetic, which JavaScript expresses with Math.imul and >>> and C# with unchecked uint;
        // both are the same bits. These three numbers are the values the TypeScript port produces
        // for the same seed, copied from its output and asserted here.
        var random = MonteCarlo.Mulberry32(42);
        Assert.Equal(0.6011037519201636, random());
        Assert.Equal(0.44829055899754167, random());
        Assert.Equal(0.8524657934904099, random());

        // Which makes the whole simulation comparable: ten thousand darts at seed 7919 land exactly
        // 7,786 inside the quarter circle in both languages. A randomised algorithm is normally
        // impossible to port-check — two runs disagree and there is no way to tell a bug from the
        // noise — and the only reason it is possible here is that the generator was written out
        // rather than taken from the platform. System.Random would have made the two incomparable,
        // and would also have changed its own answers between .NET versions.
        var darts = MonteCarlo.DartsForPi(10_000, 7919);
        Assert.Equal(7786, darts.Inside);
        Assert.Equal(3.1144, darts.Estimate);
        Assert.Equal(10_000, darts.Thrown);
        Assert.Throws<SamplingException>(() => MonteCarlo.DartsForPi(0, 1));
    }

    [Fact]
    public void AndADigitCostsAHundredTimesTheWork()
    {
        var errors = Sizes.Select(n => MonteCarlo.MeanDartError(n)).ToArray();
        for (var i = 1; i < errors.Length; i += 1) Assert.True(errors[i] < errors[i - 1]);

        // Ten thousand times more darts for a hundredth of the error: the 1/√n law as a bill.
        Assert.True(errors[0] / errors[4] is > 50 and < 200);
        Assert.True(MonteCarlo.SamplesForError(errors[4], 1_000_000, 1e-6) > 1e11);
        Assert.Throws<SamplingException>(() => MonteCarlo.SamplesForError(1, 10, 0));
    }

    [Fact]
    public void AndTheExponentCannotBeMeasuredFromOnePairOfRuns()
    {
        // The TypeScript port's finding, reproduced here exactly because the samples are the same
        // samples. The theory says −0.5; over twenty seeds per size the per-decade fits land between
        // about −0.30 and −0.65, and only the fit across the whole range comes back near −0.5. The
        // rate is a claim about the variance of an average, and estimating it needs its own sample.
        var errors = Sizes.Select(n => MonteCarlo.MeanDartError(n)).ToArray();
        var perDecade = Enumerable.Range(0, Sizes.Length - 1)
            .Select(i => MonteCarlo.FittedExponent(Sizes[i], errors[i], Sizes[i + 1], errors[i + 1]))
            .ToArray();

        Assert.True(perDecade.Min() < -0.25);
        Assert.True(perDecade.Max() > -0.7);
        Assert.Contains(perDecade, slope => Math.Abs(slope + 0.5) > 0.1);

        var overall = MonteCarlo.FittedExponent(Sizes[0], errors[0], Sizes[4], errors[4]);
        Assert.True(overall is > -0.6 and < -0.4);
        Assert.Throws<SamplingException>(() => MonteCarlo.FittedExponent(0, 1, 10, 1));
    }

    [Fact]
    public void AntitheticPairingIsAConstantAndStratificationIsAnExponent()
    {
        static double F(double x) => Math.Exp(x);
        var truth = Math.E - 1;

        foreach (var n in new[] { 1_000, 10_000 })
        {
            var plain = MonteCarlo.MeanIntegrationError(MonteCarlo.Plain, F, truth, n);
            var paired = MonteCarlo.MeanIntegrationError(MonteCarlo.Antithetic, F, truth, n);
            Assert.True(plain / paired is > 3 and < 8);
        }
        Assert.Throws<SamplingException>(() => MonteCarlo.Antithetic(F, 999, 1));

        // Stratification's gain grows with n — 1,000× at a thousand samples and 100,000× at a
        // hundred thousand — which means it improved the exponent rather than the constant. A better
        // constant is an optimisation; a better exponent is a different algorithm.
        var gains = new[] { 1_000, 10_000, 100_000 }
            .Select(n =>
                MonteCarlo.MeanIntegrationError(MonteCarlo.Plain, F, truth, n) /
                MonteCarlo.MeanIntegrationError(MonteCarlo.Stratified, F, truth, n))
            .ToArray();
        Assert.True(gains[0] > 300);
        Assert.True(gains[2] > 10_000);
        Assert.True(gains[2] / gains[0] > 20);
    }

    [Fact]
    public void TheDimensionWhereAGridLosesIsSix()
    {
        // Matched budgets: the grid gets k points per axis for the largest k with k^d ≤ 10,000, and
        // Monte Carlo gets exactly k^d samples. The grid's error grows with d because k collapses —
        // ten points per axis in four dimensions, three in eight — while Monte Carlo's does not
        // depend on d at all.
        var rows = new[] { 1, 2, 3, 4, 5, 6, 8 }.Select(d => MonteCarlo.CompareAtDimension(d)).ToArray();
        Assert.True(rows.Take(5).All(row => row.Winner == "grid"));
        Assert.True(rows.Skip(5).All(row => row.Winner == "monte carlo"));
        Assert.Equal(10_000, rows[0].PointsPerAxis);
        Assert.Equal(4, rows[5].PointsPerAxis);
        Assert.Equal(3, rows[6].PointsPerAxis);
        Assert.True(rows[0].GridError < 1e-8);
        Assert.True(rows[6].GridError / rows[6].MonteCarloError > 2);
    }

    [Fact]
    public void AndTheTestIntegralIsExactInEveryDimension()
    {
        Assert.Equal(Math.E - 1, MonteCarlo.ExponentialSumIntegral(1), 12);
        Assert.Equal(Math.Pow(Math.E - 1, 3), MonteCarlo.ExponentialSumIntegral(3), 12);
        Assert.Equal(Math.E - 1, MonteCarlo.GridIntegral(1, 10_000), 7);
        Assert.Throws<SamplingException>(() => MonteCarlo.GridIntegral(10, 10));
        Assert.Throws<SamplingException>(() => MonteCarlo.GridIntegral(0, 10));
    }

    [Fact]
    public void BuffonsNeedleIsWorseThanTheDartsTwiceOver()
    {
        Assert.Equal(Math.PI, MonteCarlo.BuffonNeedle(1_000_000, 12_345), 2);
        // The estimator is a ratio, and the relative error of a ratio takes a contribution from both
        // counts — so at the same number of trials it is measurably worse than the darts.
        Assert.True(MonteCarlo.MeanBuffonError(1_000_000) > MonteCarlo.MeanDartError(1_000_000));
        Assert.Throws<SamplingException>(() => MonteCarlo.BuffonNeedle(0, 1));

        // And the structural fault: the denominator is a hit count that can be zero, so there is no
        // answer at all rather than a wrong one. NaN is the honest report; infinity would be a
        // division by zero dressed as a measurement.
        var missed = 0;
        for (uint seed = 1; seed <= 200; seed += 1) if (double.IsNaN(MonteCarlo.BuffonNeedle(1, seed))) missed += 1;
        Assert.True(missed > 0);
    }

    [Fact]
    public void AnEstimateWithoutAnIntervalIsNotAResult()
    {
        var samples = Enumerable.Range(1, 50)
            .Select(i => MonteCarlo.DartsForPi(10_000, (uint)(i * 7919)).Estimate)
            .ToArray();
        var interval = MonteCarlo.ConfidenceInterval(samples);
        Assert.Equal(Math.PI, interval.Mean, 2);
        Assert.True(interval.StandardError > 0);
        Assert.True(interval.Low < Math.PI);
        Assert.True(interval.High > Math.PI);
        Assert.True(interval.High - interval.Low > 1e-4);
        Assert.Throws<SamplingException>(() => MonteCarlo.ConfidenceInterval([1]));
    }
}
