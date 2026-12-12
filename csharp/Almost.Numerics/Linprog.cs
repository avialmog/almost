namespace Almost.Numerics;

/// <summary>How the entering column is chosen, which decides whether the method can cycle.</summary>
public enum Pivoting
{
    /// <summary>Steepest ascent: the entering column with the best objective coefficient. Fast, and can stall.</summary>
    Dantzig,
    /// <summary>Bland's rule: the lowest-indexed eligible column. Slower, and provably cannot cycle.</summary>
    Bland,
}

public enum LinprogStop
{
    /// <summary>An optimal corner was found and proved optimal.</summary>
    Optimal,
    /// <summary>The objective can be increased without bound: the constraints do not close off.</summary>
    Unbounded,
    /// <summary>The iteration limit ran out.</summary>
    Exhausted,
}

/// <param name="Objective">The objective's coefficients: maximise c · x.</param>
/// <param name="Constraints">The constraint matrix, one row per constraint.</param>
/// <param name="Limits">The right-hand sides. Must all be at least zero in this form.</param>
public sealed record LinearProgram(double[] Objective, double[,] Constraints, double[] Limits)
{
    /// <summary>Build one from rows, which reads far better in a test than a 2-D array literal.</summary>
    public static LinearProgram FromRows(double[] objective, double[] limits, params double[][] rows)
    {
        int m = rows.Length;
        int n = objective.Length;
        var constraints = new double[m, n];
        for (int i = 0; i < m; i++)
        {
            if (rows[i].Length != n)
                throw new LinprogException("every constraint needs one coefficient per variable");
            for (int j = 0; j < n; j++) constraints[i, j] = rows[i][j];
        }
        return new LinearProgram(objective, constraints, limits);
    }
}

/// <summary>One pivot, recorded. The sequence is a walk from corner to corner of the polyhedron.</summary>
/// <param name="Entering">Which variable entered the basis (became nonzero).</param>
/// <param name="Leaving">Which variable left.</param>
/// <param name="Objective">The objective value after this pivot. It never decreases.</param>
/// <param name="Point">The full solution at this corner, for the animation.</param>
public sealed record Pivot(int Iteration, int Entering, int Leaving, double Objective, double[] Point);

/// <param name="Point">The optimal x, or the best found.</param>
/// <param name="Binding">Which constraints are tight at the optimum — the ones actually limiting the answer.</param>
/// <param name="ShadowPrices">
/// The shadow price of each constraint: how much the objective would improve per unit of extra
/// capacity. Usually the most <em>useful</em> output of a linear program and routinely ignored. A
/// constraint that is not binding has a shadow price of zero — more of something you are not short
/// of is worth nothing.
/// </param>
public sealed record LinprogResult(
    double[] Point,
    double Value,
    LinprogStop Stop,
    IReadOnlyList<Pivot> Pivots,
    int[] Binding,
    double[] ShadowPrices);

public sealed class LinprogException(string message) : Exception(message);

/// <param name="Feasible">True when no constraint and no sign condition is violated.</param>
/// <param name="Violations">
/// Constraint indices that are violated, and for a negative variable the value -(j+1).
/// </param>
public readonly record struct LinprogCheck(bool Feasible, double Objective, int[] Violations);

