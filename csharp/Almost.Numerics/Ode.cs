namespace Almost.Numerics;

/// <summary>The right-hand side of y' = f(t, y). The state is a vector, so systems come for free.</summary>
public delegate double[] Derivative(double t, double[] y);

/// <summary>One recorded point of a solution.</summary>
public readonly record struct OdeStep(double T, double[] Y);

/// <param name="Steps">Every recorded point, starting with the initial condition.</param>
/// <param name="Evaluations">How many times the derivative was evaluated: the cost that matters.</param>
/// <param name="Rejected">For the adaptive solver: how many proposed steps were rejected and retried.</param>
public sealed record OdeSolution(IReadOnlyList<OdeStep> Steps, int Evaluations, int Rejected);

/// <param name="Tolerance">Absolute tolerance per component, per step.</param>
/// <param name="InitialStep">First step to try. The controller corrects a bad guess within a step or two.</param>
/// <param name="MinStep">Refuse to go below this: the guard against an infinite loop at a singularity.</param>
/// <param name="MaxStep">
/// Refuse to go above this. Not a performance knob — a correctness one.
///
/// <para>An adaptive solver measures the error of the step it is taking, so it cannot see a
/// feature that falls entirely between its samples. On a solution that is flat everywhere except a
/// narrow spike, the error estimate is zero, the controller grows the step by its maximum factor
/// every time, and the solver strides over the spike and reports success. The test suite does
/// exactly that: the integral of a narrow Gaussian comes back as zero, with no rejected steps and
/// no warning.</para>
///
/// <para>There is no way for the solver to fix this by itself; the information is not in the
/// samples. The caller knows the narrowest feature worth seeing, and this is where that knowledge
/// goes. Zero means "no limit".</para>
/// </param>
public readonly record struct AdaptiveOdeOptions(
    double Tolerance = 1e-8,
    double InitialStep = 0,
    double MinStep = 1e-14,
    double MaxStep = 0,
    int MaxSteps = 100_000);

/// <summary>
/// Stepping a differential equation forward in time.
///
/// <para>Everything here solves the same problem — given where you are and the rule for how fast
/// things change, find where you will be — and the methods differ in how the arithmetic fails.
/// Three distinct failures are worth telling apart, because the fix for each is different and
/// applying the wrong one wastes a great deal of computer time:</para>
///
/// <list type="bullet">
/// <item>Too little accuracy. The step is too coarse for the method's order. Fix: smaller steps, or
/// a higher-order method. This is the one everybody thinks of.</item>
/// <item>Drift. The method is accurate but loses a conserved quantity — energy, or in orbital
/// mechanics the orbit itself — a little every step, forever. Smaller steps slow it without
/// stopping it. Fix: a method that conserves the quantity by construction.</item>
/// <item>Instability. The step exceeds the method's stability limit and the answer explodes by
/// factors of ten per step, which is not inaccuracy but nonsense. Fix: an implicit method, or steps
/// small enough to be unaffordable.</item>
/// </list>
///
/// <para>The test suite produces all three.</para>
/// </summary>
public static class Ode
{
    private static double[] Add(double[] y, double scale, double[] delta)
    {
        var result = new double[y.Length];
        for (int i = 0; i < y.Length; i++) result[i] = y[i] + scale * delta[i];
        return result;
    }

    /// <summary>
    /// Explicit (forward) Euler: go in the direction you are currently heading.
    ///
    /// <para>The simplest possible answer and the one with the clearest failure. Error per step goes
    /// as h², accumulating to h over a fixed interval — so first order, which means halving the step
    /// buys only half the error. Three digits of accuracy costs a thousand steps and six digits
    /// costs a million, which is why nobody uses it for real work.</para>
    ///
    /// <para>It earns its place by being transparent: every method below is visibly a patch on it.</para>
    /// </summary>
    public static OdeSolution Euler(Derivative f, double t0, double[] y0, double h, int steps)
    {
        var recorded = new List<OdeStep> { new(t0, (double[])y0.Clone()) };
        double[] y = (double[])y0.Clone();
        int evaluations = 0;

        for (int step = 0; step < steps; step++)
        {
            double[] slope = f(t0 + step * h, y);
            evaluations += 1;
            y = Add(y, h, slope);
            // Accumulate from t0 rather than t += h, which drifts: 0.1 added a thousand times
            // lands at 99.9999999999986 instead of 100.
            recorded.Add(new OdeStep(t0 + (step + 1) * h, (double[])y.Clone()));
        }
        return new OdeSolution(recorded, evaluations, 0);
    }

