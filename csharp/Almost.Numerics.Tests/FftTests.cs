using System.Numerics;

namespace Almost.Numerics.Tests;

public class FftAgreementTests
{
    private static Complex[] Noise(int n, int seed)
    {
        var random = new Random(seed);
        var values = new Complex[n];
        for (int i = 0; i < n; i++)
            values[i] = new Complex(random.NextDouble() * 2 - 1, random.NextDouble() * 2 - 1);
        return values;
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(4)]
    [InlineData(8)]
    [InlineData(64)]
    [InlineData(256)]
    public void TheFastTransformAgreesWithTheSlowOne(int n)
    {
        // The only test that matters for correctness. Everything else here is about meaning.
        Complex[] input = Noise(n, 1234 + n);
        Complex[] slow = Fft.Dft(input);
        Complex[] fast = Fft.Transform(input);

        for (int k = 0; k < n; k++)
        {
            Assert.True(Complex.Abs(slow[k] - fast[k]) < 1e-10,
                $"bin {k}: {slow[k]} vs {fast[k]}");
        }
    }

    [Fact]
    public void AndTheFastOneIsNotJustTheSlowOneRenamed()
    {
        // A guard against a port that quietly forwards to Dft. The butterfly loop runs
        // n log n times; the naive sum runs n² times. At n = 1024 that is 10,240 against
        // 1,048,576, so timing them apart is unambiguous even on a noisy machine.
        const int n = 1024;
        Complex[] input = Noise(n, 7);

        var clock = System.Diagnostics.Stopwatch.StartNew();
        Fft.Transform(input);
        double fastMs = clock.Elapsed.TotalMilliseconds;
        clock.Restart();
        Fft.Dft(input);
        double slowMs = clock.Elapsed.TotalMilliseconds;

        Assert.True(slowMs > fastMs * 5, $"naive {slowMs}ms vs fast {fastMs}ms");
    }

    [Fact]
    public void RoundTripsThroughTheInverse()
    {
        Complex[] input = Noise(128, 99);
        Complex[] recovered = Fft.Inverse(Fft.Transform(input));
        for (int i = 0; i < input.Length; i++)
            Assert.True(Complex.Abs(recovered[i] - input[i]) < 1e-12, $"sample {i}");
    }

    [Fact]
    public void RejectsALengthThatIsNotAPowerOfTwo()
    {
        // Not a defensive nicety. Run the butterfly loops on n = 6 and they produce numbers —
        // wrong ones, with no symptom. A restriction that cannot be checked at the type level has
        // to be checked at the door.
        var input = Noise(6, 1);
        Assert.Throws<ArgumentException>(() => Fft.Transform(input));
    }

    [Fact]
    public void PaddingToAPowerOfTwoIsAChoiceWithAConsequence()
    {
        // Padding is the usual way round the length restriction, and it is not free: appending
        // zeros changes the signal, so it changes the spectrum. The bins move (n changed, so
        // k·rate/n changed) and the implied periodicity now includes a stretch of silence.
        // Useful, standard, and not the same answer.
        var samples = new double[] { 1, 2, 3, 4, 5, 6 };
        Complex[] padded = Fft.PadToPowerOfTwo(Fft.FromReal(samples));
        Assert.Equal(8, padded.Length);
        Assert.Equal(0.0, padded[6].Real);
        Assert.Equal(0.0, padded[7].Real);

        // Bin 1 of the padded transform is not bin 1 of a true six-point transform.
        Complex[] six = Fft.Dft(Fft.FromReal(samples));
        Complex[] eight = Fft.Transform(padded);
        Assert.True(Complex.Abs(six[1] - eight[1]) > 0.5, "padding changed nothing, which is wrong");
    }

    [Fact]
    public void TheMeanLivesInBinZero()
    {
        // Worth knowing by heart: bin 0 is the sum of the samples, so dividing it by n is the
        // mean. It is also why DominantFrequency skips it — on any signal with an offset it is
        // the biggest bin by a distance.
        var samples = new double[] { 3, 1, 4, 1, 5, 9, 2, 6 };
        Complex[] spectrum = Fft.Transform(Fft.FromReal(samples));
        Assert.Equal(samples.Sum(), spectrum[0].Real, 12);
        Assert.Equal(0.0, spectrum[0].Imaginary, 12);
    }

