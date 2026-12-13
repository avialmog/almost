using System.Globalization;
using Xunit;

namespace Almost.Numerics.Tests;

public class ParsingTests
{
    [Fact]
    public void EveryConversionHereReportsFailureWhichIsTheHeadlineDifference()
    {
        // The TypeScript port's whole first half is about conversions that return a plausible number
        // for malformed input. C# simply refuses: "12px" and "1.2.3" are rejected rather than
        // truncated to 12 and 1.2, and nothing reads a prefix.
        foreach (var text in new[] { "12px", "1.2.3", "0x10", "1e", "" })
        {
            var result = Parsing.Convert(text);
            Assert.False(result.IntOk);
            Assert.False(result.DoubleOk);
        }

        // Including the one that reaches production in JavaScript: there Number("") is 0, so an
        // untouched form field becomes a quantity of zero. Here it is a failure.
        Assert.False(Parsing.Convert("").DoubleOk);
        Assert.False(Parsing.Convert("   ").DoubleOk);
        Assert.Equal(0.0, Number(""));
        Assert.Throws<ParseException>(() => Parsing.ToNumber(""));

        // And "1e3" parses as a thousand rather than as 1, because there is no parseInt here that
        // stops at the first character it does not like.
        Assert.True(Parsing.Convert("1e3").DoubleOk);
        Assert.Equal(1000.0, Parsing.Convert("1e3").AsDouble);
        Assert.False(Parsing.Convert("1e3").IntOk);
        return;

        // What JavaScript's Number() does with the same string, for the comparison above.
        static double Number(string text) => text.Trim().Length == 0 ? 0 : double.Parse(text, CultureInfo.InvariantCulture);
    }

    [Fact]
    public void ButAThousandsSeparatorIsAcceptedWhenAskedFor()
    {
        // NumberStyles.AllowThousands turns "1,000" into 1000 where Number("1,000") in JavaScript is
        // NaN. That is better behaviour and a wider door: the style flags are what decides, and the
        // default of double.Parse(text) includes AllowThousands through NumberStyles.Float? It does
        // not — measured, Float alone rejects it, and the flag has to be passed.
        Assert.False(Parsing.Convert("1,000").DoubleOk);
        Assert.True(Parsing.Convert("1,000").WithThousandsOk);
        Assert.Equal(1000.0, Parsing.Convert("1,000").WithThousands);
        Assert.Equal(1234.5, Parsing.ToNumber("1,234.5", allowThousands: true));
    }

    [Fact]
    public void AndTheSameStringIsTwoNumbersDependingOnAnAmbientSetting()
    {
        // The divergence that replaces the one C# fixed. German writes 1.234,5 where English writes
        // 1,234.5, and double.Parse without an explicit culture uses CultureInfo.CurrentCulture — so
        // the same file read on two machines gives two different numbers, and neither read fails.
        Assert.Equal(1234.5, Parsing.TryParseInCulture("1.234,5", "de-DE"));
        Assert.Null(Parsing.TryParseInCulture("1.234,5", "en-US"));
        Assert.Equal(1234.5, Parsing.TryParseInCulture("1,234.5", "en-US"));
        Assert.Null(Parsing.TryParseInCulture("1,234.5", "de-DE"));

        // I expected the fully qualified forms to be the danger, and they are the safe case: each
        // culture rejects the other's, so the data is lost loudly. The danger is the short string
        // that is valid in both and means different things — measured, "1.234" is one thousand two
        // hundred and thirty-four under de-DE and one-and-a-bit under en-US, a factor of a thousand
        // with no error from either, and "12,5" is twelve and a half or one hundred and twenty-five.
        Assert.Equal(1234.0, Parsing.TryParseInCulture("1.234", "de-DE"));
        Assert.Equal(1.234, Parsing.TryParseInCulture("1.234", "en-US"));
        Assert.Equal(1.234, Parsing.TryParseInCulture("1,234", "de-DE"));
        Assert.Equal(1234.0, Parsing.TryParseInCulture("1,234", "en-US"));
        Assert.Equal(12.5, Parsing.TryParseInCulture("12,5", "de-DE"));
        Assert.Equal(125.0, Parsing.TryParseInCulture("12,5", "en-US"));

        // Which is why double.Parse without an explicit culture is the real defect: it reads
        // CultureInfo.CurrentCulture, so the same file gives different numbers on two machines and
        // neither read reports anything. JavaScript's Number refuses every one of these forms, which
        // loses data honestly rather than changing it quietly.
        Assert.Equal("1.234,5", Parsing.FormatForCulture(1234.5, "de-DE"));
        Assert.Equal("1,234.5", Parsing.FormatForCulture(1234.5, "en-US"));
    }

    [Fact]
    public void AndConvertToDoubleOfNullIsStillZero()
    {
        // The trap that survives the port intact. Convert.ToDouble(null) is 0, exactly as
        // Number(null) is 0 — and the strict parsers are no protection, because this is the function
        // a caller reaches for when the input is not already a string.
        Assert.Equal(0.0, Parsing.ConvertNullable(null));
        Assert.Equal(5.0, Parsing.ConvertNullable("5"));
        Assert.Equal(1.0, Parsing.ConvertNullable(true));
    }

    [Fact]
    public void TheSafeConversionValidatesFirstAndFailsLoudly()
    {
        Assert.Equal(42.0, Parsing.ToNumber("42"));
        Assert.Equal(-3.5, Parsing.ToNumber(" -3.5 "));
        Assert.Throws<ParseException>(() => Parsing.ToNumber(null));
        Assert.Throws<ParseException>(() => Parsing.ToNumber("12px"));
        Assert.Throws<ParseException>(() => Parsing.ToNumber("1e3"));
        Assert.Equal(1000.0, Parsing.ToNumber("1e3", allowExponent: true));
        Assert.Equal(9_007_199_254_740_991L, Parsing.ToSafeInteger("9007199254740991"));
        Assert.Throws<ParseException>(() => Parsing.ToSafeInteger("9007199254740993"));
        Assert.Throws<ParseException>(() => Parsing.ToSafeInteger("1.5"));
    }

