namespace Almost.Numerics.Tests;

public class AProductOfProbabilities
{
    [Fact]
    public void SurvivesThreeHundredTermsAndDiesAtAThousand()
    {
        // 0.1 multiplied by itself. At 300 terms the direct product is 1e-300 and fine; at 1000 it
        // is exactly 0, and the log of it is −∞ — not a small number, no number. A hidden Markov
        // model over a thousand observations is an ordinary size.
        double[] three = [.. Enumerable.Repeat(0.1, 300)];
        double[] thousand = [.. Enumerable.Repeat(0.1, 1000)];

        Assert.True(Probability.ProductDirect(three) > 0);
        Assert.Equal(0, Probability.ProductDirect(thousand));
        Assert.Equal(double.NegativeInfinity, Math.Log(Probability.ProductDirect(thousand)));

        // Summed as logs it is an ordinary number at any length, and exact to twelve digits.
        Assert.Equal(1000 * Math.Log(0.1), Probability.LogProductViaLogs(thousand), 9);
        Assert.Equal(-2302.5851, Probability.LogProductViaLogs(thousand), 3);
    }
}

public class LogSumExpWhichIsOneSubtraction
{
    [Fact]
    public void AgreesWithTheLiteralFormWhereTheLiteralFormWorks()
    {
        Assert.Equal(Math.Log(3), Probability.LogSumExp([0, 0, 0]), 12);
        Assert.Equal(Probability.LogSumExpNaive([0, 0, 0]), Probability.LogSumExp([0, 0, 0]), 12);
    }

    [Fact]
    public void AndAnswersWhereTheLiteralFormReturnsAnInfinity()
    {
        // Three equal log-weights of 1000: the answer is 1000 + log 3. The literal form computes
        // exp(1000) three times, gets Infinity three times, and reports Infinity. Three weights of
        // −1000 give the mirror image: three zeros, a zero sum, and −Infinity for an answer that is
        // −998.9.
        Assert.Equal(double.PositiveInfinity, Probability.LogSumExpNaive([1000, 1000, 1000]));
        Assert.Equal(1000 + Math.Log(3), Probability.LogSumExp([1000, 1000, 1000]), 9);

        Assert.Equal(double.NegativeInfinity, Probability.LogSumExpNaive([-1000, -1000, -1000]));
        Assert.Equal(-1000 + Math.Log(3), Probability.LogSumExp([-1000, -1000, -1000]), 9);

        // And where one term dominates completely, the answer is that term.
        Assert.Equal(800, Probability.LogSumExp([800, -800]));
        Assert.Equal(double.PositiveInfinity, Probability.LogSumExpNaive([800, -800]));
    }

    [Fact]
    public void AndHandlesTheAllImpossibleCaseWithoutANaN()
    {
        Assert.Equal(double.NegativeInfinity,
            Probability.LogSumExp([double.NegativeInfinity, double.NegativeInfinity]));
        Assert.Throws<ProbabilityException>(() => Probability.LogSumExp([]));
    }
}

public class TheSoftmaxThatProducesNoDistributionAtAll
{
    [Fact]
    public void GivesTheSameAnswerForLogitsShiftedByAThousand()
    {
        // Softmax is invariant under adding a constant to every logit — that is the mathematical
        // fact the shift exploits. So these three sets must give the same distribution, and the
        // safe version does: 0.0900, 0.2447, 0.6652.
        double[] basis = Probability.Softmax([1, 2, 3]);
        Assert.Equal(0.09003057, basis[0], 8);
        Assert.Equal(0.66524096, basis[2], 8);
        Assert.Equal(1, basis.Sum(), 12);

        foreach (double offset in new[] { 1000, -1000, 1e5 })
        {
            double[] shifted = Probability.Softmax([1 + offset, 2 + offset, 3 + offset]);
            for (int i = 0; i < shifted.Length; i++) Assert.Equal(basis[i], shifted[i], 12);
        }
    }