    [Fact]
    public void RealInputGivesAConjugateSymmetricSpectrum()
    {
        // Bin k and bin n-k are complex conjugates when the input is real, so half the output of
        // a real transform is redundant. Production libraries exploit this with a dedicated
        // real-input transform that costs half as much — and that is the entire reason it exists.
        var samples = new double[16];
        var random = new Random(5);
        for (int i = 0; i < samples.Length; i++) samples[i] = random.NextDouble();
        Complex[] spectrum = Fft.Transform(Fft.FromReal(samples));

        for (int k = 1; k < samples.Length / 2; k++)
        {
            Complex mirror = spectrum[samples.Length - k];
            Assert.Equal(spectrum[k].Real, mirror.Real, 12);
            Assert.Equal(spectrum[k].Imaginary, -mirror.Imaginary, 12);
        }
    }
}

public class SpectrumTests
{
    [Fact]
    public void FindsAToneExactlyWhenItLandsOnABin()
    {
        // 50 Hz at 1000 Hz over 64 samples: 64·50/1000 = 3.2, not an integer, so this is NOT
        // the easy case — chosen deliberately below. Here, 125 Hz over 64 samples at 1000 Hz is
        // bin 8 exactly, and the amplitude comes back to twelve digits.
        double[] samples = Fft.SampleSine(2.5, 125, 1000, 64);
        double[] amplitudes = Fft.AmplitudeSpectrum(samples);

        int peak = 1;
        for (int k = 2; k < amplitudes.Length; k++) if (amplitudes[k] > amplitudes[peak]) peak = k;
        Assert.Equal(8, peak);
        Assert.Equal(2.5, amplitudes[peak], 10);
        Assert.Equal(125.0, Fft.DominantFrequency(samples, 1000), 10);
    }

    [Fact]
    public void AndSmearsItAcrossTwoBinsWhenItDoesNot()
    {
        // 50 Hz at 1000 Hz over 64 samples falls between bin 3 (46.875 Hz) and bin 4 (62.5 Hz).
        // The transform has no bin for 50 Hz, so the energy spreads — and the reported peak
        // amplitude is well below the true 1.0 even though nothing is wrong. This is spectral
        // leakage, and it is the normal case: real signals do not land on bins.
        double[] samples = Fft.SampleSine(1, 50, 1000, 64);
        double[] amplitudes = Fft.AmplitudeSpectrum(samples);

        int peak = 1;
        for (int k = 2; k < amplitudes.Length; k++) if (amplitudes[k] > amplitudes[peak]) peak = k;
        Assert.Equal(3, peak);
        // Measured: bin 3 reads 0.918 and bin 4 reads 0.250. So the peak understates the true
        // amplitude of 1 by 8%, and a quarter of the amplitude is sitting in the next bin along,
        // which a single-bin reading throws away. Interpolating across the peak and its
        // neighbours is the standard repair.
        Assert.Equal(0.918, amplitudes[3], 3);
        Assert.Equal(0.250, amplitudes[4], 3);
    }

    [Fact]
    public void SeparatesTwoTonesThatAreFarEnoughApart()
    {
        double[] low = Fft.SampleSine(1, 125, 1000, 128);
        double[] high = Fft.SampleSine(0.5, 250, 1000, 128);
        double[] mixed = low.Zip(high, (a, b) => a + b).ToArray();
        double[] amplitudes = Fft.AmplitudeSpectrum(mixed);

        Assert.Equal(1.0, amplitudes[16], 9);  // 128·125/1000 = 16.
        Assert.Equal(0.5, amplitudes[32], 9);  // 128·250/1000 = 32.
    }

