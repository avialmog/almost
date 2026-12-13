using System.Numerics;
using Xunit;

namespace Almost.Numerics.Tests;

public class CountingTests
{
    [Fact]
    public void TheFactorialIsExactToTwentyTwoInBothLanguages()
    {
        // The boundary is a property of IEEE-754, not of a language, so it ports unchanged — and 22!
        // is 1.12 × 10^21, about 125 times past 2^53, because 22! ends in nineteen zero bits.
        Assert.Equal(22, Counting.LargestExactFactorial);
        Assert.True(Counting.IsExactly(Counting.Factorial(22), Counting.FactorialExact(22)));
        Assert.False(Counting.IsExactly(Counting.Factorial(23), Counting.FactorialExact(23)));
        Assert.Equal(BigInteger.Parse("1124000727777607680000"), Counting.FactorialExact(22));
        Assert.True(Counting.Factorial(22) > Math.Pow(2, 53) * 100);

        var twos = 0;
        var value = Counting.FactorialExact(22);
        while (value % 2 == 0)
        {
            value /= 2;
            twos += 1;
        }
        Assert.Equal(19, twos);
    }

    [Fact]
    public void And23IsWrongByTheSame1572864
        ()
    {
        Assert.Equal(new BigInteger(-1_572_864), Counting.FactorialExact(23) - new BigInteger(Counting.Factorial(23)));
        Assert.Equal(Math.Truncate(Counting.Factorial(23)), Counting.Factorial(23));
    }

    [Fact]
    public void AndRunsOutOfRangeAt171()
    {
        Assert.Equal(170, Counting.LargestFiniteFactorial);
        Assert.True(double.IsFinite(Counting.Factorial(170)));
        Assert.True(double.IsPositiveInfinity(Counting.Factorial(171)));
        var truth = (double)Counting.FactorialExact(170);
        var relative = Math.Abs(Counting.Factorial(170) - truth) / truth;
        Assert.True(relative is > 0 and < 1e-15);
        Assert.Throws<CountingException>(() => Counting.Factorial(-1));
        Assert.Throws<CountingException>(() => Counting.FactorialExact(-1));
    }

    [Fact]
    public void StirlingsRelativeErrorIsItsOwnFirstCorrectionTerm()
    {
        foreach (var n in new[] { 5, 10, 20, 50, 100, 170 })
        {
            var truth = (double)Counting.FactorialExact(n);
            var relative = Math.Abs(Counting.Stirling(n) - truth) / truth;
            Assert.Equal(1.0, relative / (1.0 / (12 * n)), 1);
        }
        var at170 = Math.Abs(Counting.Stirling(170) - (double)Counting.FactorialExact(170)) / (double)Counting.FactorialExact(170);
        Assert.Equal(4.9e-4, at170, 5);
        Assert.Throws<CountingException>(() => Counting.Stirling(0));
    }

    [Fact]
    public void ABinomialCoefficientComesBackWithAFractionalPart()
    {
        Assert.Equal(155_117_519.99999997, Counting.BinomialViaFactorials(30, 15));
        Assert.NotEqual(Math.Truncate(Counting.BinomialViaFactorials(30, 15)), Counting.BinomialViaFactorials(30, 15));
        Assert.Equal(new BigInteger(155_117_520), Counting.BinomialExact(30, 15));
        Assert.Equal(155_117_520.0, Counting.BinomialMultiplicative(30, 15));
    }

    [Fact]
    public void AndTheNonIntegerIsTheLuckyCaseBecauseItIsVisible()
    {
        var viaFactorials = Counting.BinomialViaFactorials(60, 30);
        Assert.Equal(Math.Truncate(viaFactorials), viaFactorials);
        Assert.Equal(new BigInteger(118_264_581_564_861_472L), new BigInteger(viaFactorials));
        Assert.Equal(new BigInteger(-48), Counting.BinomialExact(60, 30) - new BigInteger(viaFactorials));
        Assert.True(double.IsNaN(Counting.BinomialViaFactorials(200, 100)));
    }

    [Fact]
    public void WhileTheMultiplicativeFormIsExactToC56By28()
    {
        var lastExact = 0;
        for (var n = 2; n <= 70; n += 2)
        {
            if (!Counting.IsExactly(Counting.BinomialMultiplicative(n, n / 2), Counting.BinomialExact(n, n / 2))) break;
            lastExact = n;
        }
        Assert.Equal(56, lastExact);
        Assert.Equal(new BigInteger(7_648_690_600_760_440L), Counting.BinomialExact(56, 28));
        Assert.Equal(new BigInteger(4), Counting.BinomialExact(58, 29) - new BigInteger(Counting.BinomialMultiplicative(58, 29)));
        Assert.True(double.IsPositiveInfinity(Counting.BinomialMultiplicative(1030, 515)));
    }

