namespace Almost.Numerics;

/// <summary>Thrown for a shape mismatch, which is a programming error rather than a numerical one.</summary>
public sealed class ShapeException(string message) : Exception(message);

/// <summary>Thrown when a matrix has no usable pivot: it is singular, or near enough to be useless.</summary>
public sealed class SingularMatrixException(int column)
    : Exception($"the matrix is singular: no usable pivot in column {column}")
{
    /// <summary>Which elimination step ran out of pivot.</summary>
    public int Column { get; } = column;
}

/// <param name="Lu">L and U packed into one matrix: U on and above the diagonal, L's multipliers below.</param>
/// <param name="Permutation">Entry i is the original row now sitting in row i.</param>
/// <param name="Swaps">How many row swaps happened. The determinant's sign comes from its parity.</param>
/// <param name="Pivots">The pivot magnitudes in the order used. A tiny one is the warning sign.</param>
public sealed record Decomposition(double[,] Lu, int[] Permutation, int Swaps, double[] Pivots);

/// <param name="Q">Orthogonal: its columns are perpendicular unit vectors, so Qᵗ Q is the identity.</param>
/// <param name="R">Upper triangular.</param>
public sealed record QrDecomposition(double[,] Q, double[,] R);

/// <param name="Values">Ascending.</param>
/// <param name="Vectors">Entry k is the unit eigenvector for Values[k].</param>
/// <param name="Sweeps">How many sweeps the rotation loop needed.</param>
/// <param name="Converged">True if the off-diagonal mass fell below the tolerance rather than the sweep limit.</param>
public sealed record EigenDecomposition(double[] Values, double[][] Vectors, int Sweeps, bool Converged);

/// <summary>
/// Solving linear systems, and the ways a solve can be wrong without being buggy.
///
/// <para>The algorithms here are the ones everyone half-remembers from school — Gaussian
/// elimination, back substitution — and the real subject is the half nobody is taught: that
/// textbook elimination is numerically unsound, that a tiny change to it (pivoting) repairs it
/// completely, and that there are matrices for which no amount of cleverness helps, because the
/// answer genuinely is not determined by the data to the precision the data is held in.</para>
///
/// <para>Matrices here are <c>double[,]</c> rather than jagged arrays: one contiguous block, no
/// per-row allocation, and bounds the runtime knows. That is the difference from the TypeScript
/// version, where a matrix is an array of row arrays because that is what the language has.</para>
/// </summary>
public static class Linalg
{
    public static int Rows(double[,] a) => a.GetLength(0);
    public static int Columns(double[,] a) => a.GetLength(1);

    private static void CheckMatrix(double[,] a)
    {
        if (Rows(a) == 0) throw new ShapeException("the matrix has no rows");
        if (Columns(a) == 0) throw new ShapeException("the matrix has no columns");
    }

    private static int CheckSquare(double[,] a)
    {
        CheckMatrix(a);
        if (Rows(a) != Columns(a)) throw new ShapeException("the matrix is not square");
        return Rows(a);
    }

    private static double[,] Copy(double[,] a) => (double[,])a.Clone();

    public static double[,] Identity(int size)
    {
        var result = new double[size, size];
        for (int i = 0; i < size; i++) result[i, i] = 1;
        return result;
    }

    /// <summary>Build a matrix from rows, for readable test data.</summary>
    public static double[,] FromRows(params double[][] rows)
    {
        if (rows.Length == 0) throw new ShapeException("the matrix has no rows");
        int width = rows[0].Length;
        if (rows.Any(row => row.Length != width))
            throw new ShapeException("the rows are not all the same length");

        var result = new double[rows.Length, width];
        for (int i = 0; i < rows.Length; i++)
            for (int j = 0; j < width; j++) result[i, j] = rows[i][j];
        return result;
    }

