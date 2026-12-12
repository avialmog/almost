namespace Almost.Numerics;

/// <summary>A function of several variables to be minimised.</summary>
public delegate double Objective(IReadOnlyList<double> point);

/// <summary>Which move the simplex took. The sequence of these is the algorithm's whole character.</summary>
public enum SimplexMove
{
    Initial,
    Reflect,
    Expand,
    ContractOutside,
    ContractInside,
    Shrink,
}

public enum SimplexStop
{
    /// <summary>Both tolerances were met. Still not a promise of a minimum.</summary>
    Converged,
    /// <summary>Ran out of iterations.</summary>
    Exhausted,
}

/// <summary>One recorded iteration, enough to animate the simplex crawling downhill.</summary>
/// <param name="Vertices">The vertices, best first.</param>
/// <param name="Values">The objective at each vertex, in the same order.</param>
public sealed record SimplexStep(int Iteration, double[][] Vertices, double[] Values, SimplexMove Move);

/// <param name="Point">The best point found. Not necessarily a minimum — check <paramref name="Stop"/>.</param>
public sealed record SimplexResult(
    double[] Point,
    double Value,
    SimplexStop Stop,
    IReadOnlyList<SimplexStep> Iterations,
    int Evaluations);

/// <param name="SizeTolerance">
/// Stop when the simplex is smaller than this in every coordinate — <em>and</em> the objective
/// spread is below <paramref name="ValueTolerance"/>. Both, not either.
///
/// <para>Stopping on the value spread alone is the obvious reading and it is wrong, which the test
/// suite demonstrates in one dimension. A simplex straddling the minimum symmetrically — vertices
/// at 9 and 11 for a minimum at 10 — has two <em>equal</em> objective values, so the spread is
/// exactly zero while the answer is a whole unit out. The method then reports convergence at a
/// point it has not found.</para>
/// </param>
/// <param name="InitialSpread">
/// How far from the start to place the initial simplex. Too small is the classic mistake, and the
/// parameter that actually decides whether a run succeeds: a simplex much smaller than the features
/// of the landscape sees a flat plane and converges immediately to nothing.
/// </param>
/// <param name="Trace">Record every iteration. Off by default: a long run's trace is large.</param>
public readonly record struct SimplexOptions(
    double SizeTolerance = 1e-10,
    double ValueTolerance = 1e-12,
    int MaxIterations = 2000,
    double InitialSpread = 1,
    bool Trace = false)
{
    /// <summary>
    /// Fill in the zeros a default-constructed struct arrives with.
    ///
    /// <para>A record struct's parameter defaults apply to the constructor, not to
    /// <c>default(SimplexOptions)</c>, so an options value nobody constructed is all zeros — which
    /// here would mean tolerances of zero and no iterations at all. The same hazard as in
    /// <see cref="RootOptions"/>, handled the same way.</para>
    /// </summary>
    internal SimplexOptions Normalise() => new(
        SizeTolerance == 0 ? 1e-10 : SizeTolerance,
        ValueTolerance == 0 ? 1e-12 : ValueTolerance,
        MaxIterations == 0 ? 2000 : MaxIterations,
        InitialSpread == 0 ? 1 : InitialSpread,
        Trace);
}

/// <summary>
/// The downhill simplex method of Nelder and Mead — one of the two unrelated algorithms called
/// "the simplex method".
///
/// <para>The naming is a genuine trap and worth settling at the start. <em>This</em> simplex method
/// minimises an arbitrary nonlinear function of several variables, needs no derivatives, and comes
/// with no guarantee of finding the minimum. The <em>other</em> one — Dantzig's, in
/// <see cref="Linprog"/> — solves linear programs, is guaranteed to find the exact optimum, and is
/// a completely different algorithm. They share only the word "simplex", meaning a triangle
/// generalised to n dimensions, which each of them keeps for its own reasons.</para>
///
/// <para>The idea here is almost tactile. Put n+1 points around the starting guess. Find the worst
/// one. Reflect it through the face formed by the others: if that lands somewhere better, try going
/// further; if it lands somewhere worse, pull in instead; and if nothing works, shrink the whole
/// shape towards the best point. The simplex crawls, stretches and contracts its way downhill, and
/// needs nothing from the function but its value.</para>
///
/// <para>That is its case and its limit. No derivatives means it works on a function that is noisy,
/// kinked, or the output of a simulation — where every gradient method fails. It also means it is
/// slow, and it can and does converge to a non-minimum.</para>
/// </summary>
public static class NelderMead
{
    private const double Reflection = 1;
    private const double Expansion = 2;
    private const double Contraction = 0.5;
    private const double Shrinkage = 0.5;

