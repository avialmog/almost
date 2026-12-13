namespace Almost.Numerics.Tests;

public class TheAntimeridianWhichIsOneSubtraction
{
    [Fact]
    public void TurnsATwoHundredAndNinetySevenDegreeDifferenceIntoTheSixtyTwoItReallyIs()
    {
        // Tokyo 139.65°E to Honolulu 157.86°W. The raw subtraction gives −297.51, which any formula
        // reading it as an angular separation converts into a route the long way round the planet.
        Assert.Equal(-297.5086, Geo.Honolulu.Lon - Geo.Tokyo.Lon, 4);
        Assert.Equal(62.4914, Geo.WrapLongitude(Geo.Honolulu.Lon - Geo.Tokyo.Lon), 4);
    }

    [Fact]
    public void AndMapsTheBoundaryCasesOntoOneConvention()
    {
        Assert.Equal(0, Geo.WrapLongitude(0));
        Assert.Equal(-179, Geo.WrapLongitude(181));
        Assert.Equal(179, Geo.WrapLongitude(-181));
        Assert.Equal(0, Geo.WrapLongitude(360));
        Assert.Equal(0.5, Geo.WrapLongitude(-359.5));
        // ±180 are the same meridian; this module names it +180 so the result is never −0.
        Assert.Equal(180, Geo.WrapLongitude(180));
        Assert.Equal(180, Geo.WrapLongitude(-180));
    }
}

public class TheSphericalLawOfCosinesMeasuredUntilItBreaks
{
    private static readonly GeoPoint Base = Geo.TelAviv;

    private static GeoPoint At(double metres) => Geo.Destination(Base, metres, 45);

    [Fact]
    public void AgreesWithHaversineAtContinentalRange()
    {
        Assert.Equal(100_000, Geo.LawOfCosines(Base, At(100_000)), 4);
        double relative = Math.Abs(Geo.LawOfCosines(Base, At(100_000)) - 100_000) / 100_000;
        Assert.True(relative < 1e-12);
    }

    [Fact]
    public void AndLosesADigitForEveryFactorOfTenTheDistanceDrops()
    {
        // The progression is the lesson; each row is one order of magnitude closer and roughly two
        // orders of magnitude worse, because acos near 1 halves the digits and the cancellation in
        // 1 − cos eats the rest.
        double Relative(double metres) => Math.Abs(Geo.LawOfCosines(Base, At(metres)) - metres) / metres;

        // Measured here: 2.4e-11 at 10 km, 1.0e-9 at 1 km, 1.1e-8 at 100 m, 1.8e-5 at 10 m and
        // 4.3e-3 at 1 m. The TypeScript port's 100-metre row is an order of magnitude worse than
        // this one — the same formula, a different library's trigonometry, and the threshold is a
        // property of the pair, not of the method. So each row is asserted against what it actually
        // does rather than against the other port.
        Assert.True(Relative(10_000) < 1e-10);
        Assert.True(Relative(1_000) > 1e-10);
        Assert.True(Relative(100) > 1e-9);
        Assert.True(Relative(10) > 1e-5);
        Assert.True(Relative(1) > 1e-3);
    }

    [Fact]
    public void AndAtACentimetreReportsADistanceOfExactlyZero()
    {
        // The end of the progression, and the reason this is a correctness bug and not a precision
        // one: two distinct positions, a centimetre apart, at a distance of 0. Haversine, given the
        // identical inputs, gets it right to a part in 1e12.
        GeoPoint near = At(0.01);
        Assert.NotEqual(Base.Lat, near.Lat);
        Assert.Equal(0, Geo.LawOfCosines(Base, near));
        Assert.Equal(0.01, Geo.Haversine(Base, near), 6);
    }

    [Fact]
    public void WhileBothAgreeThatAPointIsZeroMetresFromItself()
    {
        Assert.Equal(0, Geo.Haversine(Base, Base));
        Assert.Equal(0, Geo.LawOfCosines(Base, Base));
    }

    [Fact]
    public void RefusesAPositionThatIsNotOne()
    {
        Assert.Throws<GeoException>(() => Geo.Haversine(new GeoPoint(91, 0), Base));
        Assert.Throws<GeoException>(() => Geo.Haversine(Base, new GeoPoint(double.NaN, 0)));
        Assert.Throws<GeoException>(() => Geo.LawOfCosines(Base, new GeoPoint(-90.5, 0)));
    }
}

