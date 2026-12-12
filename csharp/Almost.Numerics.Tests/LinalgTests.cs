using Almost.Numerics;

namespace Almost.Numerics.Tests;

internal static class MatrixAssert
{
    public static void Close(double[,] actual, double[,] expected, int digits = 10)
    {
        Assert.Equal(expected.GetLength(0), actual.GetLength(0));
        Assert.Equal(expected.GetLength(1), actual.GetLength(1));
        for (int i = 0; i < actual.GetLength(0); i++)
            for (int j = 0; j < actual.GetLength(1); j++)
                Assert.Equal(expected[i, j], actual[i, j], digits);
    }

    public static void Close(double[] actual, double[] expected, int digits = 10)
    {
        Assert.Equal(expected.Length, actual.Length);
        for (int i = 0; i < actual.Length; i++) Assert.Equal(expected[i], actual[i], digits);
    }
}

public class ThePlumbing
{
    [Fact]
    public void Multiplies()
    {
        var product = Linalg.Multiply(
            Linalg.FromRows([1, 2], [3, 4]),
            Linalg.FromRows([5, 6], [7, 8]));
        MatrixAssert.Close(product, Linalg.FromRows([19, 22], [43, 50]));
    }

    [Fact]
    public void RefusesShapesThatDoNotMeet()
    {
        Assert.Throws<ShapeException>(() =>
            Linalg.Multiply(Linalg.FromRows([1, 2]), Linalg.FromRows([1, 2])));
        Assert.Throws<ShapeException>(() => Linalg.Apply(Linalg.FromRows([1, 2]), [1, 2, 3]));
        Assert.Throws<ShapeException>(() => Linalg.Decompose(Linalg.FromRows([1, 2])));
        Assert.Throws<ShapeException>(() => Linalg.FromRows([1, 2], [3]));
    }

    [Fact]
    public void ComputesAVectorLengthWithoutOverflowingOnTheWay()
    {
        // 1e200² is Infinity, so the naive sum of squares gives Infinity for a finite answer.
        Assert.Equal(double.PositiveInfinity, Math.Sqrt(1e200 * 1e200 + 1e200 * 1e200));
        Assert.True(double.IsFinite(Linalg.Norm2([1e200, 1e200])));
        Assert.Equal(Math.Sqrt(2), Linalg.Norm2([1e200, 1e200]) / 1e200, 12);
    }

    [Fact]
    public void TransposesAndBack()
    {
        var a = Linalg.FromRows([1, 2, 3], [4, 5, 6]);
        MatrixAssert.Close(Linalg.Transpose(Linalg.Transpose(a)), a);
    }
}

public class LuDecompositionAndTheSolveItBuys
{
    private static double[,] Small() => Linalg.FromRows([2, 1, -1], [-3, -1, 2], [-2, 1, 2]);

    [Fact]
    public void SolvesASmallSystemExactly() =>
        MatrixAssert.Close(Linalg.Solve(Small(), [8, -11, -3]), [2, 3, -1]);

    [Fact]
    public void ReproducesTheOriginalMatrixAsPlu()
    {
        var a = Small();
        var decomposition = Linalg.Decompose(a);
        int n = 3;
        var l = Linalg.Identity(n);
        var u = new double[n, n];
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++)
            {
                if (j < i) l[i, j] = decomposition.Lu[i, j];
                else u[i, j] = decomposition.Lu[i, j];
            }