    [Fact]
    public void AndPascalsTriangleReachesExactlyTheSameRow()
    {
        Assert.Equal(56, Counting.LastExactPascalRow);
        var row56 = Counting.PascalRow(56);
        for (var k = 0; k <= 56; k += 1) Assert.True(Counting.IsExactly(row56[k], Counting.BinomialExact(56, k)));
        var row58 = Counting.PascalRow(58);
        Assert.Contains(Enumerable.Range(0, 59), k => !Counting.IsExactly(row58[k], Counting.BinomialExact(58, k)));
        Assert.Equal(new double[] { 1, 4, 6, 4, 1 }, Counting.PascalRow(4));
        Assert.Throws<CountingException>(() => Counting.PascalRow(-1));
    }

    [Fact]
    public void AndTheLogRouteNeverOverflowsAndIsNeverExact()
    {
        // The bounds are not the TypeScript port's bounds, and finding out why is the one place this
        // module diverges. C(30, 15) and C(500, 250) agree with JavaScript to every digit — the same
        // Lanczos coefficients, the same arithmetic. C(100, 50) does not: the relative error is
        // 1.10e-13 here against 3.14e-15 there, thirty-five times worse from identical source.
        //
        // The cause is that the two runtimes' Math.Exp and Math.Log differ in their last bits, and
        // this route exponentiates a number near 67, which multiplies any error in the logarithm by
        // the result itself. So "the same algorithm" is not the same answer across languages, and a
        // test that pinned a tolerance from one of them would fail on the other for a reason that
        // has nothing to do with the algorithm.
        foreach (var (n, k, bound) in new[] { (30, 15, 1e-14), (100, 50, 2e-13), (500, 250, 1e-12) })
        {
            var exact = (double)Counting.BinomialExact(n, k);
            Assert.True(Math.Abs(Counting.BinomialViaLogs(n, k) - exact) / exact < bound);
        }
        // Asserted as a ratio rather than with a precision, because xunit caps a double precision at
        // fifteen digits and the quantity being checked is smaller than that.
        var at30 = Math.Abs(Counting.BinomialViaLogs(30, 15) - 155_117_520.0) / 155_117_520.0;
        Assert.Equal(1.0, at30 / 3.843e-15, 2);
        Assert.Equal(710.2469, Counting.LogBinomial(1030, 515), 4);
        Assert.True(double.IsPositiveInfinity(Counting.BinomialViaLogs(1030, 515)));
        Assert.Equal(693_140.047, Counting.LogBinomial(1_000_000, 500_000), 3);
        Assert.Equal(12_815_518.3847, Counting.LogFactorial(1_000_000), 3);
        Assert.True(Counting.LogBinomial(1_000_000, 500_000) < 1_000_000 * Math.Log(2));
        Assert.Throws<CountingException>(() => Counting.LogGamma(double.NaN));
    }

    [Fact]
    public void AndRefusesPairsThatCountNothing()
    {
        Assert.Throws<CountingException>(() => Counting.BinomialMultiplicative(5, 6));
        Assert.Throws<CountingException>(() => Counting.BinomialExact(5, 6));
        Assert.Throws<CountingException>(() => Counting.LogBinomial(-1, 0));
        Assert.Equal(1.0, Counting.BinomialMultiplicative(5, 0));
        Assert.Equal(1.0, Counting.BinomialMultiplicative(5, 5));
    }

    [Fact]
    public void TwoCountsBuiltOnBinomials()
    {
        Assert.Equal(311_875_200.0, Counting.Permutations(52, 5));
        Assert.Equal((double)Counting.FactorialExact(20), Counting.Permutations(20, 20));
        Assert.Equal(1.0, Counting.Permutations(5, 0));

        Assert.Equal(28, Counting.LargestExactCatalan());
        Assert.Equal(16_796.0, Counting.Catalan(10));
        Assert.Equal(new BigInteger(3_814_986_502_092_304L), Counting.CatalanExact(30));
        Assert.True(Counting.IsExactly(Counting.Catalan(30), Counting.CatalanExact(30)));
        Assert.Equal(Math.Truncate(Counting.Catalan(31)), Counting.Catalan(31));
        Assert.Equal(new BigInteger(-5), Counting.CatalanExact(31) - new BigInteger(Counting.Catalan(31)));
        Assert.Throws<CountingException>(() => Counting.Catalan(-1));
    }
}
