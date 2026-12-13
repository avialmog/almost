using System.Numerics;

namespace Almost.Numerics;

/// <summary>
/// Primes and modular arithmetic, where this language is the one that gets it right.
/// </summary>
/// <remarks>
/// The TypeScript module is mostly about a failure that does not happen here. There, modular
/// multiplication is <c>a * b % m</c> in doubles, exact only while the product stays under 2^53,
/// so the most-used modulus in computing — 10^9 + 7 — gives the wrong residue with no warning.
///
/// In C# the same textbook routine runs in <c>long</c>, where a product is exact to 2^63. The bound
/// moves from 94,906,265 to 3,037,000,499 — thirty-two times further — and 10^9 + 7 is comfortably
/// inside it. Measured: <c>ModPow(2, p − 1, p)</c> is 1, as Fermat's little theorem says, where the
/// JavaScript version returns 486,134,763.
///
/// So the port's finding is the inverse of the original's: identical code, correct here and wrong
/// there, and nothing in the source says which. A reader porting the other way — C# to JavaScript —
/// carries a routine that was right for twenty years into a language where it is not.
///
/// What does not change is the mathematics. Fermat's test is still not a proof, the Carmichael
/// numbers still pass it for every coprime base, and the Miller–Rabin witness ladder is still a
/// proof only below a bound that has to be stated.
/// </remarks>
public class PrimeException : Exception
{
    public PrimeException(string message) : base(message) { }
}

public static class Primes
{
    /// <summary>
    /// The largest modulus for which <c>a * b % m</c> is guaranteed exact in <c>long</c>:
    /// ⌊√(2^63 − 1)⌋ = 3,037,000,499.
    /// </summary>
    public const long ExactModulusLimit = 3_037_000_499L;

    /// <summary>The same bound in the TypeScript port, for comparison: ⌊√(2^53)⌋.</summary>
    public const long JavaScriptModulusLimit = 94_906_265L;

    /// <summary>Modular exponentiation the way every textbook writes it, in long.</summary>
    public static long ModPow(long value, long exponent, long modulus)
    {
        if (modulus < 1) throw new PrimeException("the modulus must be a positive integer");
        if (exponent < 0) throw new PrimeException("a negative exponent needs a modular inverse");
        long result = 1;
        var b = value % modulus;
        if (b < 0) b += modulus;
        var e = exponent;
        while (e > 0)
        {
            if (e % 2 == 1) result = result * b % modulus;
            b = b * b % modulus;
            e /= 2;
        }
        return result;
    }

    /// <summary>The same in BigInteger, which has no bound at all.</summary>
    public static BigInteger ModPowExact(BigInteger value, BigInteger exponent, BigInteger modulus)
    {
        if (modulus < 1) throw new PrimeException("the modulus must be a positive integer");
        if (exponent < 0) throw new PrimeException("a negative exponent needs a modular inverse");
        return BigInteger.ModPow(((value % modulus) + modulus) % modulus, exponent, modulus);
    }

    /// <summary>Whether the long route and the exact route agree for one triple.</summary>
    public static bool ModPowAgrees(long value, long exponent, long modulus) =>
        ModPow(value, exponent, modulus) == (long)ModPowExact(value, exponent, modulus);

    /// <summary>
    /// Modular multiplication the way the TypeScript port has to do it, in doubles.
    /// </summary>
    /// <remarks>
    /// Kept so the test can show the divergence rather than describe it: this is the same algorithm
    /// as <see cref="ModPow"/> with <c>double</c> in place of <c>long</c>, and it reproduces the
    /// JavaScript answer exactly, wrong residue and all.
    /// </remarks>
    public static double ModPowInDoubles(double value, double exponent, double modulus)
    {
        double result = 1;
        var b = value % modulus;
        var e = exponent;
        while (e > 0)
        {
            if (e % 2 == 1) result = result * b % modulus;
            b = b * b % modulus;
            e = Math.Floor(e / 2);
        }
        return result;
    }

    public static BigInteger Gcd(BigInteger a, BigInteger b) => BigInteger.GreatestCommonDivisor(a, b);

    /// <summary>g = gcd(a, b) with the x and y of Bézout's identity.</summary>
    public static (BigInteger G, BigInteger X, BigInteger Y) ExtendedGcd(BigInteger a, BigInteger b)
    {
        BigInteger oldR = a, r = b;
        BigInteger oldX = 1, x = 0;
        BigInteger oldY = 0, y = 1;
        while (r != 0)
        {
            var quotient = BigInteger.Divide(oldR, r);
            (oldR, r) = (r, oldR - quotient * r);
            (oldX, x) = (x, oldX - quotient * x);
            (oldY, y) = (y, oldY - quotient * y);
        }
        return (oldR, oldX, oldY);
    }

    /// <summary>The modular inverse, or a thrown exception where there is not one.</summary>
    public static BigInteger ModInverse(BigInteger a, BigInteger modulus)
    {
        if (modulus < 2) throw new PrimeException("the modulus must be at least two");
        var (g, x, _) = ExtendedGcd(((a % modulus) + modulus) % modulus, modulus);
        if (g != 1) throw new PrimeException($"{a} has no inverse modulo {modulus}");
        return ((x % modulus) + modulus) % modulus;
    }

    /* ---------------------------------------------------------------------------------------
     * Finding primes
     * ------------------------------------------------------------------------------------ */

