namespace Almost.Numerics.Tests;

public class OrbitSetupTests
{
    private static readonly Orbit Circular = new(1, 0);
    private static readonly Orbit Elliptical = new(1, 0.5);

    [Fact]
    public void StartsAtPerihelionWithVelocityPerpendicularToTheRadius()
    {
        State state = OrbitIntegration.PerihelionState(Elliptical);
        Assert.Equal(0.0, state.Y);
        Assert.Equal(0.0, state.Vx);
        Assert.Equal(0.5, state.X, 12);
    }

    [Fact]
    public void GivesACircularOrbitTheCircularSpeed()
    {
        // v = 2πa/T, and with GM = 4π² and a = 1 the period is 1, so v = 2π.
        Assert.Equal(2 * Math.PI, OrbitIntegration.PerihelionState(Circular).Vy, 10);
    }

    [Fact]
    public void RoundTripsThroughTheStateVector()
    {
        State state = OrbitIntegration.PerihelionState(Elliptical);
        Assert.Equal(state, State.FromVector(state.ToVector()));
    }

    [Fact]
    public void HasTheEnergyAndAngularMomentumTheOrbitShouldHave()
    {
        // E = -GM/2a for any ellipse, and L = √(GM·a(1-e²)). Independent formulas, so this
        // checks the vis-viva speed rather than restating it.
        const double gm = OrbitIntegration.SolarMu;
        State state = OrbitIntegration.PerihelionState(Elliptical);
        Assert.Equal(-gm / 2, OrbitIntegration.Energy(state), 9);
        Assert.Equal(Math.Sqrt(gm * (1 - 0.25)), OrbitIntegration.AngularMomentum(state), 9);
    }
}

public class GravityLawTests
{
    [Fact]
    public void PointsTowardsTheOrigin()
    {
        var f = OrbitIntegration.Gravity();
        double[] derivative = f(0, [1, 1, 0, 0]);
        Assert.True(derivative[2] < 0);
        Assert.True(derivative[3] < 0);
    }

    [Fact]
    public void FallsOffAsTheInverseSquareOfTheDistance()
    {
        var f = OrbitIntegration.Gravity();
        double near = Math.Abs(f(0, [1, 0, 0, 0])[2]);
        double far = Math.Abs(f(0, [2, 0, 0, 0])[2]);
        Assert.Equal(4.0, near / far, 10);
    }

    [Fact]
    public void HasTheMagnitudeGmOverRSquaredAndNotRCubed()
    {
        // The cube in the code is the normalisation; the physics is the square. Measuring the
        // magnitude rather than reading the code is the check that catches a missing normalise —
        // a mistake that does not crash, and shows up as an orbit that precesses.
        var f = OrbitIntegration.Gravity();
        double[] derivative = f(0, [3, 4, 0, 0]); // r = 5.
        double magnitude = Math.Sqrt(derivative[2] * derivative[2] + derivative[3] * derivative[3]);
        Assert.Equal(OrbitIntegration.SolarMu / 25, magnitude, 10);
    }
}

public class IntegratingAgainstTheExactAnswerTests
{
    private static readonly Orbit Circular = new(1, 0);
    private static readonly Orbit Eccentric = new(1, 0.7);

    [Fact]
    public void Rk4FollowsACircularOrbitForOneRevolutionToNineDigits()
    {
        var run = OrbitIntegration.Run(Circular, 1, OrbitMethod.Rk4, stepsPerRevolution: 400);
        Assert.True(run.PositionError < 1e-8, $"error {run.PositionError}");
    }

    [Fact]
    public void AndAnEccentricOneLessWellAtTheSameStepSize()
    {
        // Perihelion is where the motion is fastest, so a uniform step resolves it worst. The
        // same solver, the same step count, and orders of magnitude more error — which is the
        // argument for adaptive stepping, made without mentioning adaptive stepping.
        var round = OrbitIntegration.Run(Circular, 1, OrbitMethod.Rk4, stepsPerRevolution: 400);
        var eccentric = OrbitIntegration.Run(Eccentric, 1, OrbitMethod.Rk4, stepsPerRevolution: 400);
        Assert.True(eccentric.PositionError > round.PositionError * 100,
            $"{eccentric.PositionError} vs {round.PositionError}");
    }

    [Fact]
    public void EulerIsHopelessAtAStepSizeWhereRk4IsExcellent()
    {
        var byEuler = OrbitIntegration.Run(Circular, 1, OrbitMethod.Euler, stepsPerRevolution: 400);
        var byRk4 = OrbitIntegration.Run(Circular, 1, OrbitMethod.Rk4, stepsPerRevolution: 400);
        Assert.True(byEuler.PositionError > byRk4.PositionError * 1e5);
        Assert.True(byEuler.PositionError > 0.01, $"euler error {byEuler.PositionError}");
    }

    [Fact]
    public void TheAdaptiveSolverSpendsItsStepsAtPerihelionWhereTheyAreNeeded()
    {
        var run = OrbitIntegration.Run(Eccentric, 1, OrbitMethod.DormandPrince, tolerance: 1e-10);
        var steps = run.Solution.Steps;

        var nearPerihelion = new List<double>();
        var nearAphelion = new List<double>();
        for (int i = 1; i < steps.Count; i++)
        {
            double r = Math.Sqrt(steps[i].Y[0] * steps[i].Y[0] + steps[i].Y[1] * steps[i].Y[1]);
            double gap = steps[i].T - steps[i - 1].T;
            if (r < 0.4) nearPerihelion.Add(gap);
            if (r > 1.5) nearAphelion.Add(gap);
        }

        Assert.NotEmpty(nearPerihelion);
        Assert.NotEmpty(nearAphelion);
        Assert.True(nearAphelion.Max() > nearPerihelion.Min() * 5,
            $"aphelion {nearAphelion.Max()} vs perihelion {nearPerihelion.Min()}");
    }

