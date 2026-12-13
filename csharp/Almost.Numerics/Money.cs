namespace Almost.Numerics;

/// <summary>An amount or a schedule was asked for that money cannot represent.</summary>
public sealed class MoneyException(string message) : Exception(message);

/// <summary>The three rounding policies that appear in real rules.</summary>
public enum RoundingMode
{
    /// <summary>Away from zero at .5 — the rule taught in school, and the one most tax codes specify.</summary>
    HalfUp,

    /// <summary>To the nearest even digit at .5 — "banker's rounding"; IEEE-754's own default.</summary>
    HalfEven,

    /// <summary>Always towards zero. Used where a fee must never exceed a cap.</summary>
    Down,
}

/// <param name="Payment">What the borrower pays this period, in whole units.</param>
/// <param name="Balance">What is still owed after this payment. Ends at exactly 0.</param>
public readonly record struct PaymentRow(int Period, long Payment, long Interest, long Principal, long Balance);

/// <param name="Payment">The level payment. Every row but possibly the last pays this.</param>
/// <param name="FinalPayment">The last payment, which absorbs the accumulated rounding.</param>
public sealed record Amortisation(long Payment, IReadOnlyList<PaymentRow> Rows, long TotalInterest, long FinalPayment);

/// <param name="Rate">The rate at which the NPV is zero, or NaN when the search did not find one.</param>
/// <param name="SignChanges">How many sign changes the cash flows contain. More than one means more than one root.</param>
/// <param name="Found">False when the flows do not bracket a root in the searched range.</param>
public readonly record struct IrrResult(double Rate, int SignChanges, bool Found);

/// <summary>
/// Money, interest and the arithmetic of debt.
///
/// <para>Elsewhere in this library the errors are small and get amplified. Money is the opposite
/// case: the errors are small and stay small, and that is exactly what makes them intolerable.
/// A ledger that does not balance is not a slightly wrong ledger — it is not a ledger.</para>
///
/// <para>Two separate ideas live here. Representation: 0.1 is not representable in binary, so
/// decimal money in a <c>double</c> is approximate from the first assignment. Rounding policy:
/// even in exact arithmetic, a third of a shekel has no exact answer in agorot. The first is
/// removed by holding money as an integer count of the smallest unit; the second cannot be
/// removed, only chosen deliberately and then made to sum back to the total.</para>
///
/// <para>C# has <c>decimal</c>, which removes the first problem for the cases it covers, and the
/// integer route is kept here anyway: <c>decimal</c> is base ten rather than exact, so a third
/// still does not divide, and the allocation and schedule problems below are untouched by it.</para>
/// </summary>
public static class Money
{
    /// <summary>Add decimal amounts as doubles, the obvious way. Kept so the lesson can measure it.</summary>
    public static double SumAsDoubles(ReadOnlySpan<double> amounts)
    {
        double total = 0;
        foreach (double amount in amounts) total += amount;
        return total;
    }

    /// <summary>
    /// Add the same amounts as integer units.
    ///
    /// <para>The rounding on entry is doing real work: the input 0.07 is already not 0.07, so
    /// scaling it by 100 gives 7.000000000000001 and truncating would be a coin flip. Rounding
    /// once, at the boundary of the system, is the whole discipline.</para>
    /// </summary>
    public static double SumAsUnits(ReadOnlySpan<double> amounts, int unitsPerWhole = 100)
    {
        long total = 0;
        foreach (double amount in amounts) total += (long)Math.Round(amount * unitsPerWhole, MidpointRounding.AwayFromZero);
        return (double)total / unitsPerWhole;
    }

    /// <summary>
    /// Round to a whole number of units under an explicit policy.
    ///
    /// <para><see cref="Math.Round(double)"/> in .NET defaults to half-even, and JavaScript's
    /// <c>Math.round</c> rounds half towards positive infinity; neither is half-up, and a port
    /// between the two languages that does not say which it means has changed the money.</para>
    /// </summary>
    public static double RoundUnits(double value, RoundingMode mode = RoundingMode.HalfUp)
    {
        if (!double.IsFinite(value)) throw new MoneyException("cannot round a non-finite amount");
        if (mode == RoundingMode.Down) return Math.Sign(value) * Math.Floor(Math.Abs(value));

        double magnitude = Math.Abs(value);
        double floor = Math.Floor(magnitude);
        double fraction = magnitude - floor;

        double rounded;
        if (fraction > 0.5) rounded = floor + 1;
        else if (fraction < 0.5) rounded = floor;
        else if (mode == RoundingMode.HalfUp) rounded = floor + 1;
        else rounded = floor % 2 == 0 ? floor : floor + 1;

        return Math.Sign(value) * rounded;
    }

