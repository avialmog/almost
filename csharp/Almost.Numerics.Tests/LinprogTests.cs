namespace Almost.Numerics.Tests;

internal static class Programs
{
    /// <summary>
    /// The textbook two-product factory. Maximise 3x + 5y subject to x ≤ 4, 2y ≤ 12, 3x + 2y ≤ 18.
    /// The optimum is x = 2, y = 6, worth 36.
    /// </summary>
    public static LinearProgram Factory() => LinearProgram.FromRows(
        [3, 5],
        [4, 12, 18],
        [1, 0],
        [0, 2],
        [3, 2]);

    /// <summary>
    /// A furniture shop: tables worth £70, chairs worth £30. A table takes 4 hours of carpentry
    /// and 2 of finishing; a chair takes 3 and 1. There are 200 carpentry hours and 100 finishing
    /// hours.
    /// </summary>
    public static LinearProgram FurnitureShop() => LinearProgram.FromRows(
        [70, 30],
        [200, 100],
        [4, 3],
        [2, 1]);
}

public class SimplexOptimumTests
{
    [Fact]
    public void SolvesTheTwoProductFactory()
    {
        var result = Linprog.Solve(Programs.Factory());
        Assert.Equal(LinprogStop.Optimal, result.Stop);
        Assert.Equal(2.0, result.Point[0], 10);
        Assert.Equal(6.0, result.Point[1], 10);
        Assert.Equal(36.0, result.Value, 10);
    }

    [Fact]
    public void ReturnsAFeasiblePointCheckedAgainstTheOriginalNumbers()
    {
        var program = Programs.Factory();
        var result = Linprog.Solve(program);
        LinprogCheck check = Linprog.Verify(program, result.Point);
        Assert.True(check.Feasible);
        Assert.Empty(check.Violations);
        // And the objective recomputed from scratch matches the tableau's bottom-right corner,
        // which is a different number arrived at a different way.
        Assert.Equal(result.Value, check.Objective, 10);
    }

    [Fact]
    public void AgreesWithBruteForceEnumerationOfEveryCorner()
    {
        var program = Programs.Factory();
        var (point, value) = Linprog.BruteForceCorners(program);
        var result = Linprog.Solve(program);
        Assert.Equal(value, result.Value, 9);
        Assert.Equal(point[0], result.Point[0], 9);
        Assert.Equal(point[1], result.Point[1], 9);
    }

    [Fact]
    public void AgreesWithBruteForceOnABatchOfRandomProblems()
    {
        // The real test of a solver: not a worked example, but many problems whose answers were
        // not known in advance. Brute force is slow and obviously correct; the simplex method is
        // fast and not obviously anything.
        var random = new Random(20261212);
        for (int trial = 0; trial < 40; trial++)
        {
            int n = 2 + trial % 3;
            int m = 2 + trial % 4;
            var objective = new double[n];
            for (int j = 0; j < n; j++) objective[j] = Math.Round(random.NextDouble() * 10, 2);
            var rows = new double[m][];
            var limits = new double[m];
            for (int i = 0; i < m; i++)
            {
                rows[i] = new double[n];
                for (int j = 0; j < n; j++) rows[i][j] = Math.Round(random.NextDouble() * 5, 2);
                limits[i] = Math.Round(random.NextDouble() * 20 + 1, 2);
            }
            var program = LinearProgram.FromRows(objective, limits, rows);

            var result = Linprog.Solve(program);
            var (_, bestValue) = Linprog.BruteForceCorners(program);
            Assert.Equal(LinprogStop.Optimal, result.Stop);
            Assert.Equal(bestValue, result.Value, 7);
            Assert.True(Linprog.Verify(program, result.Point).Feasible, $"trial {trial}");
        }
    }

    [Fact]
    public void FindsTheOptimumAtACornerWhichIsWhyCornersAreAllItLooksAt()
    {
        // The whole justification of the method in one assertion. At the optimum, as many
        // constraints bind as there are variables — the point is a vertex, not somewhere along
        // an edge or in the interior. A linear objective has no interior stationary point, so
        // there is nowhere else for the maximum to be.
        var result = Linprog.Solve(Programs.Factory());
        Assert.Equal(2, result.Binding.Length);
    }