    public static double[,] Multiply(double[,] a, double[,] b)
    {
        CheckMatrix(a);
        CheckMatrix(b);
        if (Columns(a) != Rows(b))
            throw new ShapeException($"cannot multiply {Rows(a)}×{Columns(a)} by {Rows(b)}×{Columns(b)}");

        var result = new double[Rows(a), Columns(b)];
        // i-k-j order, so the inner loop walks both b and the result along contiguous memory.
        for (int i = 0; i < Rows(a); i++)
            for (int k = 0; k < Columns(a); k++)
            {
                double factor = a[i, k];
                if (factor == 0) continue;
                for (int j = 0; j < Columns(b); j++) result[i, j] += factor * b[k, j];
            }
        return result;
    }

    public static double[] Apply(double[,] a, double[] x)
    {
        CheckMatrix(a);
        if (Columns(a) != x.Length)
            throw new ShapeException($"cannot apply a {Rows(a)}×{Columns(a)} matrix to {x.Length} values");

        var result = new double[Rows(a)];
        for (int i = 0; i < Rows(a); i++)
        {
            double total = 0;
            for (int j = 0; j < Columns(a); j++) total += a[i, j] * x[j];
            result[i] = total;
        }
        return result;
    }

    public static double[,] Transpose(double[,] a)
    {
        CheckMatrix(a);
        var result = new double[Columns(a), Rows(a)];
        for (int i = 0; i < Rows(a); i++)
            for (int j = 0; j < Columns(a); j++) result[j, i] = a[i, j];
        return result;
    }

    /// <summary>The largest absolute row sum: the matrix norm induced by the max-norm on vectors.</summary>
    public static double NormInfinity(double[,] a)
    {
        CheckMatrix(a);
        double worst = 0;
        for (int i = 0; i < Rows(a); i++)
        {
            double total = 0;
            for (int j = 0; j < Columns(a); j++) total += Math.Abs(a[i, j]);
            worst = Math.Max(worst, total);
        }
        return worst;
    }

    public static double NormMax(double[] x) => x.Length == 0 ? 0 : x.Max(Math.Abs);

    /// <summary>
    /// The Euclidean length, scaled so a vector of large entries does not overflow on the way to
    /// its own length. The naive sum of squares gives Infinity for [1e200, 1e200].
    /// </summary>
    public static double Norm2(double[] x)
    {
        double largest = NormMax(x);
        if (largest == 0) return 0;
        double total = 0;
        foreach (double value in x) total += (value / largest) * (value / largest);
        return largest * Math.Sqrt(total);
    }

    // -----------------------------------------------------------------------------------
    // LU decomposition
    // -----------------------------------------------------------------------------------

    /// <summary>
    /// LU decomposition by Gaussian elimination, with or without partial pivoting.
    ///
    /// <para>With <paramref name="pivot"/> false this is the elimination taught in a first linear
    /// algebra course: take the diagonal entry, divide, subtract. It is correct in exact
    /// arithmetic and unsound in floating point, because the multiplier a[i,k]/a[k,k] can be
    /// enormous when the pivot is merely small, and multiplying a row by an enormous number
    /// destroys everything it is then added to. The failure does not look like a crash; it looks
    /// like a plausible, wrong answer.</para>
    ///
    /// <para>With pivoting — the default — each step first swaps in the row with the largest entry
    /// in that column, so every multiplier is at most 1 in magnitude and nothing is amplified.
    /// That is the entire fix, it costs a search and a swap, and the test suite measures the
    /// difference on a matrix where the unpivoted version loses every correct digit.</para>
    /// </summary>
    public static Decomposition Decompose(double[,] a, bool pivot = true)
    {
        int n = CheckSquare(a);
        var lu = Copy(a);
        var permutation = Enumerable.Range(0, n).ToArray();
        var pivots = new double[n];
        int swaps = 0;

        for (int k = 0; k < n; k++)
        {
            if (pivot)
            {
                int best = k;
                for (int i = k + 1; i < n; i++)
                    if (Math.Abs(lu[i, k]) > Math.Abs(lu[best, k])) best = i;

                if (best != k)
                {
                    for (int j = 0; j < n; j++) (lu[k, j], lu[best, j]) = (lu[best, j], lu[k, j]);
                    (permutation[k], permutation[best]) = (permutation[best], permutation[k]);
                    swaps += 1;
                }
            }

            double pivotValue = lu[k, k];
            pivots[k] = Math.Abs(pivotValue);
            if (pivotValue == 0) throw new SingularMatrixException(k);

            for (int i = k + 1; i < n; i++)
            {
                double multiplier = lu[i, k] / pivotValue;
                lu[i, k] = multiplier; // Stored where the zero would go: that is the trick.
                if (multiplier == 0) continue;
                for (int j = k + 1; j < n; j++) lu[i, j] -= multiplier * lu[k, j];
            }
        }
        return new Decomposition(lu, permutation, swaps, pivots);
    }

