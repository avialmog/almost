namespace Almost.Numerics.Tests;

public class KeplerEquationTests
{
    [Fact]
    public void SolvesTheEasyDirectionTriviallyWhichIsThePointOfTheContrast()
    {
        // E to M is arithmetic. The whole difficulty is that nobody ever has E.
        const double e = 0.3;
        const double eccentric = 1.2;
        double m = eccentric - e * Math.Sin(eccentric);
        Assert.Equal(eccentric, Kepler.EccentricAnomaly(m, e).Value, 11);
    }

    [Fact]
    public void RoundTripsForEveryEccentricityIncludingNearParabolic()
    {
        foreach (double e in new[] { 0, 0.01, 0.2, 0.5, 0.8, 0.95, 0.99, 0.999 })
        {
            foreach (double fraction in new[] { 0.001, 0.1, 0.25, 0.5, 0.75, 0.999 })
            {
                double m = 2 * Math.PI * fraction;
                double eccentric = Kepler.EccentricAnomaly(m, e).Value;
                Assert.Equal(m, eccentric - e * Math.Sin(eccentric), 10);
            }
        }
    }

    [Fact]
    public void IsExactForACircleWhereTheThreeAnomaliesCoincide()
    {
        var state = Kepler.PositionAt(new Orbit(1, 0), 0.3);
        Assert.Equal(state.MeanAnomaly, state.EccentricAnomaly, 12);
        Assert.Equal(state.MeanAnomaly, state.TrueAnomaly, 12);
        Assert.Equal(1.0, state.Radius, 12);
    }

    [Fact]
    public void ReducesATimeFarFromTheEpochToOneRevolution()
    {
        const double e = 0.4;
        double near = Kepler.EccentricAnomaly(1.0, e).Value;
        double far = Kepler.EccentricAnomaly(1.0 + 100 * 2 * Math.PI, e).Value;
        Assert.Equal(near, far, 10);
    }

    [Fact]
    public void HandlesNegativeMeanAnomalies()
    {
        const double e = 0.3;
        double eccentric = Kepler.EccentricAnomaly(-1.0, e).Value;
        Assert.Equal(2 * Math.PI - 1.0, eccentric - e * Math.Sin(eccentric), 10);
    }

    [Fact]
    public void RefusesTheOrbitsItDoesNotHandleRatherThanDivergingQuietly()
    {
        Assert.Throws<OrbitException>(() => Kepler.EccentricAnomaly(1, 1));
        Assert.Throws<OrbitException>(() => Kepler.EccentricAnomaly(1, 1.5));
        Assert.Throws<OrbitException>(() => Kepler.EccentricAnomaly(1, -0.1));
        Assert.Throws<OrbitException>(() => Kepler.PositionAt(new Orbit(-1, 0.1), 0));
        Assert.Throws<OrbitException>(() => Kepler.Period(0));
    }

    [Fact]
    public void UsesNewtonsMethodAndTakesVeryFewStepsDoingIt()
    {
        var result = Kepler.EccentricAnomaly(1.0, 0.2);
        Assert.Equal("newton", result.Method);
        Assert.True(result.Iterations < 8, $"{result.Iterations} iterations");
    }

    [Fact]
    public void StillConvergesWhereTheDerivativeNearlyVanishes()
    {
        // At e = 0.999 near perihelion, 1 - e·cos E is about 0.001: a nearly horizontal tangent,
        // which is where a naive starting guess sends Newton to infinity.
        var result = Kepler.EccentricAnomaly(1e-4, 0.999);
        double eccentric = result.Value;
        Assert.Equal(1e-4, eccentric - 0.999 * Math.Sin(eccentric), 12);
    }

    [Fact]
    public void AndTheFallbackIsARealGuaranteeNotDecoration()
    {
        // The bracket [M - 1.1, M + 1.1] always contains the root, because |E - M| ≤ e < 1. So
        // the residual has opposite signs at the two ends, for every eccentricity and every M.
        foreach (double e in new[] { 0.1, 0.9, 0.999 })
        {
            foreach (double m in new[] { 0.3, 2, 4, 6 })
            {
                var f = Kepler.Residual(m, e);
                Assert.NotEqual(Math.Sign(f(m - 1.1)), Math.Sign(f(m + 1.1)));
            }
        }
    }

