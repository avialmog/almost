using System.Numerics;

namespace Almost.Numerics;

/// <summary>
/// Differentiating a function numerically, where the step size is the whole problem.
/// </summary>
/// <remarks>
/// A finite difference has two errors pulling in opposite directions: truncation, which falls as the
/// step shrinks, and rounding, which grows as the step shrinks because the subtraction cancels. The
/// best step is where they meet — √ε for a forward difference, ∛ε for a central one — and the error
/// there is about 10^-8 and 10^-11 respectively, not the 10^-16 the arithmetic can hold.
///
/// Then two methods that sidestep the trade entirely. The complex step, f(x + ih)/h, has no
/// subtraction of nearby values at all, so h can be 10^-20; and dual numbers compute the exact
/// derivative by carrying it alongside the value, which is forward-mode automatic differentiation.
///
/// This port is where C# is plainly the better language for the job. <c>System.Numerics.Complex</c>
/// is in the base library, so the complex-step method needs no complex arithmetic written by hand —
/// the TypeScript module had to supply its own. And operator overloading means a dual number reads
/// exactly like a double: <c>Sin(x) * Exp(x)</c> rather than <c>multiplyDual(sinDual(x), expDual(x))</c>.
/// The mathematics is identical and the code is half the length, which is the whole argument for
/// operator overloading in one example.
/// </remarks>
public class DerivativeException : Exception
{
    public DerivativeException(string message) : base(message) { }
}

/// <summary>
/// A number carried together with its derivative: a + bε, where ε² = 0.
/// </summary>
/// <remarks>
/// Not an approximation. The chain rule falls out of the arithmetic: multiplying (a + bε)(c + dε)
/// gives ac + (ad + bc)ε, which is the product rule, because the ε² term vanishes by definition.
/// </remarks>
public readonly record struct Dual(double Value, double Derivative)
{
    public static Dual Constant(double value) => new(value, 0);

    /// <summary>The variable being differentiated with respect to: its derivative is one.</summary>
    public static Dual Variable(double value) => new(value, 1);

    public static Dual operator +(Dual a, Dual b) => new(a.Value + b.Value, a.Derivative + b.Derivative);
    public static Dual operator -(Dual a, Dual b) => new(a.Value - b.Value, a.Derivative - b.Derivative);
    public static Dual operator -(Dual a) => new(-a.Value, -a.Derivative);

    public static Dual operator *(Dual a, Dual b) =>
        new(a.Value * b.Value, a.Value * b.Derivative + a.Derivative * b.Value);

    public static Dual operator /(Dual a, Dual b)
    {
        if (b.Value == 0) throw new DerivativeException("a dual division by zero");
        return new Dual(
            a.Value / b.Value,
            (a.Derivative * b.Value - a.Value * b.Derivative) / (b.Value * b.Value));
    }

    public static implicit operator Dual(double value) => Constant(value);

    public static Dual Sin(Dual a) => new(Math.Sin(a.Value), Math.Cos(a.Value) * a.Derivative);
    public static Dual Cos(Dual a) => new(Math.Cos(a.Value), -Math.Sin(a.Value) * a.Derivative);
    public static Dual Exp(Dual a) => new(Math.Exp(a.Value), Math.Exp(a.Value) * a.Derivative);

    public static Dual Log(Dual a)
    {
        if (a.Value <= 0) throw new DerivativeException("a dual logarithm of a non-positive value");
        return new Dual(Math.Log(a.Value), a.Derivative / a.Value);
    }

    public static Dual Pow(Dual a, double exponent) =>
        new(Math.Pow(a.Value, exponent), exponent * Math.Pow(a.Value, exponent - 1) * a.Derivative);
}

public static class Derivatives
{
    /// <summary>(f(x + h) − f(x)) / h, whose error is first order in h.</summary>
    public static double ForwardDifference(Func<double, double> f, double x, double h)
    {
        if (h == 0) throw new DerivativeException("a step of zero is not a difference");
        return (f(x + h) - f(x)) / h;
    }

    /// <summary>(f(x + h) − f(x − h)) / 2h, whose error is second order in h.</summary>
    public static double CentralDifference(Func<double, double> f, double x, double h)
    {
        if (h == 0) throw new DerivativeException("a step of zero is not a difference");
        return (f(x + h) - f(x - h)) / (2 * h);
    }

    /// <summary>√ε scaled by the magnitude of x: where the two errors balance for a forward difference.</summary>
    public static double ForwardOptimalStep(double x) =>
        Math.Sqrt(2.220446049250313e-16) * Math.Max(Math.Abs(x), 1);

    /// <summary>∛ε scaled the same way, for a central difference.</summary>
    public static double CentralOptimalStep(double x) =>
        Math.Cbrt(2.220446049250313e-16) * Math.Max(Math.Abs(x), 1);

    /// <summary>
    /// Richardson extrapolation: combine two central differences to cancel the h² term.
    /// </summary>
    public static double Richardson(Func<double, double> f, double x, double h)
    {
        var coarse = CentralDifference(f, x, h);
        var fine = CentralDifference(f, x, h / 2);
        return (4 * fine - coarse) / 3;
    }

    /// <summary>
    /// The complex step: Im(f(x + ih)) / h, with no cancellation anywhere.
    /// </summary>
    /// <remarks>
    /// Squire and Trapp, 1998, after Lyness and Moler, 1967. Because the derivative arrives in the
    /// imaginary part, nothing of nearly equal magnitude is ever subtracted, so h can be 10^-20 and
    /// the result is correct to the last bit. It needs f to be analytic and to accept a complex
    /// argument, which is the price.
    /// </remarks>
    public static double ComplexStep(Func<Complex, Complex> f, double x, double h = 1e-20)
    {
        if (h <= 0) throw new DerivativeException("a complex step must be positive");
        return f(new Complex(x, h)).Imaginary / h;
    }

    /// <summary>The exact derivative, by carrying it through the arithmetic.</summary>
    public static double Differentiate(Func<Dual, Dual> f, double x) => f(Dual.Variable(x)).Derivative;

    public readonly record struct StepRow(double Step, double Forward, double Central, double ForwardError, double CentralError);

    /// <summary>One row per step size, so the U-shaped error curve can be seen rather than described.</summary>
    public static List<StepRow> StepSweep(
        Func<double, double> f,
        Func<double, double> exactDerivative,
        double x,
        IEnumerable<double> steps)
    {
        var truth = exactDerivative(x);
        var rows = new List<StepRow>();
        foreach (var h in steps)
        {
            var forward = ForwardDifference(f, x, h);
            var central = CentralDifference(f, x, h);
            rows.Add(new StepRow(h, forward, central, Math.Abs(forward - truth), Math.Abs(central - truth)));
        }
        return rows;
    }

    /// <summary>The step with the smallest measured error, which is not always the predicted one.</summary>
    public static StepRow BestStep(IReadOnlyList<StepRow> rows, bool central)
    {
        if (rows.Count == 0) throw new DerivativeException("there is no best step among none");
        var best = rows[0];
        foreach (var row in rows)
        {
            var error = central ? row.CentralError : row.ForwardError;
            var bestError = central ? best.CentralError : best.ForwardError;
            if (error < bestError) best = row;
        }
        return best;
    }
}
