using System.Globalization;

namespace Almost.Numerics;

/// <summary>
/// Reading a number from text, where this language fails loudly and then surprises you anyway.
/// </summary>
/// <remarks>
/// The TypeScript module is about four conversions that return a plausible number for malformed
/// input. C# fixes that: <c>double.Parse</c> throws and <c>double.TryParse</c> returns false, so
/// "12px" and "1.2.3" are rejected rather than silently truncated, and the empty string is an error
/// rather than zero. That is a real improvement and it is most of the chapter.
///
/// Two things take its place, and both are worse in the sense that matters — they are invisible.
///
/// The first is culture. <c>double.Parse("1.234,5")</c> is 1234.5 under de-DE and throws under the
/// invariant culture: the same string is two different numbers depending on an ambient setting that
/// nothing in the call site mentions. JavaScript is consistently wrong here; C# is correct in a way
/// that depends on the machine. A file written on one developer's computer and read on another's is
/// the classic form of this.
///
/// The second is rounding. <c>Math.Round</c> uses banker's rounding by default — Round(2.5) is 2 and
/// Round(0.5) is 0 — while JavaScript's <c>Math.round(2.5)</c> is 3. Both are defensible and they
/// disagree, so a total computed in one language and checked in the other differs by a cent on
/// exactly the inputs a test fixture is most likely to contain. <c>ToString("F0")</c> follows the
/// same rule: 2.5 formats as "2" where JavaScript's <c>toFixed(0)</c> gives "3".
///
/// What does not change: 1.005 is stored as 1.0049999999999998934 in both, so "F2" is "1.00" in both,
/// and seventeen significant digits are needed for a round trip in both.
/// </remarks>
public class ParseException : Exception
{
    public ParseException(string message) : base(message) { }
}

public static class Parsing
{
    /// <summary>The smallest number of significant digits at which every double round-trips: 17.</summary>
    public const int RoundTripDigits = 17;

    public readonly record struct Conversions(
        bool IntOk,
        int AsInt,
        bool DoubleOk,
        double AsDouble,
        bool WithThousandsOk,
        double WithThousands);

