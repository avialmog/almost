using Almost.Numerics;

namespace Almost.Numerics.Tests;

/// <summary>
/// The problems used throughout. Each one is here to provoke a specific failure.
/// </summary>
internal static class Problems
{
    /// <summary>y' = y, y(0) = 1. Exact answer e^t. The calibration problem: smooth, nothing clever.</summary>
    public static double[] Exponential(double t, double[] y) => [y[0]];
    public static double[] ExponentialExact(double t) => [Math.Exp(t)];

    /// <summary>y' = -1000(y - cos t) - sin t. Stiff: a 1/1000 timescale glued to a 1 timescale.</summary>
    public static double[] Stiff(double t, double[] y) => [-1000 * (y[0] - Math.Cos(t)) - Math.Sin(t)];

    /// <summary>The harmonic oscillator as a system: x'' = -x, written as x' = v, v' = -x.</summary>
    public static double[] Oscillator(double t, double[] y) => [y[1], -y[0]];
    public static double[] OscillatorExact(double t) => [Math.Cos(t), -Math.Sin(t)];
}

public class OdeConvergenceOrderTests
{
    [Fact]
    public void EulerIsFirstOrder()
    {
        double order = Ode.ObservedOrder(Ode.Euler, Problems.Exponential, 0, [1], 1,
            Problems.ExponentialExact);
        // Not 1.000: the order is asymptotic, and 20 steps is not the asymptote.
        Assert.InRange(order, 0.9, 1.1);
    }

    [Fact]
    public void MidpointIsSecondOrder()
    {
        double order = Ode.ObservedOrder(Ode.Midpoint, Problems.Exponential, 0, [1], 1,
            Problems.ExponentialExact);
        Assert.InRange(order, 1.9, 2.1);
    }

    [Fact]
    public void Rk4IsFourthOrder()
    {
        double order = Ode.ObservedOrder(Ode.Rk4, Problems.Exponential, 0, [1], 1,
            Problems.ExponentialExact);
        Assert.InRange(order, 3.9, 4.1);
    }

    [Fact]
    public void OrderIsWhatMattersAndNotEvaluationCount()
    {
        // RK4 does four evaluations per step to Euler's one, so at equal evaluation counts the
        // comparison is 25 RK4 steps against 100 Euler steps. The higher order still wins by
        // thirteen orders of magnitude, which is why counting evaluations per step is the wrong
        // way to compare methods.
        double[] eulerEnd = Ode.Euler(Problems.Exponential, 0, [1], 1.0 / 100, 100).Steps[^1].Y;
        var rk4 = Ode.Rk4(Problems.Exponential, 0, [1], 1.0 / 25, 25);
        double[] rk4End = rk4.Steps[^1].Y;

        double truth = Math.E;
        double eulerError = Math.Abs(eulerEnd[0] - truth);
        double rk4Error = Math.Abs(rk4End[0] - truth);

        Assert.Equal(100, rk4.Evaluations); // Same budget.
        Assert.True(eulerError > 1e-2, $"euler error {eulerError}");
        Assert.True(rk4Error < 1e-7, $"rk4 error {rk4Error}");
    }

    [Fact]
    public void EulerAlwaysUndershootsAConvexSolution()
    {
        // A structural error, not a random one. e^t is convex, so its tangent lies below it, and
        // every Euler step therefore lands low. The errors do not cancel; they accumulate in one
        // direction. Knowing the sign of a method's error is often more useful than its size.
        var solution = Ode.Euler(Problems.Exponential, 0, [1], 0.1, 10);
        foreach (var step in solution.Steps.Skip(1))
            Assert.True(step.Y[0] < Math.Exp(step.T), $"at t={step.T}");
    }
}

public class OdeStabilityTests
{
    [Fact]
    public void ExplicitEulerExplodesOnAStiffProblemAtAReasonableStep()
    {
        // The stiff term has rate -1000, so explicit Euler's stability limit is h < 2/1000.
        // At h = 0.01 the amplification factor is |1 - 1000·0.01| = 9 per step: not an inaccurate
        // answer but a meaningless one, growing by a factor of nine every step forever.
        var solution = Ode.Euler(Problems.Stiff, 0, [1.5], 0.01, 100).Steps[^1];
        Assert.True(Math.Abs(solution.Y[0]) > 1e30, $"got {solution.Y[0]}");
    }

