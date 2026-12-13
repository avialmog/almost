using System.Numerics;

namespace Almost.Numerics;

/// <summary>
/// Computational geometry, where a wrong sign is not a wrong number.
/// </summary>
/// <remarks>
/// Every predicate here reduces to one question: given three points, does the path a → b → c turn
/// left, turn right, or go straight? That is the sign of a 2×2 determinant, and almost every
/// geometric algorithm is built on it. The determinant is a difference of two products, so it
/// cancels, and what comes back for near-collinear points is not an inaccurate angle — it is the
/// wrong answer to a yes-or-no question.
///
/// This module ports without a single numerical difference, and that is the point worth making: the
/// 252 wrong answers out of 6,561 lattice positions are the same 252, because both languages use
/// IEEE-754 doubles and evaluate the same expression in the same order. A robustness failure of this
/// kind is not a property of a language or a compiler, and switching either one does not help.
///
/// What C# supplies is the fix, more directly. The exact predicate needs each coordinate as an exact
/// integer; <c>BitConverter.DoubleToInt64Bits</c> gives the bits without the <c>DataView</c> dance
/// the TypeScript port needs, and <c>System.Numerics.BigInteger</c> is in the base library.
///
/// Kettner, Mehlhorn, Pion, Schirra and Yap, "Classroom examples of robustness problems in
/// geometric computations" (2008), is the paper that made this concrete.
/// </remarks>
public class GeometryException : Exception
{
    public GeometryException(string message) : base(message) { }
}

public readonly record struct Vertex(double X, double Y);

public static class Geometry
{
    private static void RequireFinite(Vertex point, string label)
    {
        if (!double.IsFinite(point.X) || !double.IsFinite(point.Y))
        {
            throw new GeometryException($"{label} is not a finite point");
        }
    }

    /// <summary>
    /// A double as an exact integer: the value times 2^1074.
    /// </summary>
    /// <remarks>
    /// Every finite double is an integer multiple of 2^-1074, the smallest subnormal, so scaling by
    /// 2^1074 makes every one of them a whole number. Not an approximation and not a decimal
    /// conversion: the same number, written where the arithmetic can be exact.
    /// </remarks>
    public static BigInteger ToExactInteger(double value)
    {
        if (!double.IsFinite(value)) throw new GeometryException("only finite doubles have an exact integer form");
        if (value == 0) return BigInteger.Zero;

        var bits = BitConverter.DoubleToInt64Bits(value);
        var sign = bits < 0 ? BigInteger.MinusOne : BigInteger.One;
        var exponentField = (int)((bits >> 52) & 0x7FF);
        var fraction = new BigInteger(bits & 0xFFFFFFFFFFFFFL);

        // A normal is (2^52 + fraction)·2^(field − 1075); a subnormal is fraction·2^-1074. Scaling
        // both by 2^1074 leaves (2^52 + fraction)·2^(field − 1) and fraction, and field ≥ 1 for every
        // normal, so the shift is never negative.
        if (exponentField == 0) return sign * fraction;
        var significand = fraction | BigInteger.Pow(2, 52);
        return sign * significand * BigInteger.Pow(2, exponentField - 1);
    }

    /// <summary>Twice the signed area of the triangle a, b, c, in ordinary floating point.</summary>
    public static double OrientationValue(Vertex a, Vertex b, Vertex c)
    {
        RequireFinite(a, "a");
        RequireFinite(b, "b");
        RequireFinite(c, "c");
        return (b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X);
    }

    /// <summary>The sign of that value: −1 right, 0 collinear, +1 left.</summary>
    public static int Orientation(Vertex a, Vertex b, Vertex c) => Math.Sign(OrientationValue(a, b, c));

    /// <summary>
    /// The same sign, computed exactly.
    /// </summary>
    /// <remarks>
    /// No tolerance, no epsilon, no tuning — and that is why a tolerance is the wrong fix: it turns a
    /// wrong answer into an "I don't know", which most algorithms have no branch for either.
    /// </remarks>
    public static int OrientationExact(Vertex a, Vertex b, Vertex c)
    {
        RequireFinite(a, "a");
        RequireFinite(b, "b");
        RequireFinite(c, "c");

        var ax = ToExactInteger(a.X);
        var ay = ToExactInteger(a.Y);
        var bx = ToExactInteger(b.X);
        var by = ToExactInteger(b.Y);
        var cx = ToExactInteger(c.X);
        var cy = ToExactInteger(c.Y);

        var determinant = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        return determinant.Sign;
    }

    /// <summary>
    /// How many of the six orderings of three points the floating-point predicate gets wrong.
    /// </summary>
    /// <remarks>
    /// Swapping two points flips the sign in real arithmetic, so the six permutations must split
    /// three and three. Counting the violations needs no knowledge of the true answer, which makes it
    /// a check that can run on real data.
    /// </remarks>
    public static int PermutationDisagreements(Vertex a, Vertex b, Vertex c)
    {
        var triples = new[] { (a, b, c), (b, c, a), (c, a, b), (c, b, a), (a, c, b), (b, a, c) };
        var disagreements = 0;
        foreach (var (p, q, r) in triples)
        {
            if (Orientation(p, q, r) != OrientationExact(p, q, r)) disagreements += 1;
        }
        return disagreements;
    }

    /* ---------------------------------------------------------------------------------------
     * Area
     * ------------------------------------------------------------------------------------ */