    [Fact]
    public void WhileTheUnshiftedVersionReturnsNaNInBothDirections()
    {
        // Infinity/Infinity upward and 0/0 downward. Not a skewed distribution, not a saturated
        // one — three NaNs, which propagate into everything downstream and name nothing as their
        // source.
        Assert.All(Probability.SoftmaxNaive([1000, 1001, 1002]), v => Assert.True(double.IsNaN(v)));
        Assert.All(Probability.SoftmaxNaive([-1000, -1001, -1002]), v => Assert.True(double.IsNaN(v)));
        // And it is right in the middle of the range, which is how it reaches production.
        Assert.Equal(0.09003057, Probability.SoftmaxNaive([1, 2, 3])[0], 8);
    }

    [Fact]
    public void RefusesAnEmptyDistribution() =>
        Assert.Throws<ProbabilityException>(() => Probability.Softmax([]));
}

public class TheProbabilityOfAtLeastOneAtSmallP
{
    [Fact]
    public void ConvergesToOneMinusOneOverEWhenPTimesNIsHeldAtOne()
    {
        // The limit everybody knows. The careful form holds it at every scale; the naive form
        // drifts from the eighth digit at p = 1e-9 and is wrong in the fourth at p = 1e-15.
        double limit = 1 - 1 / Math.E;
        foreach (int exponent in new[] { 3, 9, 15, 17, 18 })
        {
            double p = Math.Pow(10, -exponent);
            Assert.Equal(limit, Probability.AtLeastOnce(p, Math.Pow(10, exponent)), 3);
        }
        Assert.Equal(limit, Probability.AtLeastOnce(1e-15, 1e15), 12);
        Assert.Equal(0.632120548608, Probability.AtLeastOnceNaive(1e-9, 1e9), 10);
        Assert.True(Math.Abs(Probability.AtLeastOnceNaive(1e-15, 1e15) - limit) > 1e-4);
    }

    [Fact]
    public void AndTheNaiveFormReachesExactlyZeroWhileTheAnswerIsSixtyThreePerCent()
    {
        // p = 1e-17: 1 − p rounds to 1, 1 to any power is 1, and 1 − 1 is 0. A billion-fold more
        // trials does not help, because the probability was deleted before the power was taken.
        Assert.Equal(0, Probability.AtLeastOnceNaive(1e-17, 1e17));
        Assert.Equal(0, Probability.AtLeastOnceNaive(1e-18, 1e18));
        Assert.Equal(1 - 1 / Math.E, Probability.AtLeastOnce(1e-17, 1e17), 12);

        // And a single trial at p = 1e-18 has probability 1e-18, not 0.
        Assert.Equal(0, Probability.AtLeastOnceNaive(1e-18, 1));
        Assert.Equal(1e-18, Probability.AtLeastOnce(1e-18, 1));
        Assert.Equal(1e-17, Probability.AtLeastOnce(1e-18, 10));
    }

    [Fact]
    public void AndGetsTheCertainAndImpossibleCasesRight()
    {
        Assert.Equal(0, Probability.AtLeastOnce(0, 1000));
        Assert.Equal(1, Probability.AtLeastOnce(1, 1));
        Assert.Equal(0, Probability.AtLeastOnce(1, 0));
        Assert.Equal(0, Probability.AtLeastOnce(0.5, 0));
        Assert.Equal(0.5, Probability.AtLeastOnce(0.5, 1), 12);
        Assert.Throws<ProbabilityException>(() => Probability.AtLeastOnce(1.5, 1));
        Assert.Throws<ProbabilityException>(() => Probability.AtLeastOnce(0.5, -1));
    }
}

public class TheBaseRateErrorInExactArithmetic
{
    [Fact]
    public void TurnsANinetyNinePerCentAccurateTestIntoASixteenPerCentAnswer()
    {
        // Sensitivity 99%, specificity 95%, prevalence 1%. The patient hears "99% accurate" and the
        // probability that a positive result means anything is 16.7% — because the 5% of the healthy
        // 99% outnumber the 99% of the sick 1%, five to one. The ratio is exactly 5.
        TestOutcome result = Probability.Diagnose(0.01, 0.99, 0.95);
        Assert.Equal(0.166667, result.PositivePredictiveValue, 6);
        Assert.Equal(5, result.FalsePositivesPerTruePositive, 10);
        Assert.Equal(0.999894, result.NegativePredictiveValue, 6);
        Assert.Equal(0.0594, result.PositiveRate, 6);
    }

