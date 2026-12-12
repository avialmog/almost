using System.Globalization;
using System.Numerics;
using System.Runtime.CompilerServices;

namespace Almost.Numerics;

/// <summary>
/// What a <c>double</c> actually is, and what it costs.
///
/// <para>This is the foundation the rest of the library quietly depends on. Every method
/// elsewhere — Newton's iteration, an ODE step, a matrix solve — inherits its accuracy limits
/// from here, and almost every surprising result in numerical computing is one of a small
/// number of facts about this representation showing through.</para>
///
/// <para>Nothing here models floating point. These functions read the bits of the actual
/// doubles the CLR is computing with.</para>
///
/// <para>A note on the port: the TypeScript version of this module has to reach for a
/// <c>DataView</c> to see a double's bits and implement <c>nextUp</c> by hand. .NET exposes
/// <see cref="BitConverter.DoubleToInt64Bits"/> and, since .NET 7, <see cref="double.BitIncrement"/>
/// directly. Where the framework has the primitive, this module uses it and keeps the
/// hand-written version alongside, because the hand-written one is the one that teaches.</para>
/// </summary>
public static class Float
{
    /// <summary>
    /// The gap between 1 and the next representable double: 2^-52.
    ///
    /// <para>Usually called machine epsilon, and routinely confused with "the smallest number",
    /// which is about 10^-308 and a different quantity entirely. This one is a <em>relative</em>
    /// precision: it says a double carries about 15.95 decimal digits, anywhere in its range.</para>
    ///
    /// <para>Note that .NET's <see cref="double.Epsilon"/> is <em>not</em> this. It is the
    /// smallest subnormal, 5e-324 — the quantity this module calls <see cref="MinSubnormal"/>.
    /// The names are the opposite way round from most other languages, and mixing them up is a
    /// factor of 10^292.</para>
    /// </summary>
    public const double Epsilon = 2.220446049250313E-16; // 2^-52, written out because a const cannot call Math.Pow.

    /// <summary>2^-1074 — the smallest positive double, subnormal, with one bit of precision left.</summary>
    public const double MinSubnormal = double.Epsilon;

    /// <summary>The bits of a double, as a 64-character string, most significant first.</summary>
    public static string Bits(double value) =>
        Convert.ToString(BitConverter.DoubleToInt64Bits(value), 2).PadLeft(64, '0') is var text &&
        text.Length > 64
            ? text[^64..]
            : text;

    /// <summary>What kind of double a value is. The four cases need different arithmetic.</summary>
    public enum FloatKind
    {
        Zero,

        /// <summary>Below 2.2e-308: exponent pinned, precision bleeding away one bit at a time.</summary>
        Subnormal,
        Normal,
        Infinity,
        NotANumber,
    }

    /// <summary>A double taken apart into the three fields the hardware stores.</summary>
    public readonly record struct Decomposed(
        int Sign,
        /// <summary>The stored exponent field, before the bias is removed.</summary>
        int BiasedExponent,
        /// <summary>The unbiased exponent: the power of two the significand is scaled by.</summary>
        int Exponent,
        /// <summary>The 52 stored bits of the significand, without the implicit leading 1.</summary>
        long StoredSignificand,
        /// <summary>The significand as a number in [1, 2) for a normal value, [0, 1) for a subnormal.</summary>
        double Significand,
        FloatKind Kind)
    {
        public override string ToString() =>
            Kind switch
            {
                FloatKind.Zero => Sign < 0 ? "-0" : "+0",
                FloatKind.NotANumber => "NaN",
                FloatKind.Infinity => Sign < 0 ? "-Infinity" : "+Infinity",
                _ => $"{(Sign < 0 ? "-" : "+")}{Significand.ToString("G17", CultureInfo.InvariantCulture)} × 2^{Exponent}",
            };
    }

