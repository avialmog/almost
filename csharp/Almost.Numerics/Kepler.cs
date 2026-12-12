namespace Almost.Numerics;

/// <summary>An orbit, by the two numbers that fix its shape and size.</summary>
/// <param name="SemiMajorAxis">Half the long diameter. Any length unit; the answers come back in it.</param>
/// <param name="Eccentricity">0 is a circle, approaching 1 is a long thin ellipse.</param>
public readonly record struct Orbit(double SemiMajorAxis, double Eccentricity);

public sealed class OrbitException(string message) : Exception(message);

/// <param name="Method">Which solver produced the answer. The fallback is not hypothetical.</param>
public readonly record struct KeplerSolution(double Value, string Method, int Iterations);

/// <param name="Fraction">Fraction of the orbital period elapsed since perihelion.</param>
/// <param name="MeanAnomaly">The angle swept at constant rate: the clock, in radians.</param>
/// <param name="EccentricAnomaly">The angle around the ellipse: the solution of Kepler's equation.</param>
/// <param name="TrueAnomaly">The true angle from the focus: what an observer actually measures.</param>
/// <param name="Radius">Distance from the focus.</param>
public readonly record struct OrbitalState(
    double Fraction,
    double MeanAnomaly,
    double EccentricAnomaly,
    double TrueAnomaly,
    double Radius,
    double X,
    double Y);

public readonly record struct NamedOrbit(string Name, double SemiMajorAxis, double Eccentricity)
{
    public Orbit Orbit => new(SemiMajorAxis, Eccentricity);
}

/// <summary>
/// Where is the planet? — Kepler's equation, solved with the root-finders.
///
/// <para>This is the oldest application of numerical root-finding and still one of the cleanest. Two
/// of Kepler's laws give the shape of an orbit and the fact that it sweeps equal areas in equal
/// times; together they say that the angle swept, M, relates to the angle around the ellipse, E, by
/// M = E - e·sin E, and that is the whole problem.</para>
///
/// <para>Going from E to M is a line of arithmetic. Going the other way — the direction every actual
/// question needs, because time is what you have — cannot be done in closed form. There is no
/// formula for E in terms of M. For three and a half centuries the answer has been: solve it
/// numerically.</para>
///
/// <para>So this module is not an illustration of the root-finders. It is the reason they
/// exist.</para>
/// </summary>
public static class Kepler
{
    private static void CheckOrbit(Orbit orbit)
    {
        if (!(orbit.Eccentricity >= 0 && orbit.Eccentricity < 1))
            throw new OrbitException("this module handles closed elliptical orbits: 0 ≤ e < 1");
        if (!(orbit.SemiMajorAxis > 0))
            throw new OrbitException("the semi-major axis must be positive");
    }

    /// <summary>Kepler's equation as a function whose root is the eccentric anomaly.</summary>
    public static Func<double, double> Residual(double meanAnomaly, double eccentricity) =>
        e => e - eccentricity * Math.Sin(e) - meanAnomaly;

    /// <summary>Its derivative, which is what lets Newton's method be used at all.</summary>
    public static Func<double, double> Derivative(double eccentricity) =>
        e => 1 - eccentricity * Math.Cos(e);

    /// <summary>
    /// Solve Kepler's equation for the eccentric anomaly.
    ///
    /// <para>Newton's method, because the derivative is free and the function is well behaved — with
    /// one exception that decides the starting guess. The derivative 1 - e·cos E approaches zero as e
    /// approaches 1 at E = 0, so for a near-parabolic orbit near perihelion Newton is being asked to
    /// follow a nearly horizontal tangent, and a careless start diverges.</para>
    ///
    /// <para>The starting guess below is the standard one, and it is the whole reason this is
    /// reliable: E ≈ M for a nearly circular orbit, and a shifted form near perihelion of an
    /// eccentric one. The bisection fallback is not decoration either — it is what makes the
    /// function total. If Newton fails to converge, the answer is known to lie within 1 of M for any
    /// eccentricity, because |E - M| = |e·sin E| ≤ e &lt; 1, and bisection on that bracket cannot
    /// fail.</para>
    /// </summary>
    public static KeplerSolution EccentricAnomaly(double meanAnomaly, double eccentricity,
        double tolerance = 1e-13)
    {
        if (!(eccentricity >= 0 && eccentricity < 1))
            throw new OrbitException("this module handles closed elliptical orbits: 0 ≤ e < 1");

        // Reduce to one revolution. Without this a time far from the epoch gives a huge M and a
        // starting guess far from any root.
        double twoPi = 2 * Math.PI;
        double m = (meanAnomaly % twoPi + twoPi) % twoPi;

        var f = Residual(m, eccentricity);
        var df = Derivative(eccentricity);

        // The starting guess. For a nearly circular orbit E ≈ M; for an eccentric one near
        // perihelion the shift captures the shape, which the bare linear guess does not.
        double start = m;
        if (eccentricity > 0.8)
        {
            double sign = m < Math.PI ? 1 : -1;
            start = m + sign * 0.85 * eccentricity;
        }

        RootResult byNewton = Roots.Newton(f, df, start, new RootOptions(tolerance, 60));
        if (byNewton.Stop == RootStop.Tolerance)
            return new KeplerSolution(byNewton.Root, "newton", byNewton.Iterations.Count);

        // The guarantee. |E - M| ≤ e < 1 always, so this bracket always contains the root.
        RootResult byBisection = Roots.Bisection(f, m - 1.1, m + 1.1, new RootOptions(0, 200));
        if (byBisection.Stop != RootStop.Tolerance)
            throw new OrbitException(
                $"Kepler's equation did not solve for M = {m}, e = {eccentricity}");
        return new KeplerSolution(byBisection.Root, "bisection", byBisection.Iterations.Count);
    }