    /// <summary>
    /// Split a total into parts in the given proportions, so the parts sum to the total exactly.
    ///
    /// <para>Rounding each share independently leaves a remainder, and the usual repair — giving
    /// the difference to the last row — puts the entire error on one party every time. The
    /// largest-remainder method hands the leftover units to the shares that were cut by the most,
    /// one unit each. Ties break by index: arbitrary, and deterministic, which is the point —
    /// the same bill split twice must produce the same split or reconciliation fails.</para>
    /// </summary>
    public static long[] Allocate(long total, ReadOnlySpan<double> weights)
    {
        if (weights.Length == 0) throw new MoneyException("nothing to allocate to");

        double weightTotal = 0;
        foreach (double weight in weights)
        {
            if (weight < 0) throw new MoneyException("a negative weight has no meaning here");
            weightTotal += weight;
        }
        if (weightTotal == 0) throw new MoneyException("the weights sum to zero");

        long[] shares = new long[weights.Length];
        double[] fractions = new double[weights.Length];
        long assigned = 0;

        for (int i = 0; i < weights.Length; i++)
        {
            double exact = total * weights[i] / weightTotal;
            shares[i] = (long)Math.Floor(exact);
            fractions[i] = exact - Math.Floor(exact);
            assigned += shares[i];
        }

        long remaining = total - assigned;
        int[] order = Enumerable.Range(0, weights.Length)
            .OrderByDescending(i => fractions[i])
            .ThenBy(i => i)
            .ToArray();

        foreach (int index in order)
        {
            if (remaining <= 0) break;
            shares[index] += 1;
            remaining -= 1;
        }
        return shares;
    }

    /// <summary>Grow a principal at a nominal annual rate, compounded a given number of times a year.</summary>
    public static double Compound(double principal, double annualRate, double periodsPerYear, double years)
    {
        if (periodsPerYear <= 0) throw new MoneyException("periods per year must be positive");
        return principal * Math.Pow(1 + annualRate / periodsPerYear, periodsPerYear * years);
    }

    /// <summary>Continuous compounding: the limit of <see cref="Compound"/> as the frequency goes to infinity.</summary>
    public static double CompoundContinuous(double principal, double annualRate, double years) =>
        principal * Math.Exp(annualRate * years);

    /// <summary>The effective annual rate behind a nominal rate and a compounding frequency.</summary>
    public static double EffectiveAnnualRate(double annualRate, double periodsPerYear)
    {
        if (periodsPerYear <= 0) throw new MoneyException("periods per year must be positive");
        return Math.Pow(1 + annualRate / periodsPerYear, periodsPerYear) - 1;
    }

    /// <summary>
    /// The payment schedule for a loan: level payments, in whole units, ending at a zero balance.
    ///
    /// <para>The closed-form payment is almost never a whole number of units, so a schedule built
    /// by repeating it does not end at zero. Real lenders adjust the final payment, and so does
    /// this: <c>FinalPayment</c> is reported separately because a schedule claiming every payment
    /// is identical is either lying or not balancing.</para>
    /// </summary>
    public static Amortisation Amortise(long principal, double annualRate, int months)
    {
        if (months <= 0) throw new MoneyException("a loan needs at least one period");
        if (annualRate < 0) throw new MoneyException("a negative rate needs a different schedule");

        double monthly = annualRate / 12;
        double exactPayment = monthly == 0
            ? (double)principal / months
            : principal * monthly / (1 - Math.Pow(1 + monthly, -months));
        long payment = (long)RoundUnits(exactPayment);

        List<PaymentRow> rows = new(months);
        long balance = principal;
        long totalInterest = 0;

        for (int period = 1; period <= months; period++)
        {
            long interest = (long)RoundUnits(balance * monthly);
            bool last = period == months;
            long due = last ? balance + interest : Math.Min(payment, balance + interest);
            long toPrincipal = due - interest;
            balance -= toPrincipal;
            totalInterest += interest;
            rows.Add(new PaymentRow(period, due, interest, toPrincipal, balance));
        }

        return new Amortisation(payment, rows, totalInterest, rows[^1].Payment);
    }

    /// <summary>Net present value of a series of cash flows, one per period, discounted at <paramref name="rate"/>.</summary>
    public static double NetPresentValue(double rate, ReadOnlySpan<double> cashflows)
    {
        if (rate <= -1) throw new MoneyException("a discount rate at or below −100% has no present value");
        double value = 0;
        for (int period = 0; period < cashflows.Length; period++)
            value += cashflows[period] / Math.Pow(1 + rate, period);
        return value;
    }

    /// <summary>
    /// The internal rate of return: the discount rate at which the cash flows are worth nothing.
    ///
    /// <para>A root-finding problem wearing a finance hat, which is why it sits next to
    /// <see cref="Roots.Brent"/>. It is also the clearest example of a question that can have
    /// several right answers: Descartes' rule bounds the positive roots by the number of sign
    /// changes, so a project that goes out, comes back and goes out again has up to two IRRs and
    /// no basis for preferring either. The count is returned because one number cannot say it.</para>
    /// </summary>
    public static IrrResult Irr(double[] cashflows, double lower = -0.9, double upper = 10)
    {
        if (cashflows.Length < 2) throw new MoneyException("an IRR needs at least two cash flows");

        int signChanges = 0;
        int previous = 0;
        foreach (double flow in cashflows)
        {
            if (flow == 0) continue;
            int sign = Math.Sign(flow);
            if (previous != 0 && sign != previous) signChanges++;
            previous = sign;
        }

        RootResult result = Roots.Brent(rate => NetPresentValue(rate, cashflows), lower, upper,
            new RootOptions(Tolerance: 1e-12));
        bool found = result.Stop == RootStop.Tolerance;
        return new IrrResult(found ? result.Root : double.NaN, signChanges, found);
    }
}