    /// <summary>
    /// The midpoint method: look ahead half a step, then use the slope found there.
    ///
    /// <para>Second order from two derivative evaluations per step. The idea generalises — evaluate
    /// at several points inside the step and take a weighted average — and that generalisation is
    /// the Runge–Kutta family, of which this is the smallest useful member.</para>
    /// </summary>
    public static OdeSolution Midpoint(Derivative f, double t0, double[] y0, double h, int steps)
    {
        var recorded = new List<OdeStep> { new(t0, (double[])y0.Clone()) };
        double[] y = (double[])y0.Clone();
        int evaluations = 0;

        for (int step = 0; step < steps; step++)
        {
            double t = t0 + step * h;
            double[] k1 = f(t, y);
            double[] k2 = f(t + h / 2, Add(y, h / 2, k1));
            evaluations += 2;
            y = Add(y, h, k2);
            recorded.Add(new OdeStep(t0 + (step + 1) * h, (double[])y.Clone()));
        }
        return new OdeSolution(recorded, evaluations, 0);
    }

    /// <summary>
    /// Classical fourth-order Runge–Kutta: four evaluations, four orders.
    ///
    /// <para>The default workhorse for decades, and still the right first choice for a smooth problem
    /// at a fixed step. Fourth order is the sweet spot of the family: four evaluations for four
    /// orders, while fifth order costs six, and the extra accuracy stops paying for itself before
    /// the extra work does.</para>
    ///
    /// <para>The weights (1, 2, 2, 1)/6 are Simpson's rule in disguise, which is not a coincidence —
    /// integrating a derivative over a step <em>is</em> quadrature.</para>
    /// </summary>
    public static OdeSolution Rk4(Derivative f, double t0, double[] y0, double h, int steps)
    {
        var recorded = new List<OdeStep> { new(t0, (double[])y0.Clone()) };
        double[] y = (double[])y0.Clone();
        int evaluations = 0;

        for (int step = 0; step < steps; step++)
        {
            double t = t0 + step * h;
            double[] k1 = f(t, y);
            double[] k2 = f(t + h / 2, Add(y, h / 2, k1));
            double[] k3 = f(t + h / 2, Add(y, h / 2, k2));
            double[] k4 = f(t + h, Add(y, h, k3));
            evaluations += 4;

            var next = new double[y.Length];
            for (int i = 0; i < y.Length; i++)
                next[i] = y[i] + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
            y = next;
            recorded.Add(new OdeStep(t0 + (step + 1) * h, (double[])y.Clone()));
        }
        return new OdeSolution(recorded, evaluations, 0);
    }

    // The Dormand–Prince tableau. The two weight rows are the fifth- and fourth-order answers.
    private static readonly double[][] DpA =
    [
        [1.0 / 5],
        [3.0 / 40, 9.0 / 40],
        [44.0 / 45, -56.0 / 15, 32.0 / 9],
        [19372.0 / 6561, -25360.0 / 2187, 64448.0 / 6561, -212.0 / 729],
        [9017.0 / 3168, -355.0 / 33, 46732.0 / 5247, 49.0 / 176, -5103.0 / 18656],
        [35.0 / 384, 0, 500.0 / 1113, 125.0 / 192, -2187.0 / 6784, 11.0 / 84],
    ];

    private static readonly double[] DpC = [0, 1.0 / 5, 3.0 / 10, 4.0 / 5, 8.0 / 9, 1, 1];

    private static readonly double[] DpFifth =
        [35.0 / 384, 0, 500.0 / 1113, 125.0 / 192, -2187.0 / 6784, 11.0 / 84, 0];

    private static readonly double[] DpFourth =
    [
        5179.0 / 57600, 0, 7571.0 / 16695, 393.0 / 640,
        -92097.0 / 339200, 187.0 / 2100, 1.0 / 40,
    ];