    [Fact]
    public void AndGetsWorseAsTheConditionGetsRarerInExactProportion()
    {
        // The same test across four prevalences. Nothing about the test changed; the answer moved
        // from 1.9% to 95.2%. This is why screening a whole population and testing a symptomatic
        // patient are different acts with the same instrument.
        TestOutcome[] rows = [.. new[] { 0.001, 0.01, 0.1, 0.5 }.Select(p => Probability.Diagnose(p, 0.99, 0.95))];
        Assert.Equal(0.01943, rows[0].PositivePredictiveValue, 5);
        Assert.Equal(0.16667, rows[1].PositivePredictiveValue, 5);
        Assert.Equal(0.6875, rows[2].PositivePredictiveValue, 4);
        Assert.Equal(0.95192, rows[3].PositivePredictiveValue, 5);
        for (int i = 1; i < rows.Length; i++)
            Assert.True(rows[i].PositivePredictiveValue > rows[i - 1].PositivePredictiveValue);
        Assert.Equal(50.455, rows[0].FalsePositivesPerTruePositive, 3);
    }

    [Fact]
    public void AndTwentyTimesTheSpecificityStillOnlyReachesACoinFlip()
    {
        // Taking specificity from 95% to 99.9% — a twenty-fold reduction in false positives — brings
        // the one-in-a-thousand case from 1.9% to 49.8%. Still a coin flip. The base rate is not
        // something a better test overcomes; it is something a second test overcomes.
        TestOutcome better = Probability.Diagnose(0.001, 0.99, 0.999);
        Assert.Equal(0.49774, better.PositivePredictiveValue, 5);
        Assert.Equal(1.009, better.FalsePositivesPerTruePositive, 3);
    }

    [Fact]
    public void RefusesAProbabilityOutsideTheUnitInterval()
    {
        Assert.Throws<ProbabilityException>(() => Probability.Diagnose(1.5, 0.99, 0.95));
        Assert.Throws<ProbabilityException>(() => Probability.Diagnose(0.01, -0.1, 0.95));
        Assert.Throws<ProbabilityException>(() => Probability.Diagnose(0.01, 0.99, 2));
        // A test on a condition nobody has has no predictive value, and says NaN rather than 0.
        Assert.True(double.IsNaN(Probability.Diagnose(0, 0.99, 1).PositivePredictiveValue));
    }
}

public class TheIndependenceAssumptionThatReachedACourtroom
{
    private const double Base = 1.0 / 8543;

    [Fact]
    public void ReproducesTheOneInSeventyThreeMillionFigureExactly()
    {
        // A single-cot-death rate of 1 in 8,543, squared, is 1 in 72,983,000 — the figure given to
        // an English court in 1999. The arithmetic is right. The assumption behind the squaring is
        // the part that was never tested.
        Assert.Equal(72_982_849, 1 / Probability.RepeatedEvent(Base, 0), 0);
        Assert.Equal(Base * Base, Probability.RepeatedEvent(Base, 0), 15);
    }

    [Fact]
    public void AndMovesByFourOrdersOfMagnitudeAcrossTheAssumption()
    {
        // From 1 in 73 million at perfect independence to 1 in 8,543 at perfect dependence, through
        // 1 in 790,000 at the halfway point. The uncertainty in the model dwarfs every other
        // uncertainty in the problem, which means the single number was never the evidence it was
        // presented as.
        double[] odds = [.. new[] { 0, 0.25, 0.5, 0.75, 1.0 }.Select(c => 1 / Probability.RepeatedEvent(Base, c))];
        Assert.True(Series.RelativeError(odds[0], 7.2983e7) < 1e-5);
        Assert.Equal(7.89615e5, odds[2], 0);
        Assert.Equal(8543, odds[4], 0);
        for (int i = 1; i < odds.Length; i++) Assert.True(odds[i] < odds[i - 1]);
        Assert.Equal(8543, odds[0] / odds[4], 0);
    }

    [Fact]
    public void RefusesABaseRateOrACorrelationOutsideItsRange()
    {
        Assert.Throws<ProbabilityException>(() => Probability.RepeatedEvent(0));
        Assert.Throws<ProbabilityException>(() => Probability.RepeatedEvent(1.5));
        Assert.Throws<ProbabilityException>(() => Probability.RepeatedEvent(0.5, 1.5));
        Assert.Equal(1, Probability.RepeatedEvent(1, 0));
    }
}