    /// <summary>
    /// Minimise <paramref name="f"/> starting from <paramref name="start"/>.
    ///
    /// <para>The four constants above are the standard ones and are not magic: reflect by 1, expand
    /// by 2, contract by a half, shrink by a half. They have been tuned in the literature and the
    /// standard values are hard to beat in general.</para>
    /// </summary>
    public static SimplexResult Minimise(Objective f, IReadOnlyList<double> start,
        SimplexOptions options = default)
    {
        options = options.Normalise();
        int n = start.Count;
        if (n == 0) throw new ArgumentException("nothing to minimise: the starting point is empty");

        int evaluations = 0;
        double Call(double[] point)
        {
            evaluations += 1;
            double value = f(point);
            // A NaN would silently win every comparison it takes part in; treat it as the worst
            // possible value instead, so the simplex moves away from it rather than anchoring to it.
            return double.IsNaN(value) ? double.PositiveInfinity : value;
        }

        // The initial simplex: the starting point, then one step along each axis.
        var vertices = new double[n + 1][];
        vertices[0] = start.ToArray();
        for (int i = 0; i < n; i++)
        {
            var vertex = start.ToArray();
            vertex[i] += options.InitialSpread * (vertex[i] == 0 ? 1 : Math.Abs(vertex[i]));
            vertices[i + 1] = vertex;
        }
        var values = new double[n + 1];
        for (int v = 0; v <= n; v++) values[v] = Call(vertices[v]);

        var trace = new List<SimplexStep>();
        void Sort()
        {
            Array.Sort(values, vertices);
        }
        void Record(int iteration, SimplexMove move)
        {
            if (!options.Trace) return;
            trace.Add(new SimplexStep(iteration,
                vertices.Select(vertex => (double[])vertex.Clone()).ToArray(),
                (double[])values.Clone(), move));
        }

        Sort();
        Record(0, SimplexMove.Initial);

        for (int iteration = 1; iteration <= options.MaxIterations; iteration++)
        {
            double spread = values[n] - values[0];
            double size = 0;
            for (int v = 1; v <= n; v++)
                for (int i = 0; i < n; i++)
                    size = Math.Max(size, Math.Abs(vertices[v][i] - vertices[0][i]));

            if (size <= options.SizeTolerance && Math.Abs(spread) <= options.ValueTolerance)
            {
                return new SimplexResult((double[])vertices[0].Clone(), values[0],
                    SimplexStop.Converged, trace, evaluations);
            }

            // The centroid of every vertex but the worst.
            var centroid = new double[n];
            for (int v = 0; v < n; v++)
                for (int i = 0; i < n; i++) centroid[i] += vertices[v][i] / n;

            double[] worst = vertices[n];
            var reflected = new double[n];
            for (int i = 0; i < n; i++)
                reflected[i] = centroid[i] + Reflection * (centroid[i] - worst[i]);
            double reflectedValue = Call(reflected);

            if (reflectedValue < values[0])
            {
                // Better than the best: try going twice as far in the same direction.
                var expanded = new double[n];
                for (int i = 0; i < n; i++)
                    expanded[i] = centroid[i] + Expansion * (centroid[i] - worst[i]);
                double expandedValue = Call(expanded);
                if (expandedValue < reflectedValue)
                {
                    vertices[n] = expanded;
                    values[n] = expandedValue;
                    Sort();
                    Record(iteration, SimplexMove.Expand);
                    continue;
                }
                vertices[n] = reflected;
                values[n] = reflectedValue;
                Sort();
                Record(iteration, SimplexMove.Reflect);
                continue;
            }

            if (reflectedValue < values[n - 1])
            {
                vertices[n] = reflected;
                values[n] = reflectedValue;
                Sort();
                Record(iteration, SimplexMove.Reflect);
                continue;
            }

            // The reflection was no good. Contract — outside if the reflection at least beat the
            // worst point, inside if it did not.
            if (reflectedValue < values[n])
            {
                var contracted = new double[n];
                for (int i = 0; i < n; i++)
                    contracted[i] = centroid[i] + Contraction * (reflected[i] - centroid[i]);
                double contractedValue = Call(contracted);
                if (contractedValue <= reflectedValue)
                {
                    vertices[n] = contracted;
                    values[n] = contractedValue;
                    Sort();
                    Record(iteration, SimplexMove.ContractOutside);
                    continue;
                }
            }
            else
            {
                var contracted = new double[n];
                for (int i = 0; i < n; i++)
                    contracted[i] = centroid[i] + Contraction * (worst[i] - centroid[i]);
                double contractedValue = Call(contracted);
                if (contractedValue < values[n])
                {
                    vertices[n] = contracted;
                    values[n] = contractedValue;
                    Sort();
                    Record(iteration, SimplexMove.ContractInside);
                    continue;
                }
            }

            // Nothing worked: pull every vertex halfway towards the best one.
            double[] best = vertices[0];
            for (int v = 1; v <= n; v++)
            {
                var pulled = new double[n];
                for (int i = 0; i < n; i++)
                    pulled[i] = best[i] + Shrinkage * (vertices[v][i] - best[i]);
                vertices[v] = pulled;
            }
            for (int v = 0; v <= n; v++) values[v] = Call(vertices[v]);
            Sort();
            Record(iteration, SimplexMove.Shrink);
        }

        return new SimplexResult((double[])vertices[0].Clone(), values[0],
            SimplexStop.Exhausted, trace, evaluations);
    }