    [Fact]
    public void FormattingRoundsTheNumberThatIsThereJustAsJavaScriptDoes()
    {
        // Unchanged by the port, because it is a property of the stored value: 1.005 really is
        // 1.0049999999999998934, so two decimals of it is 1.00 in both languages.
        Assert.Equal("1.00", 1.005.ToString("F2", CultureInfo.InvariantCulture));
        Assert.Equal("1.0049999999999998934", Parsing.ExactDecimal(1.005));
        Assert.Equal("8.57", 8.575.ToString("F2", CultureInfo.InvariantCulture));
        Assert.Equal("1.6", 1.55.ToString("F1", CultureInfo.InvariantCulture));
        Assert.Equal("1.4", 1.45.ToString("F1", CultureInfo.InvariantCulture));
        Assert.Equal(100.49999999999999, 1.005 * 100);
    }

    [Fact]
    public void ButTheDefaultRoundingModeIsNotTheOneJavaScriptUses()
    {
        // Measured, and this is the divergence most likely to be noticed by an accountant. C#
        // rounds halves to even by default; JavaScript's Math.round rounds them away from zero. So
        // 2.5 is 2 here and 3 there, and 0.5 is 0 here and 1 there.
        Assert.Equal(2.0, Parsing.RoundHalf(2.5));
        Assert.Equal(0.0, Parsing.RoundHalf(0.5));
        Assert.Equal(2.0, Parsing.RoundHalf(1.5));
        Assert.Equal(3.0, Parsing.RoundHalfAwayFromZero(2.5));
        Assert.Equal(1.0, Parsing.RoundHalfAwayFromZero(0.5));

        // And the string formatters follow the same rule: "F0" of 2.5 is "2" where toFixed(0) is "3".
        Assert.Equal("2", 2.5.ToString("F0", CultureInfo.InvariantCulture));

        // A total computed in one language and checked in the other differs by a cent on exactly the
        // inputs a fixture is most likely to contain. For 1.005 every route agrees, because the
        // stored value is below the midpoint and no rounding mode is consulted at all.
        var rounded = Parsing.RoundToDecimals(1.005, 2);
        Assert.Equal(1.0, rounded.ViaMultiply);
        Assert.Equal(1.0, rounded.ViaFixed);
        Assert.Equal(1.0, rounded.ViaMathRound);
        Assert.Equal(1.0, rounded.ViaAwayFromZero);
        // And then the measurement that contradicted the paragraph above. 2.675 is stored as
        // 2.6749999999999998224, so correct rounding of the stored value is 2.67 — which is what
        // ToString("F2") gives, and what JavaScript's toFixed(2) gives. Math.Round(2.675, 2) gives
        // 2.68.
        //
        // So the disagreement is not only between the two languages: two routes inside this one
        // disagree, on an ordinary price. Math.Round(double, int) scales by a power of ten and
        // rounds the scaled value, which re-introduces the decimal the double never held; the
        // formatter rounds the double that is actually there. Neither is a bug and they are not
        // interchangeable, which is the whole problem with "just round it to two places".
        Assert.Equal(2.68, Parsing.RoundToDecimals(2.675, 2).ViaMathRound);
        Assert.Equal(2.67, Parsing.RoundToDecimals(2.675, 2).ViaFixed);
        Assert.Equal("2.67", 2.675.ToString("F2", CultureInfo.InvariantCulture));
        Assert.Equal("2.6749999999999998224", Parsing.ExactDecimal(2.675));
        // 8.575 is below its midpoint too, and there the two routes agree — so there is no rule like
        // "Math.Round is one higher" to work around either.
        Assert.Equal(8.57, Parsing.RoundToDecimals(8.575, 2).ViaMathRound);
        Assert.Equal(8.57, Parsing.RoundToDecimals(8.575, 2).ViaFixed);
        Assert.Throws<ParseException>(() => Parsing.RoundToDecimals(1, -1));
    }

    [Fact]
    public void RoundTripsNeedSeventeenDigitsHereToo()
    {
        var generator = new Random(12345);
        int shortest = 0, at17 = 0, at16 = 0, at15 = 0, fixed6 = 0;
        for (var i = 0; i < 20_000; i += 1)
        {
            var value = generator.NextDouble() * 1_000_000;
            if (!Parsing.RoundTripsAsString(value)) shortest += 1;
            if (!Parsing.RoundTripsAt(value, 17)) at17 += 1;
            if (!Parsing.RoundTripsAt(value, 16)) at16 += 1;
            if (!Parsing.RoundTripsAt(value, 15)) at15 += 1;
            if (!Parsing.RoundTripsAsFixed(value, 6)) fixed6 += 1;
        }
        Assert.Equal(0, shortest);
        Assert.Equal(0, at17);
        Assert.True(at16 > 1000);
        Assert.True(at15 > at16);
        Assert.True(fixed6 > 19_000);
        Assert.Equal(17, Parsing.RoundTripDigits);

        // ToString() has produced the shortest round-trippable form only since .NET Core 3.0; before
        // that it was "G15", which is the at15 figure above — about nine values in ten. That is why
        // old code is full of "R" specifiers, and why a value written by a framework from before the
        // change does not necessarily read back as itself now.
        Assert.True(at15 > 15_000);
    }
}
