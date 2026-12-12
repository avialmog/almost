using Almost.Numerics;

namespace Almost.Numerics.Tests;

public class WhatADoubleIs
{
    [Fact]
    public void HasSixtyFourBitsInThreeFields()
    {
        string bits = Float.Bits(1.0);
        Assert.Equal(64, bits.Length);
        Assert.Equal("0011111111110000000000000000000000000000000000000000000000000000", bits);
    }

    [Fact]
    public void DecomposesOneIntoSignificandOneTimesTwoToTheZero()
    {
        var parts = Float.Decompose(1.0);
        Assert.Equal(1, parts.Sign);
        Assert.Equal(0, parts.Exponent);
        Assert.Equal(1023, parts.BiasedExponent);
        Assert.Equal(1.0, parts.Significand);
        Assert.Equal(Float.FloatKind.Normal, parts.Kind);
    }

    [Fact]
    public void RebuildsEveryValueFromItsPieces()
    {
        foreach (double value in new[] { 1.0, 0.5, 2.0, 3.14159, 1e-300, 1e300, -7.25, 0.1 })
        {
            var parts = Float.Decompose(value);
            double rebuilt = parts.Sign * parts.Significand * Math.Pow(2, parts.Exponent);
            Assert.Equal(value, rebuilt);
        }
    }

    [Fact]
    public void KeepsTheSignOfNegativeZero()
    {
        Assert.Equal(-1, Float.Decompose(-0.0).Sign);
        Assert.Equal(Float.FloatKind.Zero, Float.Decompose(-0.0).Kind);

        // The thing that makes it worth mentioning: a sign that survives every operation
        // and is invisible to the usual comparison. Note that Double.Equals does not see it
        // either — unlike NaN, where Equals and == disagree. double.IsNegative is the API
        // that tells the truth.
        Assert.True(-0.0 == 0.0);
        Assert.True((-0.0).Equals(0.0));
        Assert.True(double.IsNegative(-0.0));
        Assert.False(double.IsNegative(0.0));
        Assert.Equal(double.NegativeInfinity, 1 / -0.0);
    }

    [Fact]
    public void PinsEverySubnormalToTheSameExponent()
    {
        Assert.Equal(-1022, Float.Decompose(Float.MinSubnormal).Exponent);
        Assert.Equal(-1022, Float.Decompose(1e-320).Exponent);
        Assert.Equal(Float.FloatKind.Subnormal, Float.Decompose(1e-320).Kind);
    }

    [Fact]
    public void DistinguishesInfinityFromNotANumber()
    {
        Assert.Equal(Float.FloatKind.Infinity, Float.Decompose(double.PositiveInfinity).Kind);
        Assert.Equal(Float.FloatKind.NotANumber, Float.Decompose(double.NaN).Kind);
        Assert.Equal(Float.FloatKind.NotANumber, Float.Decompose(0.0 / 0.0).Kind);
    }

    [Fact]
    public void DotNetEpsilonIsNotMachineEpsilon()
    {
        // The naming trap, asserted so it cannot be forgotten. These differ by 10^292.
        Assert.Equal(Float.MinSubnormal, double.Epsilon);
        Assert.NotEqual(Float.Epsilon, double.Epsilon);
        Assert.Equal(2.220446049250313E-16, Float.Epsilon);
        Assert.True(Float.Epsilon / double.Epsilon > 1e290);
    }

    [Fact]
    public void MachineEpsilonIsTheGapAtOne()
    {
        Assert.Equal(1.0 + Float.Epsilon, Float.NextUp(1.0));
        Assert.Equal(1.0, 1.0 + Float.Epsilon / 2); // Rounds straight back down.
    }
}

public class TheGapsBetweenDoubles
{
    [Fact]
    public void AgreesWithTheFrameworkOnBitIncrement()
    {
        // The hand-written bit walk against .NET's own primitive, including the cases that
        // are easy to get wrong: zero, the subnormal boundary, and the largest finite double.
        foreach (double value in new[]
                 {
                     1.0, -1.0, 0.0, -0.0, 0.1, 1e-300, 1e300, double.MaxValue,
                     double.MinValue, Float.MinSubnormal, -Float.MinSubnormal,
                     2.2250738585072014e-308, // The smallest normal.
                     1e16, -1e16, 1234.5678,
                 })
        {
            Assert.Equal(double.BitIncrement(value), Float.NextUp(value));
            Assert.Equal(double.BitDecrement(value), Float.NextDown(value));
        }
    }