    /// <summary>Solve for one right-hand side from an existing decomposition. The cheap part: O(n²).</summary>
    public static double[] SolveDecomposed(Decomposition decomposition, double[] b)
    {
        var lu = decomposition.Lu;
        int n = lu.GetLength(0);
        if (b.Length != n) throw new ShapeException($"expected {n} values on the right-hand side");

        // Forward substitution through L, whose diagonal is an implicit 1.
        var y = new double[n];
        for (int i = 0; i < n; i++)
        {
            double total = b[decomposition.Permutation[i]];
            for (int j = 0; j < i; j++) total -= lu[i, j] * y[j];
            y[i] = total;
        }
        // Back substitution through U.
        var x = new double[n];
        for (int i = n - 1; i >= 0; i--)
        {
            double total = y[i];
            for (int j = i + 1; j < n; j++) total -= lu[i, j] * x[j];
            x[i] = total / lu[i, i];
        }
        return x;
    }

    /// <summary>
    /// Solve A x = b.
    ///
    /// <para>The decomposition is separated from the solve because that separation is the practical
    /// point of LU: factoring costs about n³/3 operations and each extra right-hand side costs only
    /// n². Ten systems with the same matrix cost barely more than one. Inverting the matrix and
    /// multiplying — what everyone reaches for first — costs more and is less accurate.</para>
    /// </summary>
    public static double[] Solve(double[,] a, double[] b, bool pivot = true) =>
        SolveDecomposed(Decompose(a, pivot), b);

    /// <summary>
    /// The determinant, as the product of the pivots with the sign of the permutation.
    ///
    /// <para>Worth knowing because the cofactor expansion a reader may remember costs n!
    /// operations: for a 20×20 matrix that is 2.4e18 of them, and this is 2,700.</para>
    /// </summary>
    public static double Determinant(double[,] a)
    {
        var decomposition = Decompose(a);
        double product = decomposition.Swaps % 2 == 0 ? 1 : -1;
        for (int i = 0; i < decomposition.Lu.GetLength(0); i++) product *= decomposition.Lu[i, i];
        return product;
    }

    /// <summary>
    /// The inverse, by solving against each column of the identity.
    ///
    /// <para>Provided because the condition number needs it, and with a warning attached: forming
    /// an inverse in order to solve a system is the most common numerical mistake in working code.
    /// It is three times the work and strictly less accurate than solving directly. The only
    /// honest reasons to want one are the ones here — a quantity defined in terms of it, or
    /// display.</para>
    /// </summary>
    public static double[,] Inverse(double[,] a)
    {
        int n = CheckSquare(a);
        var decomposition = Decompose(a);
        var result = new double[n, n];
        var column = new double[n];
        for (int j = 0; j < n; j++)
        {
            Array.Clear(column);
            column[j] = 1;
            double[] solved = SolveDecomposed(decomposition, column);
            for (int i = 0; i < n; i++) result[i, j] = solved[i];
        }
        return result;
    }

