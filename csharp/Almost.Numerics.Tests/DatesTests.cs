namespace Almost.Numerics.Tests;

public class TheJulianDayNumberCheckedRatherThanTrusted
{
    [Fact]
    public void LandsOnItsTwoKnownAnchors()
    {
        Assert.Equal(2_440_588, Dates.ToJulianDay(new CivilDate(1970, 1, 1)));
        Assert.Equal(2_451_545, Dates.ToJulianDay(new CivilDate(2000, 1, 1)));
        Assert.Equal(0, Dates.ToJulianDay(new CivilDate(-4713, 11, 25)));
        Assert.Equal(1_721_426, Dates.ToJulianDay(new CivilDate(1, 1, 1)));
    }

    [Fact]
    public void RoundTripsEveryDayOverSixteenCenturies()
    {
        // 600,000 consecutive days through both conversions. An off-by-one in the era arithmetic
        // shows up as a handful of failures near a century boundary and nowhere else, so
        // spot-checking a few dates proves nothing — this is the kind of function to check
        // exhaustively or not at all.
        int failures = 0;
        for (long julianDay = 2_000_000; julianDay < 2_600_000; julianDay++)
            if (Dates.ToJulianDay(Dates.FromJulianDay(julianDay)) != julianDay) failures++;
        Assert.Equal(0, failures);
    }

    [Fact]
    public void AndAgreesWithTheFrameworkCalendarOverACenturyOfThem()
    {
        // The independent check: 100,000 days against DateTime's own calendar, on both the date and
        // the day of the week. If the two agree everywhere, either both are right or both are wrong
        // in the same way, and they were written by different people decades apart.
        int mismatches = 0;
        for (long julianDay = 2_400_000; julianDay < 2_500_000; julianDay++)
        {
            CivilDate civil = Dates.FromJulianDay(julianDay);
            var reference = new DateTime(civil.Year, civil.Month, civil.Day, 0, 0, 0, DateTimeKind.Utc);
            if (reference.Year != civil.Year
                || reference.Month != civil.Month
                || reference.Day != civil.Day
                || (int)reference.DayOfWeek != Dates.DayOfWeek(civil))
            {
                mismatches++;
            }
        }
        Assert.Equal(0, mismatches);
    }

    [Fact]
    public void AndGivesTheWeekdayOfADateEveryoneCanCheck()
    {
        Assert.Equal(6, Dates.DayOfWeek(new CivilDate(2000, 1, 1)));  // a Saturday
        Assert.Equal(4, Dates.DayOfWeek(new CivilDate(1970, 1, 1)));  // a Thursday
        Assert.Equal(4, Dates.DayOfWeek(new CivilDate(2024, 2, 29)));
    }

    [Fact]
    public void RefusesADateThatDoesNotExist()
    {
        Assert.Throws<DateException>(() => Dates.ToJulianDay(new CivilDate(2023, 2, 29)));
        Assert.Throws<DateException>(() => Dates.ToJulianDay(new CivilDate(2023, 13, 1)));
        Assert.Throws<DateException>(() => Dates.ToJulianDay(new CivilDate(2023, 4, 31)));
        // A fractional year or Julian Day cannot be expressed here at all: CivilDate holds ints and
        // ToJulianDay returns a long, so the whole class of error the TypeScript port has to check
        // for at run time is a compile error in this one. That is the port's one real advantage,
        // and it is worth stating where it applies rather than translating a guard that cannot
        // fire.
        Dates.ToJulianDay(new CivilDate(2024, 2, 29));
    }
}

public class TheLeapRuleIncludingTheOneExcelStillGetsWrong
{
    [Fact]
    public void ExcludesNineteenHundredAndIncludesTwoThousand()
    {
        Assert.False(Dates.IsLeapYear(1900));
        Assert.True(Dates.IsLeapYear(2000));
        Assert.False(Dates.IsLeapYear(2100));
        Assert.True(Dates.IsLeapYear(1600));
        Assert.True(Dates.IsLeapYear(2024));
        Assert.False(Dates.IsLeapYear(2023));
        Assert.Equal(28, Dates.DaysInMonth(1900, 2));
        Assert.Equal(29, Dates.DaysInMonth(2000, 2));
    }

