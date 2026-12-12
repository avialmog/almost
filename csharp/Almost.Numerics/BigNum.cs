using System.Numerics;

namespace Almost.Numerics;

public sealed class BigNumException(string message) : Exception(message);

/// <param name="Worst">The largest distance any coefficient fell from an integer.</param>
/// <param name="Exact">True while that distance is under a half, so rounding recovers the truth.</param>
public readonly record struct RoundingMargin(double Worst, bool Exact);

/// <param name="Long">Digit products for schoolbook multiplication.</param>
/// <param name="Transform">Butterflies plus the pointwise product and the carry pass.</param>
public readonly record struct MultiplicationCost(double Long, double Transform);

/// <summary>
/// Multiplying enormous numbers with the Fourier transform.
///
/// <para>This is the application that most surprises people, because nothing about multiplication
/// suggests frequencies. The link is one observation: the digits of a number are the coefficients
/// of a polynomial in the base, and multiplying polynomials is convolution, and convolution is
/// multiplication in the frequency domain. So three transforms multiply two million-digit numbers
/// in n log n time, where long multiplication takes n².</para>
///
/// <para>This is not a curiosity. It is how large-integer arithmetic is actually done — in the
/// libraries behind cryptography, in computations of π to billions of digits — and the crossover
/// where it starts beating schoolbook multiplication is in the low hundreds of digits.</para>
///
/// <para>It also comes with a failure mode that is instructive in its own right. The transform is
/// done in floating point, and the exact answer is an integer, so the result has to be rounded. If
/// the numbers are large enough that a coefficient exceeds what a double can hold exactly, the
/// rounding lands on the wrong integer and the product is silently, slightly wrong.
/// <see cref="SafeDigits"/> computes where that line is, and the test suite crosses it
/// deliberately.</para>
///
/// <para>.NET has <see cref="BigInteger"/> built in, which makes this module look redundant and is
/// the reason it is worth having: <see cref="BigInteger"/> is the independent check. Every product
/// here is verified against it, so the transform's answer is confirmed against an implementation
/// that shares none of its arithmetic.</para>
/// </summary>
public static class BigNum
{
    /// <summary>
    /// Split a decimal string into digits of the given base, least significant first.
    ///
    /// <para>Little-endian because that is the order the arithmetic wants: digit i has weight
    /// base^i, and a carry propagates upwards. Printing is the only operation that prefers the other
    /// order.</para>
    /// </summary>
    public static int[] ToDigits(string decimalText, int base_ = 10)
    {
        if (decimalText.Length == 0 || !decimalText.All(char.IsAsciiDigit))
            throw new BigNumException("expected a string of decimal digits");
        if (base_ == 10)
            return decimalText.Reverse().Select(character => character - '0').ToArray();

        // For a larger base, convert through BigInteger. The base is a power of ten in practice,
        // so this is a regrouping rather than a real base conversion.
        BigInteger value = BigInteger.Parse(decimalText);
        var big = new BigInteger(base_);
        var digits = new List<int>();
        while (value > 0)
        {
            digits.Add((int)(value % big));
            value /= big;
        }
        return digits.Count > 0 ? digits.ToArray() : [0];
    }

    public static string FromDigits(IReadOnlyList<int> digits, int base_ = 10)
    {
        var trimmed = digits.ToList();
        while (trimmed.Count > 1 && trimmed[^1] == 0) trimmed.RemoveAt(trimmed.Count - 1);
        trimmed.Reverse();
        if (base_ == 10) return string.Concat(trimmed);

        int width = (base_ - 1).ToString().Length;
        return string.Concat(trimmed.Select((digit, i) =>
            i == 0 ? digit.ToString() : digit.ToString().PadLeft(width, '0')));
    }

    /// <summary>
    /// Long multiplication, the way it is taught. n² digit products.
    ///
    /// <para>The reference implementation, and the thing to beat. It is also the faster choice for
    /// small numbers, which is why a real library keeps both and switches on size.</para>
    /// </summary>
    public static int[] MultiplyLong(IReadOnlyList<int> a, IReadOnlyList<int> b, int base_ = 10)
    {
        var output = new int[a.Count + b.Count];
        for (int i = 0; i < a.Count; i++)
        {
            int carry = 0;
            for (int j = 0; j < b.Count; j++)
            {
                int total = output[i + j] + a[i] * b[j] + carry;
                output[i + j] = total % base_;
                carry = total / base_;
            }
            int k = i + b.Count;
            while (carry > 0)
            {
                int total = output[k] + carry;
                output[k] = total % base_;
                carry = total / base_;
                k += 1;
            }
        }
        return Trim(output);
    }

    private static int[] Trim(int[] digits)
    {
        int length = digits.Length;
        while (length > 1 && digits[length - 1] == 0) length -= 1;
        return digits[..length];
    }