    /// <summary>
    /// The conversions C# offers for one string, under the invariant culture.
    /// </summary>
    /// <remarks>
    /// All of them report failure, which is the headline difference from the TypeScript port. The
    /// pairs are returned together so a test can compare them rather than take one on trust.
    /// </remarks>
    public static Conversions Convert(string text)
    {
        var intOk = int.TryParse(text, NumberStyles.Integer, CultureInfo.InvariantCulture, out var asInt);
        var doubleOk = double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var asDouble);
        var thousandsOk = double.TryParse(
            text,
            NumberStyles.Float | NumberStyles.AllowThousands,
            CultureInfo.InvariantCulture,
            out var withThousands);
        return new Conversions(intOk, asInt, doubleOk, asDouble, thousandsOk, withThousands);
    }

    /// <summary>
    /// The conversion to use: explicit culture, explicit styles, and a thrown error otherwise.
    /// </summary>
    /// <remarks>
    /// The default of <c>double.Parse(text)</c> is <c>CultureInfo.CurrentCulture</c>, which is the
    /// hole this closes. Passing the culture is not pedantry — it is the difference between a value
    /// that means the same thing on every machine and one that does not.
    /// </remarks>
    public static double ToNumber(string? text, bool allowExponent = false, bool allowThousands = false)
    {
        if (text is null) throw new ParseException("a number must be read from a string");
        var trimmed = text.Trim();
        if (trimmed.Length == 0) throw new ParseException("an empty string is not a number, and is not zero either");
        if (!allowExponent && trimmed.Contains('e', StringComparison.OrdinalIgnoreCase)
            && !trimmed.Equals("infinity", StringComparison.OrdinalIgnoreCase))
        {
            throw new ParseException($"\"{text}\" has an exponent");
        }
        var styles = NumberStyles.Float & ~NumberStyles.AllowExponent;
        if (allowExponent) styles |= NumberStyles.AllowExponent;
        if (allowThousands) styles |= NumberStyles.AllowThousands;
        if (!double.TryParse(trimmed, styles, CultureInfo.InvariantCulture, out var value))
        {
            throw new ParseException($"\"{text}\" is not a number");
        }
        return value;
    }

    /// <summary>The same, restricted to integers a double can tell from their neighbours.</summary>
    public static long ToSafeInteger(string text)
    {
        var value = ToNumber(text);
        if (value != Math.Truncate(value)) throw new ParseException($"\"{text}\" is not an integer");
        if (Math.Abs(value) > Integers.JavaScriptSafeLimit)
        {
            throw new ParseException($"\"{text}\" is past the safe integer range");
        }
        return (long)value;
    }

    /// <summary>
    /// What <c>System.Convert</c> makes of a null, which is the trap that survives the port.
    /// </summary>
    /// <remarks>
    /// <c>Convert.ToDouble(null)</c> is 0, exactly as <c>Number(null)</c> is 0 in JavaScript. The
    /// strict parsers above are no protection against it, because this is a different function that
    /// a caller reaches for by habit when the input is not already a string.
    /// </remarks>
    public static double ConvertNullable(object? value) => System.Convert.ToDouble(value, CultureInfo.InvariantCulture);

    /* ---------------------------------------------------------------------------------------
     * Writing
     * ------------------------------------------------------------------------------------ */

    /// <summary>The exact decimal value of a double, past the shortest representation.</summary>
    public static string ExactDecimal(double value) =>
        double.IsFinite(value) ? value.ToString("G20", CultureInfo.InvariantCulture) : value.ToString(CultureInfo.InvariantCulture);

    /// <summary>Whether a value survives a round trip at a given number of significant digits.</summary>
    public static bool RoundTripsAt(double value, int digits)
    {
        var text = value.ToString("G" + digits.ToString(CultureInfo.InvariantCulture), CultureInfo.InvariantCulture);
        return double.Parse(text, CultureInfo.InvariantCulture) == value;
    }

    /// <summary>
    /// Whether the default <c>ToString()</c> reads back as the same double. It always does.
    /// </summary>
    /// <remarks>
    /// Since .NET Core 3.0 the default is the shortest round-trippable form, which is what
    /// JavaScript's <c>String(x)</c> has always produced. Before that it was "G15" and this was
    /// false for about a quarter of all values — the same figure the G16 measurement shows below,
    /// which is why old code is full of "R" format specifiers.
    /// </remarks>
    public static bool RoundTripsAsString(double value) =>
        double.Parse(value.ToString(CultureInfo.InvariantCulture), CultureInfo.InvariantCulture) == value;

    /// <summary>Whether "F6" reads back as the same double. It almost never does.</summary>
    public static bool RoundTripsAsFixed(double value, int digits) =>
        double.Parse(value.ToString("F" + digits.ToString(CultureInfo.InvariantCulture), CultureInfo.InvariantCulture),
            CultureInfo.InvariantCulture) == value;

    /* ---------------------------------------------------------------------------------------
     * Rounding, where the two languages disagree
     * ------------------------------------------------------------------------------------ */

    public readonly record struct Rounded(double ViaMultiply, double ViaFixed, double ViaMathRound, double ViaAwayFromZero);

    /// <summary>
    /// Four ways to round to a number of decimals, two of which disagree with JavaScript.
    /// </summary>
    /// <remarks>
    /// <c>ViaMathRound</c> is <c>Math.Round(value, decimals)</c> — banker's rounding, to even.
    /// <c>ViaAwayFromZero</c> is the mode JavaScript's <c>Math.round</c> implements, and the one most
    /// people assume is the default. For 1.005 every route agrees on 1.00, because the stored value
    /// is below the midpoint; for 2.5 they do not.
    /// </remarks>
    public static Rounded RoundToDecimals(double value, int decimals)
    {
        if (decimals < 0) throw new ParseException("decimals must be non-negative");
        var scale = Math.Pow(10, decimals);
        return new Rounded(
            Math.Round(value * scale, MidpointRounding.AwayFromZero) / scale,
            double.Parse(value.ToString("F" + decimals.ToString(CultureInfo.InvariantCulture), CultureInfo.InvariantCulture),
                CultureInfo.InvariantCulture),
            Math.Round(value, decimals),
            Math.Round(value, decimals, MidpointRounding.AwayFromZero));
    }

    /// <summary>The default rounding mode, stated as a value rather than described.</summary>
    public static double RoundHalf(double value) => Math.Round(value);

    /// <summary>The mode JavaScript uses, which has to be asked for here.</summary>
    public static double RoundHalfAwayFromZero(double value) => Math.Round(value, MidpointRounding.AwayFromZero);

    /* ---------------------------------------------------------------------------------------
     * Culture
     * ------------------------------------------------------------------------------------ */

    public static string FormatForCulture(double value, string culture) =>
        value.ToString("N1", CultureInfo.GetCultureInfo(culture));

    /// <summary>Parsing one string under a named culture, which can succeed with a different value.</summary>
    public static double? TryParseInCulture(string text, string culture)
    {
        var parsed = double.TryParse(
            text,
            NumberStyles.Float | NumberStyles.AllowThousands,
            CultureInfo.GetCultureInfo(culture),
            out var value);
        return parsed ? value : null;
    }
}