        var product = Linalg.Multiply(l, u);
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++)
                Assert.Equal(a[decomposition.Permutation[i], j], product[i, j], 10);
    }

    [Fact]
    public void ReusesOneFactorisationForManyRightHandSides()
    {
        var a = Small();
        var decomposition = Linalg.Decompose(a);
        foreach (double[] b in new[] { new double[] { 8, -11, -3 }, [1, 0, 0], [0, 1, 0] })
        {
            double[] fromFactors = Linalg.SolveDecomposed(decomposition, b);
            MatrixAssert.Close(Linalg.Apply(a, fromFactors), b);
            MatrixAssert.Close(fromFactors, Linalg.Solve(a, b), 12);
        }
    }

    [Fact]
    public void ReportsASingularMatrixInsteadOfReturningInfinity()
    {
        var singular = Linalg.FromRows([1, 2], [2, 4]);
        Assert.Throws<SingularMatrixException>(() => Linalg.Solve(singular, [1, 2]));
        Assert.Equal(double.PositiveInfinity, Linalg.ConditionNumber(singular));
    }

    [Fact]
    public void GetsTheDeterminantFromThePivotsWithTheRightSign()
    {
        Assert.Equal(-1, Linalg.Determinant(Small()), 10);
        Assert.Equal(1, Linalg.Determinant(Linalg.Identity(5)), 12);
        Assert.Equal(-1, Linalg.Determinant(Linalg.FromRows([0, 1], [1, 0])), 12);
    }

    [Fact]
    public void InvertsAndTheInverseTimesTheMatrixIsTheIdentity() =>
        MatrixAssert.Close(Linalg.Multiply(Small(), Linalg.Inverse(Small())), Linalg.Identity(3));

    [Fact]
    public void LeavesTheCallersMatrixUntouched()
    {
        var a = Small();
        var original = (double[,])a.Clone();
        Linalg.Solve(a, [8, -11, -3]);
        Linalg.Inverse(a);
        Linalg.Determinant(a);
        MatrixAssert.Close(a, original, 15);
    }
}

public class PivotingIsTheDifferenceBetweenRightAndWrong
{
    // In exact arithmetic the solution is x = y = 1. Without pivoting the first pivot is
    // 1e-18, the multiplier is 1e18, and adding 1e18 to 1 loses the 1 entirely — so the
    // second equation is destroyed before it is ever used.
    private static double[,] Nasty() => Linalg.FromRows([1e-18, 1], [1, 1]);

    [Fact]
    public void WithoutPivotingTheAnswerIsWrongAndLooksReasonable()
    {
        double[] wrong = Linalg.Solve(Nasty(), [1, 2], pivot: false);
        Assert.True(double.IsFinite(wrong[0]));
        Assert.True(Math.Abs(wrong[0] - 1) > 0.5);
    }

    [Fact]
    public void WithPivotingTheSameSystemSolvesToFullPrecision() =>
        MatrixAssert.Close(Linalg.Solve(Nasty(), [1, 2]), [1, 1], 12);

    [Fact]
    public void LeavesALargeResidualHereSoThisFailureIsDetectable()
    {
        // Worth being precise, because the two failure modes in this module look alike and
        // are not. Instability — what happens here — usually announces itself: the computed
        // x misses the second equation by a whole unit. Ill-conditioning is the quiet one:
        // on the Hilbert matrix below, the residual sits at the rounding floor while the
        // answer is wrong in its first digit.
        double[] wrong = Linalg.Solve(Nasty(), [1, 2], pivot: false);
        Assert.Equal(1.0, Linalg.Residual(Nasty(), wrong, [1, 2]), 12);
        Assert.True(Linalg.Residual(Nasty(), Linalg.Solve(Nasty(), [1, 2]), [1, 2]) < 1e-15);
    }

    [Fact]
    public void KeepsEveryMultiplierAtMostOneInMagnitude()
    {
        var decomposition = Linalg.Decompose(Linalg.FromRows([1e-18, 1, 3], [1, 1, 2], [4, 2, 1]));
        for (int i = 0; i < 3; i++)
            for (int j = 0; j < i; j++)
                Assert.True(Math.Abs(decomposition.Lu[i, j]) <= 1,
                    $"multiplier {i},{j} is {decomposition.Lu[i, j]}");
    }

    [Fact]
    public void PivotsOnMagnitudeSoAMerelySmallPivotIsSwappedAwayToo() =>
        Assert.Equal(1, Linalg.Decompose(Linalg.FromRows([1e-8, 1], [1, 1])).Swaps);
}

