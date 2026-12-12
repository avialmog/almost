namespace Almost.Numerics;

/// <summary>Position and velocity in the orbital plane: the state an integrator carries.</summary>
public readonly record struct State(double X, double Y, double Vx, double Vy)
{
    public double[] ToVector() => [X, Y, Vx, Vy];

    public static State FromVector(IReadOnlyList<double> y) => new(y[0], y[1], y[2], y[3]);
}

/// <summary>Which integrator to run an orbit with.</summary>
public enum OrbitMethod
{
    Euler,
    Rk4,
    DormandPrince,
}

/// <param name="EnergyDrift">The worst relative drift in energy over the whole run.</param>
/// <param name="MomentumDrift">The worst relative drift in angular momentum.</param>
/// <param name="PositionError">The largest distance from the exact Kepler position, at the sampled times.</param>
public sealed record OrbitRun(
    OdeSolution Solution,
    double EnergyDrift,
    double MomentumDrift,
    double PositionError);

/// <summary>
/// The two-body problem, integrated — and a check on the integrator that the integrator cannot
/// perform on itself.
///
/// <para>Kepler's equation gives the exact answer for two bodies. That makes this the ideal test of
/// an ODE solver: integrate Newton's law of gravitation step by step, then compare with the closed
/// form. Any disagreement is the solver's, and the three failure modes from <see cref="Ode"/> show
/// up here as things one can see — an orbit that spirals outward, an orbit that precesses when it
/// should close, an orbit that survives a thousand revolutions.</para>
///
/// <para>Two conserved quantities make this especially good as a diagnostic: energy and angular
/// momentum. Both are exactly constant for the true motion, so any drift in them is pure numerical
/// error, measurable without knowing the right answer. That is rarer and more valuable than it
/// sounds — most problems have no such check.</para>
/// </summary>
public static class OrbitIntegration
{
    /// <summary>GM for the Sun with distances in astronomical units and time in years.</summary>
    public const double SolarMu = 4 * Math.PI * Math.PI;

    /// <summary>
    /// The equations of motion: acceleration is -GM r / |r|³.
    ///
    /// <para>Note the cube. The force falls off as 1/r², and the extra power turns the direction
    /// vector into a unit vector. Writing 1/r² here and forgetting to normalise is the single most
    /// common mistake in this code, and it does not crash — it produces a slightly wrong force law
    /// with orbits that precess, which looks like an integrator problem and is not.</para>
    /// </summary>
    public static Derivative Gravity(double gravitationalParameter = SolarMu)
    {
        return (_, y) =>
        {
            double x = y[0], yPos = y[1], vx = y[2], vy = y[3];
            double r = Math.Sqrt(x * x + yPos * yPos);
            double cube = r * r * r;
            return [vx, vy, -gravitationalParameter * x / cube, -gravitationalParameter * yPos / cube];
        };
    }

    /// <summary>
    /// The state at perihelion for a given orbit: the natural place to start.
    ///
    /// <para>At perihelion the velocity is perpendicular to the radius, so the initial state needs
    /// no trigonometry — which removes one source of error from every experiment built on it.</para>
    /// </summary>
    public static State PerihelionState(Orbit orbit, double gravitationalParameter = SolarMu)
    {
        double a = orbit.SemiMajorAxis, e = orbit.Eccentricity;
        double r = a * (1 - e);
        // From the vis-viva equation: v² = GM(2/r - 1/a).
        double speed = Math.Sqrt(gravitationalParameter * (2 / r - 1 / a));
        return new State(r, 0, 0, speed);
    }

    /// <summary>
    /// Specific orbital energy: kinetic plus potential, per unit mass. Exactly constant in truth.
    /// </summary>
    public static double Energy(State state, double gravitationalParameter = SolarMu)
    {
        double speedSquared = state.Vx * state.Vx + state.Vy * state.Vy;
        return speedSquared / 2
            - gravitationalParameter / Math.Sqrt(state.X * state.X + state.Y * state.Y);
    }

    /// <summary>
    /// Specific angular momentum. Also exactly constant, and conserved by different mechanisms,
    /// which is why measuring both says more than measuring either.
    /// </summary>
    public static double AngularMomentum(State state) => state.X * state.Vy - state.Y * state.Vx;

    /// <summary>
    /// Integrate an orbit and measure the three things worth measuring.
    ///
    /// <para><c>PositionError</c> is the honest one — it compares against the exact solution, which
    /// is available only because this problem has one. The two drifts are what remains available for
    /// a problem that does not, which is why they are worth learning to read.</para>
    /// </summary>
    public static OrbitRun Run(Orbit orbit, double revolutions, OrbitMethod method,
        int stepsPerRevolution = 200, double tolerance = 1e-10,
        double gravitationalParameter = SolarMu)
    {
        double period = 2 * Math.PI
            * Math.Sqrt(Math.Pow(orbit.SemiMajorAxis, 3) / gravitationalParameter);
        State start = PerihelionState(orbit, gravitationalParameter);
        Derivative f = Gravity(gravitationalParameter);
        double tEnd = period * revolutions;

        OdeSolution solution = method switch
        {
            OrbitMethod.DormandPrince => Ode.DormandPrince(f, 0, tEnd, start.ToVector(),
                new AdaptiveOdeOptions(Tolerance: tolerance)),
            OrbitMethod.Rk4 => Ode.Rk4(f, 0, start.ToVector(), period / stepsPerRevolution,
                (int)Math.Round(stepsPerRevolution * revolutions)),
            _ => Ode.Euler(f, 0, start.ToVector(), period / stepsPerRevolution,
                (int)Math.Round(stepsPerRevolution * revolutions)),
        };

        double energy0 = Energy(start, gravitationalParameter);
        double momentum0 = AngularMomentum(start);
        double energyDrift = 0, momentumDrift = 0, positionError = 0;

        foreach (OdeStep step in solution.Steps)
        {
            State state = State.FromVector(step.Y);
            energyDrift = Math.Max(energyDrift,
                Math.Abs((Energy(state, gravitationalParameter) - energy0) / energy0));
            momentumDrift = Math.Max(momentumDrift,
                Math.Abs((AngularMomentum(state) - momentum0) / momentum0));
            OrbitalState exact = Kepler.PositionAt(orbit, step.T / period);
            positionError = Math.Max(positionError,
                Math.Sqrt(Math.Pow(state.X - exact.X, 2) + Math.Pow(state.Y - exact.Y, 2)));
        }

        return new OrbitRun(solution, energyDrift, momentumDrift, positionError);
    }

    /// <summary>
    /// How far the orbit's perihelion has rotated after a whole number of revolutions.
    ///
    /// <para>Zero for the true two-body motion — the ellipse closes exactly. A numerical orbit's
    /// perihelion creeps, and the creep is the most visible of all integration errors because it
    /// accumulates in a direction rather than cancelling. (The real precession of Mercury is a
    /// relativistic effect of a few arcseconds a century; a careless integrator can manufacture
    /// degrees of it, which is a trap in the history of this calculation.)</para>
    /// </summary>
    public static double PerihelionDrift(OrbitRun run)
    {
        State first = State.FromVector(run.Solution.Steps[0].Y);
        State last = State.FromVector(run.Solution.Steps[^1].Y);
        double drift = Math.Atan2(last.Y, last.X) - Math.Atan2(first.Y, first.X);
        while (drift > Math.PI) drift -= 2 * Math.PI;
        while (drift < -Math.PI) drift += 2 * Math.PI;
        return drift;
    }
}
