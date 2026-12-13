namespace Almost.Numerics;

/// <summary>A position or a route was given that does not exist.</summary>
public sealed class GeoException(string message) : Exception(message);

/// <param name="Lat">Degrees north, −90 to 90.</param>
/// <param name="Lon">Degrees east, −180 to 180 (values outside are wrapped).</param>
public readonly record struct GeoPoint(double Lat, double Lon);

/// <param name="Distance">Metres along the ellipsoid's geodesic, or NaN when the iteration failed.</param>
/// <param name="Converged">False when the iteration ran out — which happens for nearly antipodal points.</param>
public readonly record struct VincentyResult(double Distance, int Iterations, bool Converged);

/// <summary>
/// Navigation on a sphere, and then on the shape the Earth actually is.
///
/// <para>Three distinct errors are usually collapsed into one complaint that "the distance is
/// wrong". <em>Formula error</em>: the spherical law of cosines is algebraically exact and
/// numerically useless at short range. <em>Model error</em>: the Earth is not a sphere, so any
/// spherical formula computed perfectly is wrong by up to about half a per cent. <em>Convergence
/// error</em>: the standard ellipsoidal method is iterative and, for nearly antipodal points, does
/// not converge at all.</para>
///
/// <para>Every exported parameter is degrees and every local is radians. Mixing the two is the
/// most common bug in geographic code, and the convention here is to make it loud.</para>
/// </summary>
public static class Geo
{
    /// <summary>Mean Earth radius in metres, as used by every spherical formula here.</summary>
    public const double MeanRadius = 6_371_008.8;

    /// <summary>WGS-84 equatorial radius in metres: the ellipsoid GPS reports positions on.</summary>
    public const double Wgs84A = 6_378_137;

    /// <summary>WGS-84 polar radius in metres.</summary>
    public const double Wgs84B = 6_356_752.314245;

    /// <summary>WGS-84 flattening. About 1/298.26 — the whole model error lives in this number.</summary>
    public const double Wgs84F = 1 / 298.257223563;

    public static readonly GeoPoint TelAviv = new(32.0853, 34.7818);
    public static readonly GeoPoint Jerusalem = new(31.7683, 35.2137);
    public static readonly GeoPoint NewYork = new(40.7128, -74.006);
    public static readonly GeoPoint Tokyo = new(35.6762, 139.6503);
    public static readonly GeoPoint Honolulu = new(21.3069, -157.8583);
    public static readonly GeoPoint Quito = new(-0.1807, -78.4678);

    /// <summary>Chosen for the Vincenty failure: very nearly antipodal to <see cref="Quito"/>.</summary>
    public static readonly GeoPoint NearQuitoAntipode = new(0.1807, 101.5322);

    private static double ToRadians(double degrees) => degrees * Math.PI / 180;
    private static double ToDegrees(double radians) => radians * 180 / Math.PI;

    private static void Check(GeoPoint point, string label)
    {
        if (!double.IsFinite(point.Lat) || !double.IsFinite(point.Lon))
            throw new GeoException($"{label} is not a position");
        if (Math.Abs(point.Lat) > 90) throw new GeoException($"{label} has a latitude outside ±90");
    }

    /// <summary>
    /// Wrap a longitude difference into (−180, 180].
    ///
    /// <para>The antimeridian bug in one function. Tokyo at 139.7°E and Honolulu at 157.9°W are
    /// 62.4° apart, not 297.6°, and every formula that uses a raw difference of longitudes gets the
    /// wrong one for any pair that straddles the date line.</para>
    /// </summary>
    public static double WrapLongitude(double difference)
    {
        double wrapped = ((difference + 180) % 360 + 360) % 360 - 180;
        return wrapped == -180 ? 180 : wrapped;
    }

    /// <summary>
    /// The spherical law of cosines. Correct algebra, and unusable at short range.
    ///
    /// <para>For two points a metre apart the cosine is 1 − 1.2e-14, which a double stores with
    /// about two significant digits of the interesting part; <c>Acos</c> then turns those two
    /// digits into the whole answer. Measured against <see cref="Haversine"/>: 3e-13 relative error
    /// at 100 km, 0.4% at a metre, 5% at ten centimetres, and 100% at one centimetre — at which
    /// point this returns a distance of exactly zero between two distinct positions.</para>
    /// </summary>
    public static double LawOfCosines(GeoPoint from, GeoPoint to, double radius = MeanRadius)
    {
        Check(from, nameof(from));
        Check(to, nameof(to));
        double lat1 = ToRadians(from.Lat);
        double lat2 = ToRadians(to.Lat);
        double deltaLon = ToRadians(WrapLongitude(to.Lon - from.Lon));
        double cosine = Math.Sin(lat1) * Math.Sin(lat2) + Math.Cos(lat1) * Math.Cos(lat2) * Math.Cos(deltaLon);
        return Math.Acos(Math.Min(1, Math.Max(-1, cosine))) * radius;
    }

