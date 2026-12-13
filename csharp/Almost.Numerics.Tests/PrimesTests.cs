using System.Numerics;
using Xunit;

namespace Almost.Numerics.Tests;

public class PrimesTests
{
    [Fact]
    public void ModularMultiplicationIsExactThirtyTwoTimesFurtherThanInJavaScript()
    {
        // The bound is ⌊√(long.MaxValue)⌋ rather than ⌊√(2^53)⌋, because a long product is exact to
        // 2^63 where a double product is exact to 2^53.
        Assert.Equal(3_037_000_499L, Primes.ExactModulusLimit);
        Assert.Equal(94_906_265L, Primes.JavaScriptModulusLimit);
        Assert.True((BigInteger)Primes.ExactModulusLimit * Primes.ExactModulusLimit < long.MaxValue);
        Assert.False((BigInteger)(Primes.ExactModulusLimit + 1) * (Primes.ExactModulusLimit + 1) < long.MaxValue);
        Assert.Equal(32, (int)Math.Round((double)Primes.ExactModulusLimit / Primes.JavaScriptModulusLimit));
    }

    [Fact]
    public void AndTheSameTextbookRoutineIsRightHereAndWrongThere()
    {
        // The finding of the whole port, and it runs the other way from every other divergence in
        // this collection. 10^9 + 7 is the most widely used modulus in software; it is prime, so
        // Fermat's little theorem says 2^(p−1) ≡ 1. The long routine says 1. The identical algorithm
        // in doubles — which is all JavaScript has — says 486,134,763.
        Assert.True(Primes.IsPrime(1_000_000_007));
        Assert.Equal(1L, Primes.ModPow(2, 1_000_000_006, 1_000_000_007));
        Assert.Equal(486_134_763.0, Primes.ModPowInDoubles(2, 1_000_000_006, 1_000_000_007));
        Assert.Equal(BigInteger.One, Primes.ModPowExact(2, 1_000_000_006, 1_000_000_007));

        // Nothing in either source says which language it is safe in, and the C#-to-JavaScript
        // direction is the dangerous one: code that was correct for years stops being correct.
        Assert.True(Primes.ModPowAgrees(2, 1_000_000_006, 1_000_000_007));
        Assert.True(Primes.ModPowAgrees(3, 1001, 2_000_000_011));
    }

    [Fact]
    public void AndAboveItsOwnBoundTheGuaranteeStopsBeforeTheFailureStarts()
    {
        // The bound moved; it did not disappear — and the shape of the failure is the same shape the
        // TypeScript port found, which I did not expect to survive the change of type. My first test
        // here asserted that a modulus of 4,000,000,007 gives the wrong residue. It does not: it
        // gives 3,960,157,757, which is right.
        //
        // Measured properly: of the first thousand odd moduli above 3,037,000,499, not one is wrong.
        // Near 4e9 with a longer exponent, 74 of 100 are wrong. Near 9e9, all 100 are. A guarantee
        // is a claim about the worst case, and the place it stops is not the place the answers do.
        var wrongJustAbove = 0;
        for (var m = Primes.ExactModulusLimit + 1; m < Primes.ExactModulusLimit + 2001; m += 2)
        {
            if (!Primes.ModPowAgrees(3, 101, m)) wrongJustAbove += 1;
        }
        Assert.Equal(0, wrongJustAbove);
        Assert.Equal(3_960_157_757L, Primes.ModPow(3, 101, 4_000_000_007L));

        var wrongNearFourBillion = 0;
        for (var m = 4_000_000_007L; m < 4_000_000_207L; m += 2)
        {
            if (!Primes.ModPowAgrees(3, 1001, m)) wrongNearFourBillion += 1;
        }
        Assert.Equal(74, wrongNearFourBillion);

        var wrongNearNineBillion = 0;
        for (var m = 9_000_000_011L; m < 9_000_000_211L; m += 2)
        {
            if (!Primes.ModPowAgrees(3, 1001, m)) wrongNearNineBillion += 1;
        }
        Assert.Equal(100, wrongNearNineBillion);

        // And here the two languages part company on *how* it fails. A double product rounds, so the
        // wrong residue is always a number in the right range. A long product wraps, so the residue
        // can be negative — an answer that cannot be a residue at all, and the only form of this bug
        // that a caller has any chance of noticing.
        Assert.Equal(-7_781_593_015L, Primes.ModPow(3, 1001, 9_000_000_011L));
        Assert.Equal(2_356_654_516L, (long)Primes.ModPowExact(3, 1001, 9_000_000_011L));
        Assert.True(Primes.ModPow(3, 1001, 9_000_000_011L) < 0);

        Assert.Throws<PrimeException>(() => Primes.ModPow(2, -1, 7));
        Assert.Throws<PrimeException>(() => Primes.ModPow(2, 3, 0));
    }