    /// <summary>
    /// How many digits of the given base can be multiplied before the floating-point convolution
    /// stops being exactly roundable.
    ///
    /// <para>The argument, which is worth following because it is the only thing standing between
    /// this code and a wrong answer: each convolution coefficient is a sum of up to n products of
    /// digits, each at most (base-1)², so the largest coefficient is bounded by n·(base-1)². The
    /// transform's own rounding error is roughly that magnitude times the machine epsilon times a
    /// factor for the log n levels of butterflies. For the final rounding to land on the right
    /// integer, the total error must stay below a half. Solving for n gives the limit below, with a
    /// safety factor of four because the bound is approximate.</para>
    ///
    /// <para>The useful consequence: base 10 is safe to hundreds of millions of digits, and base
    /// 10,000 — four digits packed per coefficient, four times less work — is safe only to a few
    /// thousand. A faster base is a smaller safe size, and a library that packs aggressively must
    /// either check or split the problem.</para>
    ///
    /// <para>Note <c>Float.Epsilon</c> rather than <c>double.Epsilon</c>: in .NET the latter is the
    /// smallest subnormal, not the machine epsilon, and using it here would put the limit out by
    /// 10^292 and quietly disable the check. That trap is documented in <see cref="Float"/>.</para>
    /// </summary>
    public static int SafeDigits(int base_)
    {
        double maxCoefficient = Math.Pow(base_ - 1, 2);
        // error ≈ maxCoefficient · n · log2(n) · ε, required < 0.5, with a factor of 4 in hand.
        // Solved by iteration, since n appears inside its own logarithm.
        long n = 2;
        while (n < 1L << 30)
        {
            double error = maxCoefficient * n * Math.Log2(n) * Float.Epsilon * 4;
            if (error > 0.5) return (int)Math.Max(1, n / 2);
            n *= 2;
        }
        return 1 << 30;
    }

    /// <summary>
    /// Multiplication by FFT.
    ///
    /// <para>Pad both digit arrays to a power of two at least as long as the product, transform
    /// both, multiply the spectra pointwise, transform back, round, and carry. The rounding step is
    /// where the exactness is recovered: the true coefficients are integers, so as long as the error
    /// is under a half, rounding returns the exact value, and the answer is exactly right rather
    /// than approximately right.</para>
    ///
    /// <para><paramref name="checkExactness"/> defaults to true and throws when the inputs are too
    /// long for the base. That is a deliberate choice over returning a possibly-wrong product — the
    /// failure is silent otherwise, and a silently wrong multiplication is the worst kind of bug in
    /// a numeric library.</para>
    /// </summary>
    public static int[] MultiplyByFft(IReadOnlyList<int> a, IReadOnlyList<int> b, int base_ = 10,
        bool checkExactness = true)
    {
        int needed = a.Count + b.Count;
        int size = 1;
        while (size < needed) size *= 2;

        if (checkExactness)
        {
            int limit = SafeDigits(base_);
            if (size > limit)
            {
                throw new BigNumException(
                    $"base {base_} is exactly roundable only up to {limit} coefficients; this "
                    + $"product needs {size}. Use a smaller base, or split the multiplication.");
            }
        }

        double[] raw = Fft.Convolve(Pad(a, size), Pad(b, size));

        // Round to the integers the convolution is really made of, then carry.
        var output = new long[raw.Length];
        for (int i = 0; i < raw.Length; i++) output[i] = (long)Math.Round(raw[i]);

        var digits = new List<int>();
        long carry = 0;
        for (int i = 0; i < output.Length; i++)
        {
            long total = output[i] + carry;
            digits.Add((int)((total % base_ + base_) % base_));
            carry = (long)Math.Floor((double)total / base_);
        }
        while (carry > 0)
        {
            digits.Add((int)(carry % base_));
            carry /= base_;
        }
        return Trim(digits.ToArray());
    }

    private static double[] Pad(IReadOnlyList<int> digits, int size)
    {
        var padded = new double[size];
        for (int i = 0; i < digits.Count; i++) padded[i] = digits[i];
        return padded;
    }

    /// <summary>
    /// The worst rounding distance in a transform-based product: how close it came to being wrong.
    ///
    /// <para>The number to look at before trusting a packed base. It is the margin, not the answer:
    /// 1e-9 means the method is comfortable, 0.4 means the next slightly larger problem is wrong.
    /// </para>
    /// </summary>
    public static RoundingMargin Margin(IReadOnlyList<int> a, IReadOnlyList<int> b)
    {
        int needed = a.Count + b.Count;
        int size = 1;
        while (size < needed) size *= 2;
        double[] raw = Fft.Convolve(Pad(a, size), Pad(b, size));
        double worst = raw.Max(value => Math.Abs(value - Math.Round(value)));
        return new RoundingMargin(worst, worst < 0.5);
    }

    /// <summary>Multiply two decimal strings with the transform, and return a decimal string.</summary>
    public static string MultiplyDecimalStrings(string a, string b, int base_ = 10) =>
        FromDigits(MultiplyByFft(ToDigits(a, base_), ToDigits(b, base_), base_), base_);

    /// <summary>
    /// Polynomial multiplication, which is the same operation with the carrying removed.
    ///
    /// <para>Worth exposing separately because it is the honest shape of the algorithm:
    /// convolution multiplies polynomials, and integers are polynomials in the base plus a carry
    /// pass. Signal processing uses the first half and never needs the second.</para>
    /// </summary>
    public static double[] MultiplyPolynomials(IReadOnlyList<double> a, IReadOnlyList<double> b)
    {
        int needed = a.Count + b.Count - 1;
        int size = 1;
        while (size < needed) size *= 2;

        var padA = new double[size];
        var padB = new double[size];
        for (int i = 0; i < a.Count; i++) padA[i] = a[i];
        for (int i = 0; i < b.Count; i++) padB[i] = b[i];

        double[] product = Fft.Convolve(padA, padB);
        return product[..needed];
    }

    /// <summary>The operation counts for the two methods, for the lesson's crossover chart.</summary>
    public static MultiplicationCost Cost(int digits)
    {
        int size = 1;
        while (size < 2 * digits) size *= 2;
        // Three transforms of n log n butterflies, plus the pointwise product and the carry pass.
        return new MultiplicationCost((double)digits * digits, 3 * size * Math.Log2(size) + size);
    }
}