    /// <summary>
    /// Dormand–Prince RK45: the method behind <c>ode45</c> and most production ODE solvers.
    ///
    /// <para>The trick is two methods sharing their work. The same six derivative evaluations produce
    /// both a fourth-order and a fifth-order estimate of the step; their difference estimates the
    /// error, and the error chooses the next step size. So accuracy becomes something the caller asks
    /// for rather than something the caller has to guess a step size for — which is the whole reason
    /// adaptive methods replaced fixed ones.</para>
    ///
    /// <para>The step-size formula is the practical heart of it: h_new = h · (tol/err)^(1/5), with a
    /// safety factor because the estimate is itself approximate, and growth capped so one easy
    /// stretch cannot launch the solver past a feature it has not noticed yet.</para>
    /// </summary>
    public static OdeSolution DormandPrince(Derivative f, double t0, double tEnd, double[] y0,
        AdaptiveOdeOptions options = default)
    {
        double tolerance = options.Tolerance == 0 ? 1e-8 : options.Tolerance;
        double minStep = options.MinStep == 0 ? 1e-14 : options.MinStep;
        double maxStep = options.MaxStep == 0 ? Math.Abs(tEnd - t0) : options.MaxStep;
        int maxSteps = options.MaxSteps == 0 ? 100_000 : options.MaxSteps;
        double initialStep = options.InitialStep == 0 ? (tEnd - t0) / 100 : options.InitialStep;

        var recorded = new List<OdeStep> { new(t0, (double[])y0.Clone()) };
        double t = t0;
        double[] y = (double[])y0.Clone();
        int direction = Math.Sign(tEnd - t0) == 0 ? 1 : Math.Sign(tEnd - t0);
        double h = Math.Min(Math.Abs(initialStep), Math.Abs(tEnd - t0)) * direction;
        int evaluations = 0, rejected = 0, taken = 0;

        while ((tEnd - t) * Math.Sign(h) > 0 && taken < maxSteps)
        {
            if ((t + h - tEnd) * Math.Sign(h) > 0) h = tEnd - t; // Land exactly on the endpoint.

            var k = new List<double[]> { f(t, y) };
            evaluations += 1;
            for (int stage = 0; stage < 6; stage++)
            {
                double[] shifted = (double[])y.Clone();
                for (int j = 0; j <= stage; j++)
                {
                    double coefficient = DpA[stage][j];
                    if (coefficient != 0) shifted = Add(shifted, h * coefficient, k[j]);
                }
                k.Add(f(t + DpC[stage + 1] * h, shifted));
                evaluations += 1;
            }

            var yFifth = new double[y.Length];
            var yFourth = new double[y.Length];
            double error = 0;
            for (int i = 0; i < y.Length; i++)
            {
                double fifth = 0, fourth = 0;
                for (int s = 0; s < 7; s++)
                {
                    fifth += DpFifth[s] * k[s][i];
                    fourth += DpFourth[s] * k[s][i];
                }
                yFifth[i] = y[i] + h * fifth;
                yFourth[i] = y[i] + h * fourth;
                error = Math.Max(error, Math.Abs(yFifth[i] - yFourth[i]));
            }

            if (error <= tolerance || Math.Abs(h) <= minStep)
            {
                t += h;
                y = yFifth; // Local extrapolation: keep the better of the two estimates.
                recorded.Add(new OdeStep(t, (double[])y.Clone()));
                taken += 1;
            }
            else
            {
                rejected += 1;
            }

            // The controller. 0.9 is the safety factor; the error can be zero on a linear
            // stretch, so the growth is capped rather than computed from a division by zero.
            double factor = error == 0
                ? 5
                : Math.Min(5, Math.Max(0.2, 0.9 * Math.Pow(tolerance / error, 0.2)));
            h *= factor;
            if (Math.Abs(h) < minStep) h = minStep * Math.Sign(h == 0 ? 1 : h);
            if (Math.Abs(h) > maxStep) h = maxStep * Math.Sign(h == 0 ? 1 : h);
        }
        return new OdeSolution(recorded, evaluations, rejected);
    }

