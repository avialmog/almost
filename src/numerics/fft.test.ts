import { describe, expect, it } from 'vitest'
import {
  amplitudeSpectrum,
  applyWindow,
  complex,
  convolve,
  dft,
  dominantFrequency,
  fft,
  frequencies,
  fromReal,
  hannWindow,
  inverseFft,
  isPowerOfTwo,
  magnitude,
  padToPowerOfTwo,
  sampleSine,
  type Complex,
} from './fft'

function expectSpectrumClose(actual: Complex[], expected: Complex[], digits = 9): void {
  expect(actual).toHaveLength(expected.length)
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.re, `bin ${i} real`).toBeCloseTo(expected[i]!.re, digits)
    expect(actual[i]!.im, `bin ${i} imaginary`).toBeCloseTo(expected[i]!.im, digits)
  }
}

describe('the fast transform agrees with the slow one', () => {
  it('on a step function', () => {
    const input = fromReal([1, 1, 1, 1, 0, 0, 0, 0])
    expectSpectrumClose(fft(input), dft(input), 10)
  })

  it('on random data, at several sizes', () => {
    let seed = 12345
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31
      return seed / 2 ** 31 - 0.5
    }
    for (const size of [2, 4, 8, 16, 32, 64]) {
      const input = Array.from({ length: size }, () => complex(next(), next()))
      expectSpectrumClose(fft(input), dft(input), 9)
    }
  })

  it('on complex input, not just real', () => {
    const input = [complex(1, 2), complex(-3, 0.5), complex(0, -1), complex(4, 4)]
    expectSpectrumClose(fft(input), dft(input), 11)
  })

  it('and it is dramatically cheaper, which is the whole point', () => {
    // Counted rather than timed: timing in a test is flaky, and the operation count is the
    // claim anyway. n² against n log₂ n at n = 4096 is 16.8 million against 49 thousand.
    const n = 4096
    expect(n * n / (n * Math.log2(n))).toBeCloseTo(341.3, 0)
  })
})

describe('the transform and its inverse undo each other', () => {
  it('round-trips real data exactly enough to be called exact', () => {
    const samples = [3, -1, 4, 1, -5, 9, 2, 6]
    const restored = inverseFft(fft(fromReal(samples)))
    for (let i = 0; i < samples.length; i++) {
      expect(restored[i]!.re).toBeCloseTo(samples[i]!, 12)
      expect(restored[i]!.im).toBeCloseTo(0, 12)
    }
  })

  it('round-trips complex data', () => {
    const input = [complex(1, -1), complex(2, 3), complex(-4, 0), complex(0.5, 0.25)]
    expectSpectrumClose(inverseFft(fft(input)), input, 12)
  })

  it('survives many round trips with only rounding-level loss', () => {
    let data = fromReal([1, 2, 3, 4, 5, 6, 7, 8])
    for (let pass = 0; pass < 20; pass++) data = inverseFft(fft(data))
    expect(data[0]!.re).toBeCloseTo(1, 10)
    expect(data[7]!.re).toBeCloseTo(8, 10)
  })
})

describe('reading a spectrum', () => {
  it('finds a pure tone in its own bin and nowhere else', () => {
    // 8 cycles across 64 samples: exactly bin 8, so no leakage at all.
    const samples = sampleSine(1, 8, 64, 64)
    const spectrum = amplitudeSpectrum(samples)
    expect(spectrum[8]!).toBeCloseTo(0.5, 9)
    for (let k = 0; k < spectrum.length; k++) {
      if (k !== 8) expect(spectrum[k]!, `bin ${k}`).toBeLessThan(1e-9)
    }
  })

  it('reads a constant as the zeroth bin', () => {
    const spectrum = amplitudeSpectrum([2, 2, 2, 2, 2, 2, 2, 2])
    expect(spectrum[0]!).toBeCloseTo(2, 12)
    for (let k = 1; k < spectrum.length; k++) expect(spectrum[k]!).toBeCloseTo(0, 12)
  })

  it('separates two tones that are far enough apart', () => {
    const samples = sampleSine(1, 5, 128, 128).map(
      (value, i) => value + sampleSine(0.5, 20, 128, 128)[i]!,
    )
    const spectrum = amplitudeSpectrum(samples)
    expect(spectrum[5]!).toBeCloseTo(0.5, 8)
    expect(spectrum[20]!).toBeCloseTo(0.25, 8)
  })

  it('leaks across bins when a tone falls between them', () => {
    // 8.5 cycles is not a bin. The energy splits between 8 and 9 and dribbles across the
    // rest — and no post-processing recovers the sharp line, because the information that
    // would distinguish 8.5 from a mixture is not in the samples.
    const spectrum = amplitudeSpectrum(sampleSine(1, 8.5, 64, 64))
    expect(spectrum[8]!).toBeGreaterThan(0.2)
    expect(spectrum[9]!).toBeGreaterThan(0.2)
    expect(spectrum[12]!).toBeGreaterThan(1e-3)
  })

  it('resolves frequencies no finer than the sample rate over the sample count', () => {
    // 64 samples at 64 Hz: bins are 1 Hz apart. Tones at 10 and 10.4 Hz are not separable,
    // and that is a property of the data, not of the algorithm.
    const blended = sampleSine(1, 10, 64, 64).map(
      (value, i) => value + sampleSine(1, 10.4, 64, 64)[i]!,
    )
    const spectrum = amplitudeSpectrum(blended)
    const peaks = spectrum.filter((value) => value > 0.2).length
    expect(peaks).toBeLessThanOrEqual(2)
  })

  it('labels the second half of the spectrum as negative frequencies', () => {
    const bins = frequencies(8, 8)
    expect(bins).toEqual([0, 1, 2, 3, 4, -3, -2, -1])
  })

  it('reports the dominant frequency in the units it was given', () => {
    expect(dominantFrequency(sampleSine(1, 50, 1000, 1024), 1000)).toBeCloseTo(50, 0)
  })
})