    [Fact]
    public void ImplicitEulerIsFineAtTheSameStep()
    {
        // Same problem, same step, same first-order accuracy. The difference is entirely
        // stability: backward Euler's amplification factor is 1/(1 + 1000h), which is below one
        // for every positive h, so the fast transient decays instead of growing.
        var solution = Ode.ImplicitEuler(Problems.Stiff, 0, [1.5], 0.01, 100).Steps[^1];
        // After the transient dies the solution is cos t; at t = 1 that is 0.5403.
        Assert.Equal(Math.Cos(1.0), solution.Y[0], 2);
    }

    [Fact]
    public void ExplicitEulerIsFineTooIfYouPayForTheStep()
    {
        // h = 0.001 is inside the stability limit, so it works — at ten times the steps, to
        // resolve a transient that is over by t = 0.01. That is the whole cost of stiffness.
        var solution = Ode.Euler(Problems.Stiff, 0, [1.5], 0.001, 1000).Steps[^1];
        Assert.Equal(Math.Cos(1.0), solution.Y[0], 2);
    }

    [Fact]
    public void ImplicitEulerCostsFarMoreEvaluationsPerStep()
    {
        // Honesty about the price: each step runs a Newton iteration, and each Newton iteration
        // builds a Jacobian by finite differences. Implicit methods are not free lunches; they
        // are a trade of per-step cost for permission to take bigger steps.
        var explicitRun = Ode.Euler(Problems.Stiff, 0, [1.5], 0.01, 100);
        var implicitRun = Ode.ImplicitEuler(Problems.Stiff, 0, [1.5], 0.01, 100);
        Assert.Equal(100, explicitRun.Evaluations);
        Assert.True(implicitRun.Evaluations > 300, $"got {implicitRun.Evaluations}");
    }
}

public class OdeDriftTests
{
    private static double Energy(double[] y) => 0.5 * (y[0] * y[0] + y[1] * y[1]);

    [Fact]
    public void EulerLosesTheOrbitEvenThoughItIsConverging()
    {
        // The harmonic oscillator conserves energy exactly. Euler does not, and the error is
        // one-sided: each step moves along the tangent, which leaves the circle outwards, so the
        // "orbit" spirals out for ever. This is not inaccuracy that a smaller step removes — it
        // is a qualitative property the method does not have.
        var solution = Ode.Euler(Problems.Oscillator, 0, [1, 0], 0.01, 2000); // 20 time units.
        double start = Energy(solution.Steps[0].Y);
        double end = Energy(solution.Steps[^1].Y);
        Assert.True(end > start * 1.1, $"energy {start} -> {end}");
    }

    [Fact]
    public void SmallerStepsSlowTheDriftButDoNotStopIt()
    {
        double DriftAt(double h, int steps)
        {
            var solution = Ode.Euler(Problems.Oscillator, 0, [1, 0], h, steps);
            return Energy(solution.Steps[^1].Y) / Energy(solution.Steps[0].Y) - 1;
        }
        double coarse = DriftAt(0.01, 2000);
        double fine = DriftAt(0.005, 4000);
        // Halving h roughly halves the drift over the same interval — first order, as expected —
        // and never reaches zero. Ten times the accuracy costs ten times the work, for ever.
        Assert.True(fine < coarse, $"{fine} should be below {coarse}");
        Assert.InRange(coarse / fine, 1.7, 2.3);
    }

    [Fact]
    public void Rk4DriftsFarLessButStillInOneDirection()
    {
        // Fourth order makes the per-step energy error h^5 instead of h^2, which at h = 0.01 is
        // a different universe. But the direction is still fixed, so over a long enough run it
        // too loses the orbit. Symplectic integrators exist for exactly this reason: they trade
        // accuracy per step for a conserved quantity that holds for ever.
        var solution = Ode.Rk4(Problems.Oscillator, 0, [1, 0], 0.01, 2000);
        double ratio = Energy(solution.Steps[^1].Y) / Energy(solution.Steps[0].Y);
        Assert.True(Math.Abs(ratio - 1) < 1e-8, $"ratio {ratio}");
        Assert.NotEqual(1.0, ratio);
    }
}

