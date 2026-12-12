namespace Almost.Numerics.Tests;

public class NelderMeadBasicTests
{
    [Fact]
    public void FindsTheMinimumOfAParabolaInOneDimension()
    {
        var result = NelderMead.Minimise(p => Math.Pow(p[0] - 3, 2) + 1, [0]);
        Assert.Equal(SimplexStop.Converged, result.Stop);
        Assert.Equal(3.0, result.Point[0], 6);
        Assert.Equal(1.0, result.Value, 10);
    }

    [Fact]
    public void FindsTheMinimumOfASphereInFiveDimensions()
    {
        // The easy case in any number of dimensions: round, smooth, one minimum. Here to
        // establish that the method works before the tests that show where it does not.
        double Sphere(IReadOnlyList<double> p) => p.Select((v, i) => Math.Pow(v - i, 2)).Sum();
        var result = NelderMead.Minimise(Sphere, [0, 0, 0, 0, 0],
            new SimplexOptions(InitialSpread: 2));

        Assert.Equal(SimplexStop.Converged, result.Stop);
        for (int i = 0; i < 5; i++) Assert.Equal(i, result.Point[i], 5);
    }

    [Fact]
    public void CrawlsAlongRosenbrocksValleyAndGetsThere()
    {
        var result = NelderMead.Minimise(Landscapes.Rosenbrock, [-1.2, 1],
            new SimplexOptions(MaxIterations: 5000));
        Assert.Equal(1.0, result.Point[0], 5);
        Assert.Equal(1.0, result.Point[1], 5);
        Assert.True(result.Value < 1e-10, $"value {result.Value}");
    }

    [Fact]
    public void AndItIsSlowAboutIt()
    {
        // The honest price. Rosenbrock is two-dimensional and smooth, and this still costs a
        // couple of hundred function evaluations where a method with gradients needs tens. The
        // trade is that nothing here asks the function for a derivative — so the same code works
        // on a function that has none.
        var result = NelderMead.Minimise(Landscapes.Rosenbrock, [-1.2, 1],
            new SimplexOptions(MaxIterations: 5000));
        Assert.True(result.Evaluations > 100, $"only {result.Evaluations} evaluations");
    }

    [Fact]
    public void NeedsNoDerivativesAndSoSurvivesAKink()
    {
        // The case that justifies the method. |x - 2| + |y + 1| has no derivative at its
        // minimum, so every gradient method either fails there or needs special handling. The
        // simplex does not notice.
        double Kinked(IReadOnlyList<double> p) => Math.Abs(p[0] - 2) + Math.Abs(p[1] + 1);
        var result = NelderMead.Minimise(Kinked, [0, 0], new SimplexOptions(MaxIterations: 5000));
        Assert.Equal(2.0, result.Point[0], 5);
        Assert.Equal(-1.0, result.Point[1], 5);
    }

    [Fact]
    public void AndSurvivesAFunctionWithNoFormulaAtAll()
    {
        // A function defined by a loop with a branch in it — the shape a simulation or a
        // scoring rule has. There is nothing to differentiate, symbolically or numerically.
        double Lumpy(IReadOnlyList<double> p)
        {
            double total = 0;
            for (int i = 1; i <= 5; i++) total += i % 2 == 0 ? Math.Abs(p[0] * i - 4) : p[0] * p[0];
            return total;
        }
        var result = NelderMead.Minimise(Lumpy, [3], new SimplexOptions(MaxIterations: 5000));
        Assert.True(result.Value <= Lumpy([0.6]) + 1e-9, $"value {result.Value}");
    }

    [Fact]
    public void TreatsANaNAsTheWorstPossibleValueRatherThanTheBest()
    {
        // Without the guard this is a silent wrong answer, not a crash: every comparison with
        // NaN is false, so a NaN vertex is never the worst, never gets reflected away, and
        // anchors the simplex to a point where the function is not defined.
        double Restricted(IReadOnlyList<double> p) =>
            p[0] < 0 ? double.NaN : Math.Pow(p[0] - 2, 2);
        var result = NelderMead.Minimise(Restricted, [1], new SimplexOptions(MaxIterations: 2000));
        Assert.Equal(2.0, result.Point[0], 5);
        Assert.False(double.IsNaN(result.Value));
    }