/// <summary>
/// Dantzig's simplex method for linear programming — the <em>other</em> simplex method.
///
/// <para>Nothing here is related to the downhill simplex of <see cref="NelderMead"/> beyond the
/// word. That one wanders downhill on an arbitrary function and hopes. This one solves a precisely
/// specified problem — maximise a linear function subject to linear constraints — and finds the
/// exact optimum, in exact arithmetic, every time.</para>
///
/// <para>The geometry explains both the algorithm and its guarantee. Linear constraints cut out a
/// convex polyhedron, and a linear objective on a convex polyhedron always attains its maximum at a
/// corner. So the whole problem is: which corner? The simplex method starts at one, walks to an
/// adjacent corner that improves the objective, and repeats. When no neighbour improves it,
/// convexity means no corner anywhere is better, and the answer is proved optimal rather than
/// merely not-yet-improved. Very few numerical methods can say that.</para>
///
/// <para>This implementation solves the standard form: maximise cᵗx subject to Ax ≤ b, x ≥ 0, with
/// b ≥ 0 — which is enough for the production-planning and resource-allocation problems that are
/// its most common use, and keeps the code readable. A general solver needs a second phase to find
/// a starting corner when b has negative entries.</para>
/// </summary>
public static class Linprog
{
    /// <summary>
    /// Solve a linear program by the simplex method on a tableau.
    ///
    /// <para>The tableau is the constraints plus one slack variable per constraint, with the
    /// objective row along the bottom. A pivot is one step of Gaussian elimination chosen to keep
    /// every variable non-negative: the entering column is one that improves the objective, and the
    /// leaving row is chosen by the <em>minimum ratio test</em>, which is the clause that enforces
    /// feasibility and is where a naive implementation goes wrong.</para>
    ///
    /// <para>Partial pivoting is not used and must not be: the choice of pivot here is dictated by
    /// the problem's logic, not by numerical magnitude. That makes the simplex method one of the few
    /// places where <see cref="Linalg"/>'s advice about pivoting does not apply — a reminder that
    /// numerical rules have reasons rather than being rituals.</para>
    /// </summary>
    public static LinprogResult Solve(LinearProgram program,
        Pivoting pivoting = Pivoting.Bland, int maxIterations = 10_000)
    {
        double[] objective = program.Objective;
        double[,] constraints = program.Constraints;
        double[] limits = program.Limits;
        int m = constraints.GetLength(0);
        int n = objective.Length;

        if (m == 0)
            throw new LinprogException("no constraints: the problem is unbounded by construction");
        if (limits.Length != m) throw new LinprogException("one limit per constraint, please");
        if (constraints.GetLength(1) != n)
            throw new LinprogException("every constraint needs one coefficient per variable");
        foreach (double limit in limits)
        {
            if (limit < 0)
            {
                throw new LinprogException(
                    "this form needs non-negative limits; a negative one means the origin is not a "
                    + "feasible corner, which takes a second phase to fix");
            }
        }

        // The tableau: m rows of [constraints | slacks | limit], plus the objective row.
        int width = n + m + 1;
        var tableau = new double[m + 1, width];
        for (int i = 0; i < m; i++)
        {
            for (int j = 0; j < n; j++) tableau[i, j] = constraints[i, j];
            tableau[i, n + i] = 1;
            tableau[i, width - 1] = limits[i];
        }
        for (int j = 0; j < n; j++) tableau[m, j] = -objective[j];

        // Which variable each row's basic variable is. Initially the slacks.
        var basis = new int[m];
        for (int i = 0; i < m; i++) basis[i] = n + i;
        var pivots = new List<Pivot>();

        double[] ReadPoint()
        {
            var point = new double[n];
            for (int i = 0; i < m; i++)
                if (basis[i] < n) point[basis[i]] = tableau[i, width - 1];
            return point;
        }
        double[] Prices()
        {
            var prices = new double[m];
            for (int i = 0; i < m; i++) prices[i] = tableau[m, n + i];
            return prices;
        }

        for (int iteration = 1; iteration <= maxIterations; iteration++)
        {
            // Choose the entering column.
            int entering = -1;
            if (pivoting == Pivoting.Bland)
            {
                // The lowest index with a negative objective coefficient. This is the rule that
                // makes cycling impossible — slower in practice, and it always terminates.
                for (int j = 0; j < n + m; j++)
                {
                    if (tableau[m, j] < -1e-12) { entering = j; break; }
                }
            }
            else
            {
                double best = -1e-12;
                for (int j = 0; j < n + m; j++)
                {
                    if (tableau[m, j] < best) { best = tableau[m, j]; entering = j; }
                }
            }

            if (entering == -1)
            {
                // No column improves the objective. By convexity this corner is optimal, and that
                // is a proof rather than a stopping heuristic.
                double[] optimum = ReadPoint();
                return new LinprogResult(optimum, tableau[m, width - 1], LinprogStop.Optimal,
                    pivots, BindingConstraints(constraints, limits, optimum), Prices());
            }

            // The minimum ratio test: of the rows that constrain this column, the one that runs
            // out of slack first. Rows with a non-positive entry do not constrain it at all.
            int leavingRow = -1;
            double bestRatio = double.PositiveInfinity;
            for (int i = 0; i < m; i++)
            {
                double coefficient = tableau[i, entering];
                if (coefficient <= 1e-12) continue;
                double ratio = tableau[i, width - 1] / coefficient;
                if (ratio < bestRatio - 1e-12)
                {
                    bestRatio = ratio;
                    leavingRow = i;
                    continue;
                }
                // The tie-break is the other half of Bland's rule, and it is not decoration: ties
                // in the ratio test are exactly the degenerate corners where cycling happens.
                // Choosing the lowest *variable* index among the tied rows is what makes
                // termination provable. Under Dantzig the naive choice is kept — the first tied
                // row — because that is the behaviour that actually stalls, and the test suite
                // needs to show it stalling.
                if (pivoting == Pivoting.Bland && leavingRow != -1
                    && Math.Abs(ratio - bestRatio) <= 1e-12 && basis[i] < basis[leavingRow])
                {
                    bestRatio = ratio;
                    leavingRow = i;
                }
            }

            if (leavingRow == -1)
            {
                // Nothing stops this variable growing: the objective is unbounded.
                return new LinprogResult(ReadPoint(), double.PositiveInfinity,
                    LinprogStop.Unbounded, pivots, [], new double[m]);
            }

            // Pivot: normalise the chosen row, then eliminate the column from every other row.
            double pivotValue = tableau[leavingRow, entering];
            for (int j = 0; j < width; j++) tableau[leavingRow, j] /= pivotValue;
            for (int i = 0; i <= m; i++)
            {
                if (i == leavingRow) continue;
                double factor = tableau[i, entering];
                if (factor == 0) continue;
                for (int j = 0; j < width; j++) tableau[i, j] -= factor * tableau[leavingRow, j];
            }

            int leaving = basis[leavingRow];
            basis[leavingRow] = entering;
            pivots.Add(new Pivot(iteration, entering, leaving, tableau[m, width - 1], ReadPoint()));
        }

        double[] last = ReadPoint();
        return new LinprogResult(last, tableau[m, width - 1], LinprogStop.Exhausted, pivots,
            BindingConstraints(constraints, limits, last), Prices());
    }