public class DormandPrinceTests
{
    [Fact]
    public void ReachesTheEndpointExactly()
    {
        // Not a detail. A solver that overshoots and then interpolates back is a different
        // program from one that shortens its last step, and callers compare final values.
        var solution = Ode.DormandPrince(Problems.Exponential, 0, 1, [1]);
        Assert.Equal(1.0, solution.Steps[^1].T, 15);
    }

    [Fact]
    public void MeetsTheRequestedTolerance()
    {
        var solution = Ode.DormandPrince(Problems.Exponential, 0, 1, [1],
            new AdaptiveOdeOptions(Tolerance: 1e-10));
        double error = Math.Abs(solution.Steps[^1].Y[0] - Math.E);
        Assert.True(error < 1e-9, $"error {error}");
    }

    [Fact]
    public void TighteningTheToleranceCostsEvaluationsAndBuysAccuracy()
    {
        var loose = Ode.DormandPrince(Problems.Exponential, 0, 1, [1],
            new AdaptiveOdeOptions(Tolerance: 1e-4));
        var tight = Ode.DormandPrince(Problems.Exponential, 0, 1, [1],
            new AdaptiveOdeOptions(Tolerance: 1e-12));

        double looseError = Math.Abs(loose.Steps[^1].Y[0] - Math.E);
        double tightError = Math.Abs(tight.Steps[^1].Y[0] - Math.E);

        Assert.True(tightError < looseError, $"{tightError} vs {looseError}");
        Assert.True(tight.Evaluations > loose.Evaluations);
        // Measured: 35 evaluations against 525, so eight more digits for fifteen times the work.
        // The h^5 scaling predicts 10^(8/5) ≈ 40 times, and the run beats that because the loose
        // one is not tolerance-limited at all — five steps is as coarse as a unit interval gets.
        // The number to hold onto is the comparison that is not here: a first-order method would
        // want 10^8 times the work for the same eight digits.
        Assert.True(tight.Evaluations < loose.Evaluations * 25,
            $"{tight.Evaluations} vs {loose.Evaluations}");
    }

    [Fact]
    public void TakesLargeStepsWhereTheSolutionIsBoringAndSmallWhereItIsNot()
    {
        // y' = exp(-((t-5)/0.3)²): nothing happens, then a bell at t = 5, then nothing again.
        // The step sizes should tell that story without being told it — and they do, by a factor
        // of about fifty.
        double[] Bell(double t, double[] y) => [Math.Exp(-Math.Pow((t - 5) / 0.3, 2))];
        var solution = Ode.DormandPrince(Bell, 0, 10, [0], new AdaptiveOdeOptions(Tolerance: 1e-9));

        var sizes = new List<(double T, double H)>();
        for (int i = 1; i < solution.Steps.Count; i++)
            sizes.Add((solution.Steps[i - 1].T, solution.Steps[i].T - solution.Steps[i - 1].T));

        double nearPeak = sizes.Where(s => Math.Abs(s.T - 5) < 0.6).Max(s => s.H);
        double approaching = sizes.Where(s => s.T < 2).Max(s => s.H);
        Assert.True(approaching > nearPeak * 20, $"{approaching} vs {nearPeak}");
        // 57 steps for ten digits on a problem a fixed step would have to resolve everywhere.
        Assert.True(solution.Steps.Count < 100, $"{solution.Steps.Count} steps");
    }

    [Fact]
    public void RejectsStepsWhenTheProblemTurnsSharply()
    {
        // Rejections are the controller working, not failing. A run with zero rejections on a
        // sharp problem means the solver never pushed its luck — or never noticed the problem.
        double[] Bell(double t, double[] y) => [Math.Exp(-Math.Pow((t - 5) / 0.3, 2))];
        var solution = Ode.DormandPrince(Bell, 0, 10, [0], new AdaptiveOdeOptions(Tolerance: 1e-9));
        Assert.True(solution.Rejected > 0, "the controller never had to back off");
    }