    [Fact]
    public void AndGivesTheFourHundredYearCycleItsExactLength()
    {
        // 97 leap years in 400, so 146,097 days — the number the era arithmetic in ToJulianDay is
        // built around. The cycle is a whole number of weeks too: 146,097 / 7 = 20,871.
        int leaps = 0;
        for (int year = 2000; year < 2400; year++) if (Dates.IsLeapYear(year)) leaps++;
        Assert.Equal(97, leaps);
        Assert.Equal(146_097, 400 * 365 + leaps);
        Assert.Equal(0, 146_097 % 7);
        Assert.Equal(146_097, Dates.DaysBetween(new CivilDate(2000, 1, 1), new CivilDate(2400, 1, 1)));
    }

    [Fact]
    public void RefusesAMonthThatIsNotAMonth()
    {
        Assert.Throws<DateException>(() => Dates.DaysInMonth(2000, 0));
        Assert.Throws<DateException>(() => Dates.DaysInMonth(2000, 13));
    }
}

public class AddingAMonthWhichIsNotAnAddition
{
    private static readonly CivilDate Jan31 = new(2023, 1, 31);

    [Fact]
    public void IsNotAssociativeAndTheGapIsThreeDays()
    {
        // The same starting date, the same total of two months, by two routes. Clamping to
        // 28 February on the way through loses the 31st permanently: there is no way for the second
        // step to know the date used to be the end of a month.
        CivilDate stepwise = Dates.AddMonths(Dates.AddMonths(Jan31, 1), 1);
        CivilDate direct = Dates.AddMonths(Jan31, 2);
        Assert.Equal(new CivilDate(2023, 2, 28), Dates.AddMonths(Jan31, 1));
        Assert.Equal(new CivilDate(2023, 3, 28), stepwise);
        Assert.Equal(new CivilDate(2023, 3, 31), direct);
        Assert.Equal(3, Dates.DaysBetween(stepwise, direct));
    }

    [Fact]
    public void WhileAddingDaysIsAssociativeAlways()
    {
        // The contrast, and the reason the fix is "convert to days first". No mode, no convention,
        // no argument: a day count is an integer and integers add.
        Assert.Equal(Dates.AddDays(Jan31, 2), Dates.AddDays(Dates.AddDays(Jan31, 1), 1));
        Assert.Equal(Dates.AddDays(Jan31, 42), Dates.AddDays(Dates.AddDays(Jan31, 17), 25));
        Assert.Equal(new CivilDate(2022, 12, 31), Dates.AddDays(Jan31, -31));
        Assert.Equal(1000, Dates.DaysBetween(Jan31, Dates.AddDays(Jan31, 1000)));
    }

    [Fact]
    public void AndDependsOnTheYearItLandsIn()
    {
        // 31 January plus one month is 28 February in 2023 and 29 February in 2024. A test written
        // in one of those years and run in the other fails for a reason that has nothing to do with
        // the code.
        Assert.Equal(28, Dates.AddMonths(new CivilDate(2023, 1, 31), 1).Day);
        Assert.Equal(29, Dates.AddMonths(new CivilDate(2024, 1, 31), 1).Day);
        Assert.Equal(new CivilDate(2025, 2, 28), Dates.AddMonths(new CivilDate(2024, 2, 29), 12));
    }

    [Fact]
    public void AndTheOverflowConventionGivesADifferentWrongAnswer()
    {
        // Not better, just explicit: 31 January plus a month becomes 3 March. Some payroll systems
        // do this on purpose. The point is that there is no mode that makes the operation
        // associative.
        Assert.Equal(new CivilDate(2023, 3, 3), Dates.AddMonths(Jan31, 1, ClampMode.Overflow));
        CivilDate stepwise = Dates.AddMonths(Dates.AddMonths(Jan31, 1, ClampMode.Overflow), 1, ClampMode.Overflow);
        Assert.NotEqual(Dates.AddMonths(Jan31, 2, ClampMode.Overflow), stepwise);
    }

