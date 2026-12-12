namespace Almost.Numerics;

/// <summary>Why a root-finding run stopped. Reading this matters: <c>Exhausted</c> means the answer is not trustworthy.</summary>
public enum RootStop
{
    /// <summary>|f(x)| or the bracket width fell below the tolerance. The normal, happy ending.</summary>
    Tolerance,

    /// <summary>The iteration limit ran out first. The last estimate is just the last estimate.</summary>
    Exhausted,

    /// <summary>Division by something that had gone to zero: a flat spot, or two equal values.</summary>
    Degenerate,

    /// <summary>A bracketing method was handed an interval whose ends have the same sign.</summary>
    NotBracketed,
}

/// <summary>One step of a root-finder, as it happened.</summary>
/// <param name="Step">1 for the first step.</param>
/// <param name="X">The method's estimate of the root after this step.</param>
/// <param name="Fx">The function there. For a converging method this marches towards zero.</param>
/// <param name="Bracket">The interval still known to contain a root, for the methods that keep one.</param>
public readonly record struct Iteration(int Step, double X, double Fx, (double Low, double High)? Bracket = null);

/// <param name="Root">The best estimate. Meaningless unless <paramref name="Stop"/> is <see cref="RootStop.Tolerance"/>.</param>
/// <param name="Evaluations">How many times the function itself was called. The honest measure of cost.</param>
public sealed record RootResult(double Root, IReadOnlyList<Iteration> Iterations, RootStop Stop, int Evaluations);

/// <param name="Tolerance">Stop when |f(x)| is at most this.</param>
/// <param name="MaxSteps">Give up after this many steps.</param>
public readonly record struct RootOptions(double Tolerance = 1e-12, int MaxSteps = 100);

/// <summary>
/// Finding where a function crosses zero.
///
/// <para>This is where the central trade of numerical computing shows up: speed against safety.
/// Bisection cannot fail and cannot be hurried — it buys exactly one bit per step, forever.
/// Newton's method can double its correct digits every step and can also run off to infinity
/// from a starting point that looked fine. Neither is a better version of the other; they sit at
/// different points on that trade.</para>
///
/// <para>Every method returns its whole trace rather than just the answer, because the trace is
/// the lesson. "Converges quadratically" is a claim that should be measurable, and
/// <see cref="ObservedOrder"/> measures it from the trace the runtime just computed.</para>
/// </summary>
public static class Roots
{
    /// <summary>
    /// Bisection: halve the bracket, keep the half that still changes sign.
    ///
    /// <para>The only method here that cannot fail. If f is continuous and the ends disagree in
    /// sign, a root is inside, and halving an interval that contains a root leaves a half that
    /// contains a root. The price is that it is blind — it never looks at <em>how big</em> f is,
    /// only at its sign.</para>
    ///
    /// <para>Linear convergence with rate exactly 1/2: one bit per step, so about 52 steps to
    /// exhaust a double from any bracket.</para>
    /// </summary>
    public static RootResult Bisection(Func<double, double> f, double lower, double upper,
        RootOptions options = default)
    {
        options = Normalise(options);
        var iterations = new List<Iteration>();
        int evaluations = 2;

        double a = lower, b = upper;
        double fa = f(a), fb = f(b);

        if (fa == 0) return new RootResult(a, iterations, RootStop.Tolerance, evaluations);
        if (fb == 0) return new RootResult(b, iterations, RootStop.Tolerance, evaluations);
        if (Math.Sign(fa) == Math.Sign(fb))
            return new RootResult(double.NaN, iterations, RootStop.NotBracketed, evaluations);

        double mid = a;
        for (int step = 1; step <= options.MaxSteps; step++)
        {
            mid = a + (b - a) / 2; // Not (a + b) / 2, which can overflow and can land outside.
            double fmid = f(mid);
            evaluations += 1;
            iterations.Add(new Iteration(step, mid, fmid, (a, b)));

            // The second and third clauses are the ones easy to leave out and then loop
            // forever. Once a and b are adjacent doubles, a + (b - a)/2 rounds back to a, so
            // b - a never reaches zero. Comparing the midpoint to the ends is the test that
            // actually terminates: it says "there is no double left between these two".
            if (Math.Abs(fmid) <= options.Tolerance || mid == a || mid == b)
                return new RootResult(mid, iterations, RootStop.Tolerance, evaluations);

            if (Math.Sign(fmid) == Math.Sign(fa)) { a = mid; fa = fmid; }
            else { b = mid; fb = fmid; }
        }
        return new RootResult(mid, iterations, RootStop.Exhausted, evaluations);
    }

