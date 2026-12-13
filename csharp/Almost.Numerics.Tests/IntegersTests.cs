using System.Numerics;
using Xunit;

namespace Almost.Numerics.Tests;

public class IntegersTests
{
    [Fact]
    public void TheDoubleCeilingIsTheSameAsItIsInJavaScript()
    {
        Assert.Equal(9_007_199_254_740_992.0, Integers.FindIntegerCeiling());
        Assert.Equal(9_007_199_254_740_991L, Integers.JavaScriptSafeLimit);
        Assert.True(Integers.IsSafeInJavaScript(9_007_199_254_740_991L));
        Assert.False(Integers.IsSafeInJavaScript(9_007_199_254_740_993L));
        Assert.Equal((9_007_199_254_740_992.0, 2), Integers.CountUntilStuck(9_007_199_254_740_990.0, 10));
        Assert.Equal(1, Integers.IntegerSpacing(1e15));
        Assert.Equal(2, Integers.IntegerSpacing(1e16));
        Assert.Equal(128, Integers.IntegerSpacing(1e18));
        Assert.Throws<IntegerException>(() => Integers.IntegerSpacing(0));
    }

    [Fact]
    public void ButThisLanguageHasAnIntegerTypeAndItWrapsInsteadOfRounding()
    {
        // The divergence that matters. In JavaScript every integer is a double and the failure past
        // 2^53 is a loss of precision: the value gets stuck, one too high, still positive. Here the
        // value wraps to the far end of the range, so the failure is a sign flip rather than a
        // rounding error — int.MaxValue + 1 is the most negative int there is.
        Assert.Equal(int.MinValue, Integers.AddUnchecked(int.MaxValue, 1));
        Assert.Throws<OverflowException>(() => Integers.AddChecked(int.MaxValue, 1));

        // And the check is off by default. Both of the lines above are the same C# expression; the
        // only difference is a compiler switch that most projects never set.
        Assert.Equal(-2_147_483_648, Integers.ShiftLeft(31));
        Assert.Equal(1, Integers.ShiftLeft(32));
        Assert.Equal(1_073_741_824, Integers.ShiftLeft(30));
    }

    [Fact]
    public void AndNarrowingADoubleGivesTwoAnswersInTheSameLanguage()
    {
        // I expected this to wrap the way `3e9 | 0` does in JavaScript, which gives −1,294,967,296 —
        // 3e9 taken modulo 2^32. It does not. Measured, C# *saturates*: the run-time conversion of
        // 3e9 to int is int.MaxValue, and of −3e9 is int.MinValue.
        //
        // Then the second measurement, which is the real finding: written as a constant the same
        // conversion is 0. `(int)3e9` with a literal is folded by the compiler, and the folded value
        // disagrees with the value the same expression produces at run time. One language, one
        // expression, two answers, decided by whether the operand happened to be a variable.
        Assert.Equal(int.MaxValue, Integers.NarrowToInt(3e9));
        Assert.Equal(int.MinValue, Integers.NarrowToInt(-3e9));
        Assert.Equal(0, ConstantNarrowing);
        Assert.Equal(2_000_000_000, Integers.NarrowToInt(2e9));
        // And neither of them is JavaScript's answer, which is the modulo.
        Assert.Equal(-1_294_967_296, unchecked((int)(uint)3_000_000_000));
    }

    private const int ConstantNarrowing = unchecked((int)3e9);

    [Fact]
    public void DivisionRoundsInTwoDirectionsHereToo()
    {
        Assert.Equal((3, 3), Integers.Divide(7, 2));
        Assert.Equal((-3, -4), Integers.Divide(-7, 2));
        Assert.Throws<IntegerException>(() => Integers.Divide(1, 0));
        // C# truncates towards zero, as C and Java do, and as JavaScript's Math.trunc does. Python's
        // // floors. The remainder follows the dividend's sign in all of them.
        Assert.Equal((-1, 2), Integers.Remainders(-7, 3));
        Assert.Equal((1, -2), Integers.Remainders(7, -3));
        Assert.Equal(-1, Math.DivRem(-7, 2).Remainder);
    }