    [Fact]
    public void HasTheDerivativeTheResidualActuallyHas()
    {
        // The test that catches a hand-differentiated formula with a sign or factor wrong —
        // which would not make Newton fail loudly, only converge slowly or to the wrong place.
        const double e = 0.45;
        var f = Kepler.Residual(1.3, e);
        var df = Kepler.Derivative(e);
        const double h = 1e-7;
        foreach (double eccentric in new[] { 0.2, 1.5, 3, 5 })
            Assert.Equal((f(eccentric + h) - f(eccentric - h)) / (2 * h), df(eccentric), 6);
    }
}

public class KeplerByEveryMethodTests
{
    [Fact]
    public void AllThreeRootFindersReachTheSameAnswer()
    {
        var results = Kepler.SolveEveryWay(1.0, 0.5);
        double expected = Kepler.EccentricAnomaly(1.0, 0.5).Value;
        foreach ((string name, RootResult result) in results)
            Assert.Equal(expected, result.Root, 10);
        Assert.Equal(3, results.Count);
    }

    [Fact]
    public void AndTheCostRankingIsTheLessonFromTheRootsModuleOnARealProblem()
    {
        var results = Kepler.SolveEveryWay(1.0, 0.5);
        int newton = results["newton"].Iterations.Count;
        int secant = results["secant"].Iterations.Count;
        int bisection = results["bisection"].Iterations.Count;

        Assert.True(newton < bisection, $"newton {newton} vs bisection {bisection}");
        Assert.True(secant < bisection, $"secant {secant} vs bisection {bisection}");
        // Bisection needs about one step per bit of the answer, every time, on every orbit.
        Assert.True(bisection > 30, $"bisection took only {bisection}");
    }
}

public class KeplersLawsTests
{
    [Fact]
    public void FirstLawTheOrbitIsAnEllipseWithTheFocusAtTheOrigin()
    {
        var orbit = new Orbit(2, 0.4);
        double a = orbit.SemiMajorAxis;
        double b = a * Math.Sqrt(1 - orbit.Eccentricity * orbit.Eccentricity);
        double centre = -a * orbit.Eccentricity;
        foreach (var state in Kepler.Trace(orbit, 32))
        {
            // ((x - centre)/a)² + (y/b)² = 1 for every point, to the last digits.
            double onEllipse = Math.Pow((state.X - centre) / a, 2) + Math.Pow(state.Y / b, 2);
            Assert.Equal(1.0, onEllipse, 10);
        }
    }

    [Fact]
    public void SecondLawEqualAreasInEqualTimesWhichIsWhyTheSamplesBunchUp()
    {
        // Sampled at equal time steps, the arc near perihelion is longer than the arc near
        // aphelion. The swept area between consecutive samples is the quantity that is equal.
        var orbit = new Orbit(1, 0.6);

        double SpreadAt(int samples)
        {
            var states = Kepler.Trace(orbit, samples);
            var areas = new double[samples];
            for (int i = 0; i < samples; i++)
            {
                var next = states[(i + 1) % samples];
                // The triangle from the focus to two consecutive samples: a chord, not the arc,
                // so this *under*-estimates the swept area by an amount that shrinks with the
                // spacing.
                areas[i] = Math.Abs(states[i].X * next.Y - next.X * states[i].Y) / 2;
            }
            return (areas.Max() - areas.Min()) / areas.Max();
        }

        // At 64 samples the triangles differ by about 2.4%, and that residue is the chord
        // approximation rather than the law: refining the sampling four-fold cuts it by about
        // sixteen, which is the second-order behaviour of a chord against its arc.
        double coarse = SpreadAt(64);
        double fine = SpreadAt(256);
        Assert.True(coarse < 0.03, $"coarse spread {coarse}");
        Assert.True(coarse / fine > 10, $"ratio {coarse / fine}");
        Assert.True(fine < 0.002, $"fine spread {fine}");

        // And the arcs themselves are very much not equal, which is the visible version.
        var trace = Kepler.Trace(orbit, 64);
        var arcs = new double[64];
        for (int i = 0; i < 64; i++)
        {
            var next = trace[(i + 1) % 64];
            arcs[i] = Math.Sqrt(Math.Pow(next.X - trace[i].X, 2) + Math.Pow(next.Y - trace[i].Y, 2));
        }
        Assert.True(arcs.Max() / arcs.Min() > 3, $"arc ratio {arcs.Max() / arcs.Min()}");
    }

    [Fact]
    public void ThirdLawThePeriodGoesAsTheThreeHalvesPowerOfTheAxis()
    {
        Assert.Equal(1.0, Kepler.Period(1), 10);
        Assert.Equal(8.0, Kepler.Period(4), 10);
        foreach (var planet in Kepler.Planets)
            Assert.Equal(Math.Pow(planet.SemiMajorAxis, 1.5), Kepler.Period(planet.SemiMajorAxis), 8);
    }

