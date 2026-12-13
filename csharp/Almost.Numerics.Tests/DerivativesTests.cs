using System.Numerics;
using Xunit;

namespace Almost.Numerics.Tests;

public class DerivativesTests
{
    private static double F(double x) => Math.Sin(x) * Math.Exp(x);
    private static double ExactDerivative(double x) => Math.Exp(x) * (Math.Sin(x) + Math.Cos(x));

    [Fact]
    public void TheStepSizeIsTheWholeProblem()
    {
        const double x = 1.2;
        var truth = ExactDerivative(x);

        // Too large a step and truncation dominates; too small and the subtraction cancels. The best
        // forward step is √ε and the best central step ∛ε, both scaled by the magnitude of x.
        // Asserted as ratios: xUnit's precision argument counts decimal places, and a number of
        // size 1e-8 has no decimal places left to compare at that scale. Both steps come back a
        // factor of 1.2 larger than the bare √ε and ∛ε, because the scaling is max(|x|, 1) and
        // x is 1.2 here — the step has to be measured in the units of x, or the same formula
        // would ask for an absolute step of 1e-8 on a quantity of size 1e9.
        Assert.Equal(1.2, Derivatives.ForwardOptimalStep(x) / 1.4901161193847656e-8, 12);
        Assert.Equal(1.2, Derivatives.CentralOptimalStep(x) / 6.055454452393343e-6, 12);

        var forward = Math.Abs(Derivatives.ForwardDifference(F, x, Derivatives.ForwardOptimalStep(x)) - truth) / Math.Abs(truth);
        var central = Math.Abs(Derivatives.CentralDifference(F, x, Derivatives.CentralOptimalStep(x)) - truth) / Math.Abs(truth);

        // Eight digits from the forward difference and eleven from the central one — not the sixteen
        // the arithmetic can hold. Half the available precision is the price of a difference.
        Assert.True(forward is > 1e-10 and < 1e-7);
        Assert.True(central is > 1e-13 and < 1e-10);
        Assert.True(central < forward);

        Assert.Throws<DerivativeException>(() => Derivatives.ForwardDifference(F, x, 0));
        Assert.Throws<DerivativeException>(() => Derivatives.CentralDifference(F, x, 0));
    }

    [Fact]
    public void AndTheErrorCurveIsUShapedSoATooSmallStepIsAsBadAsATooLargeOne()
    {
        var steps = Enumerable.Range(1, 16).Select(i => Math.Pow(10, -i)).ToArray();
        var rows = Derivatives.StepSweep(F, ExactDerivative, 1.2, steps);
        var bestCentral = Derivatives.BestStep(rows, central: true);
        var bestForward = Derivatives.BestStep(rows, central: false);

        // The best step is in the middle of the sweep, not at its end — which is the whole point: a
        // routine that "uses a very small h to be safe" is choosing the right-hand wall of the U.
        Assert.True(bestCentral.Step is > 1e-7 and < 1e-3);
        Assert.True(bestForward.Step is > 1e-10 and < 1e-5);
        Assert.True(rows[^1].CentralError > bestCentral.CentralError * 100);
        Assert.True(rows[0].CentralError > bestCentral.CentralError * 100);
        Assert.Throws<DerivativeException>(() => Derivatives.BestStep([], central: true));
    }

    [Fact]
    public void RichardsonBuysTwoOrdersOfMagnitudeFromTheSameTwoEvaluations()
    {
        const double x = 1.2;
        var truth = ExactDerivative(x);
        const double h = 1e-3;
        var plain = Math.Abs(Derivatives.CentralDifference(F, x, h) - truth);
        var extrapolated = Math.Abs(Derivatives.Richardson(F, x, h) - truth);
        Assert.True(extrapolated < plain / 100);
    }