    /// <summary>
    /// False position: like bisection, but keep the root of the straight line through the ends.
    ///
    /// <para>It uses the values of f and not only their signs, so on a gently curved function it
    /// is far faster than bisection. Its famous weakness: on a function that is very steep at one
    /// end, the same end is retained over and over, the bracket stops shrinking, and progress
    /// becomes <em>linear and slow</em> — slower than bisection, while still being safe.</para>
    /// </summary>
    public static RootResult FalsePosition(Func<double, double> f, double lower, double upper,
        RootOptions options = default)
    {
        options = Normalise(options);
        var iterations = new List<Iteration>();
        int evaluations = 2;

        double a = lower, b = upper;
        double fa = f(a), fb = f(b);
        if (Math.Sign(fa) == Math.Sign(fb) && fa != 0 && fb != 0)
            return new RootResult(double.NaN, iterations, RootStop.NotBracketed, evaluations);

        double x = a;
        for (int step = 1; step <= options.MaxSteps; step++)
        {
            if (fb == fa) return new RootResult(x, iterations, RootStop.Degenerate, evaluations);
            x = b - fb * (b - a) / (fb - fa);
            double fx = f(x);
            evaluations += 1;
            iterations.Add(new Iteration(step, x, fx, (Math.Min(a, b), Math.Max(a, b))));

            if (Math.Abs(fx) <= options.Tolerance)
                return new RootResult(x, iterations, RootStop.Tolerance, evaluations);

            if (Math.Sign(fx) == Math.Sign(fa)) { a = x; fa = fx; }
            else { b = x; fb = fx; }
        }
        return new RootResult(x, iterations, RootStop.Exhausted, evaluations);
    }

    /// <summary>
    /// Newton's method: follow the tangent to where it crosses zero.
    ///
    /// <para>Quadratically convergent near a simple root — the number of correct digits roughly
    /// doubles per step, which is why it is everywhere. It is also the method with the most ways
    /// to go wrong: a derivative of zero, a cycle between two points that each point at the
    /// other, and a slide away to infinity from the wrong side of a flat tail. At a double root
    /// convergence degrades to linear with rate 1/2 — bisection's speed, without its safety.</para>
    /// </summary>
    public static RootResult Newton(Func<double, double> f, Func<double, double> derivative,
        double start, RootOptions options = default)
    {
        options = Normalise(options);
        var iterations = new List<Iteration>();
        int evaluations = 0;

        double x = start;
        for (int step = 1; step <= options.MaxSteps; step++)
        {
            double fx = f(x);
            double dfx = derivative(x);
            evaluations += 2;

            if (Math.Abs(fx) <= options.Tolerance)
            {
                RecordFinal(iterations, step, x, fx);
                return new RootResult(x, iterations, RootStop.Tolerance, evaluations);
            }
            if (dfx == 0 || !double.IsFinite(dfx))
            {
                RecordFinal(iterations, step, x, fx);
                return new RootResult(x, iterations, RootStop.Degenerate, evaluations);
            }

            x -= fx / dfx;
            iterations.Add(new Iteration(step, x, f(x)));
            evaluations += 1;
            if (!double.IsFinite(x))
                return new RootResult(x, iterations, RootStop.Degenerate, evaluations);
        }
        return new RootResult(x, iterations, RootStop.Exhausted, evaluations);
    }