    /// <summary>
    /// The condition number in the infinity norm: ‖A‖·‖A⁻¹‖.
    ///
    /// <para>This single number says how much of the input precision the problem itself destroys,
    /// before any algorithm is chosen. A condition number of 10^k means a solve can lose about k
    /// decimal digits even when every step is performed perfectly — so near 10^16, a
    /// double-precision solve of that system carries no information at all.</para>
    ///
    /// <para>That is a property of the matrix, not of the code. It cannot be fixed by a better
    /// algorithm, only by a better-posed question.</para>
    /// </summary>
    public static double ConditionNumber(double[,] a)
    {
        try
        {
            return NormInfinity(a) * NormInfinity(Inverse(a));
        }
        catch (SingularMatrixException)
        {
            return double.PositiveInfinity;
        }
    }

    /// <summary>
    /// The Hilbert matrix, H[i,j] = 1/(i+j+1): perfectly ordinary to look at and catastrophically
    /// ill-conditioned.
    ///
    /// <para>Its condition number grows faster than exponentially — about 1e13 at 10×10 — so a
    /// double-precision solve of a 12×12 Hilbert system is mostly noise however it is computed.
    /// Its entries are also mostly inexact in binary, so the matrix a program holds is already not
    /// quite the matrix that was written down.</para>
    /// </summary>
    public static double[,] Hilbert(int size)
    {
        var result = new double[size, size];
        for (int i = 0; i < size; i++)
            for (int j = 0; j < size; j++) result[i, j] = 1.0 / (i + j + 1);
        return result;
    }

    /// <summary>
    /// How wrong a claimed solution is, in the sense that can be computed without the answer.
    ///
    /// <para>The distinction is the useful part. The <em>residual</em> ‖Ax - b‖ is computable; the
    /// <em>error</em> ‖x - x̂‖ is what matters and usually is not. They are not interchangeable: on
    /// an ill-conditioned matrix a solution can have a residual at the rounding floor and still be
    /// wrong in its first digit, because the condition number is exactly the factor between them.
    /// A small residual means "this answer solves some nearby problem".</para>
    /// </summary>
    public static double Residual(double[,] a, double[] x, double[] b)
    {
        double[] computed = Apply(a, x);
        return NormMax(computed.Select((value, i) => value - b[i]).ToArray());
    }

    // -----------------------------------------------------------------------------------
    // QR and least squares
    // -----------------------------------------------------------------------------------

    /// <summary>
    /// QR decomposition by Householder reflections.
    ///
    /// <para>A Householder reflection is a mirror chosen to flatten one column onto a single axis.
    /// Applying them in turn walks a matrix to upper-triangular form, and the product of the
    /// mirrors is Q. Because every step is a reflection — it preserves length exactly — nothing can
    /// be amplified, which is why this is the stable way to do it. Gram–Schmidt, the version a
    /// reader is likelier to have seen, loses orthogonality badly on a near-dependent matrix.</para>
    ///
    /// <para>The sign choice below (reflect away from the current column rather than towards it) is
    /// the part that is easy to get backwards, and getting it backwards costs precision silently
    /// through cancellation.</para>
    /// </summary>
    public static QrDecomposition HouseholderQr(double[,] a)
    {
        CheckMatrix(a);
        int m = Rows(a), n = Columns(a);
        var r = Copy(a);
        var q = Identity(m);

        for (int k = 0; k < Math.Min(n, m - 1); k++)
        {
            var column = new double[m - k];
            for (int i = k; i < m; i++) column[i - k] = r[i, k];
            double length = Norm2(column);
            if (length == 0) continue;

            // Reflect to -sign(x0)·‖x‖ so the subtraction below never cancels.
            double alpha = column[0] >= 0 ? -length : length;
            var v = (double[])column.Clone();
            v[0] -= alpha;
            double vLength = Norm2(v);
            if (vLength == 0) continue;
            for (int i = 0; i < v.Length; i++) v[i] /= vLength;

            // Apply I - 2vvᵗ to the remaining block of R, and to Q, without forming it.
            for (int j = k; j < n; j++)
            {
                double dot = 0;
                for (int i = 0; i < v.Length; i++) dot += v[i] * r[k + i, j];
                for (int i = 0; i < v.Length; i++) r[k + i, j] -= 2 * dot * v[i];
            }
            for (int j = 0; j < m; j++)
            {
                double dot = 0;
                for (int i = 0; i < v.Length; i++) dot += v[i] * q[j, k + i];
                for (int i = 0; i < v.Length; i++) q[j, k + i] -= 2 * dot * v[i];
            }
        }
        // Clean the structural zeros below the diagonal, which are otherwise rounding dust.
        for (int i = 0; i < m; i++)
            for (int j = 0; j < Math.Min(i, n); j++) r[i, j] = 0;
        return new QrDecomposition(q, r);
    }

