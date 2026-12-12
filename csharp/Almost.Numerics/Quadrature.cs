namespace Almost.Numerics;

/// <param name="Value">The integral.</param>
/// <param name="Evaluations">The honest cost: how many times the integrand was called.</param>
/// <param name="Estimate">The method's own error estimate, where it has one. NaN where it does not.</param>
public readonly record struct QuadratureResult(double Value, int Evaluations, double Estimate);

/// <summary>
/// Integration: adding up a function, and buying accuracy with cleverness instead of effort.
///
/// <para>The naive route is to take more samples. It works, slowly: the trapezoid rule's error
/// falls as h², so a hundred times the accuracy costs ten times the work. The methods here are each
/// a different way of getting a better answer from the <em>same</em> samples — by fitting a better
/// shape (Simpson), by extrapolating to zero spacing (Romberg), by choosing where to sample
/// (Gauss), or by spending the samples where the function is difficult (adaptive).</para>
///
/// <para>Every routine reports how many times the integrand was called, because that is the real
/// cost. An integrand is often a simulation or a database query, and the method that wins is the one
/// that asks fewest questions, not the one with the shortest loop.</para>
/// </summary>
public static class Quadrature
{
    /// <summary>
    /// The trapezoid rule: join the samples with straight lines.
    ///
    /// <para>Error proportional to h², and the baseline everything else is measured against. It has
    /// one genuine virtue beyond simplicity: on a periodic function integrated over a whole period
    /// it is not merely good but spectacularly good — the error terms cancel and convergence becomes
    /// exponential. The test suite shows that, because it is the kind of fact that saves real work
    /// and is almost never mentioned.</para>
    /// </summary>
    public static QuadratureResult Trapezoid(Func<double, double> f, double a, double b, int intervals = 1)
    {
        if (intervals < 1) throw new ArgumentOutOfRangeException(nameof(intervals), "need at least one interval");
        double h = (b - a) / intervals;
        double total = (f(a) + f(b)) / 2;
        for (int i = 1; i < intervals; i++) total += f(a + i * h);
        return new QuadratureResult(total * h, intervals + 1, double.NaN);
    }

    /// <summary>
    /// Simpson's rule: fit a parabola through each pair of intervals.
    ///
    /// <para>Error proportional to h⁴ for the same samples as the trapezoid rule's h², which is the
    /// best return on a change this small anywhere in numerical computing: the weights become
    /// 1, 4, 2, 4, …, 4, 1 and nothing else differs. It integrates cubics <em>exactly</em> despite
    /// being built from parabolas — the cubic error terms cancel between the two halves — which is
    /// the first hint of the idea Gauss quadrature takes to its conclusion.</para>
    /// </summary>
    public static QuadratureResult Simpson(Func<double, double> f, double a, double b, int intervals = 2)
    {
        if (intervals < 2 || intervals % 2 != 0)
            throw new ArgumentOutOfRangeException(nameof(intervals),
                "Simpson's rule needs an even number of intervals, at least two");
        double h = (b - a) / intervals;
        double total = f(a) + f(b);
        for (int i = 1; i < intervals; i++) total += (i % 2 == 1 ? 4 : 2) * f(a + i * h);
        return new QuadratureResult(total * h / 3, intervals + 1, double.NaN);
    }

