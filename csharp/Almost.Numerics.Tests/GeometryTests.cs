using System.Numerics;
using Xunit;

namespace Almost.Numerics.Tests;

public class GeometryTests
{
    private static readonly Vertex[] Square = [new(0, 0), new(1, 0), new(1, 1), new(0, 1)];
    private static readonly Vertex[] Diamond = [new(0, 0), new(2, 2), new(4, 0), new(2, -2)];
    private static readonly Vertex LineA = new(0.5, 0.5);
    private static readonly Vertex LineB = new(12, 12);
    private const double Step = 1.1102230246251565e-16; // 2^-53

    private static List<Vertex> Lattice(int radius)
    {
        var points = new List<Vertex>();
        for (var i = -radius; i <= radius; i += 1)
        {
            for (var j = -radius; j <= radius; j += 1)
            {
                points.Add(new Vertex(6.25 + i * Step, 6.25 + j * Step));
            }
        }
        return points;
    }

    [Fact]
    public void ADoubleBecomesAWholeNumberWithoutChanging()
    {
        Assert.Equal(BigInteger.Zero, Geometry.ToExactInteger(0));
        Assert.Equal(BigInteger.One, Geometry.ToExactInteger(double.Epsilon));
        Assert.Equal(Geometry.ToExactInteger(1), Geometry.ToExactInteger(0.5) * 2);
        Assert.Equal(-3 * Geometry.ToExactInteger(1), Geometry.ToExactInteger(-3));
        // 0.1 is not one tenth, and the exact form says so rather than hiding it.
        Assert.NotEqual(Geometry.ToExactInteger(1), Geometry.ToExactInteger(0.1) * 10);
        Assert.Equal(BigInteger.Pow(2, 52), Geometry.ToExactInteger(Math.Pow(2, 52)) / Geometry.ToExactInteger(1));
        Assert.Throws<GeometryException>(() => Geometry.ToExactInteger(double.PositiveInfinity));
        Assert.Throws<GeometryException>(() => Geometry.ToExactInteger(double.NaN));
    }

    [Fact]
    public void ThePredicateIsExactlyRightWhereTheArithmeticHappensToBeExact()
    {
        // Three points on y = x with these coordinates give a determinant of exactly zero in
        // floating point too, because the differences and products are all representable. A
        // predicate is unreliable where the rounding is, and finding that place takes a search.
        Assert.Equal(0, Geometry.Orientation(LineA, LineB, new Vertex(6.25, 6.25)));
        Assert.Equal(0, Geometry.OrientationExact(LineA, LineB, new Vertex(6.25, 6.25)));
        Assert.Equal(1, Geometry.Orientation(LineA, LineB, new Vertex(6, 7)));
        Assert.Equal(-1, Geometry.Orientation(LineA, LineB, new Vertex(7, 6)));
        Assert.Equal(1, Geometry.OrientationExact(LineA, LineB, new Vertex(6, 7)));
    }

    [Fact]
    public void AndGetsTheSame252PositionsWrongAsTheTypeScriptVersionDoes()
    {
        // The port's finding, and it is a negative one: nothing changed. Both languages use
        // IEEE-754 doubles and evaluate the same expression in the same order, so the failure is
        // identical down to the split between left and right. A robustness problem of this kind is
        // not a property of a language or a compiler, and changing either does not help.
        var wrong = 0;
        var saysLeft = 0;
        var saysRight = 0;
        foreach (var c in Lattice(40))
        {
            var exact = Geometry.OrientationExact(LineA, LineB, c);
            if (Geometry.Orientation(LineA, LineB, c) == exact) continue;
            wrong += 1;
            Assert.Equal(0, Geometry.Orientation(LineA, LineB, c));
            if (exact == 1) saysLeft += 1;
            else saysRight += 1;
        }
        Assert.Equal(252, wrong);
        Assert.Equal(126, saysLeft);
        Assert.Equal(126, saysRight);
        Assert.Equal(0.0384, (double)wrong / 6561, 4);
    }

    [Fact]
    public void AndWhenItIsWrongFourOfSixOrderingsDisagree()
    {
        // Four is the worse answer to have. All six wrong would be a consistent predicate answering
        // a different question; four means the same three points are collinear seen one way and not
        // collinear seen another — a contradiction, not an inaccuracy.
        var c = new Vertex(6.249999999999998, 6.249999999999999);
        Assert.Equal(0, Geometry.Orientation(LineA, LineB, c));
        Assert.Equal(1, Geometry.OrientationExact(LineA, LineB, c));
        Assert.Equal(0.0, Geometry.OrientationValue(LineA, LineB, c));
        Assert.Equal(4, Geometry.PermutationDisagreements(LineA, LineB, c));
        Assert.Equal(0, Geometry.PermutationDisagreements(LineA, LineB, new Vertex(6, 7)));

        var counts = Lattice(40)
            .Where(point => Geometry.Orientation(LineA, LineB, point) != Geometry.OrientationExact(LineA, LineB, point))
            .Select(point => Geometry.PermutationDisagreements(LineA, LineB, point))
            .Distinct()
            .ToArray();
        Assert.Equal([4], counts);
    }

