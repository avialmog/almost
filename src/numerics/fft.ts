/**
 * The discrete Fourier transform, and the algorithm that made it usable.
 *
 * The transform itself is an old idea and a short formula. The fast Fourier transform is an
 * observation about that formula — that the sum over n points splits into two sums over n/2
 * points sharing most of their work — and it changes the cost from n² to n log n. At n = a
 * million that is a factor of fifty thousand: the difference between a minute and a few
 * milliseconds, which is why signal processing, audio, image compression and large-integer
 * arithmetic all look the way they do.
 *
 * The module keeps the slow version too. Not for use, but because the only convincing evidence
 * that a fast algorithm is correct is that it agrees with the obvious one.
 */

/** A complex number. Plain objects rather than interleaved arrays: readability over speed. */
export interface Complex {
  re: number
  im: number
}

export function complex(re: number, im = 0): Complex {
  return { re, im }
}

export function magnitude(z: Complex): number {
  return Math.hypot(z.re, z.im)
}

export function phase(z: Complex): number {
  return Math.atan2(z.im, z.re)
}

function multiplyComplex(a: Complex, b: Complex): Complex {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }
}

/** Lift real samples into the complex plane. */
export function fromReal(samples: readonly number[]): Complex[] {
  return samples.map((value) => complex(value))
}

export function toReal(spectrum: readonly Complex[]): number[] {
  return spectrum.map((z) => z.re)
}

/**
 * The transform by its definition: for each output, sum over every input.
 *
 * n² multiplications, and here as the reference implementation. Its other use is as the thing
 * the FFT's restriction to powers of two is measured against — the DFT works for any n at all.
 */
export function dft(input: readonly Complex[]): Complex[] {
  const n = input.length
  const out: Complex[] = []
  for (let k = 0; k < n; k++) {
    let re = 0
    let im = 0
    for (let j = 0; j < n; j++) {
      const angle = (-2 * Math.PI * k * j) / n
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      re += input[j]!.re * cos - input[j]!.im * sin
      im += input[j]!.re * sin + input[j]!.im * cos
    }
    out.push({ re, im })
  }
  return out
}

/** True when n is a power of two, which the radix-2 FFT below requires. */
export function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0
}

/** Pad with zeros up to the next power of two. */
export function padToPowerOfTwo(input: readonly Complex[]): Complex[] {
  let size = 1
  while (size < input.length) size *= 2
  const out = input.map((z) => ({ ...z }))
  while (out.length < size) out.push(complex(0))
  return out
}

/**
 * Radix-2 Cooley–Tukey FFT, iterative and in place.
 *
 * Two ideas, in this order. First, split the sum by the parity of the input index: the even
 * and odd halves are each a transform of half the length, and the full answer is the two of
 * them combined with one multiplication per output. Recursing gives log n levels of n work.
 *
 * Second — the part that makes it fast rather than merely clever — reorder the input by
 * reversing the bits of each index. After that permutation the recursion's pairs are adjacent,
 * so the whole thing becomes three nested loops over one array with no recursion and no
 * allocation. That is the version below, and the bit-reversal loop is the part that looks like
 * a trick and is really just the recursion's leaf order written down in advance.
 *
 * Restricted to powers of two, which is a real restriction: mixed-radix and Bluestein
 * algorithms handle other lengths, and are longer than this whole module.
 */
export function fft(input: readonly Complex[]): Complex[] {
  const n = input.length
  if (!isPowerOfTwo(n)) {
    throw new RangeError(`the radix-2 FFT needs a power-of-two length, got ${n}`)
  }
  const out = input.map((z) => ({ ...z }))

  // Bit-reversal permutation.
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) [out[i], out[j]] = [out[j]!, out[i]!]
  }

  // The butterflies, one block size at a time.
  for (let length = 2; length <= n; length *= 2) {
    const angle = (-2 * Math.PI) / length
    for (let start = 0; start < n; start += length) {
      for (let k = 0; k < length / 2; k++) {
        // Recomputing the twiddle factor from the angle each time, rather than by repeated
        // multiplication. Repeated multiplication is faster and accumulates error over the
        // whole block; a library caches a precomputed table, which is both fast and exact.
        const twiddle = { re: Math.cos(angle * k), im: Math.sin(angle * k) }
        const a = out[start + k]!
        const b = multiplyComplex(twiddle, out[start + k + length / 2]!)
        out[start + k] = { re: a.re + b.re, im: a.im + b.im }
        out[start + k + length / 2] = { re: a.re - b.re, im: a.im - b.im }
      }
    }
  }
  return out
}