    /// <summary>
    /// The secant method: Newton's, with the derivative replaced by the slope through the last
    /// two points.
    ///
    /// <para>This matters more than it looks. A derivative is often unavailable — f might be the
    /// output of a simulation — and this needs only f. It gives up a little speed for that: the
    /// convergence order is the golden ratio, 1.618, rather than 2. Measured per <em>function
    /// evaluation</em> it is often the faster of the two, because Newton pays twice a step.</para>
    /// </summary>
    public static RootResult Secant(Func<double, double> f, double first, double second,
        RootOptions options = default)
    {
        options = Normalise(options);
        var iterations = new List<Iteration>();
        int evaluations = 2;

        double previous = first, current = second;
        double fPrevious = f(previous), fCurrent = f(current);

        for (int step = 1; step <= options.MaxSteps; step++)
        {
            if (Math.Abs(fCurrent) <= options.Tolerance)
            {
                RecordFinal(iterations, step, current, fCurrent);
                return new RootResult(current, iterations, RootStop.Tolerance, evaluations);
            }
            double slope = (fCurrent - fPrevious) / (current - previous);
            if (slope == 0 || !double.IsFinite(slope))
            {
                RecordFinal(iterations, step, current, fCurrent);
                return new RootResult(current, iterations, RootStop.Degenerate, evaluations);
            }

            double next = current - fCurrent / slope;
            double fNext = f(next);
            evaluations += 1;
            iterations.Add(new Iteration(step, next, fNext));

            previous = current; fPrevious = fCurrent;
            current = next; fCurrent = fNext;
            if (!double.IsFinite(current))
                return new RootResult(current, iterations, RootStop.Degenerate, evaluations);
        }
        return new RootResult(current, iterations, RootStop.Exhausted, evaluations);
    }

    /// <summary>
    /// Brent's method: bisection's safety with the speed of something better.
    ///
    /// <para>It keeps a bracket at all times, so it inherits bisection's guarantee, but each step
    /// it tries an inverse quadratic interpolation through its three best points, falls back to a
    /// secant step, and falls back again to bisection if the clever step would land outside the
    /// bracket or fail to shrink it fast enough. This is what a library ships when the caller has
    /// a bracket and no derivative — and the bookkeeping is the point rather than an obstacle: a
    /// production root-finder is mostly the logic that decides when <em>not</em> to be clever.</para>
    /// </summary>
    public static RootResult Brent(Func<double, double> f, double lower, double upper,
        RootOptions options = default)
    {
        options = Normalise(options);
        var iterations = new List<Iteration>();
        int evaluations = 2;

        double a = lower, b = upper;
        double fa = f(a), fb = f(b);
        if (Math.Sign(fa) == Math.Sign(fb) && fa != 0 && fb != 0)
            return new RootResult(double.NaN, iterations, RootStop.NotBracketed, evaluations);

        if (Math.Abs(fa) < Math.Abs(fb)) { (a, b) = (b, a); (fa, fb) = (fb, fa); }

        double c = a, fc = fa;
        double previousStep = b - a;
        bool usedBisection = true;

        for (int step = 1; step <= options.MaxSteps; step++)
        {
            if (Math.Abs(fb) <= options.Tolerance)
                return new RootResult(b, iterations, RootStop.Tolerance, evaluations);

            double candidate;
            if (fa != fc && fb != fc && a != c)
            {
                // Inverse quadratic: fit x as a quadratic in f through (a, b, c), at f = 0.
                candidate = a * fb * fc / ((fa - fb) * (fa - fc))
                          + b * fa * fc / ((fb - fa) * (fb - fc))
                          + c * fa * fb / ((fc - fa) * (fc - fb));
            }
            else
            {
                candidate = b - fb * (b - a) / (fb - fa);
            }

            double low = Math.Min(a, b), high = Math.Max(a, b);
            bool inside = candidate > low + (high - low) / 100 && candidate < high - (high - low) / 100;
            bool shrinking = Math.Abs(candidate - b) < Math.Abs(previousStep) / 2;
            if (!inside || !(shrinking || usedBisection))
            {
                candidate = b + (a - b) / 2;
                usedBisection = true;
            }
            else
            {
                usedBisection = false;
            }

            previousStep = candidate - b;
            double fCandidate = f(candidate);
            evaluations += 1;
            iterations.Add(new Iteration(step, candidate, fCandidate, (low, high)));

            c = b; fc = fb;
            if (Math.Sign(fa) == Math.Sign(fCandidate)) { a = candidate; fa = fCandidate; }
            else { b = candidate; fb = fCandidate; }
            if (Math.Abs(fa) < Math.Abs(fb)) { (a, b) = (b, a); (fa, fb) = (fb, fa); }
            if (a == b) return new RootResult(b, iterations, RootStop.Tolerance, evaluations);
        }
        return new RootResult(b, iterations, RootStop.Exhausted, evaluations);
    }

