namespace Almost.Numerics.Tests;

public class DecimalMoneyInABinaryFloat
{
    [Fact]
    public void IsSometimesExactlyRightWhichIsTheProblem()
    {
        // I expected a six-item cart to show the error. It does not: the double sum of this cart
        // and the integer-agorot sum are the *same double*, because 25.61 is itself stored as
        // 25.60999999999999943157 and the accumulated error happened to land on that same value.
        //
        // This is the finding worth keeping. A bug that always fires gets found on the first test.
        // A bug that fires on some carts and not others gets shipped, and then gets argued about.
        double[] cart = [0.1, 0.2, 0.3, 0.07, 19.99, 4.95];
        Assert.Equal(Money.SumAsUnits(cart), Money.SumAsDoubles(cart));
        Assert.Equal(25.61, Money.SumAsDoubles(cart));
        // And 25.61 was never 25.61 to begin with:
        Assert.Equal("25.60999999999999943157", Money.SumAsDoubles(cart).ToString("F20"));
    }

    [Fact]
    public void AndSometimesOffByASixthOfAnAgoraAfterAThousandAdditions()
    {
        double[] pennies = [.. Enumerable.Repeat(0.01, 1000)];
        Assert.Equal(10, Money.SumAsUnits(pennies));
        Assert.NotEqual(10, Money.SumAsDoubles(pennies));
        // Measured: 9.99999999999983124610. Not a rounding error in the display sense — a genuine
        // shortfall of 1.7e-13, which an == 10 check rejects and a two-decimal display hides.
        Assert.True(10 - Money.SumAsDoubles(pennies) > 1e-13);
        Assert.Equal("10.00", Money.SumAsDoubles(pennies).ToString("F2"));
    }

    [Fact]
    public void SoTheDisplayRoundsTheWrongWayAtExactlyTheValueARuleNames()
    {
        // Every tax rule that says "round half up" has this hole in it. 1.005 is not 1.005: it is
        // 1.00499999999999989342, so a two-decimal format gives 1.00 and multiplying by 100 gives
        // 100.49999…, which floors to 100. The rule says 101. Both routes disagree with the rule,
        // and the developer who writes Math.Round(x * 100) has no reason to suspect it.
        Assert.Equal("1.00", 1.005.ToString("F2"));
        Assert.Equal(100.49999999999999, 1.005 * 100);
        Assert.Equal(100, Math.Floor(1.005 * 100));
    }
}

public class RoundingPolicyMeasuredRatherThanArgued
{
    [Fact]
    public void IsNotWhatTheLanguagesOwnRoundingDoes()
    {
        // .NET's Math.Round is half-even by default — the opposite default from JavaScript's
        // Math.round, which is "half towards +∞". Neither is the half-up a tax rule means, and a
        // port that keeps the call and changes the language changes the money.
        Assert.Equal(0, Math.Round(0.5));
        Assert.Equal(2, Math.Round(2.5));
        Assert.Equal(1, Money.RoundUnits(0.5, RoundingMode.HalfUp));
        Assert.Equal(-1, Money.RoundUnits(-0.5, RoundingMode.HalfUp));
        Assert.Equal(3, Money.RoundUnits(2.5, RoundingMode.HalfUp));
        Assert.Equal(2, Money.RoundUnits(2.5, RoundingMode.HalfEven));
        Assert.Equal(4, Money.RoundUnits(3.5, RoundingMode.HalfEven));
        Assert.Equal(-2, Money.RoundUnits(-2.5, RoundingMode.HalfEven));
        Assert.Equal(2, Money.RoundUnits(2.9, RoundingMode.Down));
        Assert.Equal(-2, Money.RoundUnits(-2.9, RoundingMode.Down));
    }

    [Fact]
    public void AndTheBiasIsAMeasurableSumNotAWorry()
    {
        // The usual claim is that banker's rounding "avoids bias". Here is the bias, counted: over
        // the thousand values 0.5, 1.5, … 999.5, half-up gains exactly 500 units — half a unit
        // every time, a thousand times — and half-even gains exactly nothing, because the ties
        // split evenly between the even and odd floors.
        double exact = 0;
        double up = 0;
        double even = 0;
        for (int i = 0; i < 1000; i++)
        {
            double value = i + 0.5;
            exact += value;
            up += Money.RoundUnits(value, RoundingMode.HalfUp);
            even += Money.RoundUnits(value, RoundingMode.HalfEven);
        }
        Assert.Equal(500, up - exact);
        Assert.Equal(0, even - exact);
    }

    [Fact]
    public void RefusesToRoundSomethingThatIsNotANumber()
    {
        Assert.Throws<MoneyException>(() => Money.RoundUnits(double.NaN));
        Assert.Throws<MoneyException>(() => Money.RoundUnits(double.PositiveInfinity));
    }
}

