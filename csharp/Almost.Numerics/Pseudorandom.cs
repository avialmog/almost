using System.Numerics;

namespace Almost.Numerics;

/// <summary>A generator or a draw was asked for that cannot be made.</summary>
public sealed class RandomException(string message) : Exception(message);

/// <param name="Multiplier">The <c>a</c> in x' = (a·x + c) mod m.</param>
public readonly record struct LcgParameters(long Multiplier, long Increment, long Modulus);

/// <summary>
/// A linear congruential generator: x' = (a·x + c) mod m.
///
/// <para>The multiplication is the hazard — a·x for the ANSI C multiplier and x near 2^31 is
/// about 2^61, past where a <c>double</c> counts integers one at a time. Here it is done in
/// <see cref="BigInteger"/>, which is slower and correct; the alternative is a generator that
/// silently produces a different sequence from the one its constants name, which would make every
/// measurement in the lesson a measurement of a typo.</para>
/// </summary>
public sealed class Lcg
{
    private BigInteger _state;
    private readonly BigInteger _a;
    private readonly BigInteger _c;
    private readonly BigInteger _m;

    public Lcg(LcgParameters parameters, long seed)
    {
        if (parameters.Modulus <= 0) throw new RandomException("the modulus must be positive");
        if (seed < 0) throw new RandomException("the seed must be a whole number");
        Modulus = parameters.Modulus;
        _state = seed % parameters.Modulus;
        _a = parameters.Multiplier;
        _c = parameters.Increment;
        _m = parameters.Modulus;
    }

    /// <summary>The exclusive upper bound of <see cref="Next"/>.</summary>
    public long Modulus { get; }

    public long Next()
    {
        _state = (_a * _state + _c) % _m;
        return (long)_state;
    }
}

/// <summary>
/// Pseudorandom numbers: periods, bias, and the two-line shuffle that is wrong.
///
/// <para>Everything here is deterministic. That is not a limitation of the teaching material, it
/// is the point: a bug that depends on the stream cannot be reproduced, and a test that depends
/// on the stream cannot be trusted.</para>
///
/// <para>The failures worth learning are not "the numbers look non-random". They are a generator
/// with excellent one-dimensional statistics whose triples lie on fifteen planes; a uniform
/// generator turned non-uniform by the <c>%</c> that maps it into a range; and a shuffle that
/// visits every element and still cannot produce every permutation. None of the three shows up in
/// a histogram. All three show up in a count.</para>
///
/// <para>Named <c>Pseudorandom</c> rather than <c>Random</c> on purpose. A type called
/// <c>Almost.Numerics.Random</c> would win name resolution over <see cref="System.Random"/>
/// inside this namespace and lose it outside, so the same source line would mean two different
/// things depending on where it sat — which is a worse bug than anything this file documents.</para>
/// </summary>
public static class Pseudorandom
{
    /// <summary>
    /// RANDU: IBM's generator for the System/360, and a decade of invalidated science.
    ///
    /// <para>Its one-dimensional statistics are fine. Its triples satisfy
    /// x[n+2] = 6·x[n+1] − 9·x[n] exactly, modulo m — an identity, not a tendency — so every point
    /// of the sequence in three dimensions lies on one of fifteen parallel planes.</para>
    /// </summary>
    public static readonly LcgParameters Randu = new(65539, 0, 1L << 31);

    /// <summary>The ANSI C / glibc <c>rand</c> parameters. Respectable, with notoriously weak low bits.</summary>
    public static readonly LcgParameters AnsiC = new(1103515245, 12345, 1L << 31);

    /// <summary>Park–Miller, the "minimal standard": a = 16807, m = 2^31 − 1, c = 0.</summary>
    public static readonly LcgParameters ParkMiller = new(16807, 0, (1L << 31) - 1);

    /// <summary>A deliberately tiny generator, so its whole period can be walked in a test.</summary>
    public static readonly LcgParameters Toy = new(5, 3, 16);

    /// <summary>
    /// Walk a generator until its state repeats, up to <paramref name="limit"/> steps.
    ///
    /// <para>Only usable on small moduli — which is why <see cref="Toy"/> exists. A full-period
    /// 2^31 generator cannot be walked in a test, and the point of the toy is that the thing you
    /// cannot measure at scale is the same thing.</para>
    /// </summary>
    public static int MeasurePeriod(LcgParameters parameters, long seed, int limit = 1_000_000)
    {
        Lcg generator = new(parameters, seed);
        Dictionary<long, int> seen = [];
        for (int step = 0; step < limit; step++)
        {
            long value = generator.Next();
            if (seen.TryGetValue(value, out int earlier)) return step - earlier;
            seen[value] = step;
        }
        return limit;
    }

    /// <summary>
    /// RANDU's spectral failure as an exact identity rather than a picture.
    ///
    /// <para>Returns (x2 − 6·x1 + 9·x0) mod 2^31, which for RANDU is exactly zero for every
    /// triple. Asserting that is stronger and shorter than counting planes in a scatter plot.</para>
    /// </summary>
    public static long RanduResidue(long x0, long x1, long x2)
    {
        BigInteger m = BigInteger.One << 31;
        BigInteger value = (new BigInteger(x2) - 6 * x1 + 9 * x0) % m;
        return (long)(((value % m) + m) % m);
    }