public class TheBirthdayProblemWhereTheCarefulVersionMattersLeast
{
    [Fact]
    public void CrossesAHalfAtTwentyThreePeople()
    {
        Assert.Equal(0.5072972343, Probability.SharedBirthday(23), 10);
        Assert.True(Probability.SharedBirthday(22) < 0.5);
        Assert.Equal(0.9703735796, Probability.SharedBirthday(50), 10);
        Assert.Equal(0.9991595760, Probability.SharedBirthday(70), 10);
        Assert.Equal(0, Probability.SharedBirthday(0));
        Assert.Equal(0, Probability.SharedBirthday(1));
        Assert.Equal(1, Probability.SharedBirthday(366));
    }

    [Fact]
    public void AndTheDirectProductDoesNotUnderflowWhichIsWhatIExpectedItToDo()
    {
        // The measurement that corrected the lesson. I wrote that the direct product underflows for
        // large groups; it does not. The smallest value it reaches, at 365 people, is 1.455e-157 —
        // 150 orders of magnitude of headroom. The naive form is correct for this problem and the
        // two agree to ten digits at every size.
        double product = 1;
        double smallest = 1;
        for (int i = 0; i < 365; i++)
        {
            product *= 1 - i / 365.0;
            if (product > 0) smallest = product;
        }
        Assert.True(smallest > 1e-160);
        Assert.True(smallest < 1e-150);

        foreach (long people in new long[] { 2, 10, 23, 50, 100, 200 })
            Assert.Equal(Probability.SharedBirthday(people), Probability.SharedBirthdayNaive(people), 10);
    }

    [Fact]
    public void AndTheLogFormBuysAboutFiveBitsAtTwoPeople()
    {
        // What the careful version is actually worth here, and the one place this port disagrees
        // with the TypeScript one. There the log form returns the double 1/365 exactly; here it is
        // one unit in the last place above it, 4.34e-19 out, because the compensated Log1p in
        // Series is a correction rather than an oracle. The naive 1 − distinct is 1.1276e-17 out,
        // which is 26 ulps — so the win is about five bits, not the infinite one the other port
        // reports and not the underflow a better story would have claimed.
        double exact = 1.0 / 365;
        double ulp = Math.BitIncrement(exact) - exact;
        Assert.True(Math.Abs(Probability.SharedBirthday(2) - exact) <= ulp);
        Assert.True(Series.RelativeError(Math.Abs(Probability.SharedBirthdayNaive(2) - exact), 1.1276e-17) < 1e-4);
        Assert.True(Math.Abs(Probability.SharedBirthdayNaive(2) - exact) > 20 * ulp);
    }

    [Fact]
    public void AndGeneralisesToHashCollisionsWhereTheGroupIsMillions()
    {
        // The same formula with days = 2^53. The chance that two of a hundred million 53-bit hashes
        // collide is 42.6% — the reason a 53-bit identifier is not a unique identifier.
        //
        // The exact loop runs once per person, so at a hundred million it takes seconds; this is
        // where the closed form earns its place. The two are compared at a million, where both are
        // cheap, and they agree to ten digits.
        Assert.Equal(5.550956e-5, Probability.SharedBirthday(1_000_000, 1L << 53), 10);
        Assert.Equal(Probability.SharedBirthday(1_000_000, 1L << 53),
            Probability.SharedBirthdayApprox(1e6, Math.Pow(2, 53)), 10);
        Assert.Equal(0.4259917, Probability.SharedBirthdayApprox(1e8, Math.Pow(2, 53)), 7);

        // And at ordinary birthday sizes the approximation is good to three digits and no further:
        // at 23 people it says 0.5000 against the exact 0.5073.
        Assert.Equal(0.5, Probability.SharedBirthdayApprox(23), 3);
        Assert.True(Math.Abs(Probability.SharedBirthdayApprox(23) - Probability.SharedBirthday(23)) > 0.005);
    }

    [Fact]
    public void RefusesAGroupThatIsNotAGroup()
    {
        Assert.Throws<ProbabilityException>(() => Probability.SharedBirthday(-1));
        // A fractional group size cannot be expressed: SharedBirthday counts people in a long.
        Assert.Throws<ProbabilityException>(() => Probability.SharedBirthdayApprox(-1));
    }
}