    [Fact]
    public void RejectsAnEmptyStartingPoint()
    {
        Assert.Throws<ArgumentException>(() => NelderMead.Minimise(p => 0, []));
    }
}

public class SimplexStoppingTests
{
    [Fact]
    public void BothTolerancesAreNeededAndTheValueSpreadAloneIsNotEnough()
    {
        // The bug this guards against, in the one dimension where it is easiest to see.
        //
        // Place a simplex at 9 and 11 around a minimum at 10. The function is symmetric, so
        // both vertices have the *same* value: the spread is exactly zero. A stopping rule that
        // reads the spread alone declares convergence immediately and returns 9 — a whole unit
        // out, with every appearance of success.
        //
        // The size test is what catches it. The simplex is two units wide, so the run continues.
        double Symmetric(IReadOnlyList<double> p) => Math.Pow(p[0] - 10, 2);

        // Vertices at 9 and 11: start at 9 with a spread that steps to 11.
        var result = NelderMead.Minimise(Symmetric, [9],
            new SimplexOptions(SizeTolerance: 1e-9, ValueTolerance: 1e-12,
                InitialSpread: 2.0 / 9.0));

        Assert.Equal(SimplexStop.Converged, result.Stop);
        Assert.Equal(10.0, result.Point[0], 6);
        // And confirm the premise: the two starting vertices really did have equal values.
        Assert.Equal(Symmetric([9]), Symmetric([11]), 15);
    }

    [Fact]
    public void ReportsExhaustionRatherThanPretendingToConverge()
    {
        var result = NelderMead.Minimise(Landscapes.Rosenbrock, [-1.2, 1],
            new SimplexOptions(MaxIterations: 5));
        Assert.Equal(SimplexStop.Exhausted, result.Stop);
        // And it still returns the best point it found, which is the useful thing to do.
        Assert.True(result.Value < Landscapes.Rosenbrock([-1.2, 1]));
    }

    [Fact]
    public void AnInitialSimplexTooSmallForTheLandscapeConvergesToNothing()
    {
        // The classic failure, and the reason InitialSpread is a documented parameter rather
        // than a hidden constant. On a function that is flat near the start and only varies on
        // a scale of about 1, a simplex of width 1e-9 sees a plane. Every reflection returns an
        // identical value, so the shrink step fires, the simplex gets smaller, and the stopping
        // test is met — at the starting point.
        //
        // The start is exactly 0 rather than near it, and that detail is not cosmetic: the
        // initial simplex steps by InitialSpread times the coordinate's own magnitude, falling
        // back to an absolute step only when the coordinate is zero. So InitialSpread is a
        // *relative* scale almost everywhere, and starting at 1e-9 makes even a spread of 1
        // produce a simplex of width 1e-9. That caught this test out when it was written.
        double Flat(IReadOnlyList<double> p) => Math.Pow(Math.Cos(p[0]), 2);
        var tiny = NelderMead.Minimise(Flat, [0], new SimplexOptions(InitialSpread: 1e-9));
        var sensible = NelderMead.Minimise(Flat, [0], new SimplexOptions(InitialSpread: 1));

        // cos² is minimised at π/2. The tiny simplex never leaves the origin, where cos² = 1.
        Assert.True(tiny.Value > 0.99, $"tiny run reached {tiny.Value}");
        Assert.True(sensible.Value < 1e-12, $"sensible run reached {sensible.Value}");
        // Both report success. The stopping rule cannot tell them apart.
        Assert.Equal(SimplexStop.Converged, tiny.Stop);
        Assert.Equal(SimplexStop.Converged, sensible.Stop);
    }
}

