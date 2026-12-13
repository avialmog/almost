namespace Almost.Numerics.Tests;

public class Summarising
{
    private static readonly double[] Known = [2, 4, 4, 4, 5, 5, 7, 9];

    [Fact]
    public void AgreesWithTheDefinitionsOnDataSmallEnoughToCheckByHand()
    {
        Summary summary = Statistics.Summarise(Known);
        Assert.Equal(8, summary.Count);
        Assert.Equal(5, summary.Mean);
        // Squared distances from 5: 9,1,1,1,0,0,4,16 = 32. Over 8 is 4, over 7 is 4.571…
        Assert.Equal(4, summary.PopulationVariance, 12);
        Assert.Equal(32.0 / 7, summary.SampleVariance, 12);
        Assert.Equal(2, summary.Minimum);
        Assert.Equal(9, summary.Maximum);
    }

    [Fact]
    public void ReportsTheSampleStandardDeviationNotThePopulationOne()
    {
        // Which of the two a tool reports is the most common silent disagreement between two tools
        // asked the same question, so it is worth being explicit about here.
        Summary summary = Statistics.Summarise(Known);
        Assert.Equal(Math.Sqrt(32.0 / 7), summary.StandardDeviation, 12);
        Assert.True(Math.Abs(summary.StandardDeviation - 2) > 0.1);
    }

    [Fact]
    public void ReturnsNaNForASampleVarianceOfOneValueRatherThanZero()
    {
        // Zero would be a claim that one measurement has no spread. NaN is the honest answer: with
        // one value the spread of the population it came from is unknown, not small.
        Summary summary = Statistics.Summarise([42]);
        Assert.Equal(0, summary.PopulationVariance);
        Assert.True(double.IsNaN(summary.SampleVariance));
    }

    [Fact]
    public void RefusesAnEmptyList() =>
        Assert.Throws<StatisticsException>(() => Statistics.Summarise([]));
}

public class TheTextbookVarianceFormulaMeasured
{
    private static readonly double[] Spread = [1, 2, 3, 4, 5, 6, 7, 8, 9];

    [Fact]
    public void ReturnsANegativeVarianceOnDataWithAnOffset()
    {
        // A negative variance is not inaccurate, it is impossible: the quantity is a sum of
        // squares. Anything built on top of it — a standard deviation, a z-score, a confidence
        // interval — gets NaN from the square root, several steps later and nowhere near the line
        // that caused it.
        //
        // Measured: the offset alone is not enough. At 1e9 the sample [1,2,3,4] returns exactly
        // 0 — wrong, but not yet impossible. [4,7,13,16] at the same offset returns −128, and the
        // sign is the whole point: no amount of care downstream can rescue it.
        double[] data = Statistics.OffsetSample(1e9, [4, 7, 13, 16]);
        double naive = Float.VarianceOnePass(data);
        Assert.True(naive < 0);
        Assert.Equal(-128, naive, 6);

        Assert.Equal(22.5, Float.VarianceWelford(data), 12);
        Assert.True(double.IsNaN(Math.Sqrt(naive)));
    }

    [Fact]
    public void AndTheOffsetAtWhichItStartsToFailIsSmallerThanAnyoneExpects()
    {
        // Measured rather than reasoned: the relative error passes 1% somewhere, and where is the
        // question. The answer is around 1e8, which is an ordinary Unix timestamp in seconds, an
        // ordinary easting in metres, and an ordinary number of pennies in a company's balance.
        double exact = Float.VarianceWelford(Spread);
        double ErrorAt(double offset) =>
            Math.Abs(Float.VarianceOnePass(Statistics.OffsetSample(offset, Spread)) - exact) / exact;

        Assert.True(ErrorAt(1e3) < 1e-9);
        Assert.True(ErrorAt(1e6) < 0.01);
        Assert.True(ErrorAt(1e8) > 0.01);
        Assert.True(ErrorAt(1e10) > 1);
    }

    [Fact]
    public void WhileTheTwoPassAndWelfordFormsHoldToTheEnd()
    {
        double exact = Float.VarianceWelford(Spread);
        foreach (double offset in new[] { 1e6, 1e9, 1e12 })
        {
            double[] data = Statistics.OffsetSample(offset, Spread);
            Assert.Equal(exact, Float.VarianceTwoPass(data), 6);
            Assert.Equal(exact, Float.VarianceWelford(data), 6);
        }
    }