    /// <summary>
    /// Romberg integration: compute the trapezoid rule at several spacings and extrapolate to the
    /// spacing zero that cannot be computed.
    ///
    /// <para>This is Richardson extrapolation, and it is the most transferable idea in the module.
    /// The trapezoid error is a known series in h², so two estimates at h and h/2 can be combined to
    /// cancel the h² term exactly — which happens to produce Simpson's rule. Doing it again cancels
    /// h⁴, and again h⁶. Each extra level costs one column of arithmetic on numbers already
    /// computed, no new function calls, and buys two orders of accuracy.</para>
    ///
    /// <para>The table's last two entries differ by about the error, which gives Romberg something
    /// the fixed rules lack: it knows when to stop.</para>
    /// </summary>
    public static QuadratureResult Romberg(Func<double, double> f, double a, double b,
        int levels = 10, double tolerance = 1e-12)
    {
        var table = new List<double[]>();
        int evaluations = 0;
        int intervals = 1;

        for (int level = 0; level < levels; level++)
        {
            var row = new double[level + 1];
            if (level == 0)
            {
                row[0] = (f(a) + f(b)) / 2 * (b - a);
                evaluations += 2;
            }
            else
            {
                // Each row reuses every sample from the row above and adds only the midpoints.
                double h = (b - a) / intervals;
                double added = 0;
                for (int i = 1; i < intervals; i += 2) added += f(a + i * h);
                evaluations += intervals / 2;
                row[0] = table[level - 1][0] / 2 + added * h;
            }

            for (int column = 1; column <= level; column++)
            {
                double factor = Math.Pow(4, column);
                row[column] = (factor * row[column - 1] - table[level - 1][column - 1]) / (factor - 1);
            }
            table.Add(row);

            if (level >= 2)
            {
                double best = row[level];
                double estimate = Math.Abs(best - table[level - 1][level - 1]);
                if (estimate <= tolerance * Math.Max(1, Math.Abs(best)))
                    return new QuadratureResult(best, evaluations, estimate);
            }
            intervals *= 2;
        }

        double[] last = table[^1];
        double[] previous = table[^2];
        return new QuadratureResult(last[^1], evaluations, Math.Abs(last[^1] - previous[^1]));
    }

    /// <summary>
    /// The Gauss–Legendre nodes and weights for n points on [-1, 1].
    ///
    /// <para>The idea is to stop insisting on evenly spaced samples. With n freely chosen positions
    /// and n weights there are 2n numbers to play with, and they can be set to integrate every
    /// polynomial up to degree 2n-1 exactly — so eight samples integrate a degree-15 polynomial with
    /// no error at all, where Simpson's rule with eight samples is exact only to degree three.</para>
    ///
    /// <para>The nodes are the roots of the nth Legendre polynomial, found here by Newton's
    /// iteration on the polynomial's own recurrence. This is the library's first real payoff: the
    /// root-finder from one module is a component of the integrator in another.</para>
    /// </summary>
    public static (double[] Nodes, double[] Weights) GaussLegendreNodes(int n)
    {
        if (n < 1) throw new ArgumentOutOfRangeException(nameof(n), "need at least one node");
        var nodes = new double[n];
        var weights = new double[n];

        for (int i = 0; i < n; i++)
        {
            // A very good starting guess, from the asymptotic position of the ith root.
            double x = Math.Cos(Math.PI * (i + 0.75) / (n + 0.5));
            double derivative = 0;
            for (int step = 0; step < 100; step++)
            {
                // Legendre by its three-term recurrence; the derivative from the same loop.
                double previous = 1, current = x;
                for (int k = 2; k <= n; k++)
                {
                    double next = ((2 * k - 1) * x * current - (k - 1) * previous) / k;
                    previous = current;
                    current = next;
                }
                double value = n == 1 ? x : current;
                derivative = n * (x * value - previous) / (x * x - 1);
                double delta = value / derivative;
                x -= delta;
                if (Math.Abs(delta) <= 1e-15) break;
            }
            nodes[i] = -x; // Ascending order.
            weights[i] = 2 / ((1 - x * x) * derivative * derivative);
        }
        return (nodes, weights);
    }

    /// <summary>
    /// Gauss–Legendre quadrature on [a, b].
    ///
    /// <para>Unbeatable on a smooth integrand per function call. The reason it is not the only method
    /// here is the flip side: the nodes are fixed by n, so refining means throwing away every sample
    /// and starting again, and a kink or a spike anywhere in the interval degrades the whole
    /// estimate. Smooth and known-smooth is its case.</para>
    /// </summary>
    public static QuadratureResult GaussLegendre(Func<double, double> f, double a, double b, int n = 8)
    {
        var (nodes, weights) = GaussLegendreNodes(n);
        double half = (b - a) / 2;
        double middle = (a + b) / 2;
        double total = 0;
        for (int i = 0; i < n; i++) total += weights[i] * f(middle + half * nodes[i]);
        return new QuadratureResult(total * half, n, double.NaN);
    }

