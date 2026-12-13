import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  annualisedReturn,
  arithmeticMean,
  averageSpeed,
  averageSpeedEqualDistance,
  averageSpeedEqualTime,
  compoundAnnualGrowthRate,
  compoundAnnualGrowthRateDirect,
  geometricMean,
  geometricMeanDirect,
  harmonicMean,
  realisedReturn,
  volatilityDrag,
} from '../numerics/means'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'threeHead'
  | 'three1'
  | 'threeTable'
  | 'sampleColumn'
  | 'hmColumn'
  | 'gmColumn'
  | 'amColumn'
  | 'ratioColumn'
  | 'three2'
  | 'findingSpread'
  | 'findingSpreadBody'
  | 'logHead'
  | 'log1'
  | 'logTable'
  | 'caseColumn'
  | 'directColumn'
  | 'viaLogColumn'
  | 'log2'
  | 'findingUnderflow'
  | 'findingUnderflowBody'
  | 'returnHead'
  | 'return1'
  | 'swingLabel'
  | 'readoutArithmetic'
  | 'readoutRealised'
  | 'readoutAnnualised'
  | 'readoutDrag'
  | 'return2'
  | 'dragTitle'
  | 'dragSubtitle'
  | 'axisAmplitude'
  | 'axisDrag'
  | 'seriesDrag'
  | 'seriesEstimate'
  | 'findingDrag'
  | 'findingDragBody'
  | 'cycleHead'
  | 'cycle1'
  | 'cycleTable'
  | 'yearColumn'
  | 'returnColumn'
  | 'valueColumn'
  | 'cycle2'
  | 'speedHead'
  | 'speed1'
  | 'speedTable'
  | 'journeyColumn'
  | 'answerColumn'
  | 'meanColumn'
  | 'speed2'
  | 'findingLap'
  | 'findingLapBody'
  | 'lapTitle'
  | 'lapSubtitle'
  | 'axisSecond'
  | 'axisAverage'
  | 'seriesAverage'
  | 'seriesTarget'
  | 'cagrHead'
  | 'cagr1'
  | 'cagrTable'
  | 'growthColumn'
  | 'log1pColumn'
  | 'relativeColumn'
  | 'cagr2'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      '"ממוצע" אינו פעולה אחת. הממוצע החשבוני עונה על *איזה סכום היה נותן את אותו סך*; הגיאומטרי על *איזה שיעור היה נותן את אותה מכפלה*; וההרמוני על *איזה קצב היה לוקח את אותו זמן*. שימוש באחד במקום באחר אינו בעיה של דיוק, ושום זהירות בנקודה צפה אינה נוגעת בו.',
    intro2:
      'ואי-השוויון HM ≤ GM ≤ AM מתקיים לכל נתונים חיוביים, עם שוויון רק כשכל הערכים זהים. לכן הליכה אוטומטית לממוצע החשבוני אינה מייצרת שגיאה אקראית — היא מייצרת הערכת-יתר, בכל פעם, בגודל שגדל עם הפיזור.',
    threeHead: 'שלושת הממוצעים',
    three1: 'אותן דגימות, שלושה ממוצעים, והיחס בין הקיצוני לאמצעי:',
    threeTable: 'HM, GM ו-AM על חמש דגימות',
    sampleColumn: 'הדגימה',
    hmColumn: 'הרמוני',
    gmColumn: 'גיאומטרי',
    amColumn: 'חשבוני',
    ratioColumn: 'AM/GM',
    three2:
      'שורת [1, 10, 100] היא הממצא: הממוצע החשבוני הוא 37 מול ממוצע גיאומטרי של 10 — לא כמה אחוזים, פי 3.7.',
    findingSpread: 'הפער נובע מהפיזור, לא מהסדר גודל',
    findingSpreadBody:
      'שני ערכים במרחק סדר גודל ושני ערכים במרחק אחד, באותו קנה מידה. [1, 10, 100] נותן יחס 3.7; [100, 101] נותן 1.000012. הסדר גודל של הנתונים אינו קשור לעניין — רק הפיזור שלהם. וזה אומר שאי אפשר לדעת אם הממוצע החשבוני בטוח בלי להסתכל על הפיזור, כלומר אי אפשר לדעת זאת מהממוצע עצמו.',
    logHead: 'המכפלה שעולה על גדותיה',
    log1:
      'הממוצע הגיאומטרי הוא השורש ה-n-י של המכפלה — וחישובו דרך לוגריתמים אינו אופטימיזציה. מכפלה של מאה תשואות יומיות סביב 1 תקינה; מכפלה של מאתיים ערכים גדולים עולה על 10³⁰⁸, ומכפלה של מאתיים ערכים קטנים שוקעת לאפס.',
    logTable: 'אותו ממוצע גיאומטרי בשתי דרכים',
    caseColumn: 'המקרה',
    directColumn: 'מכפלה ישירה',
    viaLogColumn: 'דרך לוגריתמים',
    log2:
      'שורת הערכים הקטנים היא הגרועה, כי היא אינה נראית ככישלון: תשואה ממוצעת של ‎−100% בדיוק, מדווחת בלי שגיאה ובלי אזהרה.',
    findingUnderflow: 'אינסוף נתפס. אפס לא',
    findingUnderflowBody:
      'Infinity בפלט מעורר חשד מיד. אפס נראה כמו תשובה. ולכן מבין שני כיווני הגלישה, השקיעה לאפס היא המסוכנת יותר — ובשני המקרים הצורה הלוגריתמית מחזירה את התשובה הנכונה בלי שום טיפול מיוחד, כי היא לא יוצרת את המכפלה מלכתחילה.',
    returnHead: 'התשואה שבעלון והתשואה שבכיס',
    return1:
      'המקרה הברור ביותר באוסף. עלייה של 50% ואז ירידה של 50%: התשואה החשבונית הממוצעת היא אפס בדיוק, ולמשקיע יש בדיוק שלושה רבעים מכספו.',
    swingLabel: 'משרעת התנודה (%)',
    readoutArithmetic: 'ממוצע חשבוני',
    readoutRealised: 'מה שהתקבל בפועל',
    readoutAnnualised: 'תשואה שנתית מתואמת',
    readoutDrag: 'גרר התנודתיות',
    return2:
      'הפער בין שתי השורות הראשונות נקרא בתעשייה volatility drag. בקירוב מסדר שני הוא σ²/2, ולכן הוא גדל עם ריבוע התנודתיות.',
    dragTitle: 'הגרר מול משרעת התנודה',
    dragSubtitle:
      'הקו המקוקו הוא הקירוב σ²/2. במשרעות קטנות שני הקווים חופפים; ב-50% הקירוב 0.125 רחוק ב-7% מהגרר האמיתי 0.134.',
    axisAmplitude: 'משרעת',
    axisDrag: 'גרר',
    seriesDrag: 'הגרר הנמדד',
    seriesEstimate: 'הקירוב σ²/2',
    findingDrag: 'כלל האצבע טוב בדיוק היכן שהוא מיותר',
    findingDragBody:
      'מדדתי את הקירוב בארבע משרעות. ב-±1% הוא מסכים עם הגרר עד שמונה מקומות עשרוניים. ב-±50% הוא שוגה ב-7%. כלומר σ²/2 מדויק בדיוק בתחום שבו הגרר קטן מכדי שמישהו ישים לב אליו, ומתחיל לשקר בדיוק כשהגרר נעשה חשוב. זה כלל אצבע טוב, ובאופן הפוך ממה שנדמה.',
    cycleHead: 'שנתיים גאות ושנתיים שפל',
    cycle1:
      '‎+80%, ‎+80%, ‎−60%, ‎−60%. הממוצע החשבוני הוא ‎+10% לשנה. הכסף ירד ב-48.2%.',
    cycleTable: 'ארבע שנים, שקל אחד',
    yearColumn: 'שנה',
    returnColumn: 'תשואה',
    valueColumn: 'השווי',
    cycle2:
      'וכששתי התשואות זהות, שני הממוצעים שווים בדיוק. זה גם המקרה היחיד שבו ציטוט תשואה ממוצעת הוא ישר.',
    speedHead: 'מהירות ממוצעת',
    speed1:
      '60 קמ"ש לשם ו-30 חזרה. שתי התשובות נכונות; הן עונות על שאלות שונות, ורק אחת מהן היא השאלה שמישהו שואל.',
    speedTable: 'אותה נסיעה, שלוש שאלות',
    journeyColumn: 'הנסיעה',
    answerColumn: 'התשובה',
    meanColumn: 'איזה ממוצע',
    speed2:
      'וכששתי הרגליים אינן שוות לא במרחק ולא בזמן, שניהם שגויים: 60 ק"מ ב-60 ו-120 ק"מ ב-30 הם 36 קמ"ש. סך מרחק חלקי סך זמן הוא הגרסה בלי הנחות, והיא היחידה בלי יוצאי דופן.',
    findingLap: 'ההקפה השנייה אינה יכולה להציל את הראשונה, בשום מהירות',
    findingLapBody:
      'החידה הקלאסית, כגבול. הקפה אחת ב-30 קמ"ש, ורוצים ממוצע 60 על שתי הקפות: ההקפה הראשונה כבר צרכה את כל תקציב הזמן. במהירות 10⁹ הממוצע הוא 59.9999982 וב-10¹⁵ הוא 59.9999999999982. הוא שואף ל-60 ולעולם אינו מגיע — ככה "בלתי אפשרי" נראה כשמחשבים אותו במקום להתווכח עליו.',
    lapTitle: 'הממוצע מול מהירות ההקפה השנייה',
    lapSubtitle:
      'שני הצירים: x לוגריתמי. הקו המקוקו הוא היעד, 60. העקומה מתקרבת אליו אסימפטוטית ואינה נוגעת בו.',
    axisSecond: 'מהירות ההקפה השנייה',
    axisAverage: 'ממוצע',
    seriesAverage: 'הממוצע שהושג',
    seriesTarget: 'היעד (60)',
    cagrHead: 'שיעור צמיחה, והחילוק שקורה מוקדם מדי',
    cagr1:
      '1e9 שצומח ל-1e9 + 1 הוא צמיחה של 1e-9 בדיוק. הצורה הישירה מחשבת תחילה end/start, שמתעגל, ומדווחת 1.0000000827e-9 — שגוי בספרה השמינית עוד לפני שלוקחים את החזקה.',
    cagrTable: 'אותו שיעור צמיחה בשתי דרכים',
    growthColumn: 'הצמיחה',
    log1pColumn: 'דרך log1p',
    relativeColumn: 'שגיאה יחסית של הישיר',
    cagr2:
      'ב-1e12 הצורה הישירה שוגה ב-8.9e-5 יחסית, וב-1e15 ב-11 אחוזים. על 100 שצומח ל-200 בעשר שנים שתי הצורות מסכימות עד הספרה ה-16.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'ההבדל בין שני חצאי הדף הזה שווה שימת לב. בחציו השני — הגלישה, החילוק המוקדם — הבעיה היא בנקודה הצפה והתיקון הוא בקוד. בחציו הראשון — הממוצע הלא נכון, הגרר, המהירות — החשבון מדויק לחלוטין והשגיאה היא בשאלה. השנייה גדולה בהרבה, היא אינה מתגלה בשום מבחן נומרי, ואין לה ספרייה.',
  },
  en: {
    intro1:
      '"Average" is not one operation. The arithmetic mean answers *what total would give the same sum*; the geometric mean answers *what rate would give the same product*; the harmonic mean answers *what rate would take the same time*. Using one where another belongs is not a precision problem, and no amount of floating-point care touches it.',
    intro2:
      'And the inequality HM ≤ GM ≤ AM holds for any positive data, with equality only when every value is identical. So reaching for the arithmetic mean out of habit does not produce a random error — it produces an overestimate, every time, by an amount that grows with the spread.',
    threeHead: 'The three means',
    three1: 'The same samples, three means, and the ratio between the outer and the middle:',
    threeTable: 'HM, GM and AM over five samples',
    sampleColumn: 'Sample',
    hmColumn: 'Harmonic',
    gmColumn: 'Geometric',
    amColumn: 'Arithmetic',
    ratioColumn: 'AM/GM',
    three2:
      'The [1, 10, 100] row is the finding: the arithmetic mean is 37 against a geometric mean of 10 — not a few per cent, a factor of 3.7.',
    findingSpread: 'The gap comes from the spread, not from the magnitude',
    findingSpreadBody:
      'Two values an order of magnitude apart and two values one apart, at the same scale. [1, 10, 100] gives a ratio of 3.7; [100, 101] gives 1.000012. The magnitude of the data is irrelevant — only its spread matters. Which means you cannot tell whether the arithmetic mean is safe without looking at the spread, and so you cannot tell it from the mean itself.',
    logHead: 'The product that overflows',
    log1:
      'The geometric mean is the nth root of the product — and computing it through logarithms is not an optimisation. A product of a hundred daily returns near 1 is fine; a product of two hundred large values passes 1e308, and a product of two hundred small ones sinks to zero.',
    logTable: 'The same geometric mean two ways',
    caseColumn: 'Case',
    directColumn: 'Direct product',
    viaLogColumn: 'Through logarithms',
    log2:
      'The small-values row is the worse one, because it does not look like a failure: an average return of exactly −100%, reported with no error and no warning.',
    findingUnderflow: 'An infinity gets caught. A zero does not',
    findingUnderflowBody:
      'Infinity in the output raises suspicion immediately. Zero looks like an answer. So of the two directions of overflow, the sink to zero is the more dangerous — and in both cases the logarithmic form returns the right answer with no special handling at all, because it never forms the product in the first place.',
    returnHead: 'The return in the brochure and the return in the pocket',
    return1:
      'The clearest case in the collection. Up 50%, then down 50%: the arithmetic average return is exactly zero, and the investor has exactly three quarters of their money.',
    swingLabel: 'Swing amplitude (%)',
    readoutArithmetic: 'Arithmetic mean',
    readoutRealised: 'What was actually received',
    readoutAnnualised: 'Annualised return',
    readoutDrag: 'Volatility drag',
    return2:
      'The gap between the first two readouts is known in the trade as volatility drag. To second order it is σ²/2, so it grows with the square of the variability.',
    dragTitle: 'Drag against swing amplitude',
    dragSubtitle:
      'The dashed line is the σ²/2 estimate. At small amplitudes the two coincide; at 50% the estimate of 0.125 is 7% away from the actual drag of 0.134.',
    axisAmplitude: 'Amplitude',
    axisDrag: 'Drag',
    seriesDrag: 'Measured drag',
    seriesEstimate: 'The σ²/2 estimate',
    findingDrag: 'The rule of thumb is good exactly where it is unnecessary',
    findingDragBody:
      'I measured the estimate at four amplitudes. At ±1% it agrees with the drag to eight decimal places. At ±50% it is 7% out. Which is to say σ²/2 is accurate precisely in the range where the drag is too small for anyone to notice, and starts lying precisely when the drag starts to matter. It is a good rule of thumb, in the opposite way from how it seems.',
    cycleHead: 'Two years of boom and two of bust',
    cycle1: '+80%, +80%, −60%, −60%. The arithmetic average is +10% a year. The money is down 48.2%.',
    cycleTable: 'Four years, one shekel',
    yearColumn: 'Year',
    returnColumn: 'Return',
    valueColumn: 'Value',
    cycle2:
      'And when the two returns are identical, the two means agree exactly. That is also the only case in which quoting an average return is honest.',
    speedHead: 'Average speed',
    speed1:
      '60 km/h out and 30 back. Both answers are correct; they answer different questions, and only one of them is the question anybody asks.',
    speedTable: 'The same journey, three questions',
    journeyColumn: 'Journey',
    answerColumn: 'Answer',
    meanColumn: 'Which mean',
    speed2:
      'And when the legs are equal in neither distance nor time, both are wrong: 60 km at 60 and 120 km at 30 is 36 km/h. Total distance over total time is the version with no assumptions, and the only one with no exceptions.',
    findingLap: 'The second lap cannot save the first, at any speed',
    findingLapBody:
      'The classic puzzle, as a limit. One lap at 30 km/h, and you want 60 km/h over two laps: the first lap has already used the entire time budget. At a second-lap speed of 1e9 the average is 59.9999982 and at 1e15 it is 59.9999999999982. It approaches 60 and never arrives — which is what "impossible" looks like when you compute it instead of arguing about it.',
    lapTitle: 'The average against the second lap’s speed',
    lapSubtitle:
      'Logarithmic x axis. The dashed line is the target, 60. The curve approaches it asymptotically and does not touch it.',
    axisSecond: 'Second-lap speed',
    axisAverage: 'Average',
    seriesAverage: 'The average achieved',
    seriesTarget: 'The target (60)',
    cagrHead: 'Growth rates, and the division that happens too early',
    cagr1:
      '1e9 growing to 1e9 + 1 is a growth of exactly 1e-9. The direct form computes end/start first, which rounds, and reports 1.0000000827e-9 — wrong in the eighth digit before the power is even taken.',
    cagrTable: 'The same growth rate two ways',
    growthColumn: 'Growth',
    log1pColumn: 'Via log1p',
    relativeColumn: 'Relative error of the direct form',
    cagr2:
      'At 1e12 the direct form is out by 8.9e-5 relative, and at 1e15 by 11 per cent. On 100 growing to 200 over ten years the two forms agree to the sixteenth digit.',
    closeHead: 'What to take from this',
    close1:
      'The difference between the two halves of this page is worth noticing. In the second half — the overflow, the early division — the problem is in the floating point and the fix is in the code. In the first half — the wrong mean, the drag, the speed — the arithmetic is entirely exact and the error is in the question. The second kind is far larger, it shows up in no numerical test, and there is no library for it.',
  },
}

