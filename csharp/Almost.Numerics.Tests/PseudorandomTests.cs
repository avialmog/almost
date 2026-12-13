namespace Almost.Numerics.Tests;

public class AGeneratorSmallEnoughToCheckCompletely
{
    [Fact]
    public void WalksItsWholePeriodAndReturnsToTheStart()
    {
        // x' = (5x + 3) mod 16 reaches all sixteen states, so the period is the modulus. A generator
        // whose period is shorter than its modulus is wasting state, and the only way to see that is
        // to pick one small enough to walk.
        Assert.Equal(16, Pseudorandom.MeasurePeriod(Pseudorandom.Toy, 1, 1000));

        var generator = new Lcg(Pseudorandom.Toy, 1);
        long[] first = [.. Enumerable.Range(0, 16).Select(_ => generator.Next())];
        Assert.Equal(16, new HashSet<long>(first).Count);
        Assert.Equal(first.Take(4), Enumerable.Range(0, 4).Select(_ => generator.Next()));
    }

    [Fact]
    public void GivesTheSameStreamForTheSameSeedWhichTheSystemGeneratorCannot()
    {
        static long[] Take(Lcg g) => [.. Enumerable.Range(0, 10).Select(_ => g.Next())];

        Assert.Equal(
            Take(new Lcg(Pseudorandom.ParkMiller, 42)),
            Take(new Lcg(Pseudorandom.ParkMiller, 42)));
        Assert.NotEqual(
            Take(new Lcg(Pseudorandom.ParkMiller, 42)),
            Take(new Lcg(Pseudorandom.ParkMiller, 43)));
    }

    [Fact]
    public void RefusesASeedOrAModulusThatIsNotOne()
    {
        Assert.Throws<RandomException>(() => new Lcg(Pseudorandom.Toy, -1));
        // A fractional seed is a compile error here rather than a run-time one: the seed is a long.
        Assert.Throws<RandomException>(() => new Lcg(new LcgParameters(5, 3, 0), 1));
    }
}

public class RanduTheGeneratorThatInvalidatedADecadeOfSimulations
{
    [Fact]
    public void PutsEveryTripleOfItsOutputOnAPlaneExactly()
    {
        // Not "tends to", not "approximately": the identity x[n+2] = 6·x[n+1] − 9·x[n] (mod 2^31)
        // holds with a residue of exactly zero, for every triple, forever. Measured over ten
        // thousand consecutive triples: the maximum residue is 0.
        var generator = new Lcg(Pseudorandom.Randu, 1);
        long x0 = generator.Next();
        long x1 = generator.Next();
        long worst = 0;
        for (int i = 0; i < 10_000; i++)
        {
            long x2 = generator.Next();
            worst = Math.Max(worst, Pseudorandom.RanduResidue(x0, x1, x2));
            x0 = x1;
            x1 = x2;
        }
        Assert.Equal(0, worst);
    }

    [Fact]
    public void AndThereAreFifteenOfThosePlanesCountedRatherThanQuoted()
    {
        // The textbook figure for RANDU is fifteen planes. Here it is as a count: the quantity
        // (9·x0 − 6·x1 + x2) / 2^31 takes exactly fifteen distinct integer values, −5 through 9,
        // over twenty thousand triples. Three-dimensional space, and the entire output lives on
        // fifteen sheets of it.
        var generator = new Lcg(Pseudorandom.Randu, 1);
        long x0 = generator.Next();
        long x1 = generator.Next();
        HashSet<long> planes = [];
        for (int i = 0; i < 20_000; i++)
        {
            long x2 = generator.Next();
            long combination = 9 * x0 - 6 * x1 + x2;
            Assert.Equal(0, combination % (1L << 31));   // an integer plane index, not a near one
            planes.Add(combination / (1L << 31));
            x0 = x1;
            x1 = x2;
        }
        Assert.Equal(15, planes.Count);
        Assert.Equal(-5, planes.Min());
        Assert.Equal(9, planes.Max());
    }