    [Fact]
    public void ButWelfordIsNotImmuneEitherAtALargeEnoughOffset()
    {
        // Worth measuring rather than claiming Welford is "stable" full stop. Measured, the
        // threshold is higher than I guessed: at 1e15 the ulp is 0.125 and all nine values survive
        // intact. At 1e16 the ulp is 2, four pairs of values collide, and the variance comes out 16
        // instead of 6.67 — not an arithmetic error, a different dataset. At 1e18 the whole sample
        // is one repeated number and the variance is exactly zero. Welford computes each of these
        // correctly; the data was destroyed before it reached the algorithm.
        double exact = Float.VarianceWelford(Spread);

        double[] intact = Statistics.OffsetSample(1e15, Spread);
        Assert.Equal(Spread.Length, new HashSet<double>(intact).Count);
        Assert.Equal(exact, Float.VarianceWelford(intact), 6);

        double[] collided = Statistics.OffsetSample(1e16, Spread);
        Assert.Equal(5, new HashSet<double>(collided).Count);
        Assert.Equal(16, Float.VarianceWelford(collided), 6);

        double[] flattened = Statistics.OffsetSample(1e18, Spread);
        Assert.Single(new HashSet<double>(flattened));
        Assert.Equal(0, Float.VarianceWelford(flattened));
    }
}

public class QuantilesAndTheFactThatThereIsNoSingleDefinition
{
    private static readonly double[] Twenty = Enumerable.Range(1, 20).Select(i => (double)i).ToArray();

    private static readonly QuantileMethod[] AllMethods =
        [QuantileMethod.Linear, QuantileMethod.Exclusive, QuantileMethod.Nearest, QuantileMethod.Midpoint];

    [Fact]
    public void AgreesOnTheMedianOfAnOddLengthSet()
    {
        foreach (QuantileMethod method in AllMethods)
            Assert.Equal(3, Statistics.Quantile([1, 2, 3, 4, 5], 0.5, method));
    }

    [Fact]
    public void DisagreesOnTheNinetyFifthPercentileByMoreThanAWholeDataPoint()
    {
        // Twenty values, 1 to 20, and a question every spreadsheet answers differently.
        double linear = Statistics.Quantile(Twenty, 0.95, QuantileMethod.Linear);
        double exclusive = Statistics.Quantile(Twenty, 0.95, QuantileMethod.Exclusive);
        double nearest = Statistics.Quantile(Twenty, 0.95, QuantileMethod.Nearest);

        Assert.Equal(19.05, linear, 10);
        Assert.Equal(19.95, exclusive, 10);
        Assert.Equal(19, nearest);
        Assert.True(exclusive - nearest > 0.9);
    }

    [Fact]
    public void AndNearestAlwaysReturnsAValueThatIsActuallyInTheData()
    {
        for (int step = 0; step <= 20; step++)
            Assert.Contains(Statistics.Quantile(Twenty, step / 20.0, QuantileMethod.Nearest), Twenty);
    }

    [Fact]
    public void ReturnsTheExactEndpointsAtZeroAndOne()
    {
        // The interpolating form has to return exactly the smallest and largest value, not a
        // rounding of them, or a "minimum" can print as 0.9999999999999999.
        foreach (QuantileMethod method in AllMethods)
        {
            Assert.Equal(1, Statistics.Quantile(Twenty, 0, method));
            Assert.Equal(20, Statistics.Quantile(Twenty, 1, method));
        }
    }

    [Fact]
    public void DoesNotModifyTheArrayItWasGiven()
    {
        double[] original = [5, 1, 4, 2, 3];
        double[] copy = [.. original];
        Statistics.Quantile(original, 0.5);
        Assert.Equal(copy, original);
    }

    [Fact]
    public void RefusesAProbabilityOutsideTheUnitInterval()
    {
        Assert.Throws<StatisticsException>(() => Statistics.Quantile(Twenty, 1.5));
        Assert.Throws<StatisticsException>(() => Statistics.Quantile(Twenty, -0.1));
    }
}

public class TheMeanAgainstTheMedian
{
    private static readonly double[] Salaries = [31, 33, 34, 35, 36, 38, 39, 40, 42, 44];
    private static readonly double[] WithBoss = [31, 33, 34, 35, 36, 38, 39, 40, 42, 44, 400];