public class SplittingATotalSoThatThePartsSumToIt
{
    [Fact]
    public void GivesTheLeftoverUnitToOnePartyNotToNobody()
    {
        // Rounding each third of 100 agorot independently gives 33 + 33 + 33 = 99. The missing
        // agora does not appear anywhere in the output, which is how it gets shipped.
        Assert.Equal(33, Math.Round(100 / 3.0, MidpointRounding.AwayFromZero));
        Assert.Equal([34, 33, 33], Money.Allocate(100, [1, 1, 1]));
        Assert.Equal(100, Money.Allocate(100, [1, 1, 1]).Sum());
    }

    [Fact]
    public void AndSpreadsSeveralLeftoverUnitsInsteadOfDumpingThemOnTheLastRow()
    {
        // 10000 among seven: four shares of 1429 and three of 1428. The four extra units go to the
        // first four indices because the fractional parts are all equal and ties break by index —
        // arbitrary, but identical every time the same bill is split.
        long[] seven = Money.Allocate(10000, [1, 1, 1, 1, 1, 1, 1]);
        Assert.Equal([1429, 1429, 1429, 1429, 1428, 1428, 1428], seven);
        Assert.Equal(10000, seven.Sum());
        Assert.Equal(1, seven.Max() - seven.Min());
    }

    [Fact]
    public void HoldsThePromiseOnUnevenWeightsToo()
    {
        Assert.Equal([5239, 1746, 1746], Money.Allocate(8731, [3, 1, 1]));
        Assert.Equal(8731, Money.Allocate(8731, [3, 1, 1]).Sum());
    }

    [Fact]
    public void SumsToTheTotalForEveryTotalItIsGiven()
    {
        double[] weights = [5, 3, 3, 1];
        for (long total = 0; total < 400; total++)
        {
            long[] shares = Money.Allocate(total, weights);
            Assert.Equal(total, shares.Sum());
            Assert.All(shares, share => Assert.True(share >= 0));
        }
    }

    [Fact]
    public void RefusesTheCasesThatCannotBeSplit()
    {
        // A fractional total cannot even be expressed here: Allocate takes whole units, which is
        // the point of the type. What is left to refuse is the weights.
        Assert.Throws<MoneyException>(() => Money.Allocate(100, []));
        Assert.Throws<MoneyException>(() => Money.Allocate(100, [0, 0]));
        Assert.Throws<MoneyException>(() => Money.Allocate(100, [1, -1]));
    }
}

public class WhatAQuotedInterestRateActuallyMeans
{
    [Fact]
    public void DependsEntirelyOnTheCompoundingFrequency()
    {
        // The same headline 12% on 1000, for one year, under four different quotes.
        Assert.Equal(1120, Money.Compound(1000, 0.12, 1, 1), 6);
        Assert.Equal(1126.82503, Money.Compound(1000, 0.12, 12, 1), 4);
        Assert.Equal(1127.474616, Money.Compound(1000, 0.12, 365, 1), 4);
        Assert.Equal(1127.496852, Money.CompoundContinuous(1000, 0.12, 1), 4);
    }

    [Fact]
    public void AndTheEffectiveRateConvergesToTheContinuousOneFromBelow()
    {
        double[] rates = [.. new[] { 1, 2, 12, 365, 8760 }.Select(n => Money.EffectiveAnnualRate(0.12, n))];
        for (int i = 1; i < rates.Length; i++) Assert.True(rates[i] > rates[i - 1]);

        double limit = Series.Expm1(0.12);
        Assert.All(rates, rate => Assert.True(rate < limit));

        // Measured: hourly compounding reaches 12.749592% against a limit of 12.749685%. The whole
        // distance from annual to continuous is 0.75 of a percentage point, and 93% of it is
        // already covered by compounding monthly. "Continuously compounded" is a convenience, not
        // a yield.
        Assert.Equal(0.12749592, Money.EffectiveAnnualRate(0.12, 8760), 8);
        Assert.Equal(0.12749685, limit, 8);
        Assert.True((Money.EffectiveAnnualRate(0.12, 12) - 0.12) / (limit - 0.12) > 0.9);
    }

    [Fact]
    public void RefusesAFrequencyThatIsNotAFrequency()
    {
        Assert.Throws<MoneyException>(() => Money.Compound(1000, 0.05, 0, 1));
        Assert.Throws<MoneyException>(() => Money.EffectiveAnnualRate(0.05, -12));
    }
}

public class ALoanScheduleThatEndsAtZero
{
    // A million shekels at 5% over thirty years, held in agorot throughout.
    private static readonly Amortisation Mortgage = Money.Amortise(100_000_000, 0.05, 360);

    [Fact]
    public void EndsAtExactlyZeroWhichIsTheOnlyAcceptableEnding()
    {
        Assert.Equal(0, Mortgage.Rows[^1].Balance);
        Assert.Equal(360, Mortgage.Rows.Count);
    }