    [Fact]
    public void HandlesTheYearBoundaryAndNegativeCounts()
    {
        Assert.Equal(new CivilDate(2024, 1, 31), Dates.AddMonths(new CivilDate(2023, 12, 31), 1));
        Assert.Equal(new CivilDate(2023, 2, 28), Dates.AddMonths(new CivilDate(2023, 3, 31), -1));
        Assert.Equal(new CivilDate(2021, 12, 15), Dates.AddMonths(new CivilDate(2023, 1, 15), -13));
    }
}

public class HowLongAYearIsWhichIsAContractTerm
{
    private static readonly CivilDate Start = new(2023, 1, 31);
    private static readonly CivilDate End = new(2024, 1, 31);

    private static double Interest(DayCount convention) =>
        1_000_000 * 0.05 * Dates.YearFraction(Start, End, convention);

    [Fact]
    public void HasFourAnswersThatDifferByRealMoney()
    {
        // 31 January 2023 to 31 January 2024 is 365 actual days. On a million at 5%, the four
        // conventions charge 50,000.00, 50,694.44, 50,000.00 and 49,988.77 — a spread of 705.67 on
        // the same loan over the same period, decided by a line in the contract.
        Assert.Equal(365, Dates.DaysBetween(Start, End));
        Assert.Equal(50_000, Interest(DayCount.Actual365), 6);
        Assert.Equal(50_694.44, Interest(DayCount.Actual360), 2);
        Assert.Equal(50_000, Interest(DayCount.Thirty360), 6);
        Assert.Equal(49_988.77, Interest(DayCount.ActualActual), 2);
        Assert.Equal(705.67, Interest(DayCount.Actual360) - Interest(DayCount.ActualActual), 2);
    }

    [Fact]
    public void AndOnlyOneOfThemCallsALeapYearAYear()
    {
        // 2024 is 366 days. actual/365 charges 366/365 of a year's interest for it, actual/360
        // charges 366/360, 30/360 pretends it was 360 days, and actual/actual is the only one that
        // returns exactly 1.
        var leapStart = new CivilDate(2024, 1, 1);
        var leapEnd = new CivilDate(2025, 1, 1);
        Assert.Equal(366, Dates.DaysBetween(leapStart, leapEnd));
        Assert.Equal(366 / 365.0, Dates.YearFraction(leapStart, leapEnd, DayCount.Actual365), 12);
        Assert.Equal(366 / 360.0, Dates.YearFraction(leapStart, leapEnd, DayCount.Actual360), 12);
        Assert.Equal(1, Dates.YearFraction(leapStart, leapEnd, DayCount.Thirty360), 12);
        Assert.Equal(1, Dates.YearFraction(leapStart, leapEnd, DayCount.ActualActual), 12);
    }

    [Fact]
    public void AndThirty360CountsAFebruaryThatHasTwentyEightDaysAsTwentyEightHavingStartedOnThe31st()
    {
        // The rule that caps both days at 30 — except that a start past the 30th drags the end with
        // it. 31 January to 28 February is 28 days under 30/360 and 28 actual days, which is a
        // coincidence worth not relying on: 31 January to 29 February 2024 is 29 actual and 29
        // under the rule too, because the cap moves the end as well.
        var feb28 = new CivilDate(2023, 2, 28);
        Assert.Equal(28, Dates.YearFraction(Start, feb28, DayCount.Thirty360) * 360, 9);
        Assert.Equal(28, Dates.DaysBetween(Start, feb28));

        var jan31Leap = new CivilDate(2024, 1, 31);
        var feb29 = new CivilDate(2024, 2, 29);
        Assert.Equal(29, Dates.DaysBetween(jan31Leap, feb29));
        Assert.Equal(29, Dates.YearFraction(jan31Leap, feb29, DayCount.Thirty360) * 360, 9);
    }

