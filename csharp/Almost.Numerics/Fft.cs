using System.Numerics;

namespace Almost.Numerics;

/// <summary>
/// The discrete Fourier transform, and the algorithm that made it usable.
///
/// <para>The transform itself is an old idea and a short formula. The fast Fourier transform is an
/// observation about that formula — that the sum over n points splits into two sums over n/2 points
/// sharing most of their work — and it changes the cost from n² to n log n. At n = a million that is
/// a factor of fifty thousand: the difference between a minute and a few milliseconds, which is why
/// signal processing, audio, image compression and large-integer arithmetic all look the way they
/// do.</para>
///
/// <para>The module keeps the slow version too. Not for use, but because the only convincing
/// evidence that a fast algorithm is correct is that it agrees with the obvious one.</para>
///
/// <para>The TypeScript version of this module defines its own complex type, because JavaScript has
/// none. Here <see cref="Complex"/> comes from <c>System.Numerics</c>, which is worth noting for one
/// reason beyond convenience: its <c>Magnitude</c> is computed by <c>Math.Sqrt(re² + im²)</c> via a
/// hypot-style path that avoids overflowing on a large component, which a hand-rolled version gets
/// wrong by default.</para>
/// </summary>
public static class Fft
{
    /// <summary>Lift real samples into the complex plane.</summary>
    public static Complex[] FromReal(ReadOnlySpan<double> samples)
    {
        var lifted = new Complex[samples.Length];
        for (int i = 0; i < samples.Length; i++) lifted[i] = new Complex(samples[i], 0);
        return lifted;
    }

    /// <summary>Take the real parts, discarding imaginary parts that should be rounding noise.</summary>
    public static double[] ToReal(ReadOnlySpan<Complex> spectrum)
    {
        var real = new double[spectrum.Length];
        for (int i = 0; i < spectrum.Length; i++) real[i] = spectrum[i].Real;
        return real;
    }

    /// <summary>
    /// The transform as defined: n² multiplications, no cleverness.
    ///
    /// <para>Here as the reference implementation. Everything the fast version claims is checked
    /// against this.</para>
    /// </summary>
    public static Complex[] Dft(ReadOnlySpan<Complex> input)
    {
        int n = input.Length;
        var output = new Complex[n];
        for (int k = 0; k < n; k++)
        {
            Complex total = Complex.Zero;
            for (int j = 0; j < n; j++)
            {
                double angle = -2 * Math.PI * k * j / n;
                total += input[j] * new Complex(Math.Cos(angle), Math.Sin(angle));
            }
            output[k] = total;
        }
        return output;
    }

    /// <summary>True when n is a power of two, which the radix-2 FFT below requires.</summary>
    public static bool IsPowerOfTwo(int n) => n > 0 && (n & (n - 1)) == 0;

    /// <summary>Pad with zeros up to the next power of two.</summary>
    public static Complex[] PadToPowerOfTwo(ReadOnlySpan<Complex> input)
    {
        int n = 1;
        while (n < input.Length) n *= 2;
        var padded = new Complex[n];
        input.CopyTo(padded);
        return padded;
    }

    /// <summary>
    /// Radix-2 Cooley–Tukey FFT, iterative and in place.
    ///
    /// <para>Two ideas, in this order. First, split the sum by the parity of the input index: the
    /// even and odd halves are each a transform of half the length, and the full answer is the two
    /// of them combined with one multiplication per output. Recursing gives log n levels of n
    /// work.</para>
    ///
    /// <para>Second — the part that makes it fast rather than merely clever — reorder the input by
    /// reversing the bits of each index. After that permutation the recursion's pairs are adjacent,
    /// so the whole thing becomes three nested loops over one array with no recursion and no
    /// allocation. That is the version below, and the bit-reversal loop is the part that looks like
    /// a trick and is really just the recursion's leaf order written down in advance.</para>
    ///
    /// <para>Restricted to powers of two, which is a real restriction: mixed-radix and Bluestein
    /// algorithms handle other lengths, and are longer than this whole module.</para>
    /// </summary>
    public static Complex[] Transform(ReadOnlySpan<Complex> input)
    {
        int n = input.Length;
        if (!IsPowerOfTwo(n))
            throw new ArgumentException($"the radix-2 FFT needs a power-of-two length, got {n}");

        var output = new Complex[n];
        input.CopyTo(output);

        // Bit-reversal permutation.
        for (int i = 1, j = 0; i < n; i++)
        {
            int bit = n >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) (output[i], output[j]) = (output[j], output[i]);
        }