    /// <summary>
    /// Least squares by QR: the best fit, in the sense of smallest residual length.
    ///
    /// <para>The route almost every tutorial takes is the normal equations, AᵗA x = Aᵗb, which is
    /// one line and squares the condition number — so it loses twice as many digits as the problem
    /// deserves, and on a polynomial fit of modest degree it fails outright. QR solves the same
    /// problem with the original condition number, by rotating the residual instead of squaring the
    /// matrix.</para>
    /// </summary>
    public static double[] LeastSquares(double[,] a, double[] b)
    {
        CheckMatrix(a);
        if (b.Length != Rows(a)) throw new ShapeException($"expected {Rows(a)} observations");
        int n = Columns(a);
        if (Rows(a) < n) throw new ShapeException("fewer observations than unknowns: the fit is not unique");

        var (q, r) = HouseholderQr(a);
        // Qᵗ b, keeping the first n entries: the rest is the residual and cannot be reduced.
        var qtb = new double[n];
        for (int j = 0; j < n; j++)
        {
            double total = 0;
            for (int i = 0; i < Rows(a); i++) total += q[i, j] * b[i];
            qtb[j] = total;
        }
        var x = new double[n];
        for (int i = n - 1; i >= 0; i--)
        {
            if (r[i, i] == 0) throw new SingularMatrixException(i);
            double total = qtb[i];
            for (int j = i + 1; j < n; j++) total -= r[i, j] * x[j];
            x[i] = total / r[i, i];
        }
        return x;
    }

    /// <summary>
    /// Least squares the way it is usually written, via the normal equations.
    ///
    /// <para>Kept here <em>because</em> it is the worse method. Anyone who has only seen this one
    /// should be able to run both on the same data and watch this one lose, rather than take the
    /// claim on trust. For a well-conditioned fit the two agree to the last digit, which is the
    /// other half of the lesson: the better method is not always visibly better.</para>
    /// </summary>
    public static double[] LeastSquaresNormalEquations(double[,] a, double[] b)
    {
        var at = Transpose(a);
        return Solve(Multiply(at, a), Apply(at, b));
    }

    /// <summary>The design matrix for a polynomial fit of the given degree at the given sample points.</summary>
    public static double[,] Vandermonde(double[] xs, int degree)
    {
        var result = new double[xs.Length, degree + 1];
        for (int i = 0; i < xs.Length; i++)
        {
            double power = 1;
            for (int j = 0; j <= degree; j++)
            {
                result[i, j] = power;
                power *= xs[i];
            }
        }
        return result;
    }

    // -----------------------------------------------------------------------------------
    // Symmetric eigenvalues
    // -----------------------------------------------------------------------------------

