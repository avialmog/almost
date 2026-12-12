using System.Numerics;

namespace Almost.Numerics.Tests;

public class DigitRepresentationTests
{
    [Fact]
    public void StoresDigitsLeastSignificantFirst()
    {
        // Little-endian, and worth a test because every bug in this module is an index bug.
        Assert.Equal([3, 2, 1], BigNum.ToDigits("123"));
        Assert.Equal("123", BigNum.FromDigits([3, 2, 1]));
    }

    [Fact]
    public void RoundTripsThroughABiggerBase()
    {
        // Base 10,000 packs four decimal digits per coefficient, so the transform does a
        // quarter of the work — at the cost of a much smaller exactly-roundable size, which the
        // next test block measures.
        const string number = "123456789012345";
        int[] digits = BigNum.ToDigits(number, 10_000);
        Assert.Equal(4, digits.Length); // ⌈15/4⌉.
        Assert.Equal(number, BigNum.FromDigits(digits, 10_000));
    }

    [Fact]
    public void TrimsLeadingZerosWhenPrintingAndNotWhenStoring()
    {
        Assert.Equal("7", BigNum.FromDigits([7, 0, 0, 0]));
        Assert.Equal("0", BigNum.FromDigits([0, 0]));
    }

    [Fact]
    public void RefusesTextThatIsNotADecimalNumber()
    {
        Assert.Throws<BigNumException>(() => BigNum.ToDigits("12a"));
        Assert.Throws<BigNumException>(() => BigNum.ToDigits("-5"));
        Assert.Throws<BigNumException>(() => BigNum.ToDigits(""));
    }
}

public class MultiplicationAgreementTests
{
    private static string Multiply(string a, string b) =>
        (BigInteger.Parse(a) * BigInteger.Parse(b)).ToString();

    [Theory]
    [InlineData("0", "12345")]
    [InlineData("1", "99999")]
    [InlineData("7", "8")]
    [InlineData("99", "99")]
    [InlineData("12345", "6789")]
    [InlineData("99999999", "99999999")]
    [InlineData("123456789", "987654321")]
    public void TheTransformAgreesWithBigIntegerExactly(string a, string b)
    {
        // The test that matters. BigInteger shares no arithmetic with the transform, so
        // agreement is real evidence rather than a tautology — and the answer is *exact*, not
        // close, which is the surprising part of doing integer arithmetic in floating point.
        Assert.Equal(Multiply(a, b), BigNum.MultiplyDecimalStrings(a, b));
    }

    [Fact]
    public void AndAgreesWithLongMultiplicationToo()
    {
        var random = new Random(515);
        for (int trial = 0; trial < 40; trial++)
        {
            int lengthA = 1 + random.Next(30);
            int lengthB = 1 + random.Next(30);
            var a = new int[lengthA];
            var b = new int[lengthB];
            for (int i = 0; i < lengthA; i++) a[i] = random.Next(10);
            for (int i = 0; i < lengthB; i++) b[i] = random.Next(10);

            string bySchool = BigNum.FromDigits(BigNum.MultiplyLong(a, b));
            string byTransform = BigNum.FromDigits(BigNum.MultiplyByFft(a, b));
            Assert.Equal(bySchool, byTransform);
        }
    }

    [Fact]
    public void MultipliesANumberWithHundredsOfDigits()
    {
        // The size where this starts to be the method of choice rather than a demonstration.
        var random = new Random(2026);
        string a = string.Concat(Enumerable.Range(0, 400)
            .Select(i => (char)('0' + (i == 0 ? 1 + random.Next(9) : random.Next(10)))));
        string b = string.Concat(Enumerable.Range(0, 400)
            .Select(i => (char)('0' + (i == 0 ? 1 + random.Next(9) : random.Next(10)))));

        Assert.Equal(Multiply(a, b), BigNum.MultiplyDecimalStrings(a, b));
    }

    [Fact]
    public void AndInABiggerBaseGivesTheSameAnswerWithFewerCoefficients()
    {
        const string a = "987654321098765432109876543210";
        const string b = "123456789012345678901234567890";
        Assert.Equal(Multiply(a, b), BigNum.MultiplyDecimalStrings(a, b, 10));
        Assert.Equal(Multiply(a, b), BigNum.MultiplyDecimalStrings(a, b, 10_000));
        // Thirty decimal digits against eight base-10,000 ones.
        Assert.Equal(30, BigNum.ToDigits(a).Length);
        Assert.Equal(8, BigNum.ToDigits(a, 10_000).Length);
    }

