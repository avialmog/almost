namespace Almost.Numerics.Tests;

public class TheTaylorSeriesForEToTheXWhichConvergesAndIsStillWrong
{
    [Fact]
    public void IsExactToTheLastDigitWhereItsTermsDoNotCancel()
    {
        foreach (double x in new double[] { 1, 5 })
            Assert.True(Series.RelativeError(Series.ExpTaylor(x).Value, Math.Exp(x)) < 1e-15);
        Assert.Equal(19, Series.ExpTaylor(1).Terms);
    }

    [Fact]
    public void AndLosesDigitsInProportionToHowFarTheTermsOvershootTheAnswer()
    {
        // The mechanism as a table. LargestTerm is the biggest single term the sum passed through;
        // the answer is what is left after they cancel, and the ratio between the two is the number
        // of digits the cancellation consumed.
        var rows = new[] { -5.0, -10, -20, -30, -40 }
            .Select(x =>
            {
                SeriesResult result = Series.ExpTaylor(x);
                return (
                    Error: Series.RelativeError(result.Value, Math.Exp(x)),
                    Ratio: result.LargestTerm / Math.Exp(x));
            })
            .ToArray();

        for (int i = 1; i < rows.Length; i++)
        {
            Assert.True(rows[i].Ratio > rows[i - 1].Ratio);
            Assert.True(rows[i].Error > rows[i - 1].Error);
        }
        // At x = −5 the sum passes through a term 3900 times the answer and keeps 13 digits; at −20
        // it passes through a term 2e16 times the answer and keeps none.
        Assert.True(rows[0].Error < 1e-12);
        Assert.True(rows[2].Error > 1);
    }

    [Fact]
    public void AndAtMinusFortyReturnsANegativeNumberWhichEToTheXNeverIs()
    {
        // The counterpart of the negative variance in the statistics module, and the reason both
        // are worth the space: this is not an inaccurate answer, it is an impossible one. e^x is
        // positive for every real x. The series summed 139 terms, the largest of them 1.5e16, and
        // arrived at −3.17 where the answer is 4.2e-18.
        SeriesResult result = Series.ExpTaylor(-40);
        Assert.True(result.Value < 0);
        Assert.Equal(-3.165732, result.Value, 5);
        Assert.True(result.LargestTerm > 1e16);
        // Compared relatively: an absolute tolerance on 4.2e-18 would be satisfied by zero.
        Assert.True(Series.RelativeError(Math.Exp(-40), 4.248e-18) < 1e-3);

        // And so does −30, less dramatically and just as impossibly.
        Assert.True(Series.ExpTaylor(-30).Value < 0);
    }

    [Fact]
    public void WhileTheSameSeriesReflectedIsExactAtEveryOneOfThem()
    {
        // One division. The terms of e^|x| all have the same sign, so nothing cancels, and the
        // reciprocal costs half an ulp.
        foreach (double x in new double[] { -5, -10, -20, -30, -40 })
            Assert.True(Series.RelativeError(Series.ExpTaylorReflected(x).Value, Math.Exp(x)) < 1e-15);
        Assert.True(Series.ExpTaylorReflected(-40).Value > 0);
    }
}

public class SubtractingOneFromSomethingThatIsNearlyOne
{
    [Fact]
    public void CostsADigitPerOrderOfMagnitudeAndThenEverything()
    {
        Assert.True(Series.RelativeError(Series.Expm1Naive(1e-5), Series.Expm1(1e-5)) < 1e-10);
        Assert.True(Series.RelativeError(Series.Expm1Naive(1e-13), Series.Expm1(1e-13)) > 1e-4);
        // At 1e-16 the result is exactly zero: exp(1e-16) rounds to 1, and 1 − 1 is 0. A growth
        // rate of 1e-16 per step is not small, it is absent.
        Assert.Equal(0, Series.Expm1Naive(1e-16));
        Assert.Equal(1e-16, Series.Expm1(1e-16));
        Assert.Equal(1, Series.RelativeError(Series.Expm1Naive(1e-16), Series.Expm1(1e-16)));
    }

    [Fact]
    public void AndLogOfOnePlusXFailsAtExactlyTheSamePlaceForExactlyTheSameReason()
    {
        Assert.True(Series.RelativeError(Series.Log1pNaive(1e-8), Series.Log1p(1e-8)) < 1e-7);
        Assert.True(Series.RelativeError(Series.Log1pNaive(1e-13), Series.Log1p(1e-13)) > 1e-4);
        Assert.Equal(0, Series.Log1pNaive(1e-16));
        Assert.Equal(1e-16, Series.Log1p(1e-16));
    }