public class TheHilbertMatrix
{
    [Fact]
    public void IsIllConditionedWorseAndWorseWithSize()
    {
        double[] conditions = new[] { 4, 6, 8, 10 }
            .Select(size => Linalg.ConditionNumber(Linalg.Hilbert(size))).ToArray();
        for (int n = 1; n < conditions.Length; n++) Assert.True(conditions[n] > conditions[n - 1]);
        Assert.True(conditions[0] > 1e4);
        Assert.True(conditions[^1] > 1e12);
    }

    [Fact]
    public void LosesAboutAsManyDigitsAsTheConditionNumberPredicts()
    {
        const int size = 10;
        var a = Linalg.Hilbert(size);
        double[] exact = Enumerable.Repeat(1.0, size).ToArray();
        double[] b = Linalg.Apply(a, exact);
        double[] computed = Linalg.Solve(a, b);

        double error = Linalg.NormMax(computed.Select((value, i) => value - exact[i]).ToArray());
        double predicted = Linalg.ConditionNumber(a) * Float.Epsilon;
        // Nowhere near rounding-level, and within a couple of orders of the forecast. This is
        // the forecast working, not the solver failing.
        Assert.True(error > 1e-6, $"error was {error:E2}");
        Assert.True(error < predicted * 1e3);
    }

    [Fact]
    public void HasATinyResidualWhileBeingWrong()
    {
        var a = Linalg.Hilbert(10);
        double[] exact = Enumerable.Repeat(1.0, 10).ToArray();
        double[] b = Linalg.Apply(a, exact);
        double[] computed = Linalg.Solve(a, b);
        Assert.True(Linalg.Residual(a, computed, b) < 1e-15);
        Assert.True(Linalg.NormMax(computed.Select((v, i) => v - exact[i]).ToArray()) > 1e-6);
    }

    [Fact]
    public void IsNotAFloatingPointBugTheMatrixHeldIsAlreadyNotTheOneWritten()
    {
        // 1/3 has no finite binary expansion, so the entry written as "1/3" is stored as
        // something slightly else before any arithmetic happens.
        Assert.False(Float.IsExact("0.3333333333333333"));
        Assert.Equal("0.33333333333333331",
            Linalg.Hilbert(3)[0, 2].ToString("G17", System.Globalization.CultureInfo.InvariantCulture));

        // And a warning about the obvious test for this, which does not work: (1/3) * 3 is
        // exactly 1, because the two roundings happen to cancel. Arithmetic coming out right
        // is not evidence that the inputs were exact.
        Assert.Equal(1.0, Linalg.Hilbert(3)[0, 2] * 3);
    }
}

public class QrByHouseholderReflections
{
    private static double[,] Sample() => Linalg.FromRows([12, -51, 4], [6, 167, -68], [-4, 24, -41]);

    [Fact]
    public void FactorsTheMatrix()
    {
        var (q, r) = Linalg.HouseholderQr(Sample());
        MatrixAssert.Close(Linalg.Multiply(q, r), Sample(), 9);
    }

    [Fact]
    public void ProducesAnOrthogonalQ()
    {
        var (q, _) = Linalg.HouseholderQr(Sample());
        MatrixAssert.Close(Linalg.Multiply(Linalg.Transpose(q), q), Linalg.Identity(3), 12);
    }

    [Fact]
    public void ProducesAnUpperTriangularRWithExactStructuralZeros()
    {
        var (_, r) = Linalg.HouseholderQr(Sample());
        Assert.Equal(0, r[1, 0]);
        Assert.Equal(0, r[2, 0]);
        Assert.Equal(0, r[2, 1]);
    }