    [Fact]
    public void HandlesTheCarryChainThatRipplesAllTheWay()
    {
        // 99…9 × 99…9 is the worst case for carrying: every position overflows and the carry
        // propagates the whole length of the number. A carry loop that stops one position short
        // passes every random test and fails this one.
        foreach (int length in new[] { 1, 2, 5, 16, 40 })
        {
            string nines = new('9', length);
            Assert.Equal(Multiply(nines, nines), BigNum.MultiplyDecimalStrings(nines, nines));
        }
    }
}

public class ExactnessLimitTests
{
    /// <summary>Base 10^6, whose exactly-roundable limit is a mere 64 coefficients.</summary>
    private const int PackedBase = 1_000_000;

    [Fact]
    public void KnowsHowManyCoefficientsEachBaseCanHandle()
    {
        // The headline consequence of the rounding argument: the limit falls as the square of
        // the base, so packing more digits per coefficient is a trade and not a free speed-up.
        Assert.Equal(1 << 30, BigNum.SafeDigits(10));      // Effectively no limit; capped here.
        Assert.Equal(262_144, BigNum.SafeDigits(10_000));
        Assert.Equal(64, BigNum.SafeDigits(PackedBase));

        // A hundredfold increase in the base costs a factor of four thousand in the size it can
        // handle — base² times the log factor, which is the bound working as advertised.
        Assert.True(BigNum.SafeDigits(10_000) > BigNum.SafeDigits(PackedBase) * 1000);
    }

    [Fact]
    public void RefusesAProductTooLongForItsBaseRatherThanReturningAWrongAnswer()
    {
        int limit = BigNum.SafeDigits(PackedBase);
        var digits = new int[limit];
        Array.Fill(digits, PackedBase - 1);

        var error = Assert.Throws<BigNumException>(
            () => BigNum.MultiplyByFft(digits, digits, PackedBase));
        Assert.Contains("exactly roundable", error.Message);
        // The message names the limit and the requirement, because a caller who hits this needs
        // to choose a smaller base or split the problem, and cannot do either without both.
        Assert.Contains(limit.ToString(), error.Message);
    }

    [Fact]
    public void AndTheCheckIsNotParanoiaTheAnswerReallyDoesGoWrong()
    {
        // The check turned off, well past the limit, on the worst input there is: every digit
        // equal to base - 1, which maximises every convolution coefficient at once. Verified
        // against BigInteger, which does no rounding.
        //
        // And it does not fail subtly. The leading digit is wrong: 0999… against 1000…, because
        // the coefficient that rounded the wrong way was near the top and the carry took the
        // error all the way up. 5833 of the 12,289 decimal digits differ.
        const int length = 1024; // Sixteen times the limit of 64.
        var digits = new int[length];
        Array.Fill(digits, PackedBase - 1);

        int[] unchecked_ = BigNum.MultiplyByFft(digits, digits, PackedBase, checkExactness: false);
        BigInteger truth = BigInteger.Parse(BigNum.FromDigits(digits, PackedBase));
        BigInteger claimed = BigInteger.Parse(BigNum.FromDigits(unchecked_, PackedBase));

        Assert.NotEqual(truth * truth, claimed);
        Assert.False(BigNum.Margin(digits, digits).Exact);
    }

    [Fact]
    public void ButRandomDigitsOfTheSameLengthComeOutExactlyRightWhichIsWhatMakesItDangerous()
    {
        // The finding that changes how this bug should be thought about. The same base, the
        // same length — sixteen times over the stated limit — with random digits instead of
        // all nines, and the product is exactly correct. The rounding margin is 0.078, nowhere
        // near the half that would break it.
        //
        // The bound is a worst case, and the worst case is 999…9. Random coefficients average
        // about a third of their maximum and the errors do not line up, so a test suite that
        // multiplies random numbers will never find this failure however large it goes. The
        // check has to come from the arithmetic, because measurement will not supply it.
        const int length = 1024;
        var random = new Random(77);
        var digits = new int[length];
        for (int i = 0; i < length; i++) digits[i] = random.Next(PackedBase);
        digits[^1] = Math.Max(1, digits[^1]);

        int[] unchecked_ = BigNum.MultiplyByFft(digits, digits, PackedBase, checkExactness: false);
        BigInteger truth = BigInteger.Parse(BigNum.FromDigits(digits, PackedBase));
        BigInteger claimed = BigInteger.Parse(BigNum.FromDigits(unchecked_, PackedBase));

        Assert.Equal(truth * truth, claimed);
        RoundingMargin margin = BigNum.Margin(digits, digits);
        Assert.True(margin.Exact);
        Assert.InRange(margin.Worst, 0.05, 0.12);
    }