    [Fact]
    public void GcdFindsBezoutCoefficientsAndTheInverseThatSometimesIsNotThere()
    {
        Assert.Equal(new BigInteger(2), Primes.Gcd(240, 46));
        var (g, x, y) = Primes.ExtendedGcd(240, 46);
        Assert.Equal(new BigInteger(2), g);
        Assert.Equal(g, 240 * x + 46 * y);
        Assert.Equal(new BigInteger(-9), x);
        Assert.Equal(new BigInteger(47), y);

        Assert.Equal(new BigInteger(4), Primes.ModInverse(3, 11));
        Assert.Equal(BigInteger.One, 3 * Primes.ModInverse(3, 11) % 11);
        // No value can stand for "there is no inverse", so this throws rather than returning the one
        // value a caller would multiply by without noticing.
        Assert.Throws<PrimeException>(() => Primes.ModInverse(6, 9));
    }

    [Fact]
    public void TheSieveCountsSeventyEightThousandPrimesBelowAMillion()
    {
        Assert.Equal(78_498, Primes.CountBySieve(1_000_000));
        Assert.Equal(9_592, Primes.CountBySieve(100_000));
        Assert.Equal(9_592, Primes.CountByTrialDivision(100_000));
        Assert.Equal(7_919, Primes.Sieve(10_000)[999]);
        Assert.Equal(new[] { 2, 3, 5, 7 }, Primes.Sieve(10));
        Assert.Empty(Primes.Sieve(1));
        Assert.Throws<PrimeException>(() => Primes.Sieve(1_000_000_000));
        Assert.Throws<PrimeException>(() => Primes.Sieve(-1));
    }

    [Fact]
    public void FermatsTestIsPassedBy341AndByEveryCarmichaelNumberForEveryBase()
    {
        Assert.False(Primes.IsPrimeByTrialDivision(341));
        Assert.Equal(341, 11 * 31);
        Assert.True(Primes.FermatTest(341, 2));
        Assert.False(Primes.FermatTest(341, 3));
        Assert.Equal(new[] { 341, 561, 645, 1105, 1387, 1729, 1905 }, Primes.FermatPseudoprimes(2000));
        Assert.Equal(22, Primes.FermatPseudoprimes(10_000).Count);

        Assert.Equal(new[] { 561, 1105, 1729, 2465, 2821 }, Primes.CarmichaelNumbers(3000));
        Assert.Equal(561, 3 * 11 * 17);
        for (var a = 2; a < 561; a += 1)
        {
            if (Primes.Gcd(a, 561) != 1) continue;
            Assert.True(Primes.FermatTest(561, a));
        }
        // Miller–Rabin adds the condition that the only square roots of one modulo a prime are ±1,
        // and no Carmichael number survives it.
        foreach (var n in Primes.CarmichaelNumbers(3000)) Assert.False(Primes.MillerRabin(n, [2]));
    }

    [Fact]
    public void TheWitnessLadderIsAProofBelowItsBound()
    {
        foreach (var rung in Primes.WitnessLadder.Take(6))
        {
            var nextPrime = new BigInteger[] { 2, 3, 5, 7, 11, 13, 17, 19 }[rung.Bases.Count];
            Assert.True(Primes.MillerRabin(rung.SmallestSurvivor, rung.Bases));
            Assert.False(Primes.MillerRabin(rung.SmallestSurvivor, [.. rung.Bases, nextPrime]));
            Assert.Equal(rung.Below, rung.SmallestSurvivor);
        }
    }

    [Fact]
    public void ExceptTheLastRungWhereBaseNineteenBuysNothing()
    {
        // Measured in the TypeScript port and verified again here: 341,550,071,728,321 is a strong
        // pseudoprime to all of the first *eight* prime bases, and base 23 is the first witness
        // against it. The published tables jump from seven bases straight to nine for that reason.
        var n = BigInteger.Parse("341550071728321");
        Assert.Equal(n, new BigInteger(10_670_053L) * 32_010_157L);
        Assert.True(Primes.MillerRabin(n, Primes.DeterministicBases));
        Assert.True(Primes.MillerRabin(n, [.. Primes.DeterministicBases, 19]));
        Assert.False(Primes.MillerRabin(n, [.. Primes.DeterministicBases, 19, 23]));
        Assert.False(Primes.MillerRabin(n, [23]));
    }

    [Fact]
    public void AndIsPrimeRefusesToGuessAboveTheBoundItCanProve()
    {
        Assert.True(Primes.IsPrime(1_000_000_007));
        Assert.True(Primes.IsPrime(1_000_000_009));
        Assert.False(Primes.IsPrime(1_000_000_011));
        Assert.True(Primes.IsPrime(2));
        Assert.False(Primes.IsPrime(1));
        Assert.Throws<PrimeException>(() => Primes.IsPrime(BigInteger.Parse("341550071728321")));
        Assert.Equal(new BigInteger[] { 2, 3, 5, 7 }, Primes.BasesNeededFor(1_000_000_007));
        Assert.Equal(new BigInteger[] { 2 }, Primes.BasesNeededFor(1000));
        Assert.Null(Primes.BasesNeededFor(BigInteger.Parse("999999999999999999")));

        for (var n = 2; n < 5000; n += 1)
        {
            Assert.Equal(Primes.IsPrimeByTrialDivision(n), Primes.IsPrime(n));
        }
    }
}