    [Fact]
    public void ReproducesTheRealOrbitalPeriodsOfThePlanets()
    {
        // The check that the whole chain is pointed at reality and not only at itself: these
        // are measured periods in years, and the formula reproduces them from the axis alone.
        var known = new Dictionary<string, double>
        {
            ["Mercury"] = 0.2408,
            ["Venus"] = 0.6152,
            ["Earth"] = 1.0,
            ["Mars"] = 1.8808,
            ["Halley"] = 75.3,
        };
        foreach (var planet in Kepler.Planets)
        {
            double expected = known[planet.Name];
            double computed = Kepler.Period(planet.SemiMajorAxis);
            Assert.True(Math.Abs(computed - expected) <= (expected > 10 ? 0.5 : 0.005),
                $"{planet.Name}: expected {expected}, computed {computed}");
        }
    }

    [Fact]
    public void PutsPerihelionAndAphelionWhereTheyBelong()
    {
        var orbit = new Orbit(1, 0.5);
        var perihelion = Kepler.PositionAt(orbit, 0);
        var aphelion = Kepler.PositionAt(orbit, 0.5);
        Assert.Equal(0.5, perihelion.Radius, 10);
        Assert.Equal(1.5, aphelion.Radius, 10);
        Assert.Equal(0.0, perihelion.Y, 10);
        Assert.Equal(0.0, aphelion.Y, 10);
    }

    [Fact]
    public void KeepsTheTrueAnomalyInTheRightQuadrantThroughTheWholeOrbit()
    {
        // The arccosine form of the true anomaly loses the sign and mirrors the second half of
        // the orbit onto the first. Atan2 does not, and this is the test that catches it.
        foreach (var state in Kepler.Trace(new Orbit(1, 0.6), 50))
        {
            if (Math.Abs(state.Y) < 1e-12) continue; // Perihelion, where the sign is moot.
            Assert.Equal(Math.Sign(state.Y), Math.Sign(Math.Sin(state.TrueAnomaly)));
        }
    }

    [Fact]
    public void AndTheTrueAnomalyLeadsTheMeanOneOnTheWayOutAndLagsOnTheWayBack()
    {
        // The physical content of the second law, stated as an inequality. In the first half of
        // the orbit the body is near the focus and moving fast, so it is *ahead* of the uniform
        // clock; in the second half it is far away and slow, so it falls behind. The two agree
        // exactly at perihelion and aphelion and nowhere else.
        var orbit = new Orbit(1, 0.6);
        foreach (double fraction in new[] { 0.05, 0.2, 0.45 })
        {
            var state = Kepler.PositionAt(orbit, fraction);
            Assert.True(state.TrueAnomaly > state.MeanAnomaly,
                $"at {fraction}: true {state.TrueAnomaly} vs mean {state.MeanAnomaly}");
        }
        foreach (double fraction in new[] { 0.55, 0.8, 0.95 })
        {
            var state = Kepler.PositionAt(orbit, fraction);
            // Atan2 returns the angle in (-π, π], so compare against the mean anomaly folded
            // into the same range. Forgetting this makes the second half of the orbit look
            // broken when it is only wrapped.
            double mean = state.MeanAnomaly - 2 * Math.PI;
            Assert.True(state.TrueAnomaly < mean,
                $"at {fraction}: true {state.TrueAnomaly} vs mean {mean}");
        }
    }

    [Fact]
    public void HalleysCometSpendsAlmostAllItsTimeFarFromTheSun()
    {
        // The most vivid consequence of the second law, and a real number worth knowing.
        // Halley's orbit has e = 0.967, so it comes within 0.589 AU of the Sun and goes out to
        // 35 AU. Sampling at equal *times*, almost every sample is in the outer half.
        var halley = Kepler.Planets.Single(planet => planet.Name == "Halley").Orbit;
        var states = Kepler.Trace(halley, 1000);
        double perihelion = halley.SemiMajorAxis * (1 - halley.Eccentricity);
        double aphelion = halley.SemiMajorAxis * (1 + halley.Eccentricity);

        Assert.Equal(0.5885, perihelion, 4);
        Assert.Equal(35.08, aphelion, 2);

        int outerHalf = states.Count(state => state.Radius > halley.SemiMajorAxis);
        Assert.True(outerHalf > 800, $"only {outerHalf} of 1000 samples in the outer half");
    }
}