    [Fact]
    public void HandlesAnOptimumOnAnAxis()
    {
        // Worth its own test because the answer has a zero in it, and code that assumes every
        // variable is positive at the optimum breaks exactly here.
        //
        // This is also the hand-worked example that caught this suite's author out. Tables at
        // £70 and chairs at £30; a table takes 4 carpentry hours and 2 finishing, a chair 3 and
        // 1, against 200 and 100 available. The intuitive move is to use every hour of both,
        // and there is a plan that does: 20 tables and 40 chairs uses 4·20 + 3·40 = 200
        // carpentry hours and 2·20 + 1·40 = 80 finishing hours. It is worth £2600.
        //
        // The optimum is 50 tables and no chairs, worth £3500 — which uses 200 carpentry hours
        // and 100 finishing hours, both exactly full, and makes £900 more. Filling every
        // resource is not what optimality means; profit per unit of the *scarce* resource is,
        // and which resource is scarce is what the algorithm works out and intuition guesses.
        var program = Programs.FurnitureShop();
        var result = Linprog.Solve(program);

        Assert.Equal(LinprogStop.Optimal, result.Stop);
        Assert.Equal(50.0, result.Point[0], 9);
        Assert.Equal(0.0, result.Point[1], 9);
        Assert.Equal(3500.0, result.Value, 9);

        // The feels-right plan is feasible and worse. Keeping it here is the point of the test.
        LinprogCheck intuition = Linprog.Verify(program, [20, 40]);
        Assert.True(intuition.Feasible);
        Assert.Equal(2600.0, intuition.Objective, 9);
        Assert.True(intuition.Objective < result.Value);
    }

    [Fact]
    public void HandlesAnObjectiveThatIsAlreadyOptimalAtTheOrigin()
    {
        // Nothing worth producing: every coefficient is negative, so the best plan is to do
        // nothing, and the method should say so in zero pivots rather than wander.
        var program = LinearProgram.FromRows([-1, -2], [5, 5], [1, 0], [0, 1]);
        var result = Linprog.Solve(program);
        Assert.Equal(LinprogStop.Optimal, result.Stop);
        Assert.Equal(0.0, result.Value, 12);
        Assert.Empty(result.Pivots);
    }

    [Fact]
    public void ScalesToMoreVariablesThanBruteForceCanEnumerate()
    {
        // Twelve variables and eight constraints: C(20, 12) = 125,970 corners. The simplex
        // method visits a handful, which is the entire reason it is used rather than the
        // obviously-correct enumeration.
        const int n = 12;
        const int m = 8;
        var objective = new double[n];
        for (int j = 0; j < n; j++) objective[j] = (j * 7) % 11 + 1;
        var rows = new double[m][];
        var limits = new double[m];
        for (int i = 0; i < m; i++)
        {
            rows[i] = new double[n];
            for (int j = 0; j < n; j++) rows[i][j] = (i * 3 + j) % 5 + 1;
            limits[i] = 30 + i * 7;
        }
        var program = LinearProgram.FromRows(objective, limits, rows);

        var result = Linprog.Solve(program, Pivoting.Dantzig);
        Assert.Equal(LinprogStop.Optimal, result.Stop);
        Assert.True(result.Pivots.Count < 30, $"{result.Pivots.Count} pivots");
        Assert.True(Linprog.Verify(program, result.Point).Feasible);
        Assert.Throws<LinprogException>(() => Linprog.BruteForceCorners(program));
    }
}