    [Fact]
    public void StaysOrthogonalOnANearlyDependentMatrix()
    {
        var nearlyDependent = Linalg.FromRows(
            [1, 1, 1], [1e-10, 0, 0], [0, 1e-10, 0], [0, 0, 1e-10]);
        var (q, _) = Linalg.HouseholderQr(nearlyDependent);
        var qtq = Linalg.Multiply(Linalg.Transpose(q), q);
        var identity = Linalg.Identity(4);
        double drift = 0;
        for (int i = 0; i < 4; i++)
            for (int j = 0; j < 4; j++)
                drift = Math.Max(drift, Math.Abs(qtq[i, j] - identity[i, j]));
        Assert.True(drift < 1e-13, $"orthogonality drift was {drift:E2}");
    }

    [Fact]
    public void HandlesATallMatrix()
    {
        var tall = Linalg.FromRows([1, 1], [1, 2], [1, 3], [1, 4]);
        var (q, r) = Linalg.HouseholderQr(tall);
        MatrixAssert.Close(Linalg.Multiply(q, r), tall, 12);
        MatrixAssert.Close(Linalg.Multiply(Linalg.Transpose(q), q), Linalg.Identity(4), 12);
    }
}

public class LeastSquaresTheGoodWayAndTheUsualWay
{
    private static readonly double[] Xs = [0, 1, 2, 3, 4, 5];

    [Fact]
    public void RecoversALineTheDataLiesOnExactly()
    {
        var design = Linalg.Vandermonde(Xs, 1);
        double[] ys = Xs.Select(x => 2 + 3 * x).ToArray();
        MatrixAssert.Close(Linalg.LeastSquares(design, ys), [2, 3], 10);
    }

    [Fact]
    public void AgreesWithTheNormalEquationsWhenWellConditioned()
    {
        var design = Linalg.Vandermonde(Xs, 1);
        double[] ys = [2.1, 4.9, 8.2, 10.9, 14.1, 17.0];
        MatrixAssert.Close(Linalg.LeastSquares(design, ys),
            Linalg.LeastSquaresNormalEquations(design, ys), 9);
    }

    [Fact]
    public void BeatsTheNormalEquationsOnAHighDegreePolynomialFit()
    {
        // Degree 8 on points near 1: the Vandermonde columns are almost parallel, so the
        // normal equations square an already bad condition number and the fit falls apart.
        double[] points = Enumerable.Range(0, 12).Select(i => 1 + i / 11.0).ToArray();
        double[] ys = points.Select(Math.Exp).ToArray();
        var design = Linalg.Vandermonde(points, 8);

        double ErrorAt(double[] coefficients) => points
            .Select(x => Math.Abs(coefficients.Select((c, p) => c * Math.Pow(x, p)).Sum() - Math.Exp(x)))
            .Max();

        Assert.True(ErrorAt(Linalg.LeastSquares(design, ys)) <
                    ErrorAt(Linalg.LeastSquaresNormalEquations(design, ys)));

        // And the reason, measured: the normal equations hand the solver AᵗA, whose condition
        // number is the square of the one QR works with.
        var gram = Linalg.Multiply(Linalg.Transpose(design), design);
        Assert.True(Linalg.ConditionNumber(gram) > 1e12);
    }

    [Fact]
    public void RefusesAFitWithFewerObservationsThanUnknowns() =>
        Assert.Throws<ShapeException>(() =>
            Linalg.LeastSquares(Linalg.Vandermonde([0, 1], 5), [1, 2]));

    [Fact]
    public void FindsTheFitThatMinimisesTheResidual()
    {
        var design = Linalg.Vandermonde(Xs, 1);
        double[] ys = [2.1, 4.9, 8.2, 10.9, 14.1, 17.0];
        double[] best = Linalg.LeastSquares(design, ys);

        double LengthOf(double[] coefficients) =>
            Linalg.Norm2(Linalg.Apply(design, coefficients).Select((v, i) => v - ys[i]).ToArray());

        double bestLength = LengthOf(best);
        foreach (double[] nudge in new[] { new double[] { 0.01, 0 }, [-0.01, 0], [0, 0.01], [0, -0.01] })
        {
            Assert.True(LengthOf([best[0] + nudge[0], best[1] + nudge[1]]) > bestLength);
        }
    }
}

