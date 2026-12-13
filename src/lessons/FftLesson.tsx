import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  amplitudeSpectrum,
  applyWindow,
  dft,
  dominantFrequency,
  fft,
  fromReal,
  hannWindow,
  sampleSine,
} from '../numerics/fft'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'costHead'
  | 'cost1'
  | 'cost2'
  | 'costTitle'
  | 'costSubtitle'
  | 'axisSize'
  | 'axisOperations'
  | 'seriesDft'
  | 'seriesFft'
  | 'timingTable'
  | 'sizeColumn'
  | 'dftMs'
  | 'fftMs'
  | 'ratioColumn'
  | 'predictedColumn'
  | 'findingTiming'
  | 'findingTimingBody'
  | 'aliasHead'
  | 'alias1'
  | 'alias2'
  | 'aliasTable'
  | 'trueFrequency'
  | 'reportedFrequency'
  | 'verdictColumn'
  | 'correct'
  | 'aliased'
  | 'rounded'
  | 'findingAlias'
  | 'findingAliasBody'
  | 'leakHead'
  | 'leak1'
  | 'leak2'
  | 'toneLabel'
  | 'onBin'
  | 'offBin'
  | 'spectrumTitle'
  | 'spectrumSubtitle'
  | 'axisBin'
  | 'axisAmplitude'
  | 'seriesPlain'
  | 'seriesWindowed'
  | 'readoutPeak'
  | 'readoutWindowedPeak'
  | 'readoutSpread'
  | 'readoutTrue'
  | 'leak3'
  | 'windowHead'
  | 'window1'
  | 'window2'
  | 'findingWindowMean'
  | 'findingWindowMeanBody'
  | 'findingDynamic'
  | 'findingDynamicBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'התמרת פורייה המהירה היא האלגוריתם היחיד בשיעורים האלה שכולם מכירים בשמו, והיא גם זו שהכי קל להפעיל שגוי. הקושי אינו בתכנון שלה — הקושי הוא שהיא תמיד מחזירה תשובה, גם כשהתשובה היא על אות אחר לגמרי.',
    intro2:
      'שלושה דברים חייבים להיות ברורים לפני שמסתמכים על ספקטרום: כמה היא חוסכת, מה היא עושה לתדר שעובר את נייקוויסט, ומה קורה כשהתדר לא נופל בדיוק על אמצע בין.',
    costHead: 'מה בעצם נחסך',
    cost1:
      'ההגדרה דורשת, לכל אחד מ-n הפלטים, סכום על n הקלטים: n² פעולות. קולי־טוקי מבחין שהתמרה באורך n מתפרקת לשתי התמרות באורך n/2, ולכן העלות היא n·log₂n.',
    cost2:
      'היחס החזוי הוא n/log₂n, כלומר 102 ב-1024 נקודות ו-341 ב-4096. הטבלה הבאה נמדדה במכונה שלכם ברגע שנטען הדף, ושווה להשוות:',
    costTitle: 'מספר פעולות: הגדרה מול קולי־טוקי',
    costSubtitle:
      'שני הצירים לוגריתמיים. ההגדרה היא קו בשיפוע 2; ה-FFT הוא כמעט קו ישר בשיפוע 1, כי log₂n כמעט קבוע ביחס ל-n.',
    axisSize: 'אורך ההתמרה n',
    axisOperations: 'פעולות',
    seriesDft: 'הגדרה, n²',
    seriesFft: 'FFT, n·log₂n',
    timingTable: 'זמן שנמדד כאן, במכונה שלכם, עכשיו',
    sizeColumn: 'n',
    dftMs: 'הגדרה (מ״ש)',
    fftMs: 'FFT (מ״ש)',
    ratioColumn: 'יחס נמדד',
    predictedColumn: 'יחס חזוי',
    findingTiming: 'היחס הנמדד נמוך מהחזוי',
    findingTimingBody:
      'במכונה שמדדתי עליה, ב-4096 נקודות היחס החזוי היה 341 והנמדד 70. ספירת פעולות היא לא זמן ריצה: ל-FFT יש גישות זיכרון לא מקומיות, הקצאות וקוד שמסתעף, ולכל אלה אין ייצוג ב-n·log₂n. הכיוון נכון והסדר נכון; המספר המדויק לא.',
    aliasHead: 'נייקוויסט: תדר שכבר אינו קיים',
    alias1:
      'אות שנדגם בקצב R לא יכול לייצג תדר מעל R/2. תדר גבוה מזה אינו נעלם ואינו מסומן כשגוי — הוא מופיע כתדר אחר, נמוך, שנראה לגיטימי לחלוטין.',
    alias2: 'קצב הדגימה כאן הוא 1024, כלומר נייקוויסט 512, ו-128 דגימות:',
    aliasTable: 'מה ה-FFT מדווח על סינוס בתדר נתון',
    trueFrequency: 'התדר האמיתי',
    reportedFrequency: 'מה שדווח',
    verdictColumn: 'מה קרה',
    correct: 'נכון',
    aliased: 'קיפול (aliasing)',
    rounded: 'עוגל לבין הקרוב',
    findingAlias: 'הקיפול אינו נראה כמו שגיאה',
    findingAliasBody:
      'סינוס ב-896 הרץ מדווח כ-128 הרץ, ובדיוק באותה אמפליטודה. סינוס ב-1000 הרץ מדווח כ-24 הרץ. אין דגל, אין אזהרה, ואין שום דרך להבדיל בין השניים מתוך הדגימות — ההבדל נמחק בדגימה עצמה, לא ב-FFT. מכאן שמסנן אנטי־אליאסינג הוא חלק מהמדידה, לא שיפור שלה.',
    leakHead: 'דליפה: כשהתדר לא נופל על בין',
    leak1:
      'ה-FFT מניח שהחלון שקיבל הוא מחזור שלם. כשהתדר נופל בדיוק על k·R/n ההנחה נכונה, והאנרגיה מתרכזת בבין אחד. כשהוא נופל באמצע בין, הקצה של החלון אינו ממשיך את תחילתו, והקפיצה הזאת מתפרשת כתוכן בכל התדרים.',
    leak2: 'אותו אות, פעם על בין ופעם באמצע בין. רוחב הבין כאן הוא 15.625 הרץ:',
    toneLabel: 'התדר',
    onBin: 'על בין (46.875)',
    offBin: 'באמצע בין (54.688)',
    spectrumTitle: 'ספקטרום האמפליטודה, עם חלון האן ובלעדיו',
    spectrumSubtitle:
      'האמפליטודה האמיתית של הסינוס היא 1, ולכן הקריאה הנכונה בבין שלו היא 0.5. חלון האן מכפיל את כל הספקטרום ב-0.492 — זה מתוקן בקלות — ובתמורה מצמיד את הדליפה.',
    axisBin: 'מספר בין',
    axisAmplitude: 'אמפליטודה',
    seriesPlain: 'בלי חלון',
    seriesWindowed: 'עם חלון האן',
    readoutPeak: 'הפסגה, בלי חלון',
    readoutWindowedPeak: 'הפסגה, עם חלון',
    readoutSpread: 'בינים מעל 0.01, בלי חלון',
    readoutTrue: 'הקריאה הנכונה',
    leak3:
      'על בין: בין אחד מעל 0.01, והפסגה היא 0.5000 בדיוק. באמצע בין: שנים־עשר בינים מעל 0.01, והפסגה היא 0.3419 — טעות של 32% באמפליטודה של אות שלם ונקי.',
    windowHead: 'מה חלון קונה ומה הוא עולה',
    window1:
      'חלון האן מכפיל את הדגימות בקוסינוס מורם, כך ששני הקצוות הולכים לאפס ואין יותר קפיצה. הדליפה הרחוקה צונחת; רוחב הפסגה גדל מבין אחד לשלושה.',
    window2:
      'זה הסחר־חליפין היחיד שיש: רזולוציית תדר מול טווח דינמי. אין חלון ששומר על שניהם, וזאת גם הסיבה שקיימות עשרות משפחות של חלונות ולא אחת.',
    findingWindowMean: 'הממוצע של חלון האן אינו חצי',
    findingWindowMeanBody:
      'הנוסחה 0.5·(1 − cos(2πi/(n−1))) מדגימה את החלון בקצה הסגור, ולכן הממוצע שלה הוא (n−1)/2n ולא ½. ל-n = 64 יצא 0.4921875, שזה בדיוק (n−1)/2n. בניתי בדיקה שציפתה ל-0.5 והיא נכשלה — התיקון היה בבדיקה, לא בחלון.',
    findingDynamic: 'הדליפה מסתירה אות אמיתי',
    findingDynamicBody:
      'הוספתי טון חלש פי 100 (אמפליטודה 0.01, כלומר קריאה נכונה של 0.005) בבין 10, רחוק מהטון החזק שנמצא באמצע בין. בלי חלון הבין הזה קורא 0.01453 — פי שלושה מהערך הנכון, כי מה שיושב שם הוא הדליפה של הטון החזק ולא הטון החלש. עם חלון הוא קורא 0.00240, מול 0.00246 שהוא הערך הנכון כפול הגיין של החלון. פער של 2%.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'ה-FFT מחשב מה שביקשתם בדיוק מושלם. השאלות הן אם הדגימה שמרה את התדר שחיפשתם (נייקוויסט), אם החלון שבחרתם מכיל מחזור שלם (דליפה), ואם האמפליטודה שאתם קוראים היא של האות או של השכן שלו. שלושתן נמצאות לפני ההתמרה, לא בתוכה.',
  },
  en: {
    intro1:
      'The fast Fourier transform is the one algorithm in these lessons everybody knows by name, and the one it is easiest to misuse. The difficulty is not in its design — it is that it always returns an answer, even when the answer is about a quite different signal.',
    intro2:
      'Three things have to be clear before trusting a spectrum: how much it actually saves, what it does with a frequency past Nyquist, and what happens when a frequency does not land exactly on a bin centre.',
    costHead: 'What is actually saved',
    cost1:
      'The definition asks, for each of n outputs, a sum over n inputs: n² operations. Cooley–Tukey notices that a transform of length n splits into two transforms of length n/2, which makes the cost n·log₂n.',
    cost2:
      'The predicted ratio is n/log₂n: 102 at 1024 points and 341 at 4096. The table below was measured on your own machine when this page loaded, and is worth comparing against it:',
    costTitle: 'Operation count: the definition against Cooley–Tukey',
    costSubtitle:
      'Both axes logarithmic. The definition is a line of slope 2; the FFT is nearly a straight line of slope 1, because log₂n is nearly constant beside n.',
    axisSize: 'Transform length n',
    axisOperations: 'Operations',
    seriesDft: 'Definition, n²',
    seriesFft: 'FFT, n·log₂n',
    timingTable: 'Time measured here, on your machine, now',
    sizeColumn: 'n',
    dftMs: 'Definition (ms)',
    fftMs: 'FFT (ms)',
    ratioColumn: 'Measured ratio',
    predictedColumn: 'Predicted ratio',
    findingTiming: 'The measured ratio falls short of the predicted one',
    findingTimingBody:
      'On the machine I measured on, at 4096 points the predicted ratio was 341 and the measured one 70. An operation count is not a running time: the FFT has non-local memory access, allocations and branching code, and none of those appear in n·log₂n. The direction is right and the order is right; the exact number is not.',
    aliasHead: 'Nyquist: a frequency that no longer exists',
    alias1:
      'A signal sampled at rate R cannot represent a frequency above R/2. A higher frequency does not vanish and is not flagged as wrong — it appears as a different, lower frequency that looks entirely legitimate.',
    alias2: 'The sample rate here is 1024, so Nyquist is 512, over 128 samples:',
    aliasTable: 'What the FFT reports for a sine at a given frequency',
    trueFrequency: 'True frequency',
    reportedFrequency: 'Reported',
    verdictColumn: 'What happened',
    correct: 'Correct',
    aliased: 'Aliased',
    rounded: 'Rounded to the nearest bin',
    findingAlias: 'Aliasing does not look like an error',
    findingAliasBody:
      'A sine at 896 Hz is reported as 128 Hz, at exactly the same amplitude. A sine at 1000 Hz is reported as 24 Hz. No flag, no warning, and no way to tell the two apart from the samples — the difference was destroyed by the sampling, not by the FFT. Which is why an anti-aliasing filter is part of the measurement rather than an improvement to it.',
    leakHead: 'Leakage: when the frequency misses the bin',
    leak1:
      'The FFT assumes the window it was handed is a whole number of cycles. When the frequency lands exactly on k·R/n that assumption holds and the energy concentrates in one bin. When it lands between bins, the end of the window does not continue its beginning, and that discontinuity is read as content at every frequency.',
    leak2: 'The same signal, once on a bin and once between bins. The bin width here is 15.625 Hz:',
    toneLabel: 'Frequency',
    onBin: 'On a bin (46.875)',
    offBin: 'Between bins (54.688)',
    spectrumTitle: 'The amplitude spectrum, with and without a Hann window',
    spectrumSubtitle:
      'The sine’s true amplitude is 1, so the correct reading in its bin is 0.5. A Hann window scales the whole spectrum by 0.492 — easily corrected — and in exchange pins the leakage down.',
    axisBin: 'Bin',
    axisAmplitude: 'Amplitude',
    seriesPlain: 'No window',
    seriesWindowed: 'Hann window',
    readoutPeak: 'Peak, no window',
    readoutWindowedPeak: 'Peak, windowed',
    readoutSpread: 'Bins above 0.01, no window',
    readoutTrue: 'The correct reading',
    leak3:
      'On a bin: one bin above 0.01, and the peak reads exactly 0.5000. Between bins: twelve bins above 0.01, and the peak reads 0.3419 — a 32% amplitude error on a clean, complete signal.',
    windowHead: 'What a window buys and what it costs',
    window1:
      'A Hann window multiplies the samples by a raised cosine, so both ends go to zero and there is no discontinuity left. Distant leakage collapses; the peak widens from one bin to three.',
    window2:
      'That is the only trade on offer: frequency resolution against dynamic range. No window keeps both, which is also why there are dozens of window families rather than one.',
    findingWindowMean: 'A Hann window’s mean is not a half',
    findingWindowMeanBody:
      'The formula 0.5·(1 − cos(2πi/(n−1))) samples the window at the closed end, so its mean is (n−1)/2n rather than ½. For n = 64 it came out at 0.4921875, which is exactly (n−1)/2n. I wrote a test that expected 0.5 and it failed — the correction belonged in the test, not the window.',
    findingDynamic: 'Leakage hides a real signal',
    findingDynamicBody:
      'I added a tone a hundred times weaker (amplitude 0.01, so a correct reading of 0.005) in bin 10, far from the strong tone sitting between bins. Without a window that bin reads 0.01453 — three times the right value, because what sits there is the strong tone’s leakage rather than the weak tone. With a window it reads 0.00240 against a correct 0.00246, the true value times the window’s gain. A 2% gap.',
    closeHead: 'What to take from this',
    close1:
      'The FFT computes what you asked for to perfect accuracy. The questions are whether the sampling preserved the frequency you were looking for (Nyquist), whether the window you chose holds a whole number of cycles (leakage), and whether the amplitude you are reading belongs to your signal or to its neighbour. All three live before the transform, not inside it.',
  },
}