public class SimplexLocalMinimumTests
{
    [Fact]
    public void LandsOnOneOfHimmelblausFourMinimaAndTheStartDoesNotSayWhich()
    {
        // Four minima, all exactly zero, so none is more correct than another. The answer is
        // decided entirely by the starting point — which is the single most important thing to
        // understand about every local optimiser.
        //
        // But "decided by the starting point" is not "the nearest one wins", and this test was
        // written expecting that it was. One start per quadrant produces (3,2) three times out
        // of four, including from (-4,4), which is nowhere near it. The basin of attraction of
        // a simplex method is not a neighbourhood: the initial simplex spans a whole unit step
        // along each axis, the first expansion can double that, and the shape can cross a ridge
        // in one move. Nothing about the geometry of the landscape predicts where it lands.
        var found = new List<(double X, double Y)>();
        foreach (var start in new double[][] { [4, 4], [-4, 4], [-4, -4], [4, -4], [-1, -1] })
        {
            var result = NelderMead.Minimise(Landscapes.Himmelblau, start,
                new SimplexOptions(MaxIterations: 5000));
            Assert.True(result.Value < 1e-10, $"from [{start[0]},{start[1]}]: {result.Value}");
            found.Add((Math.Round(result.Point[0], 4), Math.Round(result.Point[1], 4)));
        }

        // Every run found a genuine minimum.
        foreach (var point in found)
        {
            Assert.Contains(Landscapes.HimmelblauMinima,
                known => Math.Abs(known.X - point.X) < 1e-3 && Math.Abs(known.Y - point.Y) < 1e-3);
        }
        // Three distinct ones out of five starts: three of the five converge to (3,2).
        Assert.Equal(3, found.Distinct().Count());
        Assert.Equal(3, found.Count(point => point == (3, 2)));
        // And the one that crossed the plane: from (-4,4) to (3,2).
        Assert.Equal((3, 2), found[1]);
    }

    [Fact]
    public void ASingleRunCanLandInTheWrongValleyWhenTheValleysAreNotEqual()
    {
        // x⁴ - 8x³ + 10x²: a shallow well at x = 0 worth 0, a barrier at x = 1, and a deep
        // well at x = 5 worth -125. Starting in the shallow one, a single run converges there
        // and reports success — the returned value is a local minimum, correctly found, and not
        // the answer.
        double TwoWells(IReadOnlyList<double> p) =>
            Math.Pow(p[0], 4) - 8 * Math.Pow(p[0], 3) + 10 * p[0] * p[0];

        var single = NelderMead.Minimise(TwoWells, [-0.2], new SimplexOptions(InitialSpread: 0.1));
        var multi = NelderMead.MultiStart(TwoWells, [[-0.2], [1], [3], [5]],
            new SimplexOptions(InitialSpread: 0.1));

        Assert.True(single.Value > multi.Value + 1,
            $"single {single.Value} vs multi {multi.Value}");
        Assert.Equal(SimplexStop.Converged, single.Stop); // It is not reporting a problem.
    }

    [Fact]
    public void MultiStartSumsTheEvaluationsOfEveryRun()
    {
        // Honesty about the cost: four starts is four times the work, and the result object says
        // so rather than reporting the winning run's count.
        var starts = new double[][] { [0, 0], [4, 4], [-4, 4], [-4, -4] };
        var multi = NelderMead.MultiStart(Landscapes.Himmelblau, starts);
        int sum = starts.Sum(start => NelderMead.Minimise(Landscapes.Himmelblau, start).Evaluations);
        Assert.Equal(sum, multi.Evaluations);
    }

    [Fact]
    public void AndMoreStartsStillProveNothing()
    {
        // The limit of the whole approach, stated as a test. A dip narrow enough to fall between
        // the starting points is invisible to any number of them. Multi-start reduces the chance
        // of a wrong answer; it never bounds it.
        double HiddenDip(IReadOnlyList<double> p) =>
            p[0] * p[0] - 200 * Math.Exp(-Math.Pow((p[0] - 7.13) / 0.01, 2));

        var multi = NelderMead.MultiStart(HiddenDip, [[-5], [0], [5], [10]],
            new SimplexOptions(InitialSpread: 1));
        Assert.True(multi.Value > -1, $"found the dip by luck: {multi.Value}");
        // Four starts, and the best answer is 0 — the minimum of x² alone. The true minimum is
        // -149, two hundredths of a unit wide, at 7.13.
        Assert.Equal(0.0, multi.Value, 6);
        Assert.True(HiddenDip([7.13]) < -140, $"the dip is {HiddenDip([7.13])}");
    }
}

public class SimplexTraceTests
{
    [Fact]
    public void RecordsNothingUnlessAsked()
    {
        var quiet = NelderMead.Minimise(Landscapes.Rosenbrock, [-1.2, 1]);
        Assert.Empty(quiet.Iterations);
    }