    [Fact]
    public void AToneAboveNyquistComesBackAsADifferentToneAndNotAsAnError()
    {
        // The most consequential fact about sampling. At 1024 Hz, Nyquist is 512 Hz. An 896 Hz
        // tone is indistinguishable from 1024 - 896 = 128 Hz: not degraded, not noisy — a clean,
        // confident, wrong answer. The only fix is a filter before the sampler, which is why
        // every audio input has an analogue anti-aliasing filter in front of it.
        //
        // The rate is 1024 rather than a round 1000 so that both tones land exactly on a bin;
        // at 1000 Hz the leakage of the previous test muddles the point being made here.
        double[] honest = Fft.SampleSine(1, 128, 1024, 64);
        double[] aliased = Fft.SampleSine(1, 896, 1024, 64);

        Assert.Equal(128.0, Fft.DominantFrequency(honest, 1024), 9);
        Assert.Equal(128.0, Fft.DominantFrequency(aliased, 1024), 9);

        // And the two signals are not merely similar in the spectrum: they are the same samples
        // up to sign, because sin(2π·896i/1024) = sin(2πi - 2π·128i/1024) = -sin(2π·128i/1024).
        // There is no information left to tell them apart — the loss happened at the sampler.
        for (int i = 0; i < honest.Length; i++)
            Assert.Equal(honest[i], -aliased[i], 12);
    }

    [Fact]
    public void FrequencyBinsAreSpacedByTheReciprocalOfTheRecordLength()
    {
        // Resolution is set by how long you listened, not by how fast you sampled. 64 samples at
        // 1000 Hz is 64 ms of signal, so the bins are 1/0.064 = 15.625 Hz apart. Doubling the
        // sample rate at the same count makes the bins wider, not narrower — the single most
        // commonly inverted fact in spectrum analysis.
        double[] slow = Fft.Frequencies(64, 1000);
        double[] fast = Fft.Frequencies(64, 2000);
        Assert.Equal(15.625, slow[1], 12);
        Assert.Equal(31.25, fast[1], 12);

        double[] longer = Fft.Frequencies(128, 1000);
        Assert.Equal(7.8125, longer[1], 12);
    }
}

public class WindowingTests
{
    [Fact]
    public void AHannWindowTapersToZeroAtBothEnds()
    {
        double[] window = Fft.HannWindow(8);
        Assert.Equal(0.0, window[0], 12);
        Assert.Equal(0.0, window[^1], 12);
        // And it does NOT reach 1 at the middle for an even length: with the 1/(n-1) denominator
        // the peak falls between two samples, so for n = 8 the largest value is 0.9505. Code
        // that normalises a windowed amplitude by dividing by the window's peak therefore needs
        // the peak it actually has, not the 1 the formula suggests.
        Assert.True(window.Max() < 1, $"max {window.Max()}");
        Assert.Equal(0.9504844339512095, window.Max(), 12);
    }

    [Fact]
    public void AndItSumsToAboutHalfTheSampleCount()
    {
        // The coherent gain: a window halves the average amplitude, so amplitudes read from a
        // windowed spectrum need dividing by about 0.5 to be comparable. Forgetting this is the
        // standard way to report a tone as half its real strength.
        //
        // "About" is doing work. The exact mean is (n-1)/(2n) — a hair under half, because the
        // 1/(n-1) denominator puts a zero at both ends and so spends two samples on nothing.
        // The variant with 1/n instead, called the periodic Hann and the right one for spectral
        // work, has mean exactly 1/2.
        double[] window = Fft.HannWindow(256);
        Assert.Equal(255.0 / 512.0, window.Average(), 12);
        Assert.Equal(0.498046875, window.Average(), 12);
    }