    /// <summary>
    /// Pull a double apart into sign, exponent and significand.
    ///
    /// <para>The implicit leading 1 is the part worth understanding. A normal double's
    /// significand always begins with a 1 in binary, so the format does not store it — which
    /// buys a free bit of precision and is also why subnormals exist: once the exponent cannot
    /// go any lower, the only way to represent something smaller is to abandon the leading 1
    /// and start losing precision instead.</para>
    /// </summary>
    public static Decomposed Decompose(double value)
    {
        long bits = BitConverter.DoubleToInt64Bits(value);
        int sign = bits < 0 ? -1 : 1;
        int biased = (int)((bits >> 52) & 0x7FF);
        long stored = bits & 0xF_FFFF_FFFF_FFFF;

        if (biased == 0x7FF)
        {
            return new Decomposed(sign, biased, 1024, stored, double.NaN,
                stored == 0 ? FloatKind.Infinity : FloatKind.NotANumber);
        }
        if (biased == 0)
        {
            double subnormalSignificand = stored / Math.Pow(2, 52);
            return new Decomposed(sign, biased, -1022, stored, subnormalSignificand,
                stored == 0 ? FloatKind.Zero : FloatKind.Subnormal);
        }
        return new Decomposed(sign, biased, biased - 1023, stored,
            1 + stored / Math.Pow(2, 52), FloatKind.Normal);
    }

    /// <summary>
    /// The next double up, computed by hand from the bit pattern.
    ///
    /// <para>This works because IEEE 754 was designed so that same-sign doubles order the same
    /// way their bit patterns order as integers — so "the next double" is "add one to the
    /// integer". For negative values that order is reversed, so up counts down.</para>
    ///
    /// <para>.NET has <see cref="double.BitIncrement"/> which does this, and the test suite
    /// checks the two agree across the whole range including the awkward cases: zero, the
    /// normal/subnormal boundary, and the largest finite double.</para>
    /// </summary>
    public static double NextUp(double value)
    {
        if (double.IsNaN(value)) return double.NaN;
        if (double.IsPositiveInfinity(value)) return value;
        if (value == 0) return MinSubnormal; // Covers -0 too, which must step to +MinSubnormal.

        long bits = BitConverter.DoubleToInt64Bits(value);
        return BitConverter.Int64BitsToDouble(value > 0 ? bits + 1 : bits - 1);
    }

    /// <summary>The next double down. The same walk, in the other direction.</summary>
    public static double NextDown(double value)
    {
        if (double.IsNaN(value)) return double.NaN;
        if (double.IsNegativeInfinity(value)) return value;
        if (value == 0) return -MinSubnormal;

        long bits = BitConverter.DoubleToInt64Bits(value);
        return BitConverter.Int64BitsToDouble(value > 0 ? bits - 1 : bits + 1);
    }

    /// <summary>
    /// The distance to the next representable double: one unit in the last place.
    ///
    /// <para>The single most useful number in the module, because it is the honest unit of
    /// "close enough". An absolute tolerance of 1e-9 is generous near 1, impossible near 1e9,
    /// and meaningless near 1e-300. A tolerance in ulps means the same thing everywhere.</para>
    /// </summary>
    public static double Ulp(double value) => NextUp(Math.Abs(value)) - Math.Abs(value);

    /// <summary>
    /// Whether a decimal literal is held exactly by a double.
    ///
    /// <para>Exact in <see cref="BigInteger"/> arithmetic, because the obvious test does not
    /// work. Comparing a decimal string with the double's own shortest round trip always
    /// succeeds — .NET, like JavaScript, prints the shortest decimal that reads back as the
    /// same double — so <c>"0.1"</c> would be reported as exact when the entire point is that
    /// it is not.</para>
    ///
    /// <para>A rational is representable exactly when, in lowest terms, its denominator is a
    /// power of two and its numerator fits in 53 bits. That is what this computes.</para>
    /// </summary>
    public static bool IsExact(string decimalLiteral)
    {
        string text = decimalLiteral.Trim();
        if (text.Length == 0) return false;

        bool negative = text[0] is '+' or '-';
        if (negative) text = text[1..];

        string whole, fraction;
        int dot = text.IndexOf('.');
        if (dot < 0) { whole = text; fraction = ""; }
        else { whole = text[..dot]; fraction = text[(dot + 1)..]; }

        if (whole.Length + fraction.Length == 0) return false;
        if (!whole.All(char.IsAsciiDigit) || !fraction.All(char.IsAsciiDigit)) return false;

        var numerator = BigInteger.Parse((whole.Length == 0 ? "0" : whole) + fraction,
            CultureInfo.InvariantCulture);
        if (numerator.IsZero) return true;

        var denominator = BigInteger.Pow(10, fraction.Length);
        var divisor = BigInteger.GreatestCommonDivisor(numerator, denominator);
        numerator /= divisor;
        denominator /= divisor;

        // A power of two has exactly one bit set.
        if ((denominator & (denominator - 1)) != 0) return false;

        var significand = BigInteger.Abs(numerator);
        while (significand.IsEven) significand >>= 1;
        return significand < BigInteger.One << 53;
    }

