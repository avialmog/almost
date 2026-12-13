namespace Almost.Numerics;

/// <summary>A date was asked for that the calendar does not have.</summary>
public sealed class DateException(string message) : Exception(message);

/// <summary>What to do when the target month has no such day.</summary>
public enum ClampMode
{
    /// <summary>31 January + 1 month → 28 February. What almost every library does.</summary>
    Clamp,

    /// <summary>31 January + 1 month → 3 March. What a naive day-count overflow does.</summary>
    Overflow,
}

/// <summary>The conventions that decide how much a year of interest is.</summary>
public enum DayCount
{
    /// <summary>Actual days over 365. A leap year then pays 366/365 of a year.</summary>
    Actual365,

    /// <summary>Actual days over 360. The US money-market convention; a year pays 365/360 of a year.</summary>
    Actual360,

    /// <summary>Every month is 30 days and every year is 360. The bond convention, and it is not days.</summary>
    Thirty360,

    /// <summary>Actual days over the actual length of the year. The only one that calls a year a year.</summary>
    ActualActual,
}

/// <summary>A year, a month and a day, with no time and no zone.</summary>
/// <param name="Year">The proleptic Gregorian year; 0 is 1 BC.</param>
/// <param name="Month">1 to 12.</param>
/// <param name="Day">1 to 31, and whatever the month actually has.</param>
public readonly record struct CivilDate(int Year, int Month, int Day)
{
    public override string ToString() => $"{Year:D4}-{Month:D2}-{Day:D2}";
}