    [Fact]
    public void WhileARespectableGeneratorSatisfiesNoSuchIdentity()
    {
        // The control. Park–Miller's residue under the same combination is an ordinary large
        // number, which is what "no structure at this lag" looks like.
        var generator = new Lcg(Pseudorandom.ParkMiller, 1);
        long x0 = generator.Next();
        long x1 = generator.Next();
        long worst = 0;
        for (int i = 0; i < 10_000; i++)
        {
            long x2 = generator.Next();
            worst = Math.Max(worst, Pseudorandom.RanduResidue(x0, x1, x2));
            x0 = x1;
            x1 = x2;
        }
        Assert.True(worst > 2e9);
    }
}

public class TheRemainderThatMakesAUniformGeneratorNonUniform
{
    [Fact]
    public void IsAnExactCountingFactNotAStatisticalTendency()
    {
        // The toy generator has 16 states and a period of 16, so one pass over its period is a
        // complete census, with no sampling noise at all. Taking it mod 3: the value 0 is reachable
        // from six of the sixteen states and the values 1 and 2 from five each. Over a hundred
        // periods that is exactly 600 / 500 / 500, every time.
        var generator = new Lcg(Pseudorandom.Toy, 1);
        int[] counts = new int[3];
        for (int i = 0; i < 1600; i++) counts[Pseudorandom.BoundedByModulo(generator, 3)]++;
        Assert.Equal([600, 500, 500], counts);
        Assert.Equal(1600, counts.Sum());
    }

    [Fact]
    public void AndRejectionSamplingRemovesIt()
    {
        var generator = new Lcg(Pseudorandom.Toy, 1);
        int[] counts = new int[3];
        for (int i = 0; i < 1600; i++) counts[Pseudorandom.BoundedByRejection(generator, 3)]++;
        // Not exactly equal — the rejected draw shifts the phase — but within a couple of per cent
        // of the 533 each, against the 600/500 split above.
        Assert.All(counts, count => Assert.True(Math.Abs(count - 1600 / 3.0) < 20));
    }

    [Fact]
    public void AndItIsEnormousWhenTheBoundIsALargeFractionOfTheModulus()
    {
        // The case people assume cannot happen. Park–Miller's modulus is 2^31 − 1 and the bound here
        // is 1.5e9, so the low 647483647 outputs are reachable two ways and the rest one way. The
        // expected ratio of first-half to second-half draws is 1.865 — not a bias of a fraction of a
        // per cent, nearly two to one.
        //
        // The count has to be done over raw states, not over output values — my first attempt
        // counted outputs and got a ratio of exactly 1, which is the answer to a different question.
        // Of the low half's 750,000,000 output values, 647,483,647 are reachable from two raw states
        // and the remaining 102,516,353 from one, so the low half draws 1,397,483,647 raw states
        // against the high half's 750,000,000.
        long m = Pseudorandom.ParkMiller.Modulus;
        const long Bound = 1_500_000_000;
        double expectedRatio = 1 + (double)(m % Bound) / (Bound / 2);
        Assert.Equal(1.8633, expectedRatio, 4);

        var generator = new Lcg(Pseudorandom.ParkMiller, 7);
        int low = 0;
        int high = 0;
        for (int i = 0; i < 200_000; i++)
        {
            if (Pseudorandom.BoundedByModulo(generator, Bound) < Bound / 2) low++;
            else high++;
        }
        Assert.True((double)low / high > 1.7);
        Assert.True((double)low / high < 2);
    }

    [Fact]
    public void RefusesABoundThatIsNotABound()
    {
        var generator = new Lcg(Pseudorandom.Toy, 1);
        Assert.Throws<RandomException>(() => Pseudorandom.BoundedByModulo(generator, 0));
        Assert.Throws<RandomException>(() => Pseudorandom.BoundedByRejection(generator, -3));
    }
}

public class TheShuffleEveryoneWritesFromMemory
{
    private static readonly string[] Items = ["A", "B", "C", "D"];
    private const int Trials = 120_000;

    private static double Spread(Dictionary<string, int> counts) =>
        (double)counts.Values.Max() / counts.Values.Min();