    [Fact]
    public void DoesNotPayTheSameAmountEveryMonthAndSaysSo()
    {
        // Measured: the level payment is 536822 agorot and the final one is 536490 — 332 agorot
        // less. That 3.32 shekels is the accumulated rounding of 360 monthly interest figures. A
        // schedule that reports one payment and 360 identical rows is off by exactly this much.
        Assert.Equal(536_822, Mortgage.Payment);
        Assert.Equal(536_490, Mortgage.FinalPayment);
        Assert.Equal(332, Mortgage.Payment - Mortgage.FinalPayment);

        long actuallyPaid = Mortgage.Rows.Sum(row => row.Payment);
        Assert.Equal(332, Mortgage.Payment * 360 - actuallyPaid);
    }

    [Fact]
    public void AndTheInterestIsVeryNearlyTheLoanAgain()
    {
        // 932,555.88 shekels of interest on a million borrowed. Not a rounding lesson — the reason
        // the schedule is worth printing at all.
        Assert.Equal(93_255_588, Mortgage.TotalInterest);
        Assert.Equal(0.9326, Mortgage.TotalInterest / 100_000_000.0, 4);
        Assert.Equal(100_000_000 + Mortgage.TotalInterest, Mortgage.Rows.Sum(row => row.Payment));
    }

    [Fact]
    public void SplitsTheFirstPaymentAlmostEntirelyIntoInterest()
    {
        PaymentRow first = Mortgage.Rows[0];
        PaymentRow last = Mortgage.Rows[^1];
        Assert.True((double)first.Interest / first.Payment > 0.75);
        Assert.True((double)last.Interest / last.Payment < 0.01);
    }

    [Fact]
    public void HandlesAShortLoanAndAZeroRate()
    {
        Amortisation small = Money.Amortise(100_000, 0.1, 12);
        Assert.Equal(0, small.Rows[^1].Balance);
        Assert.Equal(8792, small.Payment);
        Assert.Equal(8787, small.FinalPayment);
        Assert.Equal(5499, small.TotalInterest);

        Amortisation free = Money.Amortise(1200, 0, 12);
        Assert.Equal(100, free.Payment);
        Assert.Equal(0, free.TotalInterest);
        Assert.Equal(0, free.Rows[^1].Balance);
    }

    [Fact]
    public void RefusesALoanItCannotSchedule()
    {
        Assert.Throws<MoneyException>(() => Money.Amortise(1000, 0.05, 0));
        Assert.Throws<MoneyException>(() => Money.Amortise(1000, -0.05, 12));
    }
}

public class InternalRateOfReturnWhichIsRootFinding
{
    [Fact]
    public void FindsTheRateThatMakesTheProjectWorthNothing()
    {
        double[] project = [-1000, 300, 420, 680];
        IrrResult result = Money.Irr(project);
        Assert.True(result.Found);
        Assert.Equal(1, result.SignChanges);
        Assert.Equal(0.16340560068898927, result.Rate, 10);
        Assert.Equal(0, Money.NetPresentValue(result.Rate, project), 9);
        // Undiscounted, the project returns 400 on 1000. The IRR is 16.3% a year, not 40%, because
        // the money comes back over three years — the arithmetic everyone agrees with and nobody
        // does in their head.
        Assert.Equal(400, Money.NetPresentValue(0, project));
    }

    [Fact]
    public void ReportsANegativeReturnRatherThanFailingOnABadProject()
    {
        IrrResult bad = Money.Irr([-1000, 100, 100, 100]);
        Assert.True(bad.Found);
        Assert.Equal(-0.4244174438316308, bad.Rate, 10);
    }

    [Fact]
    public void AndAdmitsThatAProjectWithTwoSignChangesHasNoSingleAnswer()
    {
        // The case the single-number API cannot express. These flows have roots at exactly 20% and
        // exactly 40% — both are "the" IRR, and nothing in the cash flows prefers either.
        double[] twice = [-1000, 2600, -1680];
        Assert.Equal(0, Money.NetPresentValue(0.2, twice), 9);
        Assert.Equal(0, Money.NetPresentValue(0.4, twice), 9);

        IrrResult result = Money.Irr(twice);
        Assert.Equal(2, result.SignChanges);
        // Measured, and the right behaviour: the NPV is negative at both ends of the search range
        // (−143000 at −90%, −778 at 1000%) and positive only in the bubble between the two roots,
        // so a bracketing method correctly refuses. Returning 20% here would be the bug — it would
        // hide a question that has two answers behind a function that can only give one.
        Assert.False(result.Found);
        Assert.True(double.IsNaN(result.Rate));
        Assert.True(Money.NetPresentValue(-0.9, twice) < 0);
        Assert.True(Money.NetPresentValue(10, twice) < 0);
        Assert.True(Money.NetPresentValue(0.3, twice) > 0);
    }

    [Fact]
    public void RefusesADiscountRateThatWipesOutTheDenominator()
    {
        Assert.Throws<MoneyException>(() => Money.NetPresentValue(-1, [-100, 200]));
        Assert.Throws<MoneyException>(() => Money.Irr([-100]));
    }
}