    [Fact]
    public void RevealsAQuietToneNextToALoudOneThatLeakageWouldBury()
    {
        // The payoff. A tone of amplitude 1 at a frequency that does not land on a bin leaks
        // energy across the whole spectrum; a tone of amplitude 0.002 nearby is buried under
        // that leakage. Windowing cuts the leakage by orders of magnitude and the quiet tone
        // appears.
        const int count = 512;
        const double rate = 1000;
        double[] loud = Fft.SampleSine(1, 60.7, rate, count);   // Deliberately off-bin.
        double[] quiet = Fft.SampleSine(0.002, 200, rate, count); // 512·200/1000 = 102.4, also off.
        double[] mixed = loud.Zip(quiet, (a, b) => a + b).ToArray();

        double[] bare = Fft.AmplitudeSpectrum(mixed);
        double[] windowed = Fft.AmplitudeSpectrum(Fft.ApplyWindow(mixed, Fft.HannWindow(count)));

        // Bin 102 is where the quiet tone mostly sits. Its neighbourhood floor is what matters:
        // a peak is only visible if it stands above the leakage around it.
        double Floor(double[] spectrum) =>
            Enumerable.Range(140, 60).Select(k => spectrum[k]).Max();

        double bareContrast = bare[102] / Floor(bare);
        double windowedContrast = windowed[102] / Floor(windowed);

        Assert.True(windowedContrast > bareContrast * 10,
            $"contrast {bareContrast} bare vs {windowedContrast} windowed");
    }

    [Fact]
    public void RejectsAWindowOfTheWrongLength()
    {
        Assert.Throws<ArgumentException>(() => Fft.ApplyWindow([1, 2, 3], Fft.HannWindow(4)));
        Assert.Throws<ArgumentException>(() => Fft.HannWindow(1));
    }
}

public class ConvolutionTests
{
    [Fact]
    public void MatchesTheDefinitionComputedDirectly()
    {
        var a = new double[] { 1, 2, 3, 4, 5, 6, 7, 8 };
        var b = new double[] { 0.5, 0, -1, 0, 0, 0, 0, 2 };

        double[] fast = Fft.Convolve(a, b);
        // Circular convolution, written out: sum over j of a[j]·b[(i-j) mod n].
        var direct = new double[a.Length];
        for (int i = 0; i < a.Length; i++)
            for (int j = 0; j < a.Length; j++)
                direct[i] += a[j] * b[((i - j) % a.Length + a.Length) % a.Length];

        for (int i = 0; i < a.Length; i++) Assert.Equal(direct[i], fast[i], 10);
    }

    [Fact]
    public void AnImpulseIsTheIdentityAndAShiftedImpulseRotates()
    {
        // The two facts that make convolution intuitive. Convolving with [1,0,0,…] changes
        // nothing; convolving with a 1 in position k rotates by k. Every filter is a weighted
        // sum of rotations.
        var signal = new double[] { 1, 2, 3, 4 };
        double[] identity = Fft.Convolve(signal, [1, 0, 0, 0]);
        double[] rotated = Fft.Convolve(signal, [0, 1, 0, 0]);

        for (int i = 0; i < 4; i++) Assert.Equal(signal[i], identity[i], 10);
        Assert.Equal(4.0, rotated[0], 10);
        Assert.Equal(1.0, rotated[1], 10);
        Assert.Equal(2.0, rotated[2], 10);
        Assert.Equal(3.0, rotated[3], 10);
    }

    [Fact]
    public void WrapsAroundWhichIsWhyLinearConvolutionNeedsPadding()
    {
        // The trap in using Convolve for polynomial multiplication. (1 + x)² is 1 + 2x + x²,
        // three coefficients, but a length-2 circular convolution has only two slots, so the x²
        // term wraps round and lands on the constant: [2, 2] instead of [1, 2, 1].
        //
        // The fix is to pad both inputs to at least the length of the true answer before
        // transforming — which is exactly what the big-integer multiplication in BigNum does,
        // and the reason it pads rather than merely rounding up to a power of two.
        double[] wrapped = Fft.Convolve([1, 1], [1, 1]);
        Assert.Equal(2.0, wrapped[0], 10);
        Assert.Equal(2.0, wrapped[1], 10);

        double[] padded = Fft.Convolve([1, 1, 0, 0], [1, 1, 0, 0]);
        Assert.Equal(1.0, padded[0], 10);
        Assert.Equal(2.0, padded[1], 10);
        Assert.Equal(1.0, padded[2], 10);
        Assert.Equal(0.0, padded[3], 10);
    }

    [Fact]
    public void RejectsMismatchedLengths()
    {
        Assert.Throws<ArgumentException>(() => Fft.Convolve([1, 2], [1, 2, 3, 4]));
    }
}