public class TheEarthIsNotASphereAndTheDifferenceIsKilometres
{
    [Fact]
    public void IsNegligibleAcrossACountry()
    {
        // Tel Aviv to Jerusalem, 53.9 km: the sphere and the ellipsoid disagree by 60 centimetres.
        double sphere = Geo.Haversine(Geo.TelAviv, Geo.Jerusalem);
        VincentyResult ellipsoid = Geo.Vincenty(Geo.TelAviv, Geo.Jerusalem);
        Assert.True(ellipsoid.Converged);
        Assert.Equal(53.887, sphere / 1000, 2);
        Assert.True(Math.Abs(ellipsoid.Distance - sphere) < 1);
    }

    [Fact]
    public void AndTwentyKilometresAcrossAnOcean()
    {
        // Tel Aviv to New York: haversine 9115.0 km, WGS-84 9134.9 km. The spherical answer is
        // short by 19.9 km — more than two hours of a cyclist's day, on a figure quoted to the
        // metre.
        double sphere = Geo.Haversine(Geo.TelAviv, Geo.NewYork);
        VincentyResult ellipsoid = Geo.Vincenty(Geo.TelAviv, Geo.NewYork);
        Assert.Equal(9115.0, sphere / 1000, 1);
        Assert.Equal(9134.913, ellipsoid.Distance / 1000, 2);
        Assert.True(ellipsoid.Distance - sphere > 19_000);
        Assert.Equal(0.00218, (ellipsoid.Distance - sphere) / ellipsoid.Distance, 5);
    }

    [Fact]
    public void AndTheFlatApproximationIsRightOverACityAndAbsurdOverAnOcean()
    {
        // The point of keeping equirectangular: it is not a worse formula, it is a formula with a
        // range. Over Tel Aviv to Jerusalem it is within 0.0002% of haversine — far better than the
        // model error of the sphere itself, so using anything heavier is wasted work. Over an ocean
        // it is 7.3% out, which is 670 km.
        double near = Math.Abs(
            Geo.Equirectangular(Geo.TelAviv, Geo.Jerusalem) / Geo.Haversine(Geo.TelAviv, Geo.Jerusalem) - 1);
        double far = Math.Abs(
            Geo.Equirectangular(Geo.TelAviv, Geo.NewYork) / Geo.Haversine(Geo.TelAviv, Geo.NewYork) - 1);
        Assert.True(near < 1e-5);
        Assert.True(far > 0.07);
    }
}

public class VincentyWhichDoesNotAlwaysConverge
{
    [Fact]
    public void SettlesInAHandfulOfIterationsOnAnOrdinaryLeg()
    {
        VincentyResult result = Geo.Vincenty(Geo.Tokyo, Geo.Honolulu);
        Assert.True(result.Converged);
        Assert.True(result.Iterations < 10);
        Assert.Equal(6218.965, result.Distance / 1000, 3);
    }

    [Fact]
    public void AndDoesNotConvergeAtAllForAntipodalPoints()
    {
        // The documented failure, 1975, and the reason a 2013 replacement exists. Two hundred
        // iterations and the longitude iterate is still oscillating. The function returns NaN and
        // says so; the danger is the implementation that returns the last iterate instead.
        VincentyResult exact = Geo.Vincenty(new GeoPoint(0, 0), new GeoPoint(0, 180));
        Assert.False(exact.Converged);
        Assert.True(double.IsNaN(exact.Distance));
        Assert.Equal(200, exact.Iterations);

        VincentyResult nearly = Geo.Vincenty(Geo.Quito, Geo.NearQuitoAntipode);
        Assert.False(nearly.Converged);
        Assert.True(double.IsNaN(nearly.Distance));

        // And haversine answers the same question without hesitating — correctly for a sphere,
        // which at the antipodes is where the sphere is least like the Earth. A confident wrong
        // answer and an honest NaN, side by side.
        Assert.Equal(20_015.1, Geo.Haversine(Geo.Quito, Geo.NearQuitoAntipode) / 1000, 0);
    }

    [Fact]
    public void ReturnsZeroForCoincidentPointsRatherThanDividingByAZeroSine()
    {
        VincentyResult same = Geo.Vincenty(Geo.TelAviv, Geo.TelAviv);
        Assert.True(same.Converged);
        Assert.Equal(0, same.Distance);
    }

    [Fact]
    public void AndHandlesTheEquatorWhereCosSquaredAlphaIsZero()
    {
        // One degree of longitude on the equator: the special case that divides by cos²α, guarded
        // in the implementation. 111.319 km is the right answer and a NaN is what an unguarded
        // version returns.
        VincentyResult equator = Geo.Vincenty(new GeoPoint(0, 0), new GeoPoint(0, 1));
        Assert.True(equator.Converged);
        Assert.Equal(111_319.49, equator.Distance, 1);
    }
}