public class SimplexWalkTests
{
    [Fact]
    public void ImprovesTheObjectiveAtEveryPivotNeverGoingBack()
    {
        // Monotonicity is what makes termination plausible and optimality provable. If a pivot
        // ever lowered the objective the method could revisit a corner, and nothing would
        // guarantee it stops.
        var result = Linprog.Solve(Programs.Factory());
        double previous = 0;
        foreach (Pivot pivot in result.Pivots)
        {
            Assert.True(pivot.Objective >= previous - 1e-12,
                $"iteration {pivot.Iteration}: {previous} then {pivot.Objective}");
            previous = pivot.Objective;
        }
        Assert.Equal(result.Value, previous, 10);
    }

    [Fact]
    public void StaysFeasibleAtEveryIntermediateCornerAndNotOnlyAtTheEnd()
    {
        // The minimum ratio test exists for precisely this. Choose the leaving row any other
        // way and the walk steps outside the feasible region, where the objective is larger and
        // meaningless.
        var program = Programs.Factory();
        var result = Linprog.Solve(program);
        foreach (Pivot pivot in result.Pivots)
            Assert.True(Linprog.Verify(program, pivot.Point).Feasible,
                $"iteration {pivot.Iteration} left the feasible region");
    }

    [Fact]
    public void RecordsWhichVariableEnteredAndWhichLeft()
    {
        var result = Linprog.Solve(Programs.Factory());
        Assert.NotEmpty(result.Pivots);
        foreach (Pivot pivot in result.Pivots)
        {
            Assert.NotEqual(pivot.Entering, pivot.Leaving);
            Assert.InRange(pivot.Entering, 0, 4); // Two variables plus three slacks.
            Assert.InRange(pivot.Leaving, 0, 4);
        }
    }
}

public class ShadowPriceTests
{
    [Fact]
    public void PricesTheBindingConstraintsAndNothingElse()
    {
        // Complementary slackness, which is a theorem and reads here as a sanity check: a
        // constraint with slack left over has a shadow price of exactly zero. More of something
        // you are not short of is worth nothing.
        var result = Linprog.Solve(Programs.Factory());
        for (int i = 0; i < result.ShadowPrices.Length; i++)
        {
            bool binds = result.Binding.Contains(i);
            if (!binds) Assert.Equal(0.0, result.ShadowPrices[i], 10);
        }
        Assert.Contains(result.ShadowPrices, price => price > 1e-9);
    }

    [Fact]
    public void PredictsTheGainFromOneMoreUnitOfCapacityWhichIsACheckableClaim()
    {
        // The most useful output of a linear program, and the one most often left unread. The
        // shadow price of a constraint is what one more unit of that resource is worth — so it
        // is also the most you should pay for it, which is a business decision the objective
        // value alone cannot inform.
        var program = Programs.Factory();
        var result = Linprog.Solve(program);

        for (int i = 0; i < program.Limits.Length; i++)
        {
            var relaxed = LinearProgram.FromRows(program.Objective,
                program.Limits.Select((limit, k) => k == i ? limit + 0.001 : limit).ToArray(),
                Enumerable.Range(0, program.Limits.Length)
                    .Select(r => Enumerable.Range(0, program.Objective.Length)
                        .Select(c => program.Constraints[r, c]).ToArray()).ToArray());
            double gain = (Linprog.Solve(relaxed).Value - result.Value) / 0.001;
            Assert.Equal(result.ShadowPrices[i], gain, 6);
        }
    }

    [Fact]
    public void AndThePredictionIsLocalHoldingForASmallChangeAndNotALargeOne()
    {
        // The caveat that makes the difference between using shadow prices and misusing them.
        // The price is a derivative, valid while the same constraints bind. Add enough capacity
        // and a different constraint becomes the binding one, and the price drops — so
        // extrapolating a shadow price to a large purchase overstates its value.
        var program = Programs.Factory();
        var result = Linprog.Solve(program);
        double price = result.ShadowPrices[1]; // The 2y ≤ 12 constraint.

        var hugelyRelaxed = LinearProgram.FromRows([3, 5], [4, 1000, 18], [1, 0], [0, 2], [3, 2]);
        double actualGain = Linprog.Solve(hugelyRelaxed).Value - result.Value;
        double predictedGain = price * (1000 - 12);

        Assert.True(price > 0);
        Assert.True(actualGain < predictedGain / 10,
            $"predicted {predictedGain}, actually got {actualGain}");
    }
}