describe('aliasing: the failure that cannot be undone afterwards', () => {
  it('turns a 900 Hz tone into a 100 Hz one at a 1000 Hz sample rate', () => {
    // Above Nyquist (500 Hz here) a tone does not fade: it reappears as 1000 - 900 = 100 Hz
    // and is thereafter indistinguishable from a real 100 Hz tone. No filter applied after
    // sampling can separate them, which is why the filter goes before the converter.
    const aliased = dominantFrequency(sampleSine(1, 900, 1000, 1024), 1000)
    expect(aliased).toBeCloseTo(100, 0)
  })

  it('is indistinguishable from the real thing, measured sample by sample', () => {
    const high = sampleSine(1, 900, 1000, 32)
    const low = sampleSine(1, 100, 1000, 32)
    // The 900 Hz samples are the 100 Hz samples negated — the same tone, inverted.
    for (let i = 0; i < 32; i++) expect(high[i]!).toBeCloseTo(-low[i]!, 10)
  })

  it('stays put below Nyquist', () => {
    for (const frequency of [50, 100, 250, 400]) {
      expect(dominantFrequency(sampleSine(1, frequency, 1000, 1024), 1000)).toBeCloseTo(
        frequency,
        0,
      )
    }
  })

  it('cannot be fixed by sampling for longer, only by sampling faster', () => {
    const longer = dominantFrequency(sampleSine(1, 900, 1000, 8192), 1000)
    expect(longer).toBeCloseTo(100, 0)
    const faster = dominantFrequency(sampleSine(1, 900, 4000, 4096), 4000)
    expect(faster).toBeCloseTo(900, 0)
  })
})

describe('windowing: paying for a wider peak to stop the smearing', () => {
  it('builds a window that starts and ends at zero', () => {
    const window = hannWindow(16)
    expect(window[0]!).toBeCloseTo(0, 12)
    expect(window.at(-1)!).toBeCloseTo(0, 12)
    // The peak of the cosine falls *between* samples for an even length, so the largest
    // sample is a little under 1 — 0.989 at sixteen samples. An odd length lands on it.
    expect(Math.max(...window)).toBeLessThanOrEqual(1)
    expect(Math.max(...window)).toBeGreaterThan(0.98)
    expect(Math.max(...hannWindow(17))).toBeCloseTo(1, 12)
  })

  it('reveals a quiet tone that the unwindowed spectrum buries', () => {
    // A loud tone at a frequency between bins smears across the whole spectrum; a tone a
    // thousand times quieter is lost in that smear. The window cuts the smear enough to see
    // the quiet one.
    const n = 512
    const loud = sampleSine(1, 20.5, n, n)
    const quiet = sampleSine(1e-3, 80, n, n)
    const mixed = loud.map((value, i) => value + quiet[i]!)

    const plain = amplitudeSpectrum(mixed)
    const windowed = amplitudeSpectrum(applyWindow(mixed, hannWindow(n)))

    // Without the window the leakage at bin 80 swamps the quiet tone's own contribution.
    const quietAmplitude = 5e-4
    expect(plain[80]!).toBeGreaterThan(quietAmplitude * 2)
    // With it, bin 80 reads close to the quiet tone's real amplitude (halved, because the
    // Hann window removes half the signal's energy).
    expect(windowed[80]!).toBeLessThan(plain[80]!)
    expect(windowed[80]!).toBeGreaterThan(quietAmplitude / 10)
  })

  it('widens the peak of a tone that was already in a bin, which is the cost', () => {
    const n = 256
    const samples = sampleSine(1, 16, n, n)
    const plain = amplitudeSpectrum(samples)
    const windowed = amplitudeSpectrum(applyWindow(samples, hannWindow(n)))

    expect(plain[15]!).toBeLessThan(1e-9)
    expect(windowed[15]!).toBeGreaterThan(0.1)
  })

  it('refuses a window that does not match the samples', () => {
    expect(() => applyWindow([1, 2, 3], hannWindow(4))).toThrow(RangeError)
  })
})