    /// <summary>
    /// The haversine formula: the same great-circle distance through half-angle sines.
    ///
    /// <para>The rearrangement replaces 1 − cos θ with 2 sin²(θ/2). Those are equal in exact
    /// arithmetic and not equal in floating point: the first subtracts two nearly equal numbers and
    /// the second does not. Everything good about haversine is that one substitution. Using
    /// <c>Atan2</c> rather than <c>Asin</c> cures the mirror disease at the antipodes.</para>
    /// </summary>
    public static double Haversine(GeoPoint from, GeoPoint to, double radius = MeanRadius)
    {
        Check(from, nameof(from));
        Check(to, nameof(to));
        double lat1 = ToRadians(from.Lat);
        double lat2 = ToRadians(to.Lat);
        double deltaLat = ToRadians(to.Lat - from.Lat);
        double deltaLon = ToRadians(WrapLongitude(to.Lon - from.Lon));

        double h = Math.Pow(Math.Sin(deltaLat / 2), 2)
                   + Math.Cos(lat1) * Math.Cos(lat2) * Math.Pow(Math.Sin(deltaLon / 2), 2);
        return 2 * radius * Math.Atan2(Math.Sqrt(h), Math.Sqrt(1 - h));
    }

    /// <summary>
    /// The flat-Earth approximation, which is the right answer to a different question.
    ///
    /// <para>Within 0.0002% of haversine over a city — far better than the model error of the
    /// sphere itself, so anything heavier is wasted work — and 7.3% out over an ocean. Not a worse
    /// formula; a formula with a range.</para>
    /// </summary>
    public static double Equirectangular(GeoPoint from, GeoPoint to, double radius = MeanRadius)
    {
        Check(from, nameof(from));
        Check(to, nameof(to));
        double deltaLon = ToRadians(WrapLongitude(to.Lon - from.Lon));
        double deltaLat = ToRadians(to.Lat - from.Lat);
        double meanLat = ToRadians((from.Lat + to.Lat) / 2);
        return radius * Math.Sqrt(Math.Pow(deltaLon * Math.Cos(meanLat), 2) + deltaLat * deltaLat);
    }

    /// <summary>
    /// The initial bearing of the great circle from one point to another, degrees from north.
    ///
    /// <para>"Initial" is the whole subtlety. A great circle does not hold a constant bearing, so
    /// the bearing back is not the forward bearing plus 180 — Tel Aviv to New York leaves on 313.6°
    /// and the return leg leaves on 54.1°, where "313.6 + 180" would say 133.6.</para>
    /// </summary>
    public static double InitialBearing(GeoPoint from, GeoPoint to)
    {
        Check(from, nameof(from));
        Check(to, nameof(to));
        double lat1 = ToRadians(from.Lat);
        double lat2 = ToRadians(to.Lat);
        double deltaLon = ToRadians(WrapLongitude(to.Lon - from.Lon));
        double y = Math.Sin(deltaLon) * Math.Cos(lat2);
        double x = Math.Cos(lat1) * Math.Sin(lat2) - Math.Sin(lat1) * Math.Cos(lat2) * Math.Cos(deltaLon);
        return (ToDegrees(Math.Atan2(y, x)) + 360) % 360;
    }

    /// <summary>The bearing on arrival: the reverse route's initial bearing, turned around.</summary>
    public static double FinalBearing(GeoPoint from, GeoPoint to) => (InitialBearing(to, from) + 180) % 360;

    /// <summary>
    /// The point a given distance away along a given initial bearing.
    ///
    /// <para>The inverse of <see cref="Haversine"/> plus <see cref="InitialBearing"/>, and the test
    /// that catches sign errors in both: going out and coming back must land where you left.</para>
    /// </summary>
    public static GeoPoint Destination(GeoPoint from, double distance, double bearing, double radius = MeanRadius)
    {
        Check(from, nameof(from));
        double lat1 = ToRadians(from.Lat);
        double lon1 = ToRadians(from.Lon);
        double theta = ToRadians(bearing);
        double delta = distance / radius;

        double lat2 = Math.Asin(Math.Sin(lat1) * Math.Cos(delta) + Math.Cos(lat1) * Math.Sin(delta) * Math.Cos(theta));
        double lon2 = lon1 + Math.Atan2(
            Math.Sin(theta) * Math.Sin(delta) * Math.Cos(lat1),
            Math.Cos(delta) - Math.Sin(lat1) * Math.Sin(lat2));
        return new GeoPoint(ToDegrees(lat2), WrapLongitude(ToDegrees(lon2)));
    }

