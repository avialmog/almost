namespace Almost.Numerics;

/// <summary>A model: parameters in, predicted y out.</summary>
public delegate double Model(IReadOnlyList<double> parameters, double x);

/// <summary>How the fit was obtained, since the two routes come with different guarantees.</summary>
public enum FitRoute
{
    /// <summary>A formula. Exact minimiser, no starting guess, no local minima.</summary>
    LinearExact,
    /// <summary>An optimiser. Depends on the start, and carries no certificate.</summary>
    NonlinearSearch,
}

/// <param name="ResidualSumOfSquares">The sum of squared residuals at the fitted parameters.</param>
/// <param name="StandardError">√(RSS / (n - p)): the typical size of a residual, corrected for the parameters spent.</param>
/// <param name="RSquared">1 - RSS/TSS. Reported with the warning attached in the test suite.</param>
/// <param name="Evaluations">For the iterative route: how many objective evaluations it cost.</param>
public sealed record Fit(
    double[] Parameters,
    double ResidualSumOfSquares,
    double StandardError,
    double RSquared,
    FitRoute Route,
    int Evaluations);

public sealed class FitException(string message) : Exception(message);

/// <summary>
/// Fitting a model to data — where the optimiser, the linear solver and the condition number all
/// turn out to be the same subject.
///
/// <para>The question is always the same: given measurements and a model with adjustable
/// parameters, which parameters? And the answer splits in two, which is the most useful thing in
/// this file:</para>
///
/// <list type="bullet">
/// <item>If the model is <em>linear in its parameters</em> — a polynomial, a sum of fixed basis
/// functions — there is a formula. One QR decomposition, no iteration, no starting guess, and the
/// answer is the exact minimiser. Use it whenever it applies.</item>
/// <item>If it is not — a decaying exponential, a peak of unknown width, a rate constant inside an
/// exponent — there is no formula, and fitting becomes minimising a sum of squares with a
/// general-purpose optimiser, with everything that implies: a starting guess, local minima, and no
/// certificate at the end.</item>
/// </list>
///
/// <para>"Nonlinear model" does not mean a curved graph. x² is a curve and is linear in its
/// parameters; a·e^(-kx) is linear in a and nonlinear in k. The distinction is about the parameters,
/// not the picture, and it decides which half of this module applies.</para>
/// </summary>
public static class Fitting
{
    private static Fit Summarise(double[] parameters, Model model, IReadOnlyList<Point> data,
        FitRoute route, int evaluations)
    {
        int n = data.Count;
        int p = parameters.Length;
        double rss = 0, sum = 0;
        foreach (Point sample in data)
        {
            double residual = model(parameters, sample.X) - sample.Y;
            rss += residual * residual;
            sum += sample.Y;
        }
        double mean = sum / n;
        double tss = 0;
        foreach (Point sample in data) tss += Math.Pow(sample.Y - mean, 2);

        return new Fit(
            parameters,
            rss,
            // The n - p rather than n is not pedantry: a model with as many parameters as data
            // points fits perfectly and tells you nothing, and this is the arithmetic that says so.
            n > p ? Math.Sqrt(rss / (n - p)) : double.NaN,
            tss == 0 ? double.NaN : 1 - rss / tss,
            route,
            evaluations);
    }

    /// <summary>
    /// Fit a polynomial of the given degree. Exact, non-iterative, no starting guess.
    ///
    /// <para>Goes through QR rather than the normal equations, for the reason measured in
    /// <see cref="Linalg"/>: the normal equations square the condition number, and a Vandermonde
    /// matrix has a bad one to begin with. The practical consequence is a degree limit — above about
    /// eight on un-normalised data the fit degrades regardless of the method, because the columns 1,
    /// x, x², … become nearly parallel. The cure is a different basis (Chebyshev), not a better
    /// solver.</para>
    /// </summary>
    public static Fit Polynomial(IReadOnlyList<Point> data, int degree)
    {
        if (degree < 0) throw new FitException("the degree must be at least zero");
        if (data.Count < degree + 1)
            throw new FitException($"a degree-{degree} fit needs at least {degree + 1} points");

        double[,] design = Linalg.Vandermonde(data.Select(point => point.X).ToArray(), degree);
        double[] coefficients = Linalg.LeastSquares(design,
            data.Select(point => point.Y).ToArray());
        return Summarise(coefficients, PolynomialModel, data, FitRoute.LinearExact, 0);
    }

    /// <summary>A polynomial as a <see cref="Model"/>, so a linear fit can be summarised like any other.</summary>
    public static double PolynomialModel(IReadOnlyList<double> coefficients, double x) =>
        EvaluatePolynomial(coefficients, x);

    /// <summary>Evaluate a fitted polynomial, by Horner's rule rather than by powers.</summary>
    public static double EvaluatePolynomial(IReadOnlyList<double> coefficients, double x)
    {
        double total = 0;
        for (int i = coefficients.Count - 1; i >= 0; i--) total = total * x + coefficients[i];
        return total;
    }