    [Fact]
    public void StepsFromZeroToTheSmallestSubnormal()
    {
        Assert.Equal(Float.MinSubnormal, Float.NextUp(0.0));
        Assert.Equal(Float.MinSubnormal, Float.NextUp(-0.0));
        Assert.Equal(-Float.MinSubnormal, Float.NextDown(0.0));
    }

    [Fact]
    public void StepsFromTheLargestFiniteDoubleToInfinity()
    {
        Assert.Equal(double.PositiveInfinity, Float.NextUp(double.MaxValue));
        Assert.Equal(double.PositiveInfinity, Float.NextUp(double.PositiveInfinity));
    }

    [Fact]
    public void UpAndDownAreInverses()
    {
        foreach (double value in new[] { 1.0, -1.0, 0.1, 1e300, 1e-300, 1234.5 })
        {
            Assert.Equal(value, Float.NextDown(Float.NextUp(value)));
            Assert.Equal(value, Float.NextUp(Float.NextDown(value)));
        }
    }

    [Fact]
    public void UlpGrowsWithMagnitude()
    {
        // The headline fact: precision is relative. The gap at 1e16 is bigger than 1, so the
        // integers stop being representable there.
        Assert.Equal(Math.Pow(2, -52), Float.Ulp(1.0));
        Assert.True(Float.Ulp(1e16) >= 1);
        Assert.True(Float.Ulp(1e300) > 1e284);
        Assert.True(Float.Ulp(1e-300) < 1e-315);
    }

    [Fact]
    public void IntegersStopBeingExactAtTwoToTheFiftyThree()
    {
        double limit = Math.Pow(2, 53);
        Assert.Equal(limit, limit + 1); // The classic.
        Assert.NotEqual(limit, limit + 2);
        Assert.True(Float.Ulp(limit) >= 2);
    }
}

public class WhichDecimalsADoubleHoldsExactly
{
    [Theory]
    [InlineData("0", true)]
    [InlineData("1", true)]
    [InlineData("0.5", true)]
    [InlineData("0.25", true)]
    [InlineData("-0.125", true)]
    [InlineData("2.75", true)]
    [InlineData("0.1", false)]
    [InlineData("0.2", false)]
    [InlineData("0.3", false)]
    [InlineData("0.7", false)]
    [InlineData("1.1", false)]
    public void KnowsWhichFractionsSurvive(string literal, bool exact) =>
        Assert.Equal(exact, Float.IsExact(literal));

    [Fact]
    public void RejectsAnIntegerTooLongForFiftyThreeBits()
    {
        Assert.True(Float.IsExact("9007199254740992")); // 2^53
        Assert.False(Float.IsExact("9007199254740993")); // 2^53 + 1
    }

    [Fact]
    public void IsNotFooledByTheShortestRoundTrip()
    {
        // The test that caught the first version of this function. .NET prints the shortest
        // decimal that reads back as the same double, so comparing a literal with its own
        // round trip reports every literal as exact.
        Assert.Equal("0.1", (0.1).ToString("R",
            System.Globalization.CultureInfo.InvariantCulture));
        Assert.False(Float.IsExact("0.1"));
    }

    [Fact]
    public void ShowsTheStoredValueWhenMoreDigitsAreAsked()
    {
        // G17 prints enough digits to round-trip and reveals that 0.1 is not 0.1.
        Assert.Equal("0.10000000000000001",
            (0.1).ToString("G17", System.Globalization.CultureInfo.InvariantCulture));
    }

    [Fact]
    public void RejectsThingsThatAreNotNumbers()
    {
        Assert.False(Float.IsExact("abc"));
        Assert.False(Float.IsExact(""));
        Assert.False(Float.IsExact("1.2.3"));
        Assert.False(Float.IsExact("1e5"));
    }

    [Fact]
    public void DecimalWouldHaveHeldThese()
    {
        // Worth knowing in C# specifically: `decimal` is base ten, so 0.1 is exact in it, and
        // 0.1m + 0.2m == 0.3m. It is not a better double — it is slower, has a far smaller
        // range, and no hardware support — but for money it is the right type and `double`
        // is not.
        Assert.Equal(0.3m, 0.1m + 0.2m);
        Assert.NotEqual(0.3, 0.1 + 0.2);
    }
}

public class Summation
{
    private static double[] ManySmall(int count, double value) =>
        Enumerable.Repeat(value, count).ToArray();

    [Fact]
    public void NaiveSummationDriftsOnManySmallTerms()
    {
        // A tenth, ten thousand times, is a thousand. Adding left to right is not.
        double[] values = ManySmall(10000, 0.1);
        Assert.NotEqual(1000.0, Float.SumNaive(values));
        Assert.True(Math.Abs(Float.SumNaive(values) - 1000) > 1e-12);
    }