    /// <summary>
    /// The midpoint of the great circle between two points.
    ///
    /// <para>Not the average of the coordinates. Averaging latitude and longitude gives a point on
    /// neither the great circle nor anywhere useful: 1,728 km off across the Atlantic, and 13,241 km
    /// off across the date line, on the wrong side of the planet.</para>
    /// </summary>
    public static GeoPoint Midpoint(GeoPoint from, GeoPoint to)
    {
        Check(from, nameof(from));
        Check(to, nameof(to));
        double lat1 = ToRadians(from.Lat);
        double lat2 = ToRadians(to.Lat);
        double lon1 = ToRadians(from.Lon);
        double deltaLon = ToRadians(WrapLongitude(to.Lon - from.Lon));

        double bx = Math.Cos(lat2) * Math.Cos(deltaLon);
        double by = Math.Cos(lat2) * Math.Sin(deltaLon);
        double latM = Math.Atan2(
            Math.Sin(lat1) + Math.Sin(lat2),
            Math.Sqrt(Math.Pow(Math.Cos(lat1) + bx, 2) + by * by));
        double lonM = lon1 + Math.Atan2(by, Math.Cos(lat1) + bx);
        return new GeoPoint(ToDegrees(latM), WrapLongitude(ToDegrees(lonM)));
    }

    /// <summary>The naive midpoint, kept so the lesson can measure how far off it is.</summary>
    public static GeoPoint AveragedMidpoint(GeoPoint from, GeoPoint to) =>
        new((from.Lat + to.Lat) / 2, (from.Lon + to.Lon) / 2);

    /// <summary>
    /// Vincenty's inverse method: the distance along the WGS-84 ellipsoid.
    ///
    /// <para>The reference the spherical formulas are wrong against, accurate to a fraction of a
    /// millimetre — when it converges. It is a fixed-point iteration on the longitude difference
    /// projected onto an auxiliary sphere, and for points within about 0.01° of antipodal the
    /// iteration oscillates and never settles. Vincenty documented this in 1975; it is why
    /// Karney's 2013 algorithm exists, and why this reports <c>Converged</c> rather than handing
    /// back whatever the last iterate happened to be.</para>
    /// </summary>
    public static VincentyResult Vincenty(GeoPoint from, GeoPoint to, int maxIterations = 200)
    {
        Check(from, nameof(from));
        Check(to, nameof(to));

        double l = ToRadians(WrapLongitude(to.Lon - from.Lon));
        double u1 = Math.Atan((1 - Wgs84F) * Math.Tan(ToRadians(from.Lat)));
        double u2 = Math.Atan((1 - Wgs84F) * Math.Tan(ToRadians(to.Lat)));
        double sinU1 = Math.Sin(u1), cosU1 = Math.Cos(u1);
        double sinU2 = Math.Sin(u2), cosU2 = Math.Cos(u2);

        double lambda = l;
        int iterations = 0;

        for (; iterations < maxIterations; iterations++)
        {
            double sinLambda = Math.Sin(lambda), cosLambda = Math.Cos(lambda);
            double sinSigma = Math.Sqrt(
                Math.Pow(cosU2 * sinLambda, 2) + Math.Pow(cosU1 * sinU2 - sinU1 * cosU2 * cosLambda, 2));
            if (sinSigma == 0) return new VincentyResult(0, iterations, true); // coincident points

            double cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
            double sigma = Math.Atan2(sinSigma, cosSigma);
            double sinAlpha = cosU1 * cosU2 * sinLambda / sinSigma;
            double cosSqAlpha = 1 - sinAlpha * sinAlpha;
            double cos2SigmaM = cosSqAlpha == 0 ? 0 : cosSigma - 2 * sinU1 * sinU2 / cosSqAlpha; // 0 on the equator
            double c = Wgs84F / 16 * cosSqAlpha * (4 + Wgs84F * (4 - 3 * cosSqAlpha));
            double previous = lambda;
            lambda = l + (1 - c) * Wgs84F * sinAlpha
                * (sigma + c * sinSigma * (cos2SigmaM + c * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));

            if (Math.Abs(lambda - previous) < 1e-12)
            {
                double uSq = cosSqAlpha * (Wgs84A * Wgs84A - Wgs84B * Wgs84B) / (Wgs84B * Wgs84B);
                double a = 1 + uSq / 16384 * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
                double b = uSq / 1024 * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
                double deltaSigma = b * sinSigma * (cos2SigmaM + b / 4 * (
                    cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)
                    - b / 6 * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));
                return new VincentyResult(Wgs84B * a * (sigma - deltaSigma), iterations + 1, true);
            }
        }
        return new VincentyResult(double.NaN, iterations, false);
    }
}