    [Fact]
    public void AndGetsTheWholeOrbitRightWithoutBeingToldAStepSize()
    {
        var run = OrbitIntegration.Run(Eccentric, 1, OrbitMethod.DormandPrince, tolerance: 1e-11);
        Assert.True(run.PositionError < 1e-7, $"error {run.PositionError}");
    }
}

public class ConservationTests
{
    private static readonly Orbit Circular = new(1, 0);

    [Fact]
    public void EulerGainsEnergySteadilySoTheOrbitSpiralsOutward()
    {
        var run = OrbitIntegration.Run(Circular, 5, OrbitMethod.Euler, stepsPerRevolution: 400);
        Assert.True(run.EnergyDrift > 0.01, $"drift {run.EnergyDrift}");

        // And it is one-directional rather than oscillating, which is what makes it fatal:
        // halving the step halves the rate and changes nothing about the eventual outcome.
        double first = OrbitIntegration.Energy(State.FromVector(run.Solution.Steps[0].Y));
        double last = OrbitIntegration.Energy(State.FromVector(run.Solution.Steps[^1].Y));
        Assert.True(last > first, $"{first} then {last}");
    }

    [Fact]
    public void Rk4ConservesEnergyToManyDigitsOverTheSameRun()
    {
        var byRk4 = OrbitIntegration.Run(Circular, 5, OrbitMethod.Rk4, stepsPerRevolution: 400);
        var byEuler = OrbitIntegration.Run(Circular, 5, OrbitMethod.Euler, stepsPerRevolution: 400);
        Assert.True(byRk4.EnergyDrift < 1e-8, $"rk4 drift {byRk4.EnergyDrift}");
        // Eight orders of magnitude for four times the work per step.
        Assert.True(byRk4.EnergyDrift < byEuler.EnergyDrift / 1e6,
            $"rk4 {byRk4.EnergyDrift} vs euler {byEuler.EnergyDrift}");
    }

    [Fact]
    public void LosesAngularMomentumTooAndTheAlgebraSaysExactlyWhy()
    {
        // This suite's author expected the opposite here and the measurement corrected them, so
        // the reasoning is worth writing out. Explicit Euler sets x' = x + hv and
        // v' = v + h·a(x), so
        //
        //     L' = x' × v' = (x + hv) × (v + h·a) = L + h(x × a) + h²(v × a)
        //
        // The h term vanishes because gravity is central — x × a = 0 — which is the fact that
        // suggests momentum should be safe. But the h² term does not vanish, and it has a
        // consistent sign around the orbit, so momentum drifts as surely as energy does.
        //
        // Measured over five revolutions at 400 steps each: energy 0.37, momentum 0.26. So the
        // centrality of the force buys a factor of about 1.4, not the order of magnitude the
        // h-term argument alone would suggest — the h² term dominates both.
        var run = OrbitIntegration.Run(Circular, 5, OrbitMethod.Euler, stepsPerRevolution: 400);
        Assert.True(run.MomentumDrift > 0.1, $"momentum drift {run.MomentumDrift}");
        Assert.True(run.MomentumDrift < run.EnergyDrift);
        Assert.True(run.EnergyDrift / run.MomentumDrift < 3,
            $"ratio {run.EnergyDrift / run.MomentumDrift}");

        // The lesson for diagnostics: a conserved quantity coming out wrong is proof of error,
        // and a conserved quantity coming out right is only evidence. Neither tells you in
        // advance which quantity will be the sensitive one, so measure both.
    }

    [Fact]
    public void TheAdaptiveSolverHoldsBothOverAHundredRevolutions()
    {
        var run = OrbitIntegration.Run(Circular, 100, OrbitMethod.DormandPrince, tolerance: 1e-12);
        Assert.True(run.EnergyDrift < 1e-6, $"energy {run.EnergyDrift}");
        Assert.True(run.MomentumDrift < 1e-9, $"momentum {run.MomentumDrift}");
    }
}

public class PrecessionTests
{
    private static readonly Orbit Elliptical = new(1, 0.5);

    [Fact]
    public void EulersOrbitDoesNotClose()
    {
        var run = OrbitIntegration.Run(Elliptical, 1, OrbitMethod.Euler, stepsPerRevolution: 500);
        double drift = Math.Abs(OrbitIntegration.PerihelionDrift(run));
        Assert.True(drift > 0.01, $"drift {drift} radians");
    }

    [Fact]
    public void Rk4sVeryNearlyDoesAMicroradianAgainstEulersTenthOfARadian()
    {
        double byRk4 = Math.Abs(OrbitIntegration.PerihelionDrift(
            OrbitIntegration.Run(Elliptical, 1, OrbitMethod.Rk4, stepsPerRevolution: 500)));
        double byEuler = Math.Abs(OrbitIntegration.PerihelionDrift(
            OrbitIntegration.Run(Elliptical, 1, OrbitMethod.Euler, stepsPerRevolution: 500)));
        Assert.True(byRk4 < 1e-5, $"rk4 drift {byRk4}");
        Assert.True(byRk4 < byEuler / 1000, $"rk4 {byRk4} vs euler {byEuler}");
    }

    [Fact]
    public void AndTheExactSolutionClosesByConstructionWhichIsTheReference()
    {
        OrbitalState start = Kepler.PositionAt(Elliptical, 0);
        OrbitalState end = Kepler.PositionAt(Elliptical, 1);
        Assert.Equal(start.X, end.X, 12);
        Assert.Equal(start.Y, end.Y, 12);
    }
}