    [Fact]
    public void ReachesEveryPermutationAndStillIsNotUniform()
    {
        // Both shuffles produce all 24 permutations, so "did I see them all" is not a test that can
        // distinguish them. The counts can: the naive shuffle's rarest permutation appears about
        // 3800 times and its commonest about 7000 — a factor of 1.8 between two outcomes that should
        // be equally likely. Fisher–Yates spans a few per cent either side of 5000.
        Dictionary<string, int> naive = Pseudorandom.PermutationCounts(
            Items, Pseudorandom.NaiveShuffle, new Lcg(Pseudorandom.ParkMiller, 2024), Trials);
        Dictionary<string, int> fair = Pseudorandom.PermutationCounts(
            Items, Pseudorandom.FisherYates, new Lcg(Pseudorandom.ParkMiller, 2024), Trials);

        Assert.Equal(24, naive.Count);
        Assert.Equal(24, fair.Count);

        Assert.True(Spread(naive) > 1.5);
        Assert.True(Spread(fair) < 1.1);

        Assert.True(Pseudorandom.ChiSquare(naive.Values, 24, Trials) > 2000);
        Assert.True(Pseudorandom.ChiSquare(fair.Values, 24, Trials) < 60);
    }

    [Fact]
    public void AndAtThreeItemsTheBiasIsACleanFiveToFourWhichIsTheProof()
    {
        // The clearest statement of why it fails. Three items means 3^3 = 27 equally likely paths
        // and 3! = 6 permutations. 27 does not divide by 6: three permutations get five paths each
        // and three get four. Over 270,000 trials that predicts exactly 50,000 and 40,000.
        Dictionary<string, int> counts = Pseudorandom.PermutationCounts(
            ["A", "B", "C"], Pseudorandom.NaiveShuffle, new Lcg(Pseudorandom.ParkMiller, 99), 270_000);
        int[] sorted = [.. counts.Values.Order()];
        Assert.Equal(6, sorted.Length);
        foreach (int lowCount in sorted.Take(3)) Assert.True(Math.Abs(lowCount - 40_000) < 1000);
        foreach (int highCount in sorted.Skip(3)) Assert.True(Math.Abs(highCount - 50_000) < 1000);

        // And the ratio of the two groups is 5/4, not something that needs a significance test.
        double ratio = (double)(sorted[3] + sorted[4] + sorted[5]) / (sorted[0] + sorted[1] + sorted[2]);
        Assert.True(ratio > 1.24);
        Assert.True(ratio < 1.27);
    }

    [Fact]
    public void LeavesTheInputAlone()
    {
        string[] original = [.. Items];
        Pseudorandom.NaiveShuffle(Items, new Lcg(Pseudorandom.ParkMiller, 1));
        Pseudorandom.FisherYates(Items, new Lcg(Pseudorandom.ParkMiller, 1));
        Assert.Equal(original, Items);
    }
}

public class BoxMuller
{
    [Fact]
    public void TurnsTwoUniformsIntoTwoStandardNormals()
    {
        double[] sample = Pseudorandom.Normals(new Lcg(Pseudorandom.ParkMiller, 11), 100_000);
        double mean = sample.Average();
        double variance = sample.Sum(x => (x - mean) * (x - mean)) / sample.Length;
        Assert.Equal(0, mean, 2);
        Assert.Equal(1, variance, 2);

        // The 68–95–99.7 rule, measured.
        double withinOne = sample.Count(x => Math.Abs(x) < 1) / (double)sample.Length;
        Assert.Equal(0.6827, withinOne, 2);
        Assert.DoesNotContain(sample, double.IsNaN);
    }

    [Fact]
    public void AndRefusesTheFirstUniformOfZeroThatWouldMakeItNaN()
    {
        // The bug this guard exists for: log(0) is −∞, sqrt(+∞) is +∞, and the "random normal" is
        // Infinity or NaN. It happens once in a couple of billion draws, so it reaches production
        // without ever appearing in a test.
        Assert.Throws<RandomException>(() => Pseudorandom.BoxMuller(0, 0.5));
        Assert.False(double.IsNaN(Math.Sqrt(-2 * Math.Log(0))));
        Assert.Equal(double.PositiveInfinity, Math.Sqrt(-2 * Math.Log(0)));
        Assert.Throws<RandomException>(() => Pseudorandom.BoxMuller(0.5, 1));
    }

    [Fact]
    public void ProducesAPairThatIsAPointOnACircleOfTheRightRadius()
    {
        (double first, double second) = Pseudorandom.BoxMuller(0.25, 0.1);
        Assert.Equal(Math.Sqrt(-2 * Math.Log(0.25)), double.Hypot(first, second), 12);
    }
}