    [Fact]
    public void NearlyDoublesTheMeanAndMovesTheMedianByOneStep()
    {
        // I first wrote "moves the mean by a tenth", which is what an eleventh point *sounds* like
        // it should do. Measured, one salary of 400 among ten in the thirties takes the mean from
        // 37.2 to 70.18 — past every value in the sample but one. The mean is not a typical salary
        // here; it is not even a possible one.
        Assert.Equal(37.2, Statistics.Summarise(Salaries).Mean, 10);
        Assert.Equal(70.18, Statistics.Summarise(WithBoss).Mean, 2);
        Assert.True(Statistics.Summarise(WithBoss).Mean > Salaries.Max());

        Assert.Equal(37, Statistics.Median(Salaries), 10);
        Assert.Equal(38, Statistics.Median(WithBoss));
    }

    [Fact]
    public void AndATrimmedMeanSitsBetweenTheTwoAsADial()
    {
        double untrimmed = Statistics.TrimmedMean(WithBoss, 0);
        double trimmed = Statistics.TrimmedMean(WithBoss, 0.2);
        Assert.Equal(Statistics.Summarise(WithBoss).Mean, untrimmed, 10);
        Assert.True(trimmed < untrimmed);
        // Measured at each setting: 0 → 70.18, 0.1 → 37.889, 0.2 → 37.714, 0.3 → 37.6. The first
        // tenth does all the work, because it is the tenth that drops the outlier.
        Assert.Equal(37.714, trimmed, 3);
        Assert.Equal(37.889, Statistics.TrimmedMean(WithBoss, 0.1), 3);
    }
}

public class CovarianceAndCorrelation
{
    private static readonly double[] Spread = [1, 2, 3, 4, 5, 6, 7, 8, 9];

    [Fact]
    public void MatchesTheTextbookValueOnASetWithAKnownAnswer()
    {
        double[] xs = [1, 2, 3, 4, 5];
        double[] ys = [2, 4, 5, 4, 5];
        // 1.25 is the population covariance; this function divides by n−1, as Summarise reports a
        // sample variance, so the two agree about what a sample is.
        Assert.Equal(1.5, Statistics.Covariance(xs, ys), 12);
        Assert.Equal(0.7745966692414834, Statistics.Correlation(xs, ys), 12);
    }

    [Fact]
    public void ReturnsExactlyOneForAPerfectLineNotOnePointOhOhOhOhOhTwo()
    {
        // Without the clamp this is the kind of value that makes a reader doubt the whole table.
        double[] xs = [1, 2, 3, 4, 5, 6, 7];
        double[] ys = xs.Select(x => 3 * x + 10).ToArray();
        Assert.Equal(1, Statistics.Correlation(xs, ys));
        Assert.Equal(-1, Statistics.Correlation(xs, ys.Select(y => -y).ToArray()));
    }

    [Fact]
    public void AndTheOnePassCovarianceFailsOnOffsetDataWhereTheStableOneDoesNot()
    {
        double[] xs = Statistics.OffsetSample(1e9, Spread);
        double[] ys = Statistics.OffsetSample(1e9, Spread.Select(v => v * 2).ToArray());
        // The stable answer: the co-moment of 1..9 against 2..18, over n−1.
        Assert.Equal(15, Statistics.Covariance(xs, ys), 9);
        Assert.True(Math.Abs(Statistics.CovarianceOnePass(xs, ys) - 15) / 15 > 0.1);
    }

    [Fact]
    public void ReportsNaNRatherThanZeroWhenOneVariableDoesNotVary() =>
        // A correlation with a constant is undefined, not zero: zero would say "no relationship",
        // and the truth is that the question cannot be asked.
        Assert.True(double.IsNaN(Statistics.Correlation([1, 2, 3], [5, 5, 5])));

    [Fact]
    public void RefusesMismatchedLengths() =>
        Assert.Throws<StatisticsException>(() => Statistics.Covariance([1, 2, 3], [1, 2]));
}