    [Fact]
    public void AndTheFrameworksOwnLogP1AndExpM1AreTheNaiveFormsUnderACarefulName()
    {
        // The finding that cost this port an afternoon. .NET has double.LogP1 and double.ExpM1 on
        // the generic-math interfaces, with the right names and the right documentation, and for
        // double they return *exactly* what the naive expression returns — bit for bit, at every
        // argument tried. The interface's default implementation is Log(1 + x) and double does not
        // override it.
        //
        // So the port that reads correctly is the port that is wrong, and the test that would have
        // caught it is the one comparing the careful function against the careless one and finding
        // them equal. That is this test, and it is the reason Series.Log1p exists.
        foreach (double x in new[] { 1e-5, 1e-8, 1e-13, 1e-16, 1e-20 })
        {
            Assert.Equal(Series.Log1pNaive(x), double.LogP1(x));
            Assert.Equal(Series.Expm1Naive(x), double.ExpM1(x));
        }
        Assert.Equal(0, double.LogP1(1e-16));
        Assert.Equal(0, double.ExpM1(1e-16));

        // And the compensated forms here are not merely different at the small end: they agree with
        // the ordinary library functions wherever the ordinary ones are right.
        Assert.Equal(Math.Log(1.5), Series.Log1p(0.5), 15);
        Assert.Equal(Math.Exp(1) - 1, Series.Expm1(1), 15);
        Assert.Equal(-1, Series.Expm1(-1000));
        Assert.Equal(double.PositiveInfinity, Series.Expm1(1000));
    }
}

public class CompoundingAVerySmallRateAVeryLargeNumberOfTimes
{
    [Fact]
    public void ShouldGiveEAndTheDirectFormDoesNot()
    {
        // (1 + 1/n)^n → e. Taken literally at n = 1e9 the direct form is already wrong in the
        // eighth digit; at n = 1e15 it gives 3.035; at n = 1e16 it gives exactly 1, because
        // 1 + 1e-16 is 1 and 1 to any power is 1. The rate did not get small, it got deleted.
        Assert.Equal(2.718282052, Series.GrowthDirect(1e-9, 1e9), 9);
        Assert.Equal(3.035035207, Series.GrowthDirect(1e-15, 1e15), 8);
        Assert.Equal(1, Series.GrowthDirect(1e-16, 1e16));
        Assert.Equal(1, Series.GrowthDirect(1e-17, 1e17));
    }

    [Fact]
    public void WhileLog1pGivesEAtEveryOneOfThemThoughNotToFifteenDigits()
    {
        // I wrote "fifteen digits" and had to correct it. log1p's own result carries a relative
        // error of about an ulp, and multiplying by `periods` before the exp amplifies it: at
        // n = 1e9 the answer is off by 1.4e-9, not by 1e-15. The form is not exact, it is
        // *conditioned* — the error stays proportional to the rounding of one operation instead of
        // growing with n.
        var errors = new[] { 9, 12, 15, 16, 17 }
            .Select(exponent =>
            {
                double rate = Math.Pow(10, -exponent);
                double periods = Math.Pow(10, exponent);
                return (
                    ViaLog1p: Series.RelativeError(Series.GrowthViaLog1p(rate, periods), Math.E),
                    Direct: Series.RelativeError(Series.GrowthDirect(rate, periods), Math.E));
            })
            .ToArray();

        foreach (var row in errors)
        {
            Assert.True(row.ViaLog1p < 1e-8);
            Assert.True(row.ViaLog1p < row.Direct);
        }
        Assert.Equal(5e-10, errors[0].ViaLog1p, 10);
        Assert.True(errors[0].Direct / errors[0].ViaLog1p > 100);
        // And where the direct form has collapsed to 1, the ratio is not a ratio any more.
        Assert.Equal(1 - 1 / Math.E, errors[3].Direct, 6);
        Assert.True(errors[3].ViaLog1p < 1e-15);
    }

    [Fact]
    public void AndTheTwoAgreeToFourteenDigitsAtAnOrdinaryInterestRate()
    {
        // The honest other half: at a daily rate of 5%/365 over ten years the direct form is fine.
        // Knowing when a rewrite is unnecessary is the same skill as knowing when it is not.
        double rate = 0.05 / 365;
        Assert.Equal(Series.GrowthViaLog1p(rate, 3650), Series.GrowthDirect(rate, 3650), 12);
        Assert.Equal(1.6486648137, Series.GrowthDirect(rate, 3650), 9);
    }
}

public class ReducingALargeAngleModuloTwoPi
{
    [Fact]
    public void StartsFromAPiThatIsShortByOnePointTwoEMinusSixteen()
    {
        // Math.PI is 3.14159265358979311600 and π is 3.14159265358979323846. The difference is the
        // entire story of this section.
        Assert.StartsWith("3.141592653589793116", Math.PI.ToString("F18"));
        Assert.StartsWith("3.14159265358979323846", Series.PiDigits);
        Assert.Equal(37, Series.PiDigits.Length);
        // Which is why sin(Math.PI) is not 0 — it is the sine of how far Math.PI is from π.
        Assert.True(Series.RelativeError(Math.Sin(Math.PI), 1.2246e-16) < 1e-4);
        Assert.NotEqual(0, Math.Sin(Math.PI));
    }