public class UnboundedAndDegenerateTests
{
    [Fact]
    public void ReportsUnboundedRatherThanLoopingOrReturningALargeNumber()
    {
        // Maximise x subject only to y ≤ 1: x can grow for ever. A solver that returns a large
        // finite number here is worse than one that fails, because the number looks like an
        // answer.
        var program = LinearProgram.FromRows([1, 0], [1], [0, 1]);
        var result = Linprog.Solve(program);
        Assert.Equal(LinprogStop.Unbounded, result.Stop);
        Assert.True(double.IsPositiveInfinity(result.Value));
        Assert.Empty(result.Binding);
    }

    [Fact]
    public void DistinguishesAnUnboundedFeasibleRegionFromAnUnboundedObjective()
    {
        // The distinction that matters and that the word "unbounded" blurs. The region here is
        // unbounded — y can grow without limit — but the objective does not reward growing it,
        // so the problem has a perfectly good finite optimum. Unboundedness is a property of
        // the pair, not of the constraints alone.
        var program = LinearProgram.FromRows([1, 0], [5], [1, 0]);
        var result = Linprog.Solve(program);
        Assert.Equal(LinprogStop.Optimal, result.Stop);
        Assert.Equal(5.0, result.Value, 10);
    }

    [Fact]
    public void BlandsRuleTerminatesOnBealesProblem()
    {
        var program = Linprog.BealeCycle();
        var result = Linprog.Solve(program, Pivoting.Bland, 200);
        Assert.Equal(LinprogStop.Optimal, result.Stop);
        Assert.True(Linprog.Verify(program, result.Point).Feasible);
    }

    [Fact]
    public void SteepestAscentStallsOnItInARunOfPivotsThatAchieveNothing()
    {
        // Worth being precise, because the textbook claim is stronger than what this code does.
        // Beale's problem is the standard example of *cycling* — a tableau returning to a state
        // it has already visited and looping forever — and whether it actually loops depends on
        // the exact entering and tie-breaking rules. With the rules here it does not loop: it
        // stalls, pivoting several times at a degenerate corner with the objective pinned at
        // zero, and then escapes.
        //
        // The lesson is the same and the measurement is honest: steepest ascent can spend an
        // unbounded number of pivots at a degenerate corner, and nothing in the method bounds
        // it. Bland's rule is the one with a termination proof, which is why it is the default.
        var program = Linprog.BealeCycle();
        var result = Linprog.Solve(program, Pivoting.Dantzig, 200);
        int stalled = result.Pivots.Count(pivot => Math.Abs(pivot.Objective) < 1e-12);
        Assert.True(stalled >= 5, $"only {stalled} pivots achieved nothing");

        // And when it finishes, it finishes at the same optimum Bland's rule reaches.
        var byBland = Linprog.Solve(program, Pivoting.Bland, 200);
        Assert.Equal(byBland.Value, result.Value, 9);
    }

    [Fact]
    public void ADegenerateCornerIsOneWhereMoreConstraintsMeetThanThereAreVariables()
    {
        // Which is the condition that makes the ratio test tie, and ties are where stalling and
        // cycling live. Three constraints through a two-variable corner: one more than needed.
        var program = LinearProgram.FromRows([1, 1], [2, 2, 4], [1, 0], [0, 1], [1, 1]);
        var result = Linprog.Solve(program);
        Assert.Equal(LinprogStop.Optimal, result.Stop);
        Assert.True(result.Binding.Length > 2, $"{result.Binding.Length} binding");
        Assert.Equal(4.0, result.Value, 10);
    }