    [Fact]
    public void TheRoundingMarginSaysHowCloseItCame()
    {
        // The diagnostic worth reading before trusting a packed base, and it tracks the size
        // rather than guessing: on all-nines in base 10^6 the margin doubles with every
        // doubling of the length, from 0.0078 at 32 digits to 0.5 at 1024, where it breaks.
        int[] small = BigNum.ToDigits("123456789");
        RoundingMargin comfortable = BigNum.Margin(small, small);
        Assert.True(comfortable.Exact);
        Assert.True(comfortable.Worst < 1e-6, $"margin {comfortable.Worst}");

        var nines512 = new int[512];
        Array.Fill(nines512, PackedBase - 1);
        RoundingMargin tight = BigNum.Margin(nines512, nines512);
        Assert.True(tight.Exact, $"margin {tight.Worst}");
        Assert.InRange(tight.Worst, 0.15, 0.25);

        var nines1024 = new int[1024];
        Array.Fill(nines1024, PackedBase - 1);
        Assert.False(BigNum.Margin(nines1024, nines1024).Exact);
    }
}

public class PolynomialProductTests
{
    [Fact]
    public void MultipliesPolynomialsWithoutCarrying()
    {
        // (1 + 2x)(3 + 4x) = 3 + 10x + 8x². No base, no carry — the operation underneath
        // integer multiplication, and the one signal processing actually wants.
        double[] product = BigNum.MultiplyPolynomials([1, 2], [3, 4]);
        Assert.Equal(3, product.Length);
        Assert.Equal(3.0, product[0], 10);
        Assert.Equal(10.0, product[1], 10);
        Assert.Equal(8.0, product[2], 10);
    }

    [Fact]
    public void AgreesWithTheDirectDoubleLoop()
    {
        var random = new Random(31);
        var a = new double[13];
        var b = new double[9];
        for (int i = 0; i < a.Length; i++) a[i] = random.NextDouble() * 4 - 2;
        for (int i = 0; i < b.Length; i++) b[i] = random.NextDouble() * 4 - 2;

        double[] fast = BigNum.MultiplyPolynomials(a, b);
        var direct = new double[a.Length + b.Length - 1];
        for (int i = 0; i < a.Length; i++)
            for (int j = 0; j < b.Length; j++) direct[i + j] += a[i] * b[j];

        Assert.Equal(direct.Length, fast.Length);
        for (int i = 0; i < direct.Length; i++) Assert.Equal(direct[i], fast[i], 10);
    }

    [Fact]
    public void AndHandlesNegativeCoefficientsWhichDigitsNeverHave()
    {
        // (1 - x)(1 + x) = 1 - x². The convolution has no idea it is multiplying numbers, which
        // is the point: the transform does not care about signs, and the carry pass is the only
        // part that does.
        double[] product = BigNum.MultiplyPolynomials([1, -1], [1, 1]);
        Assert.Equal(1.0, product[0], 10);
        Assert.Equal(0.0, product[1], 10);
        Assert.Equal(-1.0, product[2], 10);
    }
}

public class CostCrossoverTests
{
    [Fact]
    public void LongMultiplicationWinsOnSmallNumbers()
    {
        // Which is why a real library keeps both. The transform's constant factor — three
        // transforms, a pointwise product and a carry pass — is large, and n² is small when n
        // is ten.
        MultiplicationCost small = BigNum.Cost(10);
        Assert.True(small.Long < small.Transform,
            $"long {small.Long} vs transform {small.Transform}");
    }

    [Fact]
    public void AndTheTransformWinsFromTheLowHundredsOfDigitsUpwards()
    {
        MultiplicationCost big = BigNum.Cost(1000);
        Assert.True(big.Transform < big.Long / 10,
            $"transform {big.Transform} vs long {big.Long}");

        // Find the crossover rather than asserting a remembered number for it.
        int crossover = Enumerable.Range(2, 2000)
            .First(digits => BigNum.Cost(digits).Transform < BigNum.Cost(digits).Long);
        Assert.InRange(crossover, 50, 400);
    }

    [Fact]
    public void AndTheGapKeepsWideningWhichIsTheWholePoint()
    {
        // At a million digits the ratio is 7,450 — and at ten million it is 39,000, because the
        // gap itself grows with n/log n. This is the difference between a computation that
        // finishes and one that does not.
        MultiplicationCost million = BigNum.Cost(1_000_000);
        Assert.InRange(million.Long / million.Transform, 7000, 8000);

        MultiplicationCost tenMillion = BigNum.Cost(10_000_000);
        Assert.True(tenMillion.Long / tenMillion.Transform > 30_000,
            $"ratio {tenMillion.Long / tenMillion.Transform}");
    }
}