    [Fact]
    public void StepsCanBeCappedByStabilityRatherThanByAccuracy()
    {
        // A finding worth its own test, because it contradicts the obvious reading of the one
        // above. y' = -200 t y decays to nothing by t = 0.5, so from there on the solution is
        // flat, the error estimate is zero, and the steps ought to grow without limit.
        //
        // They do not. They sit at about 0.01 for the whole remaining interval. The decay rate
        // is -200t, which grows with t, and an explicit method is stable only while |λh| is
        // roughly below 3; at t = 1.6 that pins h near 0.01 no matter how little accuracy is
        // being asked for. Push past it and the error estimate explodes, so the controller
        // backs off — the accuracy machinery enforcing a stability limit it knows nothing about.
        //
        // The consequence: an adaptive explicit solver on a stiff problem does not fail. It
        // quietly does a hundred times the work, and the only clue is the step size.
        double[] Decaying(double t, double[] y) => [-200 * t * y[0]];
        var solution = Ode.DormandPrince(Decaying, 0, 2, [1],
            new AdaptiveOdeOptions(Tolerance: 1e-9));

        var tail = new List<double>();
        for (int i = 1; i < solution.Steps.Count; i++)
            if (solution.Steps[i - 1].T > 1)
                tail.Add(solution.Steps[i].T - solution.Steps[i - 1].T);

        Assert.True(tail.Count > 50, $"only {tail.Count} steps past t=1");
        // |λh| ≈ 3 at t ≈ 1.5 gives h ≈ 3/300 = 0.01, which is what comes out.
        Assert.All(tail, h => Assert.InRange(h, 0.002, 0.02));
    }

    [Fact]
    public void HandlesASystemAndNotJustAScalar()
    {
        var solution = Ode.DormandPrince(Problems.Oscillator, 0, 10, [1, 0],
            new AdaptiveOdeOptions(Tolerance: 1e-11));
        double[] end = solution.Steps[^1].Y;
        double[] truth = Problems.OscillatorExact(10);
        Assert.Equal(truth[0], end[0], 8);
        Assert.Equal(truth[1], end[1], 8);
    }

    [Fact]
    public void WillStrideOverANarrowFeatureAndReportSuccess()
    {
        // The trap, demonstrated. The solution is flat except for a spike of width ~0.01 at
        // t = 5. The error estimate on a flat stretch is zero, so the controller multiplies the
        // step by its cap every time, and the solver steps clean over the spike.
        //
        // What makes this dangerous is the second assertion: nothing is rejected, nothing warns,
        // and the returned answer is wrong. The solver is not broken — the information simply is
        // not in the samples it took.
        double[] Spike(double t, double[] y) => [Math.Exp(-Math.Pow((t - 5) / 0.01, 2))];
        var blind = Ode.DormandPrince(Spike, 0, 10, [0], new AdaptiveOdeOptions(Tolerance: 1e-8));

        double exact = 0.01 * Math.Sqrt(Math.PI); // ∫ exp(-((t-5)/0.01)²) dt over the real line.
        Assert.True(blind.Steps[^1].Y[0] < exact / 100, $"got {blind.Steps[^1].Y[0]}");
        Assert.Equal(0, blind.Rejected);
    }

    [Fact]
    public void AndMaxStepIsTheOnlyCure()
    {
        // The caller knows the feature width; the solver cannot. maxStep is where that knowledge
        // goes, and with it the same run finds the spike.
        double[] Spike(double t, double[] y) => [Math.Exp(-Math.Pow((t - 5) / 0.01, 2))];
        var seeing = Ode.DormandPrince(Spike, 0, 10, [0],
            new AdaptiveOdeOptions(Tolerance: 1e-8, MaxStep: 0.005));

        double exact = 0.01 * Math.Sqrt(Math.PI);
        double relative = Math.Abs(seeing.Steps[^1].Y[0] - exact) / exact;
        Assert.True(relative < 1e-7, $"relative error {relative}");
    }

    [Fact]
    public void IntegratesBackwardsInTime()
    {
        // Running time backwards is not a special case: the sign of h carries it. Worth a test
        // because every comparison in the step loop has to be written in terms of the direction
        // and it is easy to write one of them as a plain `<`.
        var solution = Ode.DormandPrince(Problems.Exponential, 1, 0, [Math.E],
            new AdaptiveOdeOptions(Tolerance: 1e-11));
        Assert.Equal(0.0, solution.Steps[^1].T, 15);
        Assert.Equal(1.0, solution.Steps[^1].Y[0], 9);
    }
}