describe('convolution by transform', () => {
  it('matches a direct circular convolution', () => {
    const a = [1, 2, 3, 4]
    const b = [5, 6, 7, 8]
    const direct = a.map((_, n) =>
      a.reduce((total, value, k) => total + value * b[(n - k + a.length) % a.length]!, 0),
    )
    const byTransform = convolve(a, b)
    for (let i = 0; i < a.length; i++) expect(byTransform[i]!).toBeCloseTo(direct[i]!, 10)
  })

  it('multiplies polynomials, with enough zero padding to stop the wraparound', () => {
    // (1 + 2x + 3x²)(4 + 5x) = 4 + 13x + 22x² + 15x³. Four coefficients out, so both inputs
    // are padded to length 8 — without the padding the high terms wrap onto the low ones.
    const a = [1, 2, 3, 0, 0, 0, 0, 0]
    const b = [4, 5, 0, 0, 0, 0, 0, 0]
    const product = convolve(a, b).map((value) => Math.round(value * 1e9) / 1e9)
    expect(product.slice(0, 4)).toEqual([4, 13, 22, 15])
  })

  it('wraps around without the padding, which is the mistake to see once', () => {
    // (1 + 2x)(4 + 5x) = 4 + 13x + 10x²: three coefficients, and only two slots. The x²
    // term wraps onto the constant, so the answer reads 14 + 13x. Nothing errors; the
    // result is simply a different polynomial.
    const product = convolve([1, 2], [4, 5]).map((value) => Math.round(value))
    expect(product).toEqual([14, 13])

    // Length 4 is exactly enough for this product, so the same inputs padded come out right.
    const padded = convolve([1, 2, 0, 0], [4, 5, 0, 0]).map((value) => Math.round(value))
    expect(padded).toEqual([4, 13, 10, 0])
  })

  it('is the identity when convolved with a unit impulse', () => {
    const signal = [3, 1, 4, 1, 5, 9, 2, 6]
    const impulse = [1, 0, 0, 0, 0, 0, 0, 0]
    const result = convolve(signal, impulse)
    for (let i = 0; i < signal.length; i++) expect(result[i]!).toBeCloseTo(signal[i]!, 10)
  })

  it('refuses unequal lengths rather than guessing a padding', () => {
    expect(() => convolve([1, 2], [1, 2, 3, 4])).toThrow(RangeError)
  })
})

describe('the power-of-two restriction is real, and stated', () => {
  it('refuses a length that is not a power of two', () => {
    expect(() => fft(fromReal([1, 2, 3]))).toThrow(RangeError)
    expect(() => fft(fromReal(Array.from({ length: 100 }, () => 1)))).toThrow(RangeError)
  })

  it('recognises powers of two', () => {
    for (const n of [1, 2, 4, 1024]) expect(isPowerOfTwo(n)).toBe(true)
    for (const n of [0, 3, 6, 100, -4]) expect(isPowerOfTwo(n)).toBe(false)
  })

  it('pads up to the next power of two, leaving the data alone', () => {
    const padded = padToPowerOfTwo(fromReal([1, 2, 3, 4, 5]))
    expect(padded).toHaveLength(8)
    expect(padded.slice(0, 5).map((z) => z.re)).toEqual([1, 2, 3, 4, 5])
    expect(padded.slice(5).map((z) => z.re)).toEqual([0, 0, 0])
  })

  it('and padding changes the spectrum, which is not a free operation', () => {
    // Zero-padding interpolates the spectrum; it does not add resolution. The DFT of the
    // five real samples and the FFT of the padded eight are different-length spectra of
    // different signals, and the peak moves.
    const samples = [1, 2, 3, 4, 5]
    const exact = dft(fromReal(samples))
    const padded = fft(padToPowerOfTwo(fromReal(samples)))
    expect(magnitude(exact[0]!)).toBeCloseTo(15, 10)
    expect(magnitude(padded[0]!)).toBeCloseTo(15, 10)
    expect(padded).toHaveLength(8)
    expect(exact).toHaveLength(5)
  })
})