    /// <summary>
    /// Fit an arbitrary model by minimising the sum of squared residuals.
    ///
    /// <para>Everything the optimiser cannot promise, this cannot promise either: the result depends
    /// on the starting guess, a different guess may give a different answer, and nothing in the
    /// output certifies a global best. <see cref="NonlinearMultiStart"/> reduces the risk and does
    /// not remove it.</para>
    ///
    /// <para>The scaling of the parameters matters more here than anywhere else in the course. The
    /// simplex takes steps of comparable size in every direction, so a model with one parameter near
    /// 1e6 and another near 1e-6 is being searched on a landscape stretched by twelve orders of
    /// magnitude, and it will crawl. Fitting in units where the parameters are of order one is not
    /// tidiness — it is the difference between converging and not.</para>
    /// </summary>
    public static Fit Nonlinear(IReadOnlyList<Point> data, Model model,
        IReadOnlyList<double> start, int maxIterations = 5000, double initialSpread = 0.5)
    {
        if (data.Count < start.Count)
            throw new FitException("fewer observations than parameters: the fit is not determined");

        Objective objective = Landscapes.SumOfSquares((p, x) => model(p, x), data);
        SimplexResult result = NelderMead.Minimise(objective, start,
            new SimplexOptions(MaxIterations: maxIterations, InitialSpread: initialSpread));
        return Summarise(result.Point, model, data, FitRoute.NonlinearSearch, result.Evaluations);
    }

    /// <summary>The same, from several starting guesses, keeping the best.</summary>
    public static Fit NonlinearMultiStart(IReadOnlyList<Point> data, Model model,
        IReadOnlyList<IReadOnlyList<double>> starts, int maxIterations = 5000,
        double initialSpread = 0.5)
    {
        Objective objective = Landscapes.SumOfSquares((p, x) => model(p, x), data);
        SimplexResult result = NelderMead.MultiStart(objective, starts,
            new SimplexOptions(MaxIterations: maxIterations, InitialSpread: initialSpread));
        return Summarise(result.Point, model, data, FitRoute.NonlinearSearch, result.Evaluations);
    }

    // -----------------------------------------------------------------------------------
    // Models worth having
    // -----------------------------------------------------------------------------------

    /// <summary>a·e^(-k x): linear in a, nonlinear in k. The canonical case for the iterative route.</summary>
    public static double ExponentialDecay(IReadOnlyList<double> p, double x) =>
        p[0] * Math.Exp(-p[1] * x);

    /// <summary>A Gaussian peak: height, centre, width. Three parameters, one of them inside an exponent.</summary>
    public static double GaussianPeak(IReadOnlyList<double> p, double x) =>
        p[0] * Math.Exp(-Math.Pow(x - p[1], 2) / (2 * p[2] * p[2]));

    /// <summary>A·sin(ωx + φ) + c. Nonlinear in ω and φ, and a landscape full of local minima.</summary>
    public static double Sinusoid(IReadOnlyList<double> p, double x) =>
        p[0] * Math.Sin(p[1] * x + p[2]) + p[3];

    /// <summary>Michaelis–Menten saturation, from enzyme kinetics: v = Vmax·x/(K + x).</summary>
    public static double Saturating(IReadOnlyList<double> p, double x) => p[0] * x / (p[1] + x);

    /// <summary>
    /// The log-transform trick, and why it is not free.
    ///
    /// <para>Taking logs turns a·e^(-kx) into ln a - kx, which is linear — so a nonlinear fit becomes
    /// a one-line exact one. It is a genuinely useful move and it changes the problem: least squares
    /// on the logarithms minimises <em>relative</em> error rather than absolute, which weights the
    /// small measurements far more heavily. With clean data the two agree closely; with noise on the
    /// small values, the log fit is visibly pulled by them, and the test suite shows that
    /// happening.</para>
    ///
    /// <para>Neither answer is wrong. They are fits to different questions, and knowing which
    /// question you asked is the part that cannot be automated.</para>
    /// </summary>
    public static Fit ExponentialByLogs(IReadOnlyList<Point> data)
    {
        var positive = data.Where(point => point.Y > 0).ToList();
        if (positive.Count < 2) throw new FitException("need at least two positive observations");
        Fit linear = Polynomial(
            positive.Select(point => new Point(point.X, Math.Log(point.Y))).ToList(), 1);
        double[] parameters = [Math.Exp(linear.Parameters[0]), -linear.Parameters[1]];
        return Summarise(parameters, ExponentialDecay, data, FitRoute.LinearExact, 0);
    }

    /// <summary>
    /// Generate noisy observations from a known truth, deterministically.
    ///
    /// <para>Deterministic on purpose, and with this generator rather than
    /// <see cref="System.Random"/>: a fitting demonstration whose data changes between runs leaves a
    /// reader unable to tell whether a surprising result is the method's or the dice's. The same
    /// linear congruential generator as the TypeScript version, so the two produce identical data
    /// and their fits are comparable number for number.</para>
    /// </summary>
    public static Point[] SyntheticData(Model model, IReadOnlyList<double> parameters,
        IReadOnlyList<double> xs, double noise = 0, int seed = 1)
    {
        double state = seed;
        double Next()
        {
            state = (state * 1103515245 + 12345) % 2147483648.0;
            return state / 2147483648.0 - 0.5;
        }
        var data = new Point[xs.Count];
        for (int i = 0; i < xs.Count; i++)
            data[i] = new Point(xs[i], model(parameters, xs[i]) + noise * Next());
        return data;
    }
}