        // The butterflies, one block size at a time.
        for (int length = 2; length <= n; length *= 2)
        {
            double angle = -2 * Math.PI / length;
            for (int start = 0; start < n; start += length)
            {
                for (int k = 0; k < length / 2; k++)
                {
                    // Recomputing the twiddle factor from the angle each time, rather than by
                    // repeated multiplication. Repeated multiplication is faster and accumulates
                    // error across the whole block; a library caches a precomputed table, which is
                    // both fast and exact.
                    var twiddle = new Complex(Math.Cos(angle * k), Math.Sin(angle * k));
                    Complex a = output[start + k];
                    Complex b = twiddle * output[start + k + length / 2];
                    output[start + k] = a + b;
                    output[start + k + length / 2] = a - b;
                }
            }
        }
        return output;
    }

    /// <summary>
    /// The inverse transform.
    ///
    /// <para>Conjugate, transform, conjugate, divide by n. Not a separate algorithm — the forward
    /// transform run with the sign of the exponent flipped, which conjugation accomplishes without
    /// a second copy of the code.</para>
    /// </summary>
    public static Complex[] Inverse(ReadOnlySpan<Complex> spectrum)
    {
        var conjugated = new Complex[spectrum.Length];
        for (int i = 0; i < spectrum.Length; i++) conjugated[i] = Complex.Conjugate(spectrum[i]);
        Complex[] transformed = Transform(conjugated);
        var output = new Complex[transformed.Length];
        for (int i = 0; i < transformed.Length; i++)
            output[i] = Complex.Conjugate(transformed[i]) / transformed.Length;
        return output;
    }

    /// <summary>
    /// The frequency each output bin belongs to, in cycles per unit time.
    ///
    /// <para>Bin k is k·sampleRate/n. Bins above n/2 are the negative frequencies, which for real
    /// input are the mirror image of the positive ones and carry no new information.</para>
    /// </summary>
    public static double[] Frequencies(int n, double sampleRate = 1)
    {
        var bins = new double[n];
        for (int k = 0; k < n; k++) bins[k] = k * sampleRate / n;
        return bins;
    }

    /// <summary>
    /// The one-sided amplitude spectrum of real samples, scaled so a sine of amplitude A reads A.
    ///
    /// <para>Two scalings at once, which is why this helper exists rather than being left to the
    /// caller: divide by n because the transform does not normalise, and double the result because
    /// the energy of a real signal is split between the positive and negative frequency. Getting
    /// either one wrong gives a spectrum that looks right and reads half or twice the true
    /// amplitude.</para>
    /// </summary>
    public static double[] AmplitudeSpectrum(ReadOnlySpan<double> samples)
    {
        int n = samples.Length;
        Complex[] spectrum = Transform(FromReal(samples));
        int half = n / 2 + 1;
        var amplitudes = new double[half];
        for (int k = 0; k < half; k++)
        {
            // Bin 0 (the mean) and the Nyquist bin have no mirror partner, so they are not doubled.
            double scale = k == 0 || (n % 2 == 0 && k == n / 2) ? 1.0 / n : 2.0 / n;
            amplitudes[k] = spectrum[k].Magnitude * scale;
        }
        return amplitudes;
    }

    /// <summary>
    /// The frequency of the strongest component, ignoring the constant term.
    ///
    /// <para>Bin 0 is excluded deliberately: it is the mean, and on a signal with any offset it is
    /// usually the largest bin, so a naive argmax reports "0 Hz" for everything.</para>
    /// </summary>
    public static double DominantFrequency(ReadOnlySpan<double> samples, double sampleRate = 1)
    {
        double[] amplitudes = AmplitudeSpectrum(samples);
        int best = 1;
        for (int k = 2; k < amplitudes.Length; k++)
            if (amplitudes[k] > amplitudes[best]) best = k;
        return best * sampleRate / samples.Length;
    }

    /// <summary>
    /// Circular convolution via the transform: the convolution theorem, made concrete.
    ///
    /// <para>Convolution in one domain is multiplication in the other, so a convolution of length n
    /// costs n log n instead of n². This is the engine under polynomial multiplication, big-integer
    /// multiplication, image blurring and much of audio processing — all the same operation.</para>
    /// </summary>
    public static double[] Convolve(ReadOnlySpan<double> a, ReadOnlySpan<double> b)
    {
        if (a.Length != b.Length)
            throw new ArgumentException("circular convolution needs equal lengths");
        Complex[] spectrumA = Transform(FromReal(a));
        Complex[] spectrumB = Transform(FromReal(b));
        var product = new Complex[spectrumA.Length];
        for (int i = 0; i < product.Length; i++) product[i] = spectrumA[i] * spectrumB[i];
        return ToReal(Inverse(product));
    }

    /// <summary>
    /// A Hann window: a raised cosine that tapers the ends of a sample block to zero.
    ///
    /// <para>Without one, a block of samples is implicitly a periodic signal with a discontinuity
    /// where the end meets the beginning, and a discontinuity has energy at every frequency — which
    /// smears across the spectrum and can bury a weak tone next to a strong one. The window trades a
    /// slightly wider main peak for far less smearing, and the test suite shows a quiet tone that is
    /// invisible without it.</para>
    /// </summary>
    public static double[] HannWindow(int n)
    {
        if (n < 2) throw new ArgumentException("a window needs at least two samples");
        var window = new double[n];
        for (int i = 0; i < n; i++) window[i] = 0.5 * (1 - Math.Cos(2 * Math.PI * i / (n - 1)));
        return window;
    }

    public static double[] ApplyWindow(ReadOnlySpan<double> samples, ReadOnlySpan<double> window)
    {
        if (samples.Length != window.Length)
            throw new ArgumentException("the window must match the samples");
        var windowed = new double[samples.Length];
        for (int i = 0; i < samples.Length; i++) windowed[i] = samples[i] * window[i];
        return windowed;
    }

    /// <summary>
    /// Sample a sine wave: amplitude, frequency in cycles per second, at a given sample rate.
    ///
    /// <para>Here because aliasing needs a demonstration and a demonstration needs a signal.
    /// Sampling a continuous wave at discrete instants cannot distinguish a frequency f from f plus
    /// any multiple of the sample rate — so a tone above half the sample rate does not merely
    /// degrade, it reappears as a <em>different, lower</em> tone, indistinguishable from a real one.
    /// That threshold is the Nyquist frequency, and the test suite shows a 900 Hz tone becoming
    /// 100 Hz.</para>
    /// </summary>
    public static double[] SampleSine(double amplitude, double frequency, double sampleRate,
        int count, double phaseOffset = 0)
    {
        var samples = new double[count];
        for (int i = 0; i < count; i++)
            samples[i] = amplitude * Math.Sin(2 * Math.PI * frequency * i / sampleRate + phaseOffset);
        return samples;
    }
}