public class AnscombesQuartet
{
    [Fact]
    public void HasFourSetsThatAgreeOnEverySummaryNumber()
    {
        // The claim, measured. If a digit in the table were mistyped this is the test that would
        // catch it, which is the reason to compute the agreement rather than assert it.
        foreach (AnscombeSet set in Statistics.Anscombe)
        {
            Assert.Equal(9, Statistics.Summarise(set.Xs).Mean, 10);
            Assert.Equal(11, Statistics.Summarise(set.Xs).SampleVariance, 10);
            Assert.Equal(7.5, Statistics.Summarise(set.Ys).Mean, 1);
            Assert.Equal(4.125, Statistics.Summarise(set.Ys).SampleVariance, 1);
            Assert.Equal(0.816, Statistics.Correlation(set.Xs, set.Ys), 2);

            Line line = Statistics.Regression(set.Xs, set.Ys);
            Assert.Equal(0.5, line.Slope, 1);
            Assert.Equal(3, line.Intercept, 1);
        }
    }

    private static double Curvature(AnscombeSet set)
    {
        Line line = Statistics.Regression(set.Xs, set.Ys);
        double[] residuals = set.Xs.Select((x, i) => set.Ys[i] - (line.Intercept + line.Slope * x)).ToArray();
        // The correlation of the residuals with (x − mean)², which is what a missed curve leaves.
        double meanX = Statistics.Summarise(set.Xs).Mean;
        double[] bowl = set.Xs.Select(x => (x - meanX) * (x - meanX)).ToArray();
        return Math.Abs(Statistics.Correlation(bowl, residuals));
    }

    private static double ResidualRatio(AnscombeSet set)
    {
        Line line = Statistics.Regression(set.Xs, set.Ys);
        double[] sizes = set.Xs
            .Select((x, i) => Math.Abs(set.Ys[i] - (line.Intercept + line.Slope * x)))
            .OrderByDescending(size => size)
            .ToArray();
        return sizes[0] / sizes[1];
    }

    [Fact]
    public void AndFourSetsThatAreNothingAlike()
    {
        AnscombeSet one = Statistics.Anscombe[0];
        AnscombeSet two = Statistics.Anscombe[1];
        AnscombeSet three = Statistics.Anscombe[2];
        AnscombeSet four = Statistics.Anscombe[3];

        // II is a parabola: a quadratic fits it almost exactly, and set I not at all.
        Assert.True(Curvature(two) > 0.9);
        Assert.True(Curvature(one) < 0.5);

        // III is a clean line with one outlier: its largest residual dwarfs the rest. Measured at
        // 2.797, not the ">3" I assumed: set III's outlier is large but the line it drags is tilted
        // enough that the next-largest residual is not tiny either.
        Assert.True(ResidualRatio(three) > 2.5);
        Assert.Equal(2.797, ResidualRatio(three), 3);
        Assert.True(ResidualRatio(one) < 2);

        // IV has one x value and one other point: ten of its eleven points share an x.
        Assert.Equal(2, new HashSet<double>(four.Xs).Count);
        Assert.Equal(11, new HashSet<double>(one.Xs).Count);
    }

    [Fact]
    public void SoTheRegressionLineOfSetFourRestsOnASinglePoint()
    {
        // I expected this to be uncomputable — every remaining x is 8, so the slope divides by a
        // zero spread. Measured, it is worse than uncomputable: least squares returns a slope of
        // 4.2e13 and an intercept of −3.3e14, and those two absurd numbers are a *correct* answer.
        // With one distinct x, every line through (8, mean y) fits equally well; the solver picked
        // one of the infinitely many, and the pair it picked predicts 7 at x = 8, which is right.
        // Nothing in the return value says the slope is meaningless. That is the failure worth
        // teaching: not a crash, not a NaN, a plausible-looking answer to a question with no unique
        // answer.
        AnscombeSet four = Statistics.Anscombe[3];
        double[] xs = four.Xs.Where(x => x == 8).ToArray();
        double[] ys = four.Xs.Select((x, i) => (x, y: four.Ys[i])).Where(p => p.x == 8).Select(p => p.y).ToArray();
        Assert.Equal(10, xs.Length);

        Line line = Statistics.Regression(xs, ys);
        Assert.True(double.IsFinite(line.Slope));
        Assert.True(Math.Abs(line.Slope) > 1e12);
        // And yet the fit itself is sound, which is why nothing downstream notices.
        Assert.Equal(Statistics.Summarise(ys).Mean, line.Intercept + line.Slope * 8, 2);
    }
}