    /// <summary>Which constraints are satisfied with equality at a point: the ones that bind.</summary>
    private static int[] BindingConstraints(double[,] constraints, double[] limits, double[] point)
    {
        var binding = new List<int>();
        int m = constraints.GetLength(0);
        for (int i = 0; i < m; i++)
        {
            double used = 0;
            for (int j = 0; j < point.Length; j++) used += constraints[i, j] * point[j];
            double scale = Math.Max(1, Math.Abs(limits[i]));
            if (Math.Abs(used - limits[i]) <= 1e-9 * scale) binding.Add(i);
        }
        return binding.ToArray();
    }

    /// <summary>
    /// Check a claimed solution against the constraints, independently of the solver.
    ///
    /// <para>Worth having for the same reason a residual is worth having: a solver's own report that
    /// it succeeded is not evidence. This recomputes feasibility and the objective from the original
    /// numbers.</para>
    /// </summary>
    public static LinprogCheck Verify(LinearProgram program, IReadOnlyList<double> point,
        double tolerance = 1e-9)
    {
        var violations = new List<int>();
        int m = program.Constraints.GetLength(0);
        for (int i = 0; i < m; i++)
        {
            double used = 0;
            for (int j = 0; j < point.Count; j++) used += program.Constraints[i, j] * point[j];
            if (used > program.Limits[i] + tolerance * Math.Max(1, Math.Abs(program.Limits[i])))
                violations.Add(i);
        }
        for (int j = 0; j < point.Count; j++)
            if (point[j] < -tolerance) violations.Add(-(j + 1));

        double value = 0;
        for (int j = 0; j < point.Count; j++) value += program.Objective[j] * point[j];
        return new LinprogCheck(violations.Count == 0, value, violations.ToArray());
    }