    [Fact]
    public void AndSteepestAscentIsStillUsuallyTheFasterRuleWhichIsTheTrade()
    {
        const int n = 8;
        const int m = 6;
        var objective = new double[n];
        for (int j = 0; j < n; j++) objective[j] = (j * 7) % 11 + 1;
        var rows = new double[m][];
        var limits = new double[m];
        for (int i = 0; i < m; i++)
        {
            rows[i] = new double[n];
            for (int j = 0; j < n; j++) rows[i][j] = (i * 3 + j) % 5 + 1;
            limits[i] = 30 + i * 7;
        }
        var program = LinearProgram.FromRows(objective, limits, rows);

        var byDantzig = Linprog.Solve(program, Pivoting.Dantzig);
        var byBland = Linprog.Solve(program, Pivoting.Bland);
        Assert.Equal(LinprogStop.Optimal, byDantzig.Stop);
        Assert.Equal(LinprogStop.Optimal, byBland.Stop);
        Assert.Equal(byBland.Value, byDantzig.Value, 8);
        Assert.True(byDantzig.Pivots.Count <= byBland.Pivots.Count,
            $"dantzig {byDantzig.Pivots.Count}, bland {byBland.Pivots.Count}");
    }
}

public class LinprogRefusalTests
{
    [Fact]
    public void RefusesANegativeLimitInsteadOfReturningAWrongAnswer()
    {
        // A negative limit means the origin is infeasible, so there is no starting corner and
        // the single-phase method here has nothing to start from. It would still produce
        // numbers — the tableau arithmetic does not care — and they would be meaningless. The
        // honest response is to say the form is wrong and name the missing phase.
        var program = LinearProgram.FromRows([1, 1], [-5, 3], [1, 0], [0, 1]);
        var error = Assert.Throws<LinprogException>(() => Linprog.Solve(program));
        Assert.Contains("second phase", error.Message);
    }

    [Fact]
    public void RefusesMismatchedShapes()
    {
        Assert.Throws<LinprogException>(() =>
            LinearProgram.FromRows([1, 1], [5, 5], [1, 0], [0, 1, 1]));

        var tooFewLimits = LinearProgram.FromRows([1, 1], [5], [1, 0]);
        var badLimits = new LinearProgram(tooFewLimits.Objective, tooFewLimits.Constraints, [5, 5]);
        Assert.Throws<LinprogException>(() => Linprog.Solve(badLimits));
    }

    [Fact]
    public void RefusesNoConstraintsAtAll()
    {
        var program = new LinearProgram([1, 1], new double[0, 2], []);
        Assert.Throws<LinprogException>(() => Linprog.Solve(program));
    }

    [Fact]
    public void RefusesToEnumerateCornersPastSixVariables()
    {
        var objective = new double[7];
        var row = new double[7];
        for (int j = 0; j < 7; j++) { objective[j] = 1; row[j] = 1; }
        var program = LinearProgram.FromRows(objective, [10], row);
        Assert.Throws<LinprogException>(() => Linprog.BruteForceCorners(program));
    }
}

public class LinprogVerifyTests
{
    [Fact]
    public void CatchesAPointThatBreaksAConstraint()
    {
        LinprogCheck check = Linprog.Verify(Programs.Factory(), [5, 6]);
        Assert.False(check.Feasible);
        Assert.Contains(0, check.Violations); // x ≤ 4.
        Assert.Contains(2, check.Violations); // 3x + 2y ≤ 18.
    }

    [Fact]
    public void CatchesANegativeVariable()
    {
        // Encoded as -(j+1) so a sign violation is distinguishable from a constraint index,
        // including index 0, which a bare list of integers would confuse.
        LinprogCheck check = Linprog.Verify(Programs.Factory(), [-1, 2]);
        Assert.False(check.Feasible);
        Assert.Contains(-1, check.Violations);
    }

    [Fact]
    public void AcceptsAPointExactlyOnTheBoundary()
    {
        // Every optimum is on the boundary, so a feasibility check that rejects the boundary
        // rejects every answer. The tolerance is there for this and not for sloppiness.
        LinprogCheck check = Linprog.Verify(Programs.Factory(), [2, 6]);
        Assert.True(check.Feasible);
        Assert.Equal(36.0, check.Objective, 10);
    }
}