    /// <summary>The same solve by each method, for the lesson's side-by-side comparison.</summary>
    public static Dictionary<string, RootResult> SolveEveryWay(double meanAnomaly,
        double eccentricity)
    {
        var f = Residual(meanAnomaly, eccentricity);
        var df = Derivative(eccentricity);
        return new Dictionary<string, RootResult>
        {
            ["newton"] = Roots.Newton(f, df, meanAnomaly, new RootOptions(1e-13, 100)),
            ["secant"] = Roots.Secant(f, meanAnomaly, meanAnomaly + 0.5, new RootOptions(1e-13, 100)),
            ["bisection"] = Roots.Bisection(f, meanAnomaly - 1.1, meanAnomaly + 1.1,
                new RootOptions(1e-13, 100)),
        };
    }

    /// <summary>
    /// The position of a body in its orbit at a given fraction of its period.
    ///
    /// <para>The three anomalies are worth keeping distinct, because conflating them is the usual
    /// bug. The <em>mean</em> anomaly is a clock — it advances at a constant rate and is not an angle
    /// anything is at. The <em>eccentric</em> anomaly is an angle in the circle the ellipse is
    /// squashed from. The <em>true</em> anomaly is the angle you would measure with a telescope. Only
    /// the first is linear in time, and getting from it to the others is this module's entire
    /// job.</para>
    /// </summary>
    public static OrbitalState PositionAt(Orbit orbit, double fraction)
    {
        CheckOrbit(orbit);
        double a = orbit.SemiMajorAxis, e = orbit.Eccentricity;
        double meanAnomaly = 2 * Math.PI * fraction;
        double eccentric = EccentricAnomaly(meanAnomaly, e).Value;

        double radius = a * (1 - e * Math.Cos(eccentric));
        // The true anomaly via Atan2 of the two components, rather than via an arccosine. The
        // arccosine form loses the quadrant and is the classic source of an orbit that mirrors
        // itself at aphelion.
        double trueAnomaly = Math.Atan2(Math.Sqrt(1 - e * e) * Math.Sin(eccentric),
            Math.Cos(eccentric) - e);

        return new OrbitalState(fraction, meanAnomaly, eccentric, trueAnomaly, radius,
            a * (Math.Cos(eccentric) - e),
            a * Math.Sqrt(1 - e * e) * Math.Sin(eccentric));
    }

    /// <summary>
    /// A whole orbit, sampled at equal time steps. Unequal spacing in the plot is Kepler's second
    /// law made visible.
    /// </summary>
    public static OrbitalState[] Trace(Orbit orbit, int samples = 64)
    {
        var states = new OrbitalState[samples];
        for (int i = 0; i < samples; i++) states[i] = PositionAt(orbit, (double)i / samples);
        return states;
    }

    /// <summary>
    /// The orbital period from the semi-major axis, by Kepler's third law.
    ///
    /// <para><paramref name="gravitationalParameter"/> is GM for the central body, in units matching
    /// the axis. For the Sun with the axis in astronomical units and the period in years it is 4π²,
    /// which makes the formula collapse to T = a^(3/2) — the form Kepler published, before anyone
    /// knew why.</para>
    /// </summary>
    public static double Period(double semiMajorAxis, double gravitationalParameter = 0)
    {
        if (!(semiMajorAxis > 0))
            throw new OrbitException("the semi-major axis must be positive");
        double mu = gravitationalParameter == 0 ? 4 * Math.PI * Math.PI : gravitationalParameter;
        return 2 * Math.PI * Math.Sqrt(Math.Pow(semiMajorAxis, 3) / mu);
    }

    /// <summary>Earth and a few neighbours, for a lesson that uses real numbers.</summary>
    public static readonly NamedOrbit[] Planets =
    [
        new("Mercury", 0.387098, 0.205630),
        new("Venus", 0.723332, 0.006772),
        new("Earth", 1.000001, 0.016708),
        new("Mars", 1.523679, 0.093400),
        new("Halley", 17.834, 0.967),
    ];
}