const SAMPLES: readonly (readonly number[])[] = [
  [1, 1, 1],
  [1, 2, 4],
  [1, 10, 100],
  [0.5, 2],
  [100, 101],
]
const AMPLITUDES = [0.01, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5]
const LAP_SPEEDS = [31, 35, 45, 60, 120, 1000, 1e6, 1e9, 1e12, 1e15]
const CYCLE = [0.8, 0.8, -0.6, -0.6]
const CAGR_CASES: readonly [number, number][] = [
  [1e9, 1e9 + 1],
  [1e12, 1e12 + 1],
  [1e15, 1e15 + 1],
  [100, 200],
]

export default function MeansLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [amplitude, setAmplitude] = useState(50)

  const swing = useMemo(() => [amplitude / 100, -amplitude / 100], [amplitude])

  const dragSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesDrag,
        slot: 0,
        points: AMPLITUDES.map((a) => ({ x: a, y: volatilityDrag([a, -a]) })),
      },
      {
        name: copy.seriesEstimate,
        slot: 7,
        reference: true,
        points: AMPLITUDES.map((a) => ({ x: a, y: a ** 2 / 2 })),
      },
    ],
    [copy],
  )

  const lapSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesAverage,
        slot: 0,
        points: LAP_SPEEDS.map((speed) => ({
          x: speed,
          y: averageSpeedEqualDistance([30, speed]),
        })),
      },
      {
        name: copy.seriesTarget,
        slot: 7,
        reference: true,
        points: [
          { x: 31, y: 60 },
          { x: 1e15, y: 60 },
        ],
      },
    ],
    [copy],
  )

  const large = useMemo(() => Array.from({ length: 200 }, () => 1e200), [])
  const small = useMemo(() => Array.from({ length: 200 }, () => 1e-200), [])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.threeHead}</h2>
      <p>{copy.three1}</p>

      <DataTable
        caption={copy.threeTable}
        head={[copy.sampleColumn, copy.hmColumn, copy.gmColumn, copy.amColumn, copy.ratioColumn]}
        rows={SAMPLES.map((values) => ({
          key: values.join(','),
          cells: [
            `[${values.join(', ')}]`,
            formatValue(harmonicMean(values), 6, locale),
            formatValue(geometricMean(values), 6, locale),
            formatValue(arithmeticMean(values), 6, locale),
            formatValue(arithmeticMean(values) / geometricMean(values), 6, locale),
          ],
          numeric: [false, true, true, true, true],
        }))}
      />

      <p>{copy.three2}</p>

      <Finding title={copy.findingSpread}>
        <p>{copy.findingSpreadBody}</p>
      </Finding>

      <h2>{copy.logHead}</h2>
      <p>{copy.log1}</p>

      <DataTable
        caption={copy.logTable}
        head={[copy.caseColumn, copy.directColumn, copy.viaLogColumn]}
        rows={[
          {
            key: 'large',
            cells: [
              '200 × 1e200',
              <Mono key="d">{String(geometricMeanDirect(large))}</Mono>,
              <Mono key="l">{geometricMean(large).toExponential(4)}</Mono>,
            ],
            numeric: [false, true, true],
          },
          {
            key: 'small',
            cells: [
              '200 × 1e-200',
              <Mono key="d">{String(geometricMeanDirect(small))}</Mono>,
              <Mono key="l">{geometricMean(small).toExponential(4)}</Mono>,
            ],
            numeric: [false, true, true],
          },
        ]}
      />

      <p>{copy.log2}</p>

      <Finding title={copy.findingUnderflow}>
        <p>{copy.findingUnderflowBody}</p>
      </Finding>

      <h2>{copy.returnHead}</h2>
      <p>{copy.return1}</p>

      <Controls>
        <Slider
          label={copy.swingLabel}
          value={amplitude}
          min={1}
          max={90}
          onChange={setAmplitude}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutArithmetic} value={formatValue(arithmeticMean(swing), 4, locale)} />
        <Readout label={copy.readoutRealised} value={formatValue(realisedReturn(swing), 6, locale)} />
        <Readout
          label={copy.readoutAnnualised}
          value={formatValue(annualisedReturn(swing), 6, locale)}
        />
        <Readout label={copy.readoutDrag} value={formatValue(volatilityDrag(swing), 6, locale)} />
      </Readouts>

      <p>{copy.return2}</p>

      <LineChart
        title={copy.dragTitle}
        subtitle={copy.dragSubtitle}
        series={dragSeries}
        xLabel={copy.axisAmplitude}
        yLabel={copy.axisDrag}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingDrag}>
        <p>{copy.findingDragBody}</p>
      </Finding>

      <h2>{copy.cycleHead}</h2>
      <p>{copy.cycle1}</p>

      <DataTable
        caption={copy.cycleTable}
        head={[copy.yearColumn, copy.returnColumn, copy.valueColumn]}
        rows={CYCLE.map((value, index) => ({
          key: String(index),
          cells: [
            String(index + 1),
            `${value > 0 ? '+' : ''}${(value * 100).toFixed(0)}%`,
            formatValue(1 + realisedReturn(CYCLE.slice(0, index + 1)), 6, locale),
          ],
          numeric: [true, true, true],
        }))}
      />

      <p>
        <Mono>{`arithmetic ${(arithmeticMean(CYCLE) * 100).toFixed(1)}%, realised ${(
          realisedReturn(CYCLE) * 100
        ).toFixed(2)}%, annualised ${(annualisedReturn(CYCLE) * 100).toFixed(2)}%`}</Mono>
      </p>

      <p>{copy.cycle2}</p>

      <h2>{copy.speedHead}</h2>
      <p>{copy.speed1}</p>

      <DataTable
        caption={copy.speedTable}
        head={[copy.journeyColumn, copy.answerColumn, copy.meanColumn]}
        rows={[
          {
            key: 'distance',
            cells: ['60 km @ 60, 60 km @ 30', formatValue(averageSpeedEqualDistance([60, 30]), 4, locale), copy.hmColumn],
            numeric: [false, true, false],
          },
          {
            key: 'time',
            cells: ['1 h @ 60, 1 h @ 30', formatValue(averageSpeedEqualTime([60, 30]), 4, locale), copy.amColumn],
            numeric: [false, true, false],
          },
          {
            key: 'uneven',
            cells: ['60 km @ 60, 120 km @ 30', formatValue(averageSpeed([60, 120], [60, 30]), 4, locale), '—'],
            numeric: [false, true, false],
          },
        ]}
      />

      <p>{copy.speed2}</p>

      <LineChart
        title={copy.lapTitle}
        subtitle={copy.lapSubtitle}
        series={lapSeries}
        xScale="log"
        xLabel={copy.axisSecond}
        yLabel={copy.axisAverage}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingLap}>
        <p>{copy.findingLapBody}</p>
        <p>
          <Mono>{`averageSpeedEqualDistance([30, 1e15]) = ${averageSpeedEqualDistance([
            30, 1e15,
          ])}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.cagrHead}</h2>
      <p>{copy.cagr1}</p>

      <DataTable
        caption={copy.cagrTable}
        head={[copy.growthColumn, copy.directColumn, copy.log1pColumn, copy.relativeColumn]}
        rows={CAGR_CASES.map(([start, end]) => {
          const good = compoundAnnualGrowthRate(start, end, 1)
          const direct = compoundAnnualGrowthRateDirect(start, end, 1)
          return {
            key: `${start}`,
            cells: [
              `${start.toExponential(0)} → +${(end - start).toExponential(0)}`,
              <Mono key="d">{direct.toExponential(8)}</Mono>,
              <Mono key="l">{good.toExponential(8)}</Mono>,
              (Math.abs(direct - good) / Math.abs(good)).toExponential(2),
            ],
            numeric: [false, true, true, true],
          }
        })}
      />

      <p>{copy.cagr2}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