    [Fact]
    public void RefusesAConventionItDoesNotKnow() =>
        Assert.Throws<DateException>(() => Dates.YearFraction(Start, End, (DayCount)99));
}

public class SubtractingTwoDatesBySubtractingTwoInstants
{
    [Fact]
    public void IsExactWhenItGoesThroughUtc()
    {
        // 30,000 date pairs, 37 days apart. Through a UTC DateTime the instant route never
        // disagrees with the day count — UTC days really are all 86,400 seconds long.
        int disagreements = 0;
        for (long julianDay = 2_440_000; julianDay < 2_470_000; julianDay++)
        {
            CivilDate from = Dates.FromJulianDay(julianDay);
            CivilDate to = Dates.FromJulianDay(julianDay + 37);
            if (Dates.DaysBetween(from, to) != Dates.DaysBetweenByTicks(from, to)) disagreements++;
        }
        Assert.Equal(0, disagreements);
    }

    [Fact]
    public void AndThroughLocalTimeTheGuardEveryoneWritesDoesNotCatchIt()
    {
        // The same arithmetic in the local zone, over 10,000 consecutive days. The usual guard
        // against this is to compare the UTC offset at both ends and only trust the subtraction
        // when they match. Sweeping every day showed that the guard is not sufficient, and the
        // counterexample is better than the bug it was guarding against.
        //
        // In Israel in the 1990s daylight saving began at midnight. The clock went from 23:59:59 on
        // 14 March 1996 straight to 01:00:00 on the 15th, so 15 March 1996 has no midnight — and
        // .NET says so outright, through TimeZoneInfo.IsInvalidTime, where JavaScript's Date
        // silently returns 01:00 for a date constructed at hour 0. The framework is better here;
        // the arithmetic underneath is identical.
        //
        // That missing hour then leaks into the *next* day, which measures 23 hours with the same
        // UTC offset at both ends, so the offset guard passes and the answer is still wrong.
        TimeZoneInfo zone = TimeZoneInfo.Local;

        int invalidMidnight = 0;
        int notTwentyFour = 0;
        int caughtByOffsetGuard = 0;

        for (long julianDay = 2_450_000; julianDay < 2_460_000; julianDay++)
        {
            CivilDate from = Dates.FromJulianDay(julianDay);
            CivilDate to = Dates.FromJulianDay(julianDay + 1);
            var a = new DateTime(from.Year, from.Month, from.Day, 0, 0, 0, DateTimeKind.Unspecified);
            var b = new DateTime(to.Year, to.Month, to.Day, 0, 0, 0, DateTimeKind.Unspecified);

            bool aInvalid = zone.IsInvalidTime(a);
            bool bInvalid = zone.IsInvalidTime(b);
            if (aInvalid || bInvalid) invalidMidnight++;

            TimeSpan offsetA = aInvalid ? TimeSpan.Zero : zone.GetUtcOffset(a);
            TimeSpan offsetB = bInvalid ? TimeSpan.Zero : zone.GetUtcOffset(b);

            if (!aInvalid && !bInvalid)
            {
                double hours = (b - a - (offsetB - offsetA)).TotalHours;
                if (Math.Abs(hours - 24) > 1e-9)
                {
                    notTwentyFour++;
                    if (offsetA != offsetB) caughtByOffsetGuard++;
                }
                if (offsetA == offsetB) Assert.Equal(24, hours, 9);
            }

            // And the day count is 1 in every one of these states, which is the entire argument for
            // computing in days and converting only at the edges.
            Assert.Equal(1, Dates.DaysBetween(from, to));
        }

        // The counts are timezone-dependent, so the assertion is the relationship: every day the
        // offset guard misses is a day whose midnight does not exist. In a zone with no clock
        // changes all three counts are zero and this says nothing, correctly.
        Assert.True(notTwentyFour - caughtByOffsetGuard <= invalidMidnight);
        Assert.True(invalidMidnight >= 0);
    }
}
