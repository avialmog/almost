namespace Almost.Numerics;

/// <summary>A probability was given that is not one.</summary>
public sealed class ProbabilityException(string message) : Exception(message);

/// <summary>What a diagnostic test actually tells the person who took it.</summary>
/// <param name="PositivePredictiveValue">P(condition | positive test): what the patient wants to know.</param>
/// <param name="NegativePredictiveValue">P(no condition | negative test).</param>
/// <param name="PositiveRate">The share of all tests that come back positive.</param>
/// <param name="FalsePositivesPerTruePositive">How many of the positives are false, per true positive.</param>
public readonly record struct TestOutcome(
    double PositivePredictiveValue,
    double NegativePredictiveValue,
    double PositiveRate,
    double FalsePositivesPerTruePositive);

/// <summary>
/// Probability in floating point, where the numbers are small and the mistakes are large.
///
/// <para>Probabilities are badly suited to doubles. They live in [0, 1], where the representable
/// numbers are dense near 0 and sparse near 1 — so <c>1 − p</c> throws away everything interesting
/// about a p near 1, and a product of a thousand of them underflows to exactly 0, at which point
/// taking a logarithm gives −∞ and the model has no opinion about anything.</para>
///
/// <para>Working in logs fixes the range and introduces its own problem: adding probabilities,
/// which is the operation a sum rule needs, is not an operation on logs. Log-sum-exp is the
/// standard answer, and the whole of it is one subtraction of the maximum.</para>
///
/// <para>The second half of this type is not about floating point at all. The base-rate error and
/// the independence error are arithmetic mistakes made in exact arithmetic, by experts, in court,
/// and they are worth measuring next to the rounding errors because they are larger.</para>
/// </summary>
public static class Probability
{
    /// <summary>The product of a list of probabilities, computed directly. Underflows.</summary>
    public static double ProductDirect(ReadOnlySpan<double> probabilities)
    {
        double product = 1;
        foreach (double p in probabilities) product *= p;
        return product;
    }

    /// <summary>The same product as a log: a sum, which cannot underflow until the sum does.</summary>
    public static double LogProductViaLogs(ReadOnlySpan<double> probabilities)
    {
        double sum = 0;
        foreach (double p in probabilities) sum += Math.Log(p);
        return sum;
    }

    /// <summary>
    /// log(Σ exp(xᵢ)), computed without ever forming exp of a large number.
    ///
    /// <para>Factor out the largest term: log Σ eˣⁱ = m + log Σ e^(xᵢ − m). Every exponent is then
    /// at most zero, so nothing overflows, and at least one term is exactly 1, so nothing
    /// underflows to a zero sum. Three lines, and the difference between a working model and a
    /// NaN.</para>
    /// </summary>
    public static double LogSumExp(ReadOnlySpan<double> values)
    {
        if (values.Length == 0) throw new ProbabilityException("log-sum-exp of nothing is −∞, say so");

        double max = double.NegativeInfinity;
        foreach (double value in values) if (value > max) max = value;
        if (double.IsNegativeInfinity(max)) return double.NegativeInfinity;
        if (!double.IsFinite(max)) return max;

        double sum = 0;
        foreach (double value in values) sum += Math.Exp(value - max);
        return max + Math.Log(sum);
    }

    /// <summary>The same quantity written out literally, for comparison. Overflows and underflows.</summary>
    public static double LogSumExpNaive(ReadOnlySpan<double> values)
    {
        double sum = 0;
        foreach (double value in values) sum += Math.Exp(value);
        return Math.Log(sum);
    }

    /// <summary>
    /// Normalise log-weights into probabilities: the softmax, with the same shift.
    ///
    /// <para>Logits of 1000 are not unusual in a model that has seen a lot of evidence, and
    /// exp(1000) is Infinity. Dividing Infinity by Infinity gives NaN, so the unshifted version
    /// does not produce a slightly wrong distribution — it produces no distribution.</para>
    /// </summary>
    public static double[] Softmax(ReadOnlySpan<double> logits)
    {
        if (logits.Length == 0) throw new ProbabilityException("a distribution needs at least one outcome");

        double max = double.NegativeInfinity;
        foreach (double logit in logits) if (logit > max) max = logit;

        double[] result = new double[logits.Length];
        double total = 0;
        for (int i = 0; i < logits.Length; i++)
        {
            result[i] = Math.Exp(logits[i] - max);
            total += result[i];
        }
        for (int i = 0; i < result.Length; i++) result[i] /= total;
        return result;
    }

    /// <summary>The softmax without the shift. Kept so the lesson can produce the NaN.</summary>
    public static double[] SoftmaxNaive(ReadOnlySpan<double> logits)
    {
        double[] result = new double[logits.Length];
        double total = 0;
        for (int i = 0; i < logits.Length; i++)
        {
            result[i] = Math.Exp(logits[i]);
            total += result[i];
        }
        for (int i = 0; i < result.Length; i++) result[i] /= total;
        return result;
    }

    /// <summary>
    /// The probability of at least one success in n independent trials: 1 − (1 − p)^n.
    ///
    /// <para>The form to avoid at small p, because <c>1 − p</c> rounds p away. Written here through
    /// <see cref="Series.Expm1"/> and <see cref="Series.Log1p"/>, which never form 1 − p: <c>−expm1(n · log1p(−p))</c>.</para>
    /// </summary>
    public static double AtLeastOnce(double p, double n)
    {
        if (p is < 0 or > 1) throw new ProbabilityException("a probability is between 0 and 1");
        if (n < 0) throw new ProbabilityException("a count of trials is not negative");
        if (p == 1) return n == 0 ? 0 : 1;
        return -Series.Expm1(n * Series.Log1p(-p)) + 0;
    }