    [Fact]
    public void CompensatedSummationDoesNot()
    {
        double[] values = ManySmall(10000, 0.1);
        Assert.Equal(1000.0, Float.SumKahan(values));
        Assert.Equal(1000.0, Float.SumNeumaier(values));
    }

    [Fact]
    public void NaiveSummationCanLoseTheAnswerEntirely()
    {
        // 1e16 swallows every 1 that follows it, because the gap between doubles there is 2.
        // Seven ones, so the answer is 7.
        double[] hard = { 1e16, 1, 1, 1, 1, 1, 1, 1, -1e16 };
        Assert.Equal(7, hard.Count(value => value == 1));

        // Naive summation loses all seven.
        Assert.Equal(0.0, Float.SumNaive(hard));

        // Neumaier recovers the answer exactly. Kahan returns 8 — close, and wrong, and the
        // reason is worth following: the compensation term is itself being rounded at a scale
        // where the gap between doubles is 2, so it alternates -1, 0, +1 rather than settling,
        // and the last value it happens to hold is carried into the result.
        //
        // This case was an accident. The equivalent TypeScript test has eight ones, where
        // both methods agree on 8, and I mistyped one fewer here; the failure is what turned
        // it up. It is kept because it is a better demonstration than the one I intended:
        // compensated summation is a large improvement and not a guarantee.
        Assert.Equal(7.0, Float.SumNeumaier(hard));
        Assert.Equal(8.0, Float.SumKahan(hard));
    }

    [Fact]
    public void KahanLosesItsCompensationWhenATermDwarfsTheTotal()
    {
        // The one case where Neumaier's extra comparison earns its place.
        double[] values = { 1, 1e100, 1, -1e100 };
        Assert.Equal(0.0, Float.SumKahan(values));
        Assert.Equal(2.0, Float.SumNeumaier(values));
    }

    [Fact]
    public void PairwiseSummationIsNearlyAsGoodForNoExtraArithmetic()
    {
        double[] values = ManySmall(100000, 0.1);
        double naive = Math.Abs(Float.SumNaive(values) - 10000);
        double pairwise = Math.Abs(Float.SumPairwise(values) - 10000);
        Assert.True(pairwise < naive / 100,
            $"pairwise {pairwise:E3} should beat naive {naive:E3}");
    }

    [Fact]
    public void SortingHelpsAndIsNotACure()
    {
        double[] hard = { 1e16, 1, 1, 1, 1, 1, 1, 1, -1e16 };
        // Sorted by magnitude the eight ones add up first, then the two large terms cancel.
        Assert.Equal(8.0, Float.SumSorted(hard));

        // But it cannot help here: the large term is in the middle of the sorted order too.
        double[] harder = { 1e100, 1, 1, -1e100, 1 };
        Assert.NotEqual(3.0, Float.SumSorted(harder));
        Assert.Equal(3.0, Float.SumNeumaier(harder));
    }

    [Fact]
    public void EveryMethodAgreesWhenTheProblemIsEasy()
    {
        double[] easy = { 1, 2, 3, 4, 5 };
        foreach ((string name, var method) in Float.Summations)
        {
            Assert.Equal(15.0, method(easy));
            Assert.True(method(easy) == 15.0, name);
        }
    }
}

public class Cancellation
{
    [Fact]
    public void SubtractingNearlyEqualNumbersDestroysDigits()
    {
        Assert.True(Float.DigitsLostSubtracting(1.0000001, 1.0) > 6);
        Assert.True(Float.DigitsLostSubtracting(1.0, 2.0) < 1);
        Assert.Equal(double.PositiveInfinity, Float.DigitsLostSubtracting(1.0, 1.0));
    }

    [Fact]
    public void ShowsTheMostFamousExample()
    {
        // 0.1 + 0.2 - 0.3 is not zero, and the exact value of the discrepancy is one ulp of
        // 0.3's neighbourhood rather than an arbitrary small number.
        Assert.Equal(5.551115123125783E-17, 0.1 + 0.2 - 0.3);
    }

    [Fact]
    public void RuinsOneRootOfAQuadraticAndTheRearrangementSavesIt()
    {
        const double a = 1, b = 1e9, c = 1;
        var (bigNaive, smallNaive) = Float.QuadraticNaive(a, b, c);
        var (bigStable, smallStable) = Float.QuadraticStable(a, b, c);

        double discriminant = Math.Sqrt(1e18 - 4);
        double exactBig = -(1e9 + discriminant) / 2;
        double exactSmall = -2 / (1e9 + discriminant);

        Assert.True(Float.CorrectDigits(smallStable, exactSmall) > 15);
        Assert.True(Float.CorrectDigits(smallNaive, exactSmall) < 8);

        // The root that was never in danger is accurate either way, which is the point: the
        // formula is not wrong, one of its two subtractions is ill-conditioned.
        Assert.True(Float.CorrectDigits(bigNaive, exactBig) > 15);
        Assert.True(Float.CorrectDigits(bigStable, exactBig) > 15);
    }