    [Fact]
    public void AndBlochsBugIsReproducibleHereExactlyAsHeFoundIt()
    {
        // The point of porting this module. In TypeScript the naive midpoint is wrong by one; here it
        // is negative. Bloch's 2006 note was about java.util.Arrays.binarySearch, whose published
        // correctness proof was right about the integers and wrong about int — and this is that
        // failure, in a language that has the type he was writing about.
        const int low = 1_500_000_000;
        const int high = 2_000_000_000;
        Assert.Equal(-397_483_648, Integers.MidpointNaive(low, high));
        Assert.Equal(1_750_000_000, Integers.MidpointSafe(low, high));
        Assert.True(Integers.MidpointNaive(low, high) < 0);
        Assert.Throws<OverflowException>(() => Integers.MidpointChecked(low, high));
    }

    [Fact]
    public void AndTheSearchReportsAnIndexTheArrayDoesNotHave()
    {
        var sorted = Enumerable.Range(0, 1000).Select(i => i * 3).ToArray();
        Assert.Equal(new Integers.SearchResult(333, 10), Integers.BinarySearch(sorted, 999, Integers.MidpointSafe));
        Assert.Equal(new Integers.SearchResult(333, 10), Integers.BinarySearch(sorted, 999, Integers.MidpointNaive));
        Assert.Equal(-1, Integers.BinarySearch(sorted, 1000, Integers.MidpointSafe).Index);
        Assert.Equal(0, Integers.BinarySearch(sorted, 0, Integers.MidpointSafe).Index);
        Assert.Equal(999, Integers.BinarySearch(sorted, 2997, Integers.MidpointSafe).Index);

        // For every array that fits in memory the two rules agree, which is exactly why the bug
        // survived nine years with a proof beside it.
        foreach (var (l, h) in new[] { (0, 1), (0, 999), (500, 501), (0, 1 << 30) })
        {
            Assert.Equal(Integers.MidpointSafe(l, h), Integers.MidpointNaive(l, h));
        }
        Assert.Throws<IntegerException>(() => Integers.BinarySearch(sorted, 3, (_, _) => 5000));
        Assert.Throws<IntegerException>(() => Integers.BinarySearch(sorted, 3, (_, _) => -1));
    }

    [Fact]
    public void AndTheExactTypeIsExactUntilSomethingConvertsIt()
    {
        Assert.Equal(BigInteger.Parse("9007199254740993"), Integers.ExactSum([BigInteger.Pow(2, 53), 1]));
        Assert.Equal(BigInteger.Zero, Integers.ExactSum([]));
        Assert.True(Integers.SurvivesDouble(BigInteger.Pow(2, 53)));
        Assert.False(Integers.SurvivesDouble(BigInteger.Pow(2, 53) + 1));
        Assert.False(Integers.SurvivesDouble(BigInteger.Parse("1234567890123456789")));
        Assert.Equal(BigInteger.Parse("1234567890123456768"), Integers.ThroughDouble(BigInteger.Parse("1234567890123456789")));
    }

    [Fact]
    public void AndLongHasItsOwnCeilingWhichJavaScriptDoesNotHave()
    {
        // A third boundary the TypeScript port has no equivalent of: a count in a long overflows at
        // 21!, which is thirteen hundred times smaller than where the double stops being exact. The
        // right type for a count is the one that fails where you can see it.
        Assert.Equal(2_432_902_008_176_640_000L, Integers.FactorialChecked(20));
        Assert.Throws<OverflowException>(() => Integers.FactorialChecked(21));
        Assert.Equal(20, Counting.LargestLongFactorial);
        Assert.Equal(22, Counting.LargestExactFactorial);
    }
}