    [Fact]
    public void TheComplexStepIsExactAndNeedsNoComplexArithmeticWrittenByHand()
    {
        // Where C# is plainly the better language for this module: System.Numerics.Complex is in the
        // base library, so the complex-step method is one line. The TypeScript port had to supply
        // complex addition, multiplication, division, exp, sin and cos first — six functions whose
        // only purpose was to make this one possible.
        const double x = 1.2;
        var truth = ExactDerivative(x);
        var complexStep = Derivatives.ComplexStep(z => Complex.Sin(z) * Complex.Exp(z), x);
        Assert.Equal(truth, complexStep, 12);

        // And h can be 1e-20, which no difference formula survives, because nothing of nearly equal
        // magnitude is ever subtracted.
        Assert.Equal(truth, Derivatives.ComplexStep(z => Complex.Sin(z) * Complex.Exp(z), x, 1e-30), 12);
        var relative = Math.Abs(complexStep - truth) / Math.Abs(truth);
        Assert.True(relative < 1e-15);
        Assert.Throws<DerivativeException>(() => Derivatives.ComplexStep(z => z, x, 0));
    }

    [Fact]
    public void AndDualNumbersReadLikeOrdinaryArithmeticHere()
    {
        // The second place the port is shorter than the original. With operator overloading the
        // function being differentiated is written once, in ordinary notation, and evaluated either
        // in doubles or in duals. In TypeScript it has to be rewritten as multiplyDual(sinDual(x),
        // expDual(x)) — the same mathematics, spelled as function calls.
        const double x = 1.2;
        var truth = ExactDerivative(x);
        var derivative = Derivatives.Differentiate(d => Dual.Sin(d) * Dual.Exp(d), x);

        // Exact to the last bit, because this is not an approximation of a derivative: ε² = 0 makes
        // the product rule an identity of the arithmetic.
        Assert.Equal(truth, derivative, 12);
        Assert.Equal(0.0, Math.Abs(derivative - truth) / Math.Abs(truth), 15);

        // The value comes along for free, which is what makes forward-mode AD practical.
        var evaluated = Dual.Sin(Dual.Variable(x)) * Dual.Exp(Dual.Variable(x));
        Assert.Equal(F(x), evaluated.Value, 12);
    }

    [Fact]
    public void AndTheDualRulesAreTheDifferentiationRules()
    {
        var x = Dual.Variable(2.0);
        Assert.Equal(1.0, x.Derivative);
        Assert.Equal(0.0, Dual.Constant(5).Derivative);

        // d/dx (x · x) = 2x
        Assert.Equal(4.0, (x * x).Derivative);
        // d/dx (1/x) = −1/x²
        Assert.Equal(-0.25, (Dual.Constant(1) / x).Derivative);
        // d/dx log x = 1/x
        Assert.Equal(0.5, Dual.Log(x).Derivative);
        // d/dx x³ = 3x²
        Assert.Equal(12.0, Dual.Pow(x, 3).Derivative);
        // The implicit conversion means a literal can stand in for a constant.
        Assert.Equal(1.0, (x + 3.0).Derivative);
        Assert.Equal(5.0, (x + 3.0).Value);

        Assert.Throws<DerivativeException>(() => Dual.Constant(1) / Dual.Constant(0));
        Assert.Throws<DerivativeException>(() => Dual.Log(Dual.Constant(0)));
    }

    [Fact]
    public void AndAllFourMethodsAgreeWhereTheyAreAllUsable()
    {
        // The summary assertion: at a well-behaved point the four routes agree to the precision each
        // one can reach, and they disagree only in how much of the available precision they waste.
        const double x = 0.7;
        var truth = ExactDerivative(x);
        var forward = Derivatives.ForwardDifference(F, x, Derivatives.ForwardOptimalStep(x));
        var central = Derivatives.CentralDifference(F, x, Derivatives.CentralOptimalStep(x));
        var complexStep = Derivatives.ComplexStep(z => Complex.Sin(z) * Complex.Exp(z), x);
        var dual = Derivatives.Differentiate(d => Dual.Sin(d) * Dual.Exp(d), x);

        Assert.Equal(truth, forward, 6);
        Assert.Equal(truth, central, 9);
        Assert.Equal(truth, complexStep, 14);
        Assert.Equal(truth, dual, 14);
    }
}