    // -----------------------------------------------------------------------------------
    // Summation
    // -----------------------------------------------------------------------------------

    /// <summary>Add them up left to right. The error can grow as the number of terms.</summary>
    public static double SumNaive(ReadOnlySpan<double> values)
    {
        double total = 0;
        foreach (double value in values) total += value;
        return total;
    }

    /// <summary>
    /// Kahan compensated summation: keep a running estimate of what the last addition lost and
    /// feed it back.
    ///
    /// <para>Six lines, and it turns an error that grows with the number of terms into one that
    /// barely grows at all. It has one real weakness, which <see cref="SumNeumaier"/> fixes and
    /// the test suite demonstrates: when a term dwarfs the running total, the compensation is
    /// computed from the wrong one of the two and is lost.</para>
    /// </summary>
    public static double SumKahan(ReadOnlySpan<double> values)
    {
        double total = 0;
        double compensation = 0;
        foreach (double value in values)
        {
            double adjusted = value - compensation;
            double next = total + adjusted;
            // The parenthesisation is the algorithm. Removing the brackets lets the compiler
            // cancel the terms algebraically and the compensation becomes exactly zero.
            compensation = next - total - adjusted;
            total = next;
        }
        return total;
    }

    /// <summary>
    /// Neumaier's variant: decide which of the two numbers is larger before compensating.
    ///
    /// <para>The fix is one comparison. Kahan's version assumes the running total is the larger
    /// of the two, which is true until a single enormous term arrives; Neumaier's checks, and so
    /// survives <c>[1, 1e100, 1, -1e100]</c> — where Kahan returns 0 and the answer is 2.</para>
    /// </summary>
    public static double SumNeumaier(ReadOnlySpan<double> values)
    {
        double total = 0;
        double compensation = 0;
        foreach (double value in values)
        {
            double next = total + value;
            compensation += Math.Abs(total) >= Math.Abs(value)
                ? total - next + value
                : value - next + total;
            total = next;
        }
        return total + compensation;
    }

    /// <summary>
    /// Pairwise summation: split in half, add each half, add the two.
    ///
    /// <para>No compensation, no extra arithmetic per term, and the error grows as log n instead
    /// of n — because the recursion tree is log n deep and that is how many roundings any one
    /// term passes through. This is what a serious library's plain <c>sum</c> does.</para>
    /// </summary>
    public static double SumPairwise(ReadOnlySpan<double> values)
    {
        if (values.Length == 0) return 0;
        if (values.Length <= 16) return SumNaive(values); // Below the threshold, recursion costs more than it saves.
        int middle = values.Length / 2;
        return SumPairwise(values[..middle]) + SumPairwise(values[middle..]);
    }

    /// <summary>
    /// Sort by magnitude, then add. The folk remedy, and it is a real improvement and not a cure.
    ///
    /// <para>Adding small numbers first keeps them from being swallowed by a large running
    /// total. It costs a sort — n log n against n — and it still loses to compensated summation
    /// on the hard cases, which is worth knowing before paying for it.</para>
    /// </summary>
    public static double SumSorted(ReadOnlySpan<double> values)
    {
        double[] copy = values.ToArray();
        Array.Sort(copy, (a, b) => Math.Abs(a).CompareTo(Math.Abs(b)));
        return SumNaive(copy);
    }

    /// <summary>The summation methods by name, for the comparison table.</summary>
    public static readonly IReadOnlyDictionary<string, Func<double[], double>> Summations =
        new Dictionary<string, Func<double[], double>>
        {
            ["naive"] = values => SumNaive(values),
            ["kahan"] = values => SumKahan(values),
            ["neumaier"] = values => SumNeumaier(values),
            ["pairwise"] = values => SumPairwise(values),
            ["sorted"] = values => SumSorted(values),
        };

    // -----------------------------------------------------------------------------------
    // Error measures
    // -----------------------------------------------------------------------------------

    /// <summary>
    /// How many significant decimal digits a subtraction destroys.
    ///
    /// <para>Subtracting two nearly equal numbers is the one operation that can turn a tiny
    /// relative error into an enormous one. The result is exact — IEEE subtraction is correctly
    /// rounded — and the <em>inputs</em>' existing errors become relatively huge once the
    /// leading digits cancel. This counts the digits lost.</para>
    /// </summary>
    public static double DigitsLostSubtracting(double a, double b)
    {
        if (a == b) return double.PositiveInfinity;
        double scale = Math.Max(Math.Abs(a), Math.Abs(b));
        if (scale == 0) return 0;
        return Math.Max(0, Math.Log10(scale / Math.Abs(a - b)));
    }