    [Fact]
    public void AndOneWrongSignReturnsAHullOfTwoVerticesForFortyTwoPoints()
    {
        var disagreeing = Lattice(40)
            .Where(c => Geometry.Orientation(LineA, LineB, c) != Geometry.OrientationExact(LineA, LineB, c))
            .Take(40)
            .ToList();
        Assert.Equal(40, disagreeing.Count);

        var all = new List<Vertex> { LineA, LineB };
        all.AddRange(disagreeing);
        var floatHull = Geometry.ConvexHull(all, Geometry.Orientation);
        var exactHull = Geometry.ConvexHull(all, Geometry.OrientationExact);

        Assert.Equal(2, floatHull.Count);
        Assert.False(Geometry.IsConvex(floatHull));
        Assert.Equal(3, exactHull.Count);
        Assert.True(Geometry.IsConvex(exactHull));
    }

    [Fact]
    public void WhileBothAgreeWhereThePredicateHolds()
    {
        Vertex[] points = [new(0, 0), new(4, 0), new(4, 4), new(0, 4), new(2, 2), new(1, 3), new(3, 1)];
        var floatHull = Geometry.ConvexHull(points, Geometry.Orientation);
        var exactHull = Geometry.ConvexHull(points, Geometry.OrientationExact);
        Assert.Equal(4, floatHull.Count);
        Assert.Equal(exactHull, floatHull);
        Assert.True(Geometry.IsConvex(floatHull));
        Assert.DoesNotContain(new Vertex(2, 2), floatHull);
        Assert.Throws<GeometryException>(() => Geometry.ConvexHull([new(0, 0), new(1, 1)]));
    }

    [Fact]
    public void TheAreaIsSignedSoAClockwisePolygonHasANegativeOne()
    {
        Assert.Equal(1.0, Geometry.ShoelaceArea(Square));
        Assert.Equal(-8.0, Geometry.ShoelaceArea(Diamond));
        Assert.Equal(8.0, Geometry.ShoelaceArea(Diamond.Reverse().ToArray()));
        Assert.Equal(1.0, Geometry.ShoelaceAreaShifted(Square));
        Assert.Equal(-8.0, Geometry.ShoelaceAreaShifted(Diamond));
    }

    [Fact]
    public void AndComesBackAsZeroAtAnEastingOf1e8AndMinus16384At1e10()
    {
        // The same failure as a one-pass variance, in a different costume — and the same numbers as
        // the TypeScript port, because the arithmetic is the same arithmetic.
        Assert.Equal(1.0, Geometry.ShoelaceArea(Geometry.Translate(Square, 1e6, 1e6)));
        Assert.Equal(0.0, Geometry.ShoelaceArea(Geometry.Translate(Square, 1e8, 1e8)));
        Assert.Equal(-16_384.0, Geometry.ShoelaceArea(Geometry.Translate(Square, 1e10, 1e10)));

        foreach (var offset in new[] { 1e6, 1e8, 1e10, 1e12 })
        {
            Assert.Equal(1.0, Geometry.ShoelaceAreaShifted(Geometry.Translate(Square, offset, offset)));
        }
        Assert.Throws<GeometryException>(() => Geometry.ShoelaceArea([new(0, 0), new(1, 1)]));
        Assert.Throws<GeometryException>(() => Geometry.ShoelaceAreaShifted([new(0, 0)]));
    }

    [Fact]
    public void PointInPolygonPlacesTheCentreInsideAndTheSymmetricVersionOutside()
    {
        Assert.True(Geometry.PointInPolygon(new Vertex(2, 0), Diamond));
        Assert.True(Geometry.PointInPolygon(new Vertex(1, 0), Diamond));
        Assert.False(Geometry.PointInPolygon(new Vertex(5, 0), Diamond));
        Assert.True(Geometry.PointInPolygon(new Vertex(2, 1.9999), Diamond));

        // The symmetric comparison counts a vertex twice, the two crossings cancel, and the routine
        // reports that the centre of the polygon is outside it. The bug fires only on the y values a
        // vertex happens to share — which, on a grid, is most of them.
        Assert.False(Geometry.PointInPolygonSymmetric(new Vertex(2, 0), Diamond));
        Assert.False(Geometry.PointInPolygonSymmetric(new Vertex(1, 0), Diamond));
        Assert.True(Geometry.PointInPolygonSymmetric(new Vertex(2, 1.9999), Diamond));

        Assert.Throws<GeometryException>(() => Geometry.PointInPolygon(new Vertex(0, 0), [new(1, 1)]));
        Assert.Throws<GeometryException>(() => Geometry.PointInPolygon(new Vertex(double.NaN, 0), Diamond));
    }
}