    [Fact]
    public void AndRecordsTheMovesItMadeWhenAsked()
    {
        var traced = NelderMead.Minimise(Landscapes.Rosenbrock, [-1.2, 1],
            new SimplexOptions(MaxIterations: 5000, Trace: true));

        Assert.Equal(SimplexMove.Initial, traced.Iterations[0].Move);
        Assert.True(traced.Iterations.Count > 50);

        // The mix of moves is the method's character, and worth looking at rather than
        // summarising. On Rosenbrock the simplex spends most of its life contracting — crawling
        // along a valley floor — with occasional expansions when it finds room to run.
        var counts = traced.Iterations.GroupBy(step => step.Move)
            .ToDictionary(group => group.Key, group => group.Count());
        Assert.True(counts.ContainsKey(SimplexMove.Reflect));
        Assert.True(counts.ContainsKey(SimplexMove.ContractInside)
            || counts.ContainsKey(SimplexMove.ContractOutside));
        Assert.True(counts.ContainsKey(SimplexMove.Expand));
    }

    [Fact]
    public void AndEveryRecordedStepHasItsVerticesSortedBestFirst()
    {
        // The invariant the whole algorithm rests on. If it ever breaks, "reflect the worst
        // vertex" reflects the wrong one and the simplex wanders.
        var traced = NelderMead.Minimise(Landscapes.Himmelblau, [0, 0],
            new SimplexOptions(Trace: true));
        foreach (var step in traced.Iterations)
        {
            for (int i = 1; i < step.Values.Length; i++)
                Assert.True(step.Values[i - 1] <= step.Values[i],
                    $"iteration {step.Iteration}: {step.Values[i - 1]} then {step.Values[i]}");
            // And the recorded values really are the objective at the recorded vertices.
            for (int v = 0; v < step.Vertices.Length; v++)
                Assert.Equal(Landscapes.Himmelblau(step.Vertices[v]), step.Values[v], 10);
        }
    }

    [Fact]
    public void AndTheTraceIsACopyAndNotALiveViewOfTheSimplex()
    {
        // Easy to get wrong in any language with reference semantics: push the vertex arrays
        // into the trace without copying and every recorded step ends up showing the final
        // simplex. The test is that two different iterations differ.
        var traced = NelderMead.Minimise(Landscapes.Rosenbrock, [-1.2, 1],
            new SimplexOptions(MaxIterations: 5000, Trace: true));
        double[] first = traced.Iterations[0].Vertices[0];
        double[] last = traced.Iterations[^1].Vertices[0];
        Assert.NotEqual(first[0], last[0]);
    }
}

public class SumOfSquaresTests
{
    [Fact]
    public void TurnsCurveFittingIntoMinimisation()
    {
        // The bridge. Fit y = a·exp(b·x) to points generated from a = 2.5, b = -0.4 by
        // minimising the squared residuals over (a, b) — a problem with no closed-form answer,
        // solved by a general-purpose minimiser that knows nothing about curve fitting.
        var data = new List<Point>();
        for (int i = 0; i < 12; i++)
        {
            double x = i * 0.5;
            data.Add(new Point(x, 2.5 * Math.Exp(-0.4 * x)));
        }

        double Model(IReadOnlyList<double> p, double x) => p[0] * Math.Exp(p[1] * x);
        var objective = Landscapes.SumOfSquares(Model, data);
        var result = NelderMead.Minimise(objective, [1, -1],
            new SimplexOptions(MaxIterations: 5000));

        Assert.Equal(2.5, result.Point[0], 4);
        Assert.Equal(-0.4, result.Point[1], 4);
        Assert.True(result.Value < 1e-12, $"residual {result.Value}");
    }

    [Fact]
    public void AndTheObjectiveIsZeroOnlyWhenTheModelPassesThroughEveryPoint()
    {
        var data = new List<Point> { new(0, 1), new(1, 3), new(2, 7) };
        double Line(IReadOnlyList<double> p, double x) => p[0] + p[1] * x;
        var objective = Landscapes.SumOfSquares(Line, data);

        // These three points are not collinear, so no line fits exactly and the best possible
        // residual is positive. An optimiser reporting zero here would be reporting a bug.
        var result = NelderMead.Minimise(objective, [0, 0],
            new SimplexOptions(MaxIterations: 5000));
        Assert.True(result.Value > 0.1, $"residual {result.Value}");

        // The least-squares line through them is y = 2/3 + 3x, which linalg can confirm
        // independently — and does, in its own tests.
        Assert.Equal(2.0 / 3.0, result.Point[0], 5);
        Assert.Equal(3.0, result.Point[1], 5);
    }
}