public class SymmetricEigenvaluesByJacobiRotation
{
    [Fact]
    public void DiagonalisesASmallSymmetricMatrix()
    {
        var result = Linalg.JacobiEigen(Linalg.FromRows([4, 1], [1, 4]));
        Assert.True(result.Converged);
        MatrixAssert.Close(result.Values, [3, 5], 12);
    }

    [Fact]
    public void ReturnsEigenvectorsThatSatisfyAvEqualsLambdaV()
    {
        var a = Linalg.FromRows([2, -1, 0], [-1, 2, -1], [0, -1, 2]);
        var result = Linalg.JacobiEigen(a);
        for (int k = 0; k < result.Values.Length; k++)
        {
            double[] left = Linalg.Apply(a, result.Vectors[k]);
            double[] right = result.Vectors[k].Select(v => result.Values[k] * v).ToArray();
            MatrixAssert.Close(left, right, 10);
        }
    }

    [Fact]
    public void ReturnsUnitMutuallyPerpendicularEigenvectors()
    {
        var result = Linalg.JacobiEigen(Linalg.FromRows([2, -1, 0], [-1, 2, -1], [0, -1, 2]));
        foreach (double[] vector in result.Vectors) Assert.Equal(1.0, Linalg.Norm2(vector), 12);
        for (int i = 0; i < result.Vectors.Length; i++)
            for (int j = i + 1; j < result.Vectors.Length; j++)
            {
                double dot = result.Vectors[i].Select((v, k) => v * result.Vectors[j][k]).Sum();
                Assert.Equal(0.0, dot, 10);
            }
    }

    [Fact]
    public void MatchesTheKnownEigenvaluesOfTheTridiagonalMatrix()
    {
        // 2 - 2cos(kπ/(n+1)), a case where the answer is known in closed form.
        const int n = 5;
        var a = new double[n, n];
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++)
                a[i, j] = i == j ? 2 : Math.Abs(i - j) == 1 ? -1 : 0;

        double[] expected = Enumerable.Range(1, n)
            .Select(k => 2 - 2 * Math.Cos(k * Math.PI / (n + 1)))
            .Order().ToArray();
        MatrixAssert.Close(Linalg.JacobiEigen(a).Values, expected, 10);
    }

    [Fact]
    public void AgreesWithTheTraceAndTheDeterminant()
    {
        var a = Linalg.FromRows([6, 2, 1], [2, 5, -1], [1, -1, 4]);
        double[] values = Linalg.JacobiEigen(a).Values;
        double trace = a[0, 0] + a[1, 1] + a[2, 2];
        Assert.Equal(trace, values.Sum(), 10);
        Assert.Equal(Linalg.Determinant(a), values.Aggregate(1.0, (p, v) => p * v), 8);
    }

    [Fact]
    public void RefusesAMatrixThatIsNotSymmetric() =>
        Assert.Throws<ShapeException>(() => Linalg.JacobiEigen(Linalg.FromRows([1, 2], [3, 4])));

    [Fact]
    public void GetsTinyEigenvaluesOfAHilbertMatrixRight()
    {
        double[] values = Linalg.JacobiEigen(Linalg.Hilbert(6)).Values;
        // All positive: the Hilbert matrix is positive definite, and the smallest eigenvalue
        // here is around 1e-7. A method that lost it would report zero or negative.
        foreach (double value in values) Assert.True(value > 0, $"eigenvalue {value:E2}");
        Assert.True(values.Min() < 1e-6);
    }

    [Fact]
    public void AgreesWithTheNormBasedConditionNumberUpToTheChoiceOfNorm()
    {
        var a = Linalg.Hilbert(5);
        double byEigen = Linalg.SymmetricCondition(a);
        Assert.True(byEigen > 1e4);
        Assert.True(Math.Log10(Linalg.ConditionNumber(a) / byEigen) < 2);
    }
}