/// <summary>
/// Dates, which are not numbers and are usually treated as though they were.
///
/// <para>Every other type here studies real arithmetic approximated by floating point. This one
/// studies arithmetic that is <em>exact</em> and still wrong, because the operations do not obey
/// the laws their notation implies:</para>
///
/// <list type="bullet">
/// <item>Adding a month is not associative. (31 Jan + 1 month) + 1 month is 28 February; 31 Jan +
/// 2 months is 31 March. Three days apart, from the same starting point, by the same total
/// addition.</item>
/// <item>Subtracting two dates is not a subtraction. Days are not all 86,400 seconds long, and a
/// difference computed by dividing ticks is off by one across a daylight-saving change.</item>
/// <item>A year is not 365 days, and the convention that says how long it is changes the interest
/// on a loan by real money. There are at least four in daily use and they disagree.</item>
/// </list>
///
/// <para>The fix for all three is the same: convert to a count of whole days — the Julian Day
/// Number — do the arithmetic there, and convert back. A JDN is an integer, integers are
/// associative, and the only hard part is the conversion, which is a known closed form and is
/// implemented here rather than guessed at.</para>
/// </summary>
public static class Dates
{
    /// <summary>
    /// The proleptic Gregorian leap rule: divisible by 4, except centuries, except multiples of 400.
    ///
    /// <para>1900 is not a leap year and 2000 is. Lotus 1-2-3 got 1900 wrong in 1983, Excel copied
    /// the bug deliberately for compatibility in 1987, and it is still there: Excel's day 60 is
    /// 29 February 1900, a date that did not exist. Every spreadsheet date before 1 March 1900 is
    /// off by one, and every library that reads spreadsheet serial numbers has to decide whether to
    /// reproduce the bug.</para>
    /// </summary>
    public static bool IsLeapYear(int year) =>
        year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);

    private static readonly int[] MonthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

    /// <summary>How many days the given month has, in the given year.</summary>
    public static int DaysInMonth(int year, int month)
    {
        if (month is < 1 or > 12) throw new DateException("a month is 1 through 12");
        if (month == 2 && IsLeapYear(year)) return 29;
        return MonthLengths[month - 1];
    }

    private static void Validate(CivilDate date)
    {
        if (date.Month is < 1 or > 12) throw new DateException($"there is no month {date.Month}");
        if (date.Day < 1 || date.Day > DaysInMonth(date.Year, date.Month))
            throw new DateException($"there is no {date.Day} in month {date.Month} of {date.Year}");
    }

    /// <summary>
    /// The Julian Day Number of a civil date: a count of whole days on a continuous scale.
    ///
    /// <para>Anchored by its two fixed points, both checked in the tests: 1 January 1970 is
    /// 2,440,588 and 1 January 2000 is 2,451,545. Day zero is 25 November −4713 in astronomical
    /// year numbering, which is 4714 BC; the tests assert that rather than this comment.</para>
    ///
    /// <para>Howard Hinnant's <c>days_from_civil</c>, which is the algorithm the C++ standard
    /// committee adopted, expressed with an era of 400 years — the period over which the Gregorian
    /// calendar repeats exactly, 146,097 days. It has no loops, no tables and no special case for
    /// February: shifting the year to start in March puts the variable-length month at the end,
    /// where it cannot disturb anything.</para>
    /// </summary>
    public static long ToJulianDay(CivilDate date)
    {
        Validate(date);
        int month = date.Month;
        long year = date.Year - (month <= 2 ? 1 : 0);
        long era = FloorDiv(year >= 0 ? year : year - 399, 400);
        long yearOfEra = year - era * 400;                                        // 0 … 399
        long dayOfYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + date.Day - 1; // 0 … 365
        long dayOfEra = yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear;
        return era * 146_097 + dayOfEra - 719_468 + 2_440_588;
    }

    /// <summary>The inverse: the civil date of a Julian Day Number.</summary>
    public static CivilDate FromJulianDay(long julianDay)
    {
        long z = julianDay - 2_440_588 + 719_468;
        long era = FloorDiv(z >= 0 ? z : z - 146_096, 146_097);
        long dayOfEra = z - era * 146_097;                                        // 0 … 146096
        long yearOfEra = (dayOfEra - dayOfEra / 1460 + dayOfEra / 36_524 - dayOfEra / 146_096) / 365;
        long year = yearOfEra + era * 400;
        long dayOfYear = dayOfEra - (365 * yearOfEra + yearOfEra / 4 - yearOfEra / 100);
        long mp = (5 * dayOfYear + 2) / 153;                                      // 0 … 11, March-based
        long day = dayOfYear - (153 * mp + 2) / 5 + 1;
        long month = mp + (mp < 10 ? 3 : -9);
        return new CivilDate((int)(year + (month <= 2 ? 1 : 0)), (int)month, (int)day);
    }

    /// <summary>The exact number of days between two dates: a subtraction of integers, and nothing else.</summary>
    public static long DaysBetween(CivilDate from, CivilDate to) => ToJulianDay(to) - ToJulianDay(from);

    /// <summary>
    /// The day of the week, 0 = Sunday.
    ///
    /// <para>Falls out of the Julian Day Number for free, which is a small piece of evidence that
    /// the conversion is the right thing to have built.</para>
    /// </summary>
    public static int DayOfWeek(CivilDate date) => (int)(((ToJulianDay(date) + 1) % 7 + 7) % 7);

    /// <summary>
    /// Add months to a date.
    ///
    /// <para>There is no correct answer here, only a documented one. The operation is not
    /// associative under either mode — that is a property of the calendar, not of the
    /// implementation — so the only thing an implementation can do is be explicit, and the only
    /// thing a caller can do is never add months twice when it meant to add them once.</para>
    /// </summary>
    public static CivilDate AddMonths(CivilDate date, int months, ClampMode mode = ClampMode.Clamp)
    {
        Validate(date);
        long total = (long)date.Year * 12 + (date.Month - 1) + months;
        int year = (int)FloorDiv(total, 12);
        int month = (int)((total % 12 + 12) % 12) + 1;
        int limit = DaysInMonth(year, month);

        if (date.Day <= limit) return new CivilDate(year, month, date.Day);
        if (mode == ClampMode.Clamp) return new CivilDate(year, month, limit);
        return FromJulianDay(ToJulianDay(new CivilDate(year, month, limit)) + (date.Day - limit));
    }

    /// <summary>Add whole days. Always associative, always exactly what it says.</summary>
    public static CivilDate AddDays(CivilDate date, long days) => FromJulianDay(ToJulianDay(date) + days);

    /// <summary>
    /// The year fraction between two dates under a given convention.
    ///
    /// <para>Four answers to "how much of a year is this", differing by up to one and a half per
    /// cent of the interest on the period. None is more correct than the others — the convention is
    /// part of the contract — and a system that quietly uses a different one from the contract is
    /// not slightly inaccurate, it is in breach.</para>
    /// </summary>
    public static double YearFraction(CivilDate from, CivilDate to, DayCount convention)
    {
        Validate(from);
        Validate(to);
        switch (convention)
        {
            case DayCount.Actual365:
                return DaysBetween(from, to) / 365.0;

            case DayCount.Actual360:
                return DaysBetween(from, to) / 360.0;

            case DayCount.Thirty360:
            {
                // The 30/360 US rule: the day of month is capped at 30 on both ends, and a start on
                // the 31st drags the end with it. This is arithmetic on a calendar that does not exist.
                int d1 = Math.Min(from.Day, 30);
                int d2 = from.Day >= 30 ? Math.Min(to.Day, 30) : to.Day;
                return ((to.Year - from.Year) * 360 + (to.Month - from.Month) * 30 + (d2 - d1)) / 360.0;
            }

            case DayCount.ActualActual:
            {
                // Split the span at each year boundary and divide each piece by that year's own length.
                double total = 0;
                for (int year = from.Year; year <= to.Year; year++)
                {
                    CivilDate start = year == from.Year ? from : new CivilDate(year, 1, 1);
                    CivilDate end = year == to.Year ? to : new CivilDate(year + 1, 1, 1);
                    total += DaysBetween(start, end) / (IsLeapYear(year) ? 366.0 : 365.0);
                }
                return total;
            }

            default:
                throw new DateException($"unknown day-count convention: {convention}");
        }
    }

    /// <summary>
    /// The number of days between two dates computed the way most code computes it: by subtracting
    /// two instants.
    ///
    /// <para>Kept so the lesson can break it. A <see cref="DateTimeKind.Utc"/> instant is safe; a
    /// local one is not, because a day that contains a daylight-saving change is 23 or 25 hours
    /// long, and dividing by 24 hours and flooring then loses or gains a day. This function takes
    /// the UTC route deliberately, so the comparison against <see cref="DaysBetween"/> isolates the
    /// convention rather than the time zone.</para>
    /// </summary>
    public static double DaysBetweenByTicks(CivilDate from, CivilDate to)
    {
        var a = new DateTime(from.Year, from.Month, from.Day, 0, 0, 0, DateTimeKind.Utc);
        var b = new DateTime(to.Year, to.Month, to.Day, 0, 0, 0, DateTimeKind.Utc);
        return (b - a).TotalDays;
    }

    /// <summary>Division that rounds towards negative infinity, which is what calendars want.</summary>
    private static long FloorDiv(long a, long b)
    {
        long q = a / b;
        if (a % b != 0 && (a < 0) != (b < 0)) q--;
        return q;
    }
}