/**
 * The inverse transform.
 *
 * Conjugate, transform, conjugate, divide by n. Worth knowing as an identity rather than a
 * separate algorithm: the inverse needs no new code, which is a hint about how symmetric the
 * transform is.
 */
export function inverseFft(spectrum: readonly Complex[]): Complex[] {
  const conjugated = spectrum.map((z) => complex(z.re, -z.im))
  const transformed = fft(conjugated)
  return transformed.map((z) => complex(z.re / spectrum.length, -z.im / spectrum.length))
}

/**
 * The frequency, in cycles per unit of the sample spacing, that each output bin measures.
 *
 * The second half of the spectrum represents negative frequencies, which catches everyone
 * once. Bin k for k > n/2 is the frequency k - n, not k.
 */
export function frequencies(n: number, sampleRate = 1): number[] {
  return Array.from({ length: n }, (_, k) => ((k <= n / 2 ? k : k - n) * sampleRate) / n)
}

/**
 * The power at each frequency, scaled so a sine of amplitude A reads A/2 in its own bin.
 *
 * Only the first half is returned: for real input the spectrum is symmetric, so the second
 * half carries no new information. Forgetting that is why spectra are sometimes reported at
 * half the amplitude they should be.
 */
export function amplitudeSpectrum(samples: readonly number[]): number[] {
  const spectrum = fft(fromReal(samples))
  const half = Math.floor(samples.length / 2) + 1
  return spectrum.slice(0, half).map((z) => magnitude(z) / samples.length)
}

/**
 * The bin with the most energy, ignoring the constant term.
 *
 * The lesson attached to this: the answer is a bin index, so the frequency resolution is the
 * sample rate divided by the number of samples, and no amount of arithmetic sharpens it. A
 * tone between two bins appears in both, which is the leakage a window function manages.
 */
export function dominantFrequency(samples: readonly number[], sampleRate = 1): number {
  const spectrum = amplitudeSpectrum(samples)
  let best = 1
  for (let k = 1; k < spectrum.length; k++) {
    if (spectrum[k]! > spectrum[best]!) best = k
  }
  return (best * sampleRate) / samples.length
}

/**
 * Circular convolution via the transform: the convolution theorem, made concrete.
 *
 * Convolution in one domain is multiplication in the other, so a convolution of length n costs
 * n log n instead of n². This is the engine under polynomial multiplication, big-integer
 * multiplication, image blurring and much of audio processing — all the same operation.
 */
export function convolve(a: readonly number[], b: readonly number[]): number[] {
  if (a.length !== b.length) throw new RangeError('circular convolution needs equal lengths')
  const spectrumA = fft(fromReal(a))
  const spectrumB = fft(fromReal(b))
  const product = spectrumA.map((z, i) => multiplyComplex(z, spectrumB[i]!))
  return inverseFft(product).map((z) => z.re)
}

/**
 * A Hann window: a raised cosine that tapers the ends of a sample block to zero.
 *
 * Without one, a block of samples is implicitly a periodic signal with a discontinuity where
 * the end meets the beginning, and a discontinuity has energy at every frequency — which
 * smears across the spectrum and can bury a weak tone next to a strong one. The window trades
 * a slightly wider main peak for far less smearing, and the test suite shows a quiet tone that
 * is invisible without it.
 */
export function hannWindow(n: number): number[] {
  if (n < 2) throw new RangeError('a window needs at least two samples')
  return Array.from({ length: n }, (_, i) => 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1))))
}

export function applyWindow(samples: readonly number[], window: readonly number[]): number[] {
  if (samples.length !== window.length) throw new RangeError('the window must match the samples')
  return samples.map((value, i) => value * window[i]!)
}

/**
 * Sample a sine wave: amplitude, frequency in cycles per second, at a given sample rate.
 *
 * Here because aliasing needs a demonstration and a demonstration needs a signal. Sampling a
 * continuous wave at discrete instants cannot distinguish a frequency f from f plus any
 * multiple of the sample rate — so a tone above half the sample rate does not merely degrade,
 * it reappears as a *different, lower* tone, indistinguishable from a real one. That threshold
 * is the Nyquist frequency, and the test suite shows a 900 Hz tone becoming 100 Hz.
 */
export function sampleSine(
  amplitude: number,
  frequency: number,
  sampleRate: number,
  count: number,
  phaseOffset = 0,
): number[] {
  return Array.from(
    { length: count },
    (_, i) => amplitude * Math.sin((2 * Math.PI * frequency * i) / sampleRate + phaseOffset),
  )
}