    /// <summary>
    /// Implicit (backward) Euler, with the implicit equation solved by Newton's iteration on a
    /// numerical Jacobian.
    ///
    /// <para>Only one thing recommends it: it is unconditionally stable. On a stiff problem — one
    /// with two timescales, where the fast one has long since died away but still dictates the step
    /// size every explicit method may use — this takes steps sized by the behaviour that matters
    /// rather than by the behaviour that has already finished. The test suite has a problem where
    /// explicit Euler needs a step below 2/1000 to avoid exploding and this is fine at 1/10.</para>
    ///
    /// <para>The cost is that every step solves a system of equations. Stiffness is what makes that
    /// trade worthwhile, and only stiffness.</para>
    /// </summary>
    public static OdeSolution ImplicitEuler(Derivative f, double t0, double[] y0, double h, int steps,
        int newtonSteps = 50, double newtonTolerance = 1e-12)
    {
        var recorded = new List<OdeStep> { new(t0, (double[])y0.Clone()) };
        double[] y = (double[])y0.Clone();
        int evaluations = 0;
        int n = y0.Length;

        for (int step = 0; step < steps; step++)
        {
            double tNext = t0 + (step + 1) * h;
            // Solve g(z) = z - y - h·f(tNext, z) = 0 for z, from an explicit Euler guess.
            double[] z = Add(y, h, f(t0 + step * h, y));
            evaluations += 1;

            for (int iteration = 0; iteration < newtonSteps; iteration++)
            {
                double[] fz = f(tNext, z);
                evaluations += 1;
                var g = new double[n];
                double worst = 0;
                for (int i = 0; i < n; i++)
                {
                    g[i] = z[i] - y[i] - h * fz[i];
                    worst = Math.Max(worst, Math.Abs(g[i]));
                }
                if (worst <= newtonTolerance) break;

                // The Jacobian of g, by finite difference. Costs n extra evaluations per
                // iteration, which is exactly why implicit methods are expensive.
                var jacobian = new double[n, n];
                for (int j = 0; j < n; j++)
                {
                    double delta = Math.Max(Math.Abs(z[j]), 1) * 1e-8;
                    double[] shifted = (double[])z.Clone();
                    shifted[j] += delta;
                    double[] shiftedF = f(tNext, shifted);
                    evaluations += 1;
                    for (int i = 0; i < n; i++)
                    {
                        double dfi = (shiftedF[i] - fz[i]) / delta;
                        jacobian[i, j] = (i == j ? 1 : 0) - h * dfi;
                    }
                }
                double[]? correction = SolveSmall(jacobian, g);
                if (correction is null) break;
                for (int i = 0; i < n; i++) z[i] -= correction[i];
            }

            y = z;
            recorded.Add(new OdeStep(tNext, (double[])y.Clone()));
        }
        return new OdeSolution(recorded, evaluations, 0);
    }

    /// <summary>
    /// A small dense solve with partial pivoting, local to this module.
    ///
    /// <para>Deliberately not <see cref="Linalg.Solve"/>: that one throws on a singular matrix, and a
    /// Newton step inside an ODE solver wants to abandon the iteration and keep the previous estimate
    /// rather than abort the whole integration. Returning null says "no step available" and the
    /// caller decides, which a thrown exception would not allow.</para>
    /// </summary>
    private static double[]? SolveSmall(double[,] a, double[] b)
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
            if (Math.Abs(m[best, k]) < 1e-300) return null;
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
    /// The convergence order a fixed-step method actually achieves, measured by halving the step.
    ///
    /// <para>Halving h divides the final error by 2^p for a method of order p, so p comes out of a
    /// logarithm. Measured rather than claimed: the same code reports 1 for Euler, 2 for the midpoint
    /// method and 4 for RK4, and a lower number the moment a problem violates the smoothness those
    /// orders assume.</para>
    /// </summary>
    public static double ObservedOrder(
        Func<Derivative, double, double[], double, int, OdeSolution> method,
        Derivative f, double t0, double[] y0, double tEnd, Func<double, double[]> exact,
        int coarseSteps = 20)
    {
        double ErrorFor(int steps)
        {
            double h = (tEnd - t0) / steps;
            var last = method(f, t0, y0, h, steps).Steps[^1];
            double[] truth = exact(last.T);
            double worst = 0;
            for (int i = 0; i < last.Y.Length; i++)
                worst = Math.Max(worst, Math.Abs(last.Y[i] - truth[i]));
            return worst;
        }
        double coarse = ErrorFor(coarseSteps);
        double fine = ErrorFor(coarseSteps * 2);
        if (fine == 0 || coarse == 0) return double.NaN;
        return Math.Log2(coarse / fine);
    }
}