    /// <param name="Value">The integral.</param>
    /// <param name="Evaluations">Function calls made.</param>
    /// <param name="Estimate">Accumulated from the accepted pieces, so it really does bound the error.</param>
    /// <param name="MaxDepthReached">True if the recursion limit stopped a subdivision that had not converged.</param>
    public readonly record struct AdaptiveResult(double Value, int Evaluations, double Estimate, bool MaxDepthReached);

    /// <summary>
    /// Adaptive Simpson: subdivide only where the function is hard.
    ///
    /// <para>Compare Simpson's rule on an interval with Simpson's rule on its two halves. If they
    /// agree to within the tolerance, accept the finer one plus the Richardson correction — which is
    /// free — and stop. If they do not, split the tolerance and recurse into both halves.</para>
    ///
    /// <para>This handles the integrands the fixed rules cannot: a spike in one corner, a
    /// near-singularity at an endpoint, a smooth stretch that deserves no attention. The depth limit
    /// is not optional — without it a true singularity recurses until the stack gives out.</para>
    /// </summary>
    public static AdaptiveResult AdaptiveSimpson(Func<double, double> f, double a, double b,
        double tolerance = 1e-10, int maxDepth = 50)
    {
        int evaluations = 0;
        bool maxDepthReached = false;
        // The error estimate has to be accumulated from the accepted pieces. The first version
        // of this reported |value - whole|, the distance from the single-panel estimate, which
        // is not an error estimate at all: it stayed at 0.094 while the real error fell to
        // 1e-15, so a caller trusting it would have concluded the integrator had failed.
        double estimate = 0;

        double Call(double x)
        {
            evaluations += 1;
            return f(x);
        }

        static double SimpsonOn(double left, double right, double fl, double fm, double fr) =>
            (right - left) / 6 * (fl + 4 * fm + fr);

        double Recurse(double left, double right, double fl, double fm, double fr,
            double whole, double allowed, int depth)
        {
            double middle = (left + right) / 2;
            double flm = Call((left + middle) / 2);
            double frm = Call((middle + right) / 2);
            double leftHalf = SimpsonOn(left, middle, fl, flm, fm);
            double rightHalf = SimpsonOn(middle, right, fm, frm, fr);
            double refined = leftHalf + rightHalf;

            if (depth >= maxDepth)
            {
                maxDepthReached = true;
                estimate += Math.Abs(refined - whole) / 15;
                return refined + (refined - whole) / 15;
            }
            if (Math.Abs(refined - whole) <= 15 * allowed)
            {
                // The /15 is the Richardson correction for Simpson's h⁴ error: a better answer,
                // free. The same quantity is this piece's error estimate.
                estimate += Math.Abs(refined - whole) / 15;
                return refined + (refined - whole) / 15;
            }
            return Recurse(left, middle, fl, flm, fm, leftHalf, allowed / 2, depth + 1)
                 + Recurse(middle, right, fm, frm, fr, rightHalf, allowed / 2, depth + 1);
        }

        double fa = Call(a);
        double fb = Call(b);
        double fmid = Call((a + b) / 2);
        double wholePanel = SimpsonOn(a, b, fa, fmid, fb);
        double value = Recurse(a, b, fa, fmid, fb, wholePanel, tolerance, 0);
        return new AdaptiveResult(value, evaluations, estimate, maxDepthReached);
    }

    /// <summary>
    /// The observed convergence order of a fixed rule, measured by halving the spacing.
    ///
    /// <para>If the error behaves like h^p then doubling the number of intervals divides the error
    /// by 2^p, so p is the base-2 logarithm of the ratio. About 2 for the trapezoid rule, about 4
    /// for Simpson's — and the point of measuring rather than asserting is that both claims have
    /// conditions attached, and a function that violates them shows a lower order immediately.</para>
    /// </summary>
    public static double ObservedOrder(Func<Func<double, double>, double, double, int, QuadratureResult> rule,
        Func<double, double> f, double a, double b, double exact, int intervals = 16)
    {
        double coarse = Math.Abs(rule(f, a, b, intervals).Value - exact);
        double fine = Math.Abs(rule(f, a, b, intervals * 2).Value - exact);
        if (fine == 0 || coarse == 0) return double.NaN;
        return Math.Log2(coarse / fine);
    }
}