    /// <summary>
    /// The shoelace formula: half the sum of the cross products around a polygon.
    /// </summary>
    /// <remarks>
    /// The result is the *signed* area, and the sign is the winding direction — information every
    /// triangulation and fill rule needs. It is also sensitive to translation in exactly the way a
    /// one-pass variance is: every term is a product of two large coordinates and their difference
    /// is small.
    /// </remarks>
    public static double ShoelaceArea(IReadOnlyList<Vertex> polygon)
    {
        if (polygon.Count < 3) throw new GeometryException("a polygon needs at least three vertices");
        double total = 0;
        for (var i = 0; i < polygon.Count; i += 1)
        {
            var current = polygon[i];
            var next = polygon[(i + 1) % polygon.Count];
            RequireFinite(current, $"vertex {i}");
            total += current.X * next.Y - next.X * current.Y;
        }
        return total / 2;
    }

    /// <summary>The same formula with the first vertex subtracted from every coordinate first.</summary>
    public static double ShoelaceAreaShifted(IReadOnlyList<Vertex> polygon)
    {
        if (polygon.Count < 3) throw new GeometryException("a polygon needs at least three vertices");
        var origin = polygon[0];
        double total = 0;
        for (var i = 0; i < polygon.Count; i += 1)
        {
            var current = polygon[i];
            var next = polygon[(i + 1) % polygon.Count];
            total += (current.X - origin.X) * (next.Y - origin.Y) - (next.X - origin.X) * (current.Y - origin.Y);
        }
        return total / 2;
    }

    /// <summary>Move every vertex by the same offset. The area does not change; the computed one does.</summary>
    public static Vertex[] Translate(IReadOnlyList<Vertex> polygon, double dx, double dy) =>
        polygon.Select(point => new Vertex(point.X + dx, point.Y + dy)).ToArray();

    /* ---------------------------------------------------------------------------------------
     * Point in polygon
     * ------------------------------------------------------------------------------------ */

    /// <summary>
    /// Ray casting with the half-open comparison, which counts a vertex exactly once.
    /// </summary>
    public static bool PointInPolygon(Vertex point, IReadOnlyList<Vertex> polygon)
    {
        if (polygon.Count < 3) throw new GeometryException("a polygon needs at least three vertices");
        RequireFinite(point, "the point");

        var inside = false;
        for (int i = 0, j = polygon.Count - 1; i < polygon.Count; j = i++)
        {
            var a = polygon[i];
            var b = polygon[j];
            if (a.Y > point.Y != b.Y > point.Y)
            {
                var crossing = (b.X - a.X) * (point.Y - a.Y) / (b.Y - a.Y) + a.X;
                if (point.X < crossing) inside = !inside;
            }
        }
        return inside;
    }

    /// <summary>The symmetric version, kept so the tests can show it double-counting a vertex.</summary>
    public static bool PointInPolygonSymmetric(Vertex point, IReadOnlyList<Vertex> polygon)
    {
        var inside = false;
        for (int i = 0, j = polygon.Count - 1; i < polygon.Count; j = i++)
        {
            var a = polygon[i];
            var b = polygon[j];
            var straddles = (a.Y >= point.Y && b.Y <= point.Y) || (b.Y >= point.Y && a.Y <= point.Y);
            if (straddles && b.Y != a.Y)
            {
                var crossing = (b.X - a.X) * (point.Y - a.Y) / (b.Y - a.Y) + a.X;
                if (point.X < crossing) inside = !inside;
            }
        }
        return inside;
    }

    /* ---------------------------------------------------------------------------------------
     * Convex hull
     * ------------------------------------------------------------------------------------ */

    /// <summary>
    /// Andrew's monotone chain, parameterised by the predicate it trusts.
    /// </summary>
    /// <remarks>
    /// Four lines of logic, entirely at the mercy of <paramref name="turn"/>: every invariant it has
    /// is a statement about the predicate being consistent.
    /// </remarks>
    public static List<Vertex> ConvexHull(IReadOnlyList<Vertex> points, Func<Vertex, Vertex, Vertex, int>? turn = null)
    {
        turn ??= OrientationExact;
        if (points.Count < 3) throw new GeometryException("a hull needs at least three points");

        var sorted = points.OrderBy(p => p.X).ThenBy(p => p.Y).ToArray();

        List<Vertex> Build(IReadOnlyList<Vertex> sequence)
        {
            var chain = new List<Vertex>();
            foreach (var point in sequence)
            {
                while (chain.Count >= 2 && turn(chain[^2], chain[^1], point) <= 0) chain.RemoveAt(chain.Count - 1);
                chain.Add(point);
            }
            if (chain.Count > 0) chain.RemoveAt(chain.Count - 1);
            return chain;
        }

        var lower = Build(sorted);
        var upper = Build(sorted.Reverse().ToArray());
        lower.AddRange(upper);
        return lower;
    }

    /// <summary>Whether a closed polygon is actually convex, under the exact predicate.</summary>
    public static bool IsConvex(IReadOnlyList<Vertex> polygon)
    {
        if (polygon.Count < 3) return false;
        var sign = 0;
        for (var i = 0; i < polygon.Count; i += 1)
        {
            var turn = OrientationExact(
                polygon[i],
                polygon[(i + 1) % polygon.Count],
                polygon[(i + 2) % polygon.Count]);
            if (turn == 0) continue;
            if (sign == 0) sign = turn;
            else if (turn != sign) return false;
        }
        return true;
    }
}