public class BearingsWhichDoNotReverseTheWayAnyoneExpects
{
    private static readonly GeoPoint From = Geo.TelAviv;
    private static readonly GeoPoint To = Geo.NewYork;

    [Fact]
    public void ChangeAlongTheRouteSoTheReturnBearingIsNotTheForwardOnePlusOneEighty()
    {
        // Fly the great circle from Tel Aviv to New York on an initial heading of 313.6°. Arrive on
        // a heading of 234.1°: the route has turned 79° under you. The bearing back to Tel Aviv is
        // 54.1°, and "313.6 + 180" would say 133.6 — wrong by 79.5 degrees, which is not a rounding
        // disagreement, it is a different continent.
        Assert.Equal(313.556, Geo.InitialBearing(From, To), 3);
        Assert.Equal(234.1009, Geo.FinalBearing(From, To), 3);
        Assert.Equal(54.1009, Geo.InitialBearing(To, From), 3);

        double naive = (Geo.InitialBearing(From, To) + 180) % 360;
        Assert.Equal(79.455, Math.Abs(Geo.InitialBearing(To, From) - naive), 2);
    }

    [Fact]
    public void AndALegFlownOutAndMeasuredBackLandsWhereItStarted()
    {
        // The round trip that catches sign errors in both functions at once.
        double distance = Geo.Haversine(From, To);
        GeoPoint arrived = Geo.Destination(From, distance, Geo.InitialBearing(From, To));
        Assert.True(Geo.Haversine(arrived, To) < 1e-6);
        Assert.Equal(To.Lat, arrived.Lat, 9);
        Assert.Equal(To.Lon, arrived.Lon, 9);
    }

    [Fact]
    public void AndDueNorthFromTheEquatorStaysOnItsMeridian()
    {
        var start = new GeoPoint(0, 30);
        GeoPoint north = Geo.Destination(start, 1_000_000, 0);
        Assert.Equal(30, north.Lon, 9);
        Assert.True(north.Lat > 0);
        Assert.Equal(0, Geo.InitialBearing(start, north), 6);
    }
}

public class TheMidpointThatIsNotTheAverage
{
    [Fact]
    public void SplitsATransatlanticLegIntoTwoEqualHalves()
    {
        GeoPoint mid = Geo.Midpoint(Geo.TelAviv, Geo.NewYork);
        Assert.Equal(Geo.Haversine(mid, Geo.NewYork), Geo.Haversine(Geo.TelAviv, mid), 6);
        Assert.Equal(4557.5, Geo.Haversine(Geo.TelAviv, mid) / 1000, 1);
    }

    [Fact]
    public void WhileTheAveragedCoordinatesAreSeventeenHundredKilometresOff()
    {
        // Averaging latitude and longitude gives 36.4°N 19.6°W, off the coast of Portugal. The
        // actual halfway point is 51.6°N 15.2°W, in the North Atlantic. 1728 km apart.
        GeoPoint mid = Geo.Midpoint(Geo.TelAviv, Geo.NewYork);
        GeoPoint averaged = Geo.AveragedMidpoint(Geo.TelAviv, Geo.NewYork);
        Assert.Equal(51.6174, mid.Lat, 3);
        Assert.Equal(36.399, averaged.Lat, 3);
        Assert.Equal(1728.2, Geo.Haversine(mid, averaged) / 1000, 0);
    }

    [Fact]
    public void AndAcrossTheDateLineItIsThirteenThousandKilometresOffOnTheWrongSideOfThePlanet()
    {
        // Tokyo to Honolulu. The true midpoint is at 173.3°E, in the mid-Pacific. The average of
        // 139.65 and −157.86 is −9.10, which is in the Atlantic off Morocco — the averaging has
        // routed the great circle through Africa. This is the antimeridian bug arriving by a second
        // route, in a function that never subtracts two longitudes.
        GeoPoint mid = Geo.Midpoint(Geo.Tokyo, Geo.Honolulu);
        GeoPoint averaged = Geo.AveragedMidpoint(Geo.Tokyo, Geo.Honolulu);
        Assert.Equal(173.273, mid.Lon, 3);
        Assert.Equal(-9.104, averaged.Lon, 3);
        Assert.Equal(13_241.1, Geo.Haversine(mid, averaged) / 1000, 0);
        Assert.Equal(Geo.Haversine(mid, Geo.Honolulu), Geo.Haversine(Geo.Tokyo, mid), 6);
    }
}