    /// <summary>
    /// Run the simplex from several starting points and keep the best result.
    ///
    /// <para>Not a refinement but an admission: the method has no way to tell a local minimum from a
    /// global one, so the only honest response to a landscape with several valleys is to start in
    /// several places. The test suite uses a function where a single run lands in the wrong valley
    /// and this one does not — and it is worth being clear that this still proves nothing. More
    /// starts make a wrong answer less likely; nothing here makes it impossible.</para>
    /// </summary>
    public static SimplexResult MultiStart(Objective f,
        IReadOnlyList<IReadOnlyList<double>> starts, SimplexOptions options = default)
    {
        if (starts.Count == 0) throw new ArgumentException("need at least one starting point");
        SimplexResult? best = null;
        int evaluations = 0;
        foreach (var start in starts)
        {
            SimplexResult result = Minimise(f, start, options);
            evaluations += result.Evaluations;
            if (best is null || result.Value < best.Value) best = result;
        }
        return best! with { Evaluations = evaluations };
    }
}

/// <summary>Landscapes to test an optimiser on, each chosen for a particular difficulty.</summary>
public static class Landscapes
{
    /// <summary>
    /// Rosenbrock's function: a narrow parabolic valley with the minimum at (1, 1).
    ///
    /// <para>The standard hard case for optimisers. The valley floor is nearly flat along its length
    /// and steep across it, so a method that follows the steepest descent zig-zags across the valley
    /// and creeps along it. It is smooth and has one minimum — the difficulty is entirely in the
    /// shape, which is the point of it.</para>
    /// </summary>
    public static double Rosenbrock(IReadOnlyList<double> point)
    {
        double x = point.Count > 0 ? point[0] : 0;
        double y = point.Count > 1 ? point[1] : 0;
        return Math.Pow(1 - x, 2) + 100 * Math.Pow(y - x * x, 2);
    }

    /// <summary>
    /// Himmelblau's function: four equally deep minima, so there is no single right answer.
    ///
    /// <para>Used here for the local-minimum lesson. An optimiser that reports one of the four is
    /// correct; an optimiser that reports it as <em>the</em> minimum is overstating what it
    /// knows.</para>
    /// </summary>
    public static double Himmelblau(IReadOnlyList<double> point)
    {
        double x = point.Count > 0 ? point[0] : 0;
        double y = point.Count > 1 ? point[1] : 0;
        return Math.Pow(x * x + y - 11, 2) + Math.Pow(x + y * y - 7, 2);
    }

    /// <summary>The four minima of Himmelblau's function, to six decimals.</summary>
    public static readonly (double X, double Y)[] HimmelblauMinima =
    [
        (3, 2),
        (-2.805118, 3.131312),
        (-3.779310, -3.283186),
        (3.584428, -1.848126),
    ];

    /// <summary>
    /// A sum of squared residuals: the bridge from optimisation to curve fitting.
    ///
    /// <para>Fitting a model to data <em>is</em> minimising this function of the model's parameters,
    /// and when the model is nonlinear there is no formula for the answer — which is how a
    /// general-purpose minimiser ends up at the centre of data analysis.</para>
    /// </summary>
    public static Objective SumOfSquares(
        Func<IReadOnlyList<double>, double, double> model, IReadOnlyList<Point> data)
    {
        return parameters =>
        {
            double total = 0;
            foreach (Point sample in data)
            {
                double residual = model(parameters, sample.X) - sample.Y;
                total += residual * residual;
            }
            return total;
        };
    }
}