    /// <summary>The same quantity written the way it reads. Loses small p entirely.</summary>
    public static double AtLeastOnceNaive(double p, double n) => 1 - Math.Pow(1 - p, n);

    /// <summary>
    /// Bayes' rule for a diagnostic test, stated in the terms people actually confuse.
    ///
    /// <para><paramref name="sensitivity"/> is P(positive | condition) and
    /// <paramref name="specificity"/> is P(negative | no condition). Those are properties of the
    /// test. The patient is asking about P(condition | positive), which is a property of the test
    /// <em>and the population</em>, and the gap between the two is the base-rate error: a
    /// 99%-sensitive, 95%-specific test for a condition that one person in a thousand has returns
    /// about twenty false positives for every true one.</para>
    ///
    /// <para>No approximation is involved. This is exact arithmetic, and the answer is still the
    /// opposite of what intuition supplies, which is why it is here.</para>
    /// </summary>
    public static TestOutcome Diagnose(double prevalence, double sensitivity, double specificity)
    {
        if (prevalence is < 0 or > 1) throw new ProbabilityException("prevalence must be between 0 and 1");
        if (sensitivity is < 0 or > 1) throw new ProbabilityException("sensitivity must be between 0 and 1");
        if (specificity is < 0 or > 1) throw new ProbabilityException("specificity must be between 0 and 1");

        double truePositive = prevalence * sensitivity;
        double falsePositive = (1 - prevalence) * (1 - specificity);
        double trueNegative = (1 - prevalence) * specificity;
        double falseNegative = prevalence * (1 - sensitivity);

        double positiveRate = truePositive + falsePositive;
        double negativeRate = trueNegative + falseNegative;

        return new TestOutcome(
            PositivePredictiveValue: positiveRate == 0 ? double.NaN : truePositive / positiveRate,
            NegativePredictiveValue: negativeRate == 0 ? double.NaN : trueNegative / negativeRate,
            PositiveRate: positiveRate,
            FalsePositivesPerTruePositive: truePositive == 0
                ? double.PositiveInfinity
                : falsePositive / truePositive);
    }

    /// <summary>
    /// The probability of a repeated event, under independence and under a shared cause.
    ///
    /// <para>The arithmetic behind a miscarriage of justice. In 1999 an expert witness told an
    /// English court that two cot deaths in one family had a probability of 1 in 73 million,
    /// obtained by squaring a single-death rate of about 1 in 8,500. Squaring assumes the two
    /// events are independent, and whatever else is true of two deaths in the same family, in the
    /// same house, with the same genetics, they are not independent.</para>
    ///
    /// <para><paramref name="correlation"/> here is the simplest possible model of that:
    /// P(second | first) = base^(1 − correlation), so 0 reproduces the independence assumption and
    /// 1 says the first event makes the second certain. The point is not that any particular value
    /// is right — it is that the answer moves by orders of magnitude across the range, so the
    /// assumption is doing all the work.</para>
    /// </summary>
    public static double RepeatedEvent(double baseRate, double correlation = 0)
    {
        if (baseRate is <= 0 or > 1) throw new ProbabilityException("a base rate must be in (0, 1]");
        if (correlation is < 0 or > 1) throw new ProbabilityException("correlation must be in [0, 1]");
        return baseRate * Math.Pow(baseRate, 1 - correlation);
    }

    /// <summary>
    /// The probability that two of <paramref name="people"/> share a birthday.
    ///
    /// <para>Computed as 1 − P(all distinct), with the product taken in logs — and measuring it
    /// corrected what I was going to write about it. I expected the direct product of 365 shrinking
    /// factors to underflow. It does not: the smallest value it ever reaches, at 365 people, is
    /// 1.455e-157, which is nowhere near the 1e-308 where doubles give up. The naive form is sound
    /// for this problem.</para>
    ///
    /// <para>What the log form does buy is the final subtraction. At two people the exact answer is
    /// 1/365; the log form returns it to the last bit and the naive <c>1 − distinct</c> is off by
    /// 1.1e-17. That is the small-probability failure that runs through this whole file, and here
    /// it costs one bit — which is the honest size of it, and worth saying, because the famous
    /// problem is the one where the careful version matters least.</para>
    /// </summary>
    public static double SharedBirthday(long people, long days = 365)
    {
        if (people < 0) throw new ProbabilityException("a number of people is a non-negative whole number");
        if (people > days) return 1;
        double logDistinct = 0;
        for (long i = 0; i < people; i++) logDistinct += Series.Log1p(-(double)i / days);
        // −Expm1(0) is −0, and a probability of −0 is the kind of thing that passes every test
        // except the one that looks at the sign bit. Adding 0 normalises it.
        return -Series.Expm1(logDistinct) + 0;
    }

    /// <summary>
    /// The same probability from the closed-form approximation 1 − exp(−n(n−1)/2d).
    ///
    /// <para>Σ log1p(−i/d) is −n(n−1)/2d to first order, so this is the exact calculation with the
    /// series truncated. It exists because the exact loop runs once per person, and the interesting
    /// cases for hash collisions have a hundred million people: measured, the exact form takes
    /// seconds at n = 1e8 and this takes no time at all, and the two agree to seven digits at
    /// n = 1e6.</para>
    /// </summary>
    public static double SharedBirthdayApprox(double people, double days = 365)
    {
        if (people < 0) throw new ProbabilityException("a number of people is not negative");
        if (people > days) return 1;
        return -Series.Expm1(-people * (people - 1) / (2 * days)) + 0;
    }

    /// <summary>The same, by the direct product and a subtraction from 1. Kept for comparison.</summary>
    public static double SharedBirthdayNaive(long people, long days = 365)
    {
        double distinct = 1;
        for (long i = 0; i < people; i++) distinct *= 1 - (double)i / days;
        return 1 - distinct;
    }
}