    /// <summary>
    /// The obvious way to get a number in [0, n): take the remainder. It is not uniform.
    ///
    /// <para>If the modulus m is not a multiple of n, the values 0 … (m mod n − 1) are each
    /// reachable from one more raw value than the rest.</para>
    /// </summary>
    public static long BoundedByModulo(Lcg generator, long bound)
    {
        if (bound <= 0) throw new RandomException("the bound must be positive");
        return generator.Next() % bound;
    }

    /// <summary>Rejection sampling: discard the raw values in the short tail, so every output is equally likely.</summary>
    public static long BoundedByRejection(Lcg generator, long bound)
    {
        if (bound <= 0) throw new RandomException("the bound must be positive");
        long limit = generator.Modulus - generator.Modulus % bound;
        while (true)
        {
            long value = generator.Next();
            if (value < limit) return value % bound;
        }
    }

    /// <summary>
    /// The shuffle people write from memory: for each position, swap it with <em>any</em> position.
    ///
    /// <para>It looks symmetric, it touches every element, and it is wrong. n swaps with n choices
    /// each is one of n^n equally likely paths; the number of permutations is n!, which does not
    /// divide n^n for n &gt; 2.</para>
    /// </summary>
    public static T[] NaiveShuffle<T>(IReadOnlyList<T> items, Lcg generator)
    {
        T[] result = [.. items];
        for (int i = 0; i < result.Length; i++)
        {
            long j = BoundedByRejection(generator, result.Length);
            (result[i], result[j]) = (result[j], result[i]);
        }
        return result;
    }

    /// <summary>
    /// Fisher–Yates: walk from the end, swapping each position with one at or before it.
    ///
    /// <para>The difference from the naive version is the upper bound of the draw, and it is the
    /// difference between a uniform shuffle and a biased one: here the number of paths is n!, one
    /// per permutation.</para>
    /// </summary>
    public static T[] FisherYates<T>(IReadOnlyList<T> items, Lcg generator)
    {
        T[] result = [.. items];
        for (int i = result.Length - 1; i > 0; i--)
        {
            long j = BoundedByRejection(generator, i + 1);
            (result[i], result[j]) = (result[j], result[i]);
        }
        return result;
    }

    /// <summary>Count how often each permutation appears over <paramref name="trials"/> shuffles.</summary>
    public static Dictionary<string, int> PermutationCounts(
        IReadOnlyList<string> items,
        Func<IReadOnlyList<string>, Lcg, string[]> shuffle,
        Lcg generator,
        int trials)
    {
        Dictionary<string, int> counts = [];
        for (int trial = 0; trial < trials; trial++)
        {
            string key = string.Concat(shuffle(items, generator));
            counts[key] = counts.GetValueOrDefault(key) + 1;
        }
        return counts;
    }

    /// <summary>
    /// The chi-square statistic of observed counts against a uniform expectation.
    ///
    /// <para>Reported rather than compared to a table, because the lesson is about the size of the
    /// number: a fair shuffle of four items over 120,000 trials gives a statistic in the tens, and
    /// the naive shuffle gives thousands. No critical value is needed to tell those apart.</para>
    /// </summary>
    public static double ChiSquare(IEnumerable<int> counts, int categories, int trials)
    {
        double expected = (double)trials / categories;
        double statistic = 0;
        int seen = 0;
        foreach (int observed in counts)
        {
            statistic += Math.Pow(observed - expected, 2) / expected;
            seen++;
        }
        return statistic + (categories - seen) * expected;
    }

    /// <summary>
    /// Box–Muller: two uniforms in, two independent standard normals out.
    ///
    /// <para>The failure mode is log(0). A uniform on [0, 1) includes 0, and a generator with a
    /// zero increment does return a raw 0 — once in a couple of billion draws, which is once a
    /// week in production and never in a test. So u1 must come from (0, 1], and this throws rather
    /// than returning an infinity.</para>
    /// </summary>
    public static (double First, double Second) BoxMuller(double u1, double u2)
    {
        if (u1 <= 0 || u1 > 1) throw new RandomException("u1 must be in (0, 1]");
        if (u2 < 0 || u2 >= 1) throw new RandomException("u2 must be in [0, 1)");
        double radius = Math.Sqrt(-2 * Math.Log(u1));
        double angle = 2 * Math.PI * u2;
        return (radius * Math.Cos(angle), radius * Math.Sin(angle));
    }

    /// <summary>A stream of standard normals from a generator, via Box–Muller.</summary>
    public static double[] Normals(Lcg generator, int count)
    {
        List<double> output = new(count);
        while (output.Count < count)
        {
            // (0, 1] rather than [0, 1): the +1 is the guard described on BoxMuller.
            double u1 = Math.Min(1.0, (generator.Next() + 1.0) / generator.Modulus);
            double u2 = (double)generator.Next() / generator.Modulus;
            (double a, double b) = BoxMuller(u1, u2);
            output.Add(a);
            if (output.Count < count) output.Add(b);
        }
        return [.. output];
    }
}