    /// <summary>The sieve of Eratosthenes. One byte per candidate, which is its real limit.</summary>
    public static List<int> Sieve(int limit)
    {
        if (limit < 0) throw new PrimeException("the limit must be non-negative");
        if (limit > 50_000_000) throw new PrimeException("that sieve would want more memory than this should take");
        var composite = new bool[Math.Max(limit + 1, 1)];
        var primes = new List<int>();
        for (var n = 2; n <= limit; n += 1)
        {
            if (composite[n]) continue;
            primes.Add(n);
            for (long m = (long)n * n; m <= limit; m += n) composite[m] = true;
        }
        return primes;
    }

    public static int CountBySieve(int limit) => Sieve(limit).Count;

    public static int CountByTrialDivision(int limit)
    {
        var count = 0;
        for (var n = 2; n <= limit; n += 1) if (IsPrimeByTrialDivision(n)) count += 1;
        return count;
    }

    /// <summary>Trial division to √n, which is a proof and is also the slow way.</summary>
    public static bool IsPrimeByTrialDivision(long n)
    {
        if (n < 2) return false;
        if (n % 2 == 0) return n == 2;
        for (long d = 3; d * d <= n; d += 2) if (n % d == 0) return false;
        return true;
    }

    /* ---------------------------------------------------------------------------------------
     * The tests that are not proofs
     * ------------------------------------------------------------------------------------ */

    /// <summary>Fermat's test, which every prime passes and some composites pass too.</summary>
    public static bool FermatTest(BigInteger n, BigInteger baseValue)
    {
        if (n < 2) return false;
        if (Gcd(baseValue, n) != 1) return false;
        return ModPowExact(baseValue, n - 1, n) == 1;
    }

    /// <summary>The composites that pass Fermat's test for a base — 341 first, for base two.</summary>
    public static List<int> FermatPseudoprimes(int limit, int baseValue = 2)
    {
        var found = new List<int>();
        for (var n = 3; n < limit; n += 2)
        {
            if (IsPrimeByTrialDivision(n)) continue;
            if (FermatTest(n, baseValue)) found.Add(n);
        }
        return found;
    }

    /// <summary>Composites that pass Fermat's test for every base coprime to them.</summary>
    public static List<int> CarmichaelNumbers(int limit)
    {
        var found = new List<int>();
        for (var n = 3; n < limit; n += 2)
        {
            if (IsPrimeByTrialDivision(n)) continue;
            var all = true;
            for (var a = 2; a < n && all; a += 1)
            {
                if (Gcd(a, n) != 1) continue;
                if (ModPowExact(a, n - 1, n) != 1) all = false;
            }
            if (all) found.Add(n);
        }
        return found;
    }

    /// <summary>Miller–Rabin: Fermat's test plus the square-root-of-one condition.</summary>
    public static bool MillerRabin(BigInteger n, IReadOnlyList<BigInteger> bases)
    {
        if (n < 2) return false;
        if (n % 2 == 0) return n == 2;
        var d = n - 1;
        var r = 0;
        while (d % 2 == 0)
        {
            d /= 2;
            r += 1;
        }
        foreach (var a in bases)
        {
            if (a % n == 0) continue;
            var x = ModPowExact(a, d, n);
            if (x == 1 || x == n - 1) continue;
            var witnessed = true;
            for (var i = 1; i < r; i += 1)
            {
                x = x * x % n;
                if (x == n - 1)
                {
                    witnessed = false;
                    break;
                }
            }
            if (witnessed) return false;
        }
        return true;
    }

    public readonly record struct LadderRung(IReadOnlyList<BigInteger> Bases, BigInteger Below, BigInteger SmallestSurvivor);

    /// <summary>The witness ladder: each rung's bases are a proof below its bound.</summary>
    public static readonly IReadOnlyList<LadderRung> WitnessLadder = new[]
    {
        new LadderRung(new BigInteger[] { 2 }, 2_047, 2_047),
        new LadderRung(new BigInteger[] { 2, 3 }, 1_373_653, 1_373_653),
        new LadderRung(new BigInteger[] { 2, 3, 5 }, 25_326_001, 25_326_001),
        new LadderRung(new BigInteger[] { 2, 3, 5, 7 }, 3_215_031_751, 3_215_031_751),
        new LadderRung(new BigInteger[] { 2, 3, 5, 7, 11 }, 2_152_302_898_747, 2_152_302_898_747),
        new LadderRung(new BigInteger[] { 2, 3, 5, 7, 11, 13 }, 3_474_749_660_383, 3_474_749_660_383),
        new LadderRung(new BigInteger[] { 2, 3, 5, 7, 11, 13, 17 }, 341_550_071_728_321, 341_550_071_728_321),
    };

    /// <summary>The first seven prime bases: a proof for everything below 3.4 × 10^14.</summary>
    public static readonly IReadOnlyList<BigInteger> DeterministicBases = new BigInteger[] { 2, 3, 5, 7, 11, 13, 17 };

    /// <summary>Primality, decided rather than estimated, below 341,550,071,728,321.</summary>
    public static bool IsPrime(BigInteger n)
    {
        if (n < 2) return false;
        foreach (var small in new BigInteger[] { 2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37 })
        {
            if (n == small) return true;
            if (n % small == 0) return false;
        }
        if (n >= 341_550_071_728_321)
        {
            throw new PrimeException("above 341550071728321 these bases are a probability, not a proof");
        }
        return MillerRabin(n, DeterministicBases);
    }

    /// <summary>The smallest ladder rung that proves primality for n, if any does.</summary>
    public static IReadOnlyList<BigInteger>? BasesNeededFor(BigInteger n)
    {
        foreach (var rung in WitnessLadder) if (n < rung.Below) return rung.Bases;
        return null;
    }
}