    /// <summary>Relative error, which is almost always the one that matters.</summary>
    public static double RelativeError(double computed, double exact) =>
        exact == 0 ? Math.Abs(computed) : Math.Abs((computed - exact) / exact);

    /// <summary>How many decimal digits of a computed value are right.</summary>
    public static double CorrectDigits(double computed, double exact)
    {
        double relative = RelativeError(computed, exact);
        if (relative == 0) return 17; // Everything a double carries.
        return Math.Max(0, -Math.Log10(relative));
    }

    // -----------------------------------------------------------------------------------
    // Rearrangements that save a calculation
    // -----------------------------------------------------------------------------------

    /// <summary>
    /// The quadratic formula as everyone learns it. Roots in ascending order.
    ///
    /// <para>The order is part of the contract rather than an accident. The two functions here
    /// are meant to be compared, and if one returned (small, large) while the other returned
    /// (large, small), every comparison between them would silently pair the ruined root with
    /// the healthy one. The TypeScript version of this module did exactly that, and the test
    /// that caught it looked at first like a failure of the arithmetic.</para>
    /// </summary>
    public static (double Lower, double Upper) QuadraticNaive(double a, double b, double c)
    {
        double discriminant = Math.Sqrt(b * b - 4 * a * c);
        return Ascending((-b + discriminant) / (2 * a), (-b - discriminant) / (2 * a));
    }

    /// <summary>
    /// The same roots, rearranged so neither subtraction cancels.
    ///
    /// <para>When b is large and 4ac is small, one of the two numerators in the textbook formula
    /// is a difference of nearly equal numbers and loses most of its digits. The fix: compute
    /// the root whose numerator <em>adds</em>, then get the other from the fact that the roots
    /// multiply to c/a. No extra work, no loss.</para>
    /// </summary>
    public static (double Lower, double Upper) QuadraticStable(double a, double b, double c)
    {
        double discriminant = Math.Sqrt(b * b - 4 * a * c);
        double safe = (-b - Math.Sign(b) * discriminant) / 2;
        return Ascending(safe / a, c / safe);
    }

    [MethodImpl(MethodImplOptions.AggressiveInlining)]
    private static (double Lower, double Upper) Ascending(double first, double second) =>
        first <= second ? (first, second) : (second, first);

    /// <summary>
    /// Variance in one pass, by accumulating the sum and the sum of squares.
    ///
    /// <para>The classic numerical disaster. It is algebraically correct and subtracts two large
    /// nearly equal numbers at the end, so for data with a large mean and a small spread it
    /// loses every digit — and can return a negative variance, which is impossible.</para>
    /// </summary>
    public static double VarianceOnePass(ReadOnlySpan<double> values)
    {
        double sum = 0;
        double sumOfSquares = 0;
        foreach (double value in values)
        {
            sum += value;
            sumOfSquares += value * value;
        }
        int n = values.Length;
        return (sumOfSquares - sum * sum / n) / n;
    }

    /// <summary>Two passes: find the mean, then the spread about it. Costs a second pass and is correct.</summary>
    public static double VarianceTwoPass(ReadOnlySpan<double> values)
    {
        int n = values.Length;
        double mean = SumNeumaier(values) / n;
        double total = 0;
        foreach (double value in values) total += (value - mean) * (value - mean);
        return total / n;
    }

    /// <summary>
    /// Welford's online algorithm: one pass, numerically sound, and it never needs the data twice.
    ///
    /// <para>The right answer when the data arrives as a stream. It updates the mean and the
    /// sum of squared deviations together, so nothing large is ever subtracted from anything
    /// large, and it needs no second pass.</para>
    /// </summary>
    public static double VarianceWelford(ReadOnlySpan<double> values)
    {
        double mean = 0;
        double sumOfSquaredDeviations = 0;
        int count = 0;
        foreach (double value in values)
        {
            count += 1;
            double delta = value - mean;
            mean += delta / count;
            sumOfSquaredDeviations += delta * (value - mean);
        }
        return count == 0 ? double.NaN : sumOfSquaredDeviations / count;
    }
}