const SIZES = [64, 256, 1024, 4096, 16384, 65536]
const TIMED = [128, 256, 512, 1024]

const RATE = 1024
const SAMPLES = 128
const ALIAS_CASES = [128, 256, 500, 512, 600, 896, 1000]

const LEAK_RATE = 1000
const LEAK_SAMPLES = 64
const BIN_WIDTH = LEAK_RATE / LEAK_SAMPLES

/** Time one transform of each kind. Measured on the reader's own machine, which is the point. */
function timeTransforms(n: number) {
  const input = fromReal(Array.from({ length: n }, (_, i) => Math.sin(i / 3) + Math.sin(i)))
  // One untimed call each, so the measurement is of warm code rather than of the JIT.
  dft(input)
  fft(input)
  const a = performance.now()
  dft(input)
  const b = performance.now()
  fft(input)
  const c = performance.now()
  return { n, slow: b - a, quick: c - b }
}

export default function FftLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [tone, setTone] = useState('off')

  const costSeries: Series[] = useMemo(
    () => [
      { name: copy.seriesDft, slot: 0, points: SIZES.map((n) => ({ x: n, y: n * n })) },
      {
        name: copy.seriesFft,
        slot: 1,
        points: SIZES.map((n) => ({ x: n, y: n * Math.log2(n) })),
      },
    ],
    [copy],
  )

  const timings = useMemo(() => TIMED.map(timeTransforms), [])

  const aliasing = useMemo(
    () =>
      ALIAS_CASES.map((frequency) => {
        const reported = dominantFrequency(sampleSine(1, frequency, RATE, SAMPLES), RATE)
        const verdict =
          frequency > RATE / 2
            ? copy.aliased
            : Math.abs(reported - frequency) < 1e-9
              ? copy.correct
              : copy.rounded
        return { frequency, reported, verdict }
      }),
    [copy],
  )

  const leak = useMemo(() => {
    const frequency = tone === 'on' ? BIN_WIDTH * 3 : BIN_WIDTH * 3.5
    const samples = sampleSine(1, frequency, LEAK_RATE, LEAK_SAMPLES)
    const window = hannWindow(LEAK_SAMPLES)
    const plain = amplitudeSpectrum(samples)
    const windowed = amplitudeSpectrum(applyWindow(samples, window))
    const gain = window.reduce((total, value) => total + value, 0) / LEAK_SAMPLES
    return {
      frequency,
      plain,
      windowed,
      gain,
      spread: plain.filter((value) => value > 0.01).length,
    }
  }, [tone])

  const spectrumSeries: Series[] = [
    {
      name: copy.seriesPlain,
      slot: 0,
      points: leak.plain.map((value, bin) => ({ x: bin, y: value })),
    },
    {
      name: copy.seriesWindowed,
      slot: 1,
      points: leak.windowed.map((value, bin) => ({ x: bin, y: value })),
    },
  ]

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.costHead}</h2>
      <p>{copy.cost1}</p>

      <LineChart
        title={copy.costTitle}
        subtitle={copy.costSubtitle}
        series={costSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisSize}
        yLabel={copy.axisOperations}
        locale={locale}
        labels={labels}
      />

      <p>{copy.cost2}</p>

      <DataTable
        caption={copy.timingTable}
        head={[copy.sizeColumn, copy.dftMs, copy.fftMs, copy.ratioColumn, copy.predictedColumn]}
        rows={timings.map((row) => ({
          key: String(row.n),
          cells: [
            row.n,
            row.slow.toFixed(1),
            row.quick.toFixed(2),
            row.quick > 0 ? formatValue(row.slow / row.quick, 3, locale) : '—',
            formatValue(row.n / Math.log2(row.n), 3, locale),
          ],
          numeric: [true, true, true, true, true],
        }))}
      />

      <Finding title={copy.findingTiming}>
        <p>{copy.findingTimingBody}</p>
      </Finding>

      <h2>{copy.aliasHead}</h2>
      <p>{copy.alias1}</p>
      <p>{copy.alias2}</p>

      <DataTable
        caption={copy.aliasTable}
        head={[copy.trueFrequency, copy.reportedFrequency, copy.verdictColumn]}
        rows={aliasing.map((row) => ({
          key: String(row.frequency),
          cells: [
            row.frequency,
            <Mono key="r">{formatValue(row.reported, 6, locale)}</Mono>,
            row.verdict,
          ],
          numeric: [true, true, false],
        }))}
      />

      <Finding title={copy.findingAlias}>
        <p>{copy.findingAliasBody}</p>
      </Finding>

      <h2>{copy.leakHead}</h2>
      <p>{copy.leak1}</p>
      <p>{copy.leak2}</p>

      <Controls>
        <Choices
          label={copy.toneLabel}
          value={tone}
          options={[
            { value: 'on', label: copy.onBin },
            { value: 'off', label: copy.offBin },
          ]}
          onChange={setTone}
        />
      </Controls>

      <LineChart
        title={copy.spectrumTitle}
        subtitle={copy.spectrumSubtitle}
        series={spectrumSeries}
        xLabel={copy.axisBin}
        yLabel={copy.axisAmplitude}
        includeZero
        locale={locale}
        labels={labels}
      />

      <Readouts>
        <Readout label={copy.readoutPeak} value={formatValue(Math.max(...leak.plain), 4, locale)} />
        <Readout
          label={copy.readoutWindowedPeak}
          value={formatValue(Math.max(...leak.windowed), 4, locale)}
          note={`÷ ${formatValue(leak.gain, 4, locale)}`}
        />
        <Readout label={copy.readoutSpread} value={leak.spread} />
        <Readout label={copy.readoutTrue} value="0.5" />
      </Readouts>

      <p>{copy.leak3}</p>

      <h2>{copy.windowHead}</h2>
      <p>{copy.window1}</p>
      <p>{copy.window2}</p>

      <Finding title={copy.findingWindowMean}>
        <p>{copy.findingWindowMeanBody}</p>
        <p>
          <Mono>{`(n − 1) / 2n = ${((LEAK_SAMPLES - 1) / (2 * LEAK_SAMPLES)).toFixed(7)}`}</Mono>
        </p>
      </Finding>

      <Finding title={copy.findingDynamic}>
        <p>{copy.findingDynamicBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