    /// <summary>
    /// Eigenvalues and eigenvectors of a symmetric matrix, by the Jacobi rotation method.
    ///
    /// <para>Repeatedly rotate in a coordinate plane to annihilate an off-diagonal entry. Each
    /// rotation disturbs entries that were already zero, so this should not obviously work — but
    /// the sum of squares off the diagonal strictly decreases every time, which is the whole proof,
    /// and a handful of sweeps drives it to the rounding floor.</para>
    ///
    /// <para>Not what a library uses for a large matrix (that is a tridiagonal reduction followed
    /// by QR iteration), and chosen here for two reasons: it is short enough to read in one
    /// sitting, and it is the most accurate method known for small symmetric matrices, including
    /// for the tiny eigenvalues that other methods round away.</para>
    /// </summary>
    public static EigenDecomposition JacobiEigen(double[,] a, int maxSweeps = 100)
    {
        int n = CheckSquare(a);
        for (int i = 0; i < n; i++)
            for (int j = i + 1; j < n; j++)
                if (Math.Abs(a[i, j] - a[j, i]) > 1e-12 * (1 + Math.Abs(a[i, j])))
                    throw new ShapeException("the matrix is not symmetric");

        var m = Copy(a);
        var v = Identity(n);
        int sweeps = 0;
        bool converged = false;

        double OffDiagonalNorm()
        {
            double total = 0;
            for (int i = 0; i < n; i++)
                for (int j = i + 1; j < n; j++) total += m[i, j] * m[i, j];
            return Math.Sqrt(2 * total);
        }

        double tolerance = Math.Max(NormInfinity(a), 1) * 1e-15;

        while (sweeps < maxSweeps)
        {
            if (OffDiagonalNorm() <= tolerance) { converged = true; break; }
            sweeps += 1;
            for (int p = 0; p < n - 1; p++)
                for (int q = p + 1; q < n; q++)
                {
                    if (m[p, q] == 0) continue;
                    // The rotation that sends m[p,q] to exactly zero, computed via the tangent
                    // rather than the angle: no arctangent, and no cancellation.
                    double theta = (m[q, q] - m[p, p]) / (2 * m[p, q]);
                    double t = Math.Sign(theta == 0 ? 1 : theta) /
                               (Math.Abs(theta) + Math.Sqrt(theta * theta + 1));
                    double c = 1 / Math.Sqrt(t * t + 1);
                    double s = t * c;

                    for (int k = 0; k < n; k++)
                    {
                        (double mkp, double mkq) = (m[k, p], m[k, q]);
                        m[k, p] = c * mkp - s * mkq;
                        m[k, q] = s * mkp + c * mkq;
                    }
                    for (int k = 0; k < n; k++)
                    {
                        (double mpk, double mqk) = (m[p, k], m[q, k]);
                        m[p, k] = c * mpk - s * mqk;
                        m[q, k] = s * mpk + c * mqk;
                    }
                    for (int k = 0; k < n; k++)
                    {
                        (double vkp, double vkq) = (v[k, p], v[k, q]);
                        v[k, p] = c * vkp - s * vkq;
                        v[k, q] = s * vkp + c * vkq;
                    }
                }
        }

        int[] order = Enumerable.Range(0, n).OrderBy(i => m[i, i]).ToArray();
        var values = order.Select(i => m[i, i]).ToArray();
        var vectors = order
            .Select(i => Enumerable.Range(0, n).Select(k => v[k, i]).ToArray())
            .ToArray();
        return new EigenDecomposition(values, vectors, sweeps, converged);
    }

    /// <summary>
    /// The condition number of a symmetric matrix from its eigenvalues: |λmax| / |λmin|.
    ///
    /// <para>Agrees with <see cref="ConditionNumber"/> only up to the choice of norm — this is the
    /// 2-norm version — but it is the one with a meaning that can be held in the head: the ratio of
    /// the most-stretched direction to the least-stretched one.</para>
    /// </summary>
    public static double SymmetricCondition(double[,] a)
    {
        double[] magnitudes = JacobiEigen(a).Values.Select(Math.Abs).ToArray();
        double smallest = magnitudes.Min();
        return smallest == 0 ? double.PositiveInfinity : magnitudes.Max() / smallest;
    }
}