    [Fact]
    public void BothRoutesReturnTheirRootsInAscendingOrder()
    {
        foreach ((double a, double b, double c) in new[]
                 {
                     (1.0, 1e9, 1.0), (1.0, -1e9, 1.0), (2.0, 5.0, -3.0), (1.0, 0.0, -4.0),
                 })
        {
            var naive = Float.QuadraticNaive(a, b, c);
            var stable = Float.QuadraticStable(a, b, c);
            Assert.True(naive.Lower <= naive.Upper);
            Assert.True(stable.Lower <= stable.Upper);
        }
    }

    [Fact]
    public void OnePassVarianceCanReturnANegativeNumber()
    {
        // Four values a few apart, around a billion. The variance is 2.5 and this returns a
        // negative number, which is not an approximation of 2.5 — it is impossible.
        double[] values = { 1e9 + 4, 1e9 + 7, 1e9 + 13, 1e9 + 16 };
        Assert.True(Float.VarianceOnePass(values) < 0);
        Assert.Equal(22.5, Float.VarianceTwoPass(values), 10);
        Assert.Equal(22.5, Float.VarianceWelford(values), 10);
    }

    [Fact]
    public void AllThreeVariancesAgreeWhenTheMeanIsSmall()
    {
        double[] values = { 2, 4, 4, 4, 5, 5, 7, 9 };
        Assert.Equal(4.0, Float.VarianceOnePass(values), 10);
        Assert.Equal(4.0, Float.VarianceTwoPass(values), 10);
        Assert.Equal(4.0, Float.VarianceWelford(values), 10);
    }

    [Fact]
    public void WelfordNeedsOnlyOnePassAndIsStillRight()
    {
        // 0 to 0.999 in steps of 0.001, shifted up by 1e8. For an arithmetic sequence the
        // variance is exactly (n² - 1)d²/12, so there is a known answer to compare against
        // rather than just the two methods against each other.
        double[] values = Enumerable.Range(0, 1000).Select(i => 1e8 + i * 0.001).ToArray();
        const double exact = (1_000_000.0 - 1) * 1e-6 / 12;

        // Both are sound and they are not equally accurate. Two-pass gets about ten digits;
        // Welford, which never needs the data twice, gets about five. That is the price of
        // the single pass, and it is worth knowing before choosing on elegance.
        //
        // Neither reaches the closed form to the last bit, and that is not their fault: the
        // data itself is not an exact arithmetic sequence once stored. The gap between
        // doubles at 1e8 is 1.5e-8, so each 1e8 + i·0.001 is nudged, and the stored sample's
        // true variance differs from the formula's in the tenth digit. Two-pass is already at
        // the accuracy of the question.
        double twoPassError = Float.RelativeError(Float.VarianceTwoPass(values), exact);
        double welfordError = Float.RelativeError(Float.VarianceWelford(values), exact);
        Assert.True(twoPassError < 1e-9, $"two-pass relative error {twoPassError:E2}");
        Assert.True(welfordError < 1e-4, $"Welford relative error {welfordError:E2}");
        Assert.True(twoPassError < welfordError);

        // And the one-pass formula is not merely less accurate here, it is useless.
        Assert.True(Math.Abs(Float.VarianceOnePass(values) - exact) > exact / 2);
    }
}

public class ErrorMeasures
{
    [Fact]
    public void RelativeErrorIsScaleFree()
    {
        Assert.Equal(0.01, Float.RelativeError(1.01, 1.0), 12);
        Assert.Equal(0.01, Float.RelativeError(1.01e9, 1e9), 12);
    }

    [Fact]
    public void CountsCorrectDigits()
    {
        // A relative error of 1e-3 means three correct digits, not two.
        Assert.Equal(3, Float.CorrectDigits(1.001, 1.0), 1);
        Assert.Equal(17, Float.CorrectDigits(1.0, 1.0));
        Assert.Equal(0, Float.CorrectDigits(2.0, 1.0), 1);
    }

    [Fact]
    public void HandlesAnExactZeroTarget()
    {
        Assert.Equal(1e-10, Float.RelativeError(1e-10, 0));
    }
}