    /// <summary>
    /// The convergence order a run actually achieved, measured from its own trace.
    ///
    /// <para>If the error shrinks as e(n+1) ≈ C·e(n)^p then log e(n+1) is linear in log e(n) with
    /// slope p, so p falls out of the ratio of two successive log-error differences. About 1 for
    /// bisection, 1.6 for the secant method, 2 for Newton.</para>
    ///
    /// <para>Steps whose error has reached the floor of double precision are dropped: they are not
    /// converging any more, they are rounding, and including them drives the estimate to nonsense.
    /// Returns NaN if fewer than three usable steps survive, which is more honest than a number
    /// nobody should trust.</para>
    /// </summary>
    public static double ObservedOrder(RootResult result, double exactRoot)
    {
        double scale = Math.Max(Math.Abs(exactRoot), 1);
        double[] errors = result.Iterations
            .Select(iteration => Math.Abs(iteration.X - exactRoot))
            .Where(error => error > scale * 1e-14 && error > 0)
            .ToArray();

        if (errors.Length < 3) return double.NaN;

        var orders = new List<double>();
        for (int n = 1; n < errors.Length - 1; n++)
        {
            double numerator = Math.Log(errors[n + 1] / errors[n]);
            double denominator = Math.Log(errors[n] / errors[n - 1]);
            if (double.IsFinite(numerator) && double.IsFinite(denominator) && denominator != 0)
                orders.Add(numerator / denominator);
        }
        if (orders.Count == 0) return double.NaN;
        // The last few steps are the asymptotic regime; the first are still finding the root.
        return orders.TakeLast(3).Average();
    }

    /// <summary>
    /// A derivative by central finite difference, for when there is no analytic one.
    ///
    /// <para>The step size is the subject here, not a detail. Truncation error goes as h² and
    /// rounding error as ε/h, and their sum is smallest near h = ε^(1/3), about 6e-6 — so the best
    /// a central difference can do is about ten correct digits, not sixteen. Handing this to
    /// <see cref="Newton"/> costs it its quadratic convergence in the last few digits, which is
    /// the honest case for deriving f' by hand.</para>
    /// </summary>
    public static Func<double, double> NumericalDerivative(Func<double, double> f,
        double relativeStep = 6.055454452393343E-6) // Math.Cbrt(Float.Epsilon)
    {
        return x =>
        {
            double h = relativeStep * Math.Max(Math.Abs(x), 1);
            return (f(x + h) - f(x - h)) / (2 * h);
        };
    }

    /// <summary>
    /// Append the final estimate to a trace, unless it is already the last entry.
    ///
    /// <para>The open methods check their stopping condition at the top of a step, so the estimate
    /// that satisfies it was recorded at the end of the previous step. Pushing it again put a
    /// repeated point at the end of every trace — harmless to the answer, and quietly fatal to
    /// anything reading the trace: a repeated point is an error ratio of exactly 1, so a
    /// convergence measurement taken from it reports linear convergence for a quadratic method.</para>
    /// </summary>
    private static void RecordFinal(List<Iteration> iterations, int step, double x, double fx)
    {
        if (iterations.Count > 0 && iterations[^1].X == x) return;
        iterations.Add(new Iteration(step, x, fx));
    }

    /// <summary>A default-constructed <see cref="RootOptions"/> has zeros in it, which would mean "never stop".</summary>
    private static RootOptions Normalise(RootOptions options) => new(
        options.Tolerance == 0 && options.MaxSteps == 0 ? 1e-12 : options.Tolerance,
        options.MaxSteps == 0 ? 100 : options.MaxSteps);
}