    /// <summary>
    /// Exhaustive search over every corner, by solving each square subsystem.
    ///
    /// <para>The reference implementation, and the measure of what the simplex method saves. A
    /// problem with n variables and m constraints has up to C(n+m, n) corners — for ten variables
    /// and ten constraints that is 184,756, and the simplex method typically visits a dozen or two.
    /// This is usable up to about six variables and is here so the simplex answer can be confirmed
    /// against brute force rather than against itself.</para>
    /// </summary>
    public static (double[] Point, double Value) BruteForceCorners(LinearProgram program)
    {
        int n = program.Objective.Length;
        int m = program.Constraints.GetLength(0);
        if (n > 6) throw new LinprogException("refusing to enumerate corners above six variables");

        // Every corner is the intersection of n of the (m + n) bounding planes.
        var planes = new List<(double[] Coefficients, double Limit)>();
        for (int i = 0; i < m; i++)
        {
            var row = new double[n];
            for (int j = 0; j < n; j++) row[j] = program.Constraints[i, j];
            planes.Add((row, program.Limits[i]));
        }
        for (int j = 0; j < n; j++)
        {
            var row = new double[n];
            row[j] = -1;
            planes.Add((row, 0));
        }

        double[] bestPoint = new double[n];
        double bestValue = double.NegativeInfinity;
        var indices = new int[n];

        void Choose(int start, int depth)
        {
            if (depth == n)
            {
                var a = new double[n, n];
                var b = new double[n];
                for (int r = 0; r < n; r++)
                {
                    for (int c = 0; c < n; c++) a[r, c] = planes[indices[r]].Coefficients[c];
                    b[r] = planes[indices[r]].Limit;
                }
                double[]? corner = SolveOrNull(a, b);
                if (corner is null) return;
                LinprogCheck check = Verify(program, corner, 1e-7);
                if (check.Feasible && check.Objective > bestValue)
                {
                    bestValue = check.Objective;
                    bestPoint = corner;
                }
                return;
            }
            for (int i = start; i < planes.Count; i++)
            {
                indices[depth] = i;
                Choose(i + 1, depth + 1);
            }
        }
        Choose(0, 0);

        if (double.IsNegativeInfinity(bestValue)) return (new double[n], 0);
        return (bestPoint, bestValue);
    }

    /// <summary>A small Gaussian solve that returns null rather than throwing on a singular system.</summary>
    private static double[]? SolveOrNull(double[,] a, double[] b)
    {
        int n = b.Length;
        var m = new double[n, n + 1];
        for (int i = 0; i < n; i++)
        {
            for (int j = 0; j < n; j++) m[i, j] = a[i, j];
            m[i, n] = b[i];
        }
        for (int k = 0; k < n; k++)
        {
            int best = k;
            for (int i = k + 1; i < n; i++)
                if (Math.Abs(m[i, k]) > Math.Abs(m[best, k])) best = i;
            if (Math.Abs(m[best, k]) < 1e-10) return null;
            if (best != k)
                for (int j = 0; j <= n; j++) (m[k, j], m[best, j]) = (m[best, j], m[k, j]);
            for (int i = k + 1; i < n; i++)
            {
                double factor = m[i, k] / m[k, k];
                for (int j = k; j <= n; j++) m[i, j] -= factor * m[k, j];
            }
        }
        var x = new double[n];
        for (int i = n - 1; i >= 0; i--)
        {
            double total = m[i, n];
            for (int j = i + 1; j < n; j++) total -= m[i, j] * x[j];
            x[i] = total / m[i, i];
        }
        return x;
    }

    /// <summary>
    /// Beale's problem: the classic example on which steepest-ascent pivoting goes wrong.
    ///
    /// <para>Four variables, three constraints, and a thoroughly degenerate origin: two of the
    /// three limits are zero, so several corners sit on top of each other. Under Dantzig's rule the
    /// method pivots repeatedly without improving the objective at all — the textbook claim is that
    /// it cycles forever, and what this implementation actually does is measured in the test suite
    /// rather than asserted here.</para>
    ///
    /// <para>It is not a contrived curiosity: degeneracy of this kind is common in real problems
    /// with symmetric data, and it is the reason Bland's rule exists and is the default.</para>
    /// </summary>
    public static LinearProgram BealeCycle() => LinearProgram.FromRows(
        [0.75, -150, -0.02, 6],
        [0, 0, 1],
        [0.25, -60, -0.04, 9],
        [0.5, -90, -0.02, 3],
        [0, 0, 1, 0]);
}