    [Fact]
    public void IsHarmlessForSmallAnglesAndWrongByARadianScaleAmountForLargeOnes()
    {
        // The error is (multiples removed) × (the shortfall in 2π). At x = 1e3 that is 159 multiples
        // and no visible error. At 1e16 it is 1.6e15 multiples, and the naive reduction returns −4.0
        // — a value that is not even inside (−π, π], so it is wrong before it is inaccurate.
        Assert.Equal(Series.ReduceExact(1e3), Series.ReduceNaive(1e3).Reduced, 9);
        Assert.True(Math.Abs(Series.ReduceNaive(1e12).Reduced - Series.ReduceExact(1e12)) > 1e-5);

        Reduction big = Series.ReduceNaive(1e16);
        Assert.True(big.Multiples > 1e15);
        Assert.Equal(-4, big.Reduced);
        Assert.True(Math.Abs(big.Reduced) > Math.PI);
    }

    [Fact]
    public void AndAnExactReductionAgreesWithTheStandardLibraryToTenDigits()
    {
        // The check that the reference is a reference. Math.Sin carries hundreds of bits of π
        // internally; the BigInteger reduction here carries 36 digits. They agree, and the naive
        // reduction agrees with neither.
        foreach (double x in new[] { 1e8, 1e12, 1e16 })
            Assert.Equal(Math.Sin(x), Math.Sin(Series.ReduceExact(x)), 10);

        Assert.Equal(0.7796880066, Math.Sin(1e16), 9);
        Assert.Equal(0.7568024953, Math.Sin(Series.ReduceNaive(1e16).Reduced), 9);
        Assert.True(Math.Abs(Math.Sin(1e16) - Math.Sin(Series.ReduceNaive(1e16).Reduced)) > 0.02);
    }

    [Fact]
    public void RefusesAnAngleItCannotReduceExactly()
    {
        Assert.Throws<SeriesException>(() => Series.ReduceExact(1.5));
        Assert.Throws<SeriesException>(() => Series.ReduceExact(double.PositiveInfinity));
    }
}

public class HornersRuleAndWhatItDoesNotFix
{
    [Fact]
    public void AgreesWithTheNaiveFormToFifteenDigitsOnAWellBehavedPolynomial()
    {
        double[] coefficients = [.. Enumerable.Range(1, 30).Select(i => 1.0 / i)];
        foreach (double x in new[] { 0.5, 1.5 })
        {
            // Compared relatively, because at x = 1.5 the value is 13835.58 and an absolute
            // tolerance of 1e-12 on a five-figure number is a tolerance of 1e-16 relative — tighter
            // than either routine can promise. Measured, they differ in the last place:
            // 13835.584134486568 against 13835.584134486566.
            Assert.True(Series.RelativeError(
                Series.Horner(coefficients, x), Series.NaivePolynomial(coefficients, x)) < 1e-14);
        }
        Assert.Equal(17, Series.Horner([1, 2, 3], 2));
        Assert.Equal(17, Series.NaivePolynomial([1, 2, 3], 2));
    }

    [Fact]
    public void AndIsNoMoreAccurateThanTheNaiveFormOnAnIllConditionedOne()
    {
        // I expected Horner to rescue this and it does not. (x−1)^8 expanded into binomial
        // coefficients, evaluated at 1.001: the true value is 1e-24, Horner gives 8.2e-15 and the
        // naive sum gives −1.6e-14 — negative, for an even power. Both answers are entirely noise.
        // The conditioning is a property of the coefficients, not of the evaluation order; Horner's
        // advantage is n multiplications instead of n(n+1)/2, and that is all it is.
        double[] expanded = [1, -8, 28, -56, 70, -56, 28, -8, 1];
        double truth = Math.Pow(1.001 - 1, 8);
        Assert.True(Series.RelativeError(truth, 1e-24) < 1e-12);

        Assert.True(Math.Abs(Series.Horner(expanded, 1.001)) > 1e-15);
        Assert.True(Series.NaivePolynomial(expanded, 1.001) < 0);
        Assert.True(Series.RelativeError(Series.Horner(expanded, 1.001), truth) > 1e9);
        Assert.True(Series.RelativeError(Series.NaivePolynomial(expanded, 1.001), truth) > 1e9);

        // Both are exact at x = 1 and x = 2, where nothing cancels.
        Assert.Equal(0, Series.Horner(expanded, 1));
        Assert.Equal(1, Series.Horner(expanded, 2));
    }

    [Fact]
    public void RefusesAPolynomialWithNoCoefficients()
    {
        Assert.Throws<SeriesException>(() => Series.Horner([], 1));
        Assert.Throws<SeriesException>(() => Series.NaivePolynomial([], 1));
    }
}
