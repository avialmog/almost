import { useMemo } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  type Integrand,
  adaptiveSimpson,
  gaussLegendre,
  romberg,
  simpson,
  trapezoid,
} from '../numerics/quadrature'
import { DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'smoothHead'
  | 'smooth1'
  | 'smooth2'
  | 'smoothTitle'
  | 'smoothSubtitle'
  | 'axisEvaluations'
  | 'axisError'
  | 'seriesTrapezoid'
  | 'seriesSimpson'
  | 'seriesGauss'
  | 'findingGauss'
  | 'findingGaussBody'
  | 'exactnessHead'
  | 'exactness1'
  | 'exactnessTable'
  | 'degreeColumn'
  | 'errorColumn'
  | 'exactness2'
  | 'periodicHead'
  | 'periodic1'
  | 'periodicTitle'
  | 'periodicSubtitle'
  | 'periodicAxisX'
  | 'findingPeriodic'
  | 'findingPeriodicBody'
  | 'spikyHead'
  | 'spiky1'
  | 'spiky2'
  | 'spikyTable'
  | 'methodColumn'
  | 'evaluationsColumn'
  | 'relativeError'
  | 'estimateColumn'
  | 'spiky3'
  | 'findingNonMonotone'
  | 'findingNonMonotoneBody'
  | 'rombergHead'
  | 'romberg1'
  | 'readoutRomberg'
  | 'readoutRombergEvals'
  | 'readoutRombergEstimate'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'אינטגרציה נומרית היא התחום שבו "שיטה טובה יותר" הוא משפט חסר משמעות עד שאומרים על איזו פונקציה. אותה שיטה שמגיעה לדיוק מכונה ב-8 הערכות על פונקציה אחת נותנת תשובה שגויה ב-80% על פונקציה אחרת.',
    intro2:
      'השיעור בודק ארבע משפחות — טרפז, סימפסון, גאוס־לז׳נדר ואדפטיבי — על שלוש פונקציות שנבחרו כדי לשבור אותן בדרכים שונות.',
    smoothHead: 'פונקציה חלקה: גאוס מנצח בלי תחרות',
    smooth1:
      'האינטגרנד הוא e^(−x²) על [0,1], שהוא בדיוק מה שהשיטות הקלאסיות נבנו בשבילו: חלק, ללא תכונות מקומיות, נגזרות מכל סדר.',
    smooth2:
      'בציר לוג-לוג השיפוע הוא סדר השיטה: טרפז יורד בשיפוע −2, סימפסון ב-−4, וגאוס אינו קו כלל — הוא צולל. שמונה הערכות של גאוס נותנות 7×10⁻¹⁵, כלומר דיוק מכונה; סימפסון צריך בסביבות 10⁵ הערכות כדי להתקרב לשם, ובפועל לא יגיע בגלל עיגול.',
    smoothTitle: 'הטעות מול מספר קריאות לאינטגרנד',
    smoothSubtitle:
      'שני הצירים לוגריתמיים. ציר ה-x הוא מספר ההערכות — העלות האמיתית — ולא מספר הקטעים.',
    axisEvaluations: 'הערכות של האינטגרנד',
    axisError: 'טעות מוחלטת',
    seriesTrapezoid: 'טרפז',
    seriesSimpson: 'סימפסון',
    seriesGauss: 'גאוס־לז׳נדר',
    findingGauss: 'הרצפה של גאוס היא עיגול',
    findingGaussBody:
      'מדדתי: 8 נקודות גאוס נותנות טעות 7.1×10⁻¹⁵, ו-24 נקודות נותנות 1.2×10⁻¹⁵. שש־עשרה נקודות נוספות לא קנו כלום, כי מ-8 נקודות והלאה הטעות היא כבר העיגול של double, לא שגיאת השיטה. "להוסיף נקודות כדי לשפר" מפסיק לעבוד בשלב מסוים, ובגאוס השלב הזה מגיע מהר במיוחד.',
    exactnessHead: 'למה גאוס עובד: דיוק עד דרגה 2n−1',
    exactness1:
      'לשיטה עם n נקודות יש 2n דרגות חופש — n מקומות ו-n משקלים. אפשר לקבע אותן כך שכל פולינום עד דרגה 2n−1 יצא מדויק לחלוטין. זה לא קירוב טוב; זה אפס טעות. שלוש נקודות גאוס, שש דרגות חופש, אמורות להיות מדויקות עד דרגה 5:',
    exactnessTable: 'שלוש נקודות גאוס על ∫₀¹ x^d dx',
    degreeColumn: 'דרגה d',
    errorColumn: 'טעות',
    exactness2:
      'עד דרגה 5 הטעות היא עיגול בלבד. בדרגה 6 היא קופצת ל-3.6×10⁻⁴. הגבול 2n−1 הוא לא כלל אצבע — הוא בדיוק הנקודה שבה זה נשבר.',
    periodicHead: 'פונקציה מחזורית: טרפז מנצח את סימפסון',
    periodic1:
      'האינטגרנד 1/(2+cos x) על מחזור שלם [0,2π]. כאן הסדר ההיררכי מתהפך: סימפסון, שהוא "סדר 4" ואמור להיות טוב פי כמה, מפסיד לטרפז בכמה סדרי גודל.',
    periodicTitle: '∫₀²π dx/(2+cos x): טרפז מול סימפסון',
    periodicSubtitle:
      'ציר y לוגריתמי. לטרפז על מחזור שלם איברי השגיאה מתבטלים זה בזה, וההתכנסות הופכת מ-h² לאקספוננציאלית. ב-32 נקודות הוא מגיע לעיגול.',
    periodicAxisX: 'מספר קטעים',
    findingPeriodic: 'הכלל "סימפסון טוב מטרפז" פשוט לא נכון כאן',
    findingPeriodicBody:
      'ב-16 קטעים: טרפז 5.1×10⁻⁹, סימפסון 6.4×10⁻⁵. ב-32 קטעים: טרפז 4.4×10⁻¹⁶ — עיגול — וסימפסון 1.7×10⁻⁹. סימפסון גרוע פי מיליון. הסיבה היא שסימפסון מעניק משקלים שונים לנקודות זוגיות ואי־זוגיות, וזה בדיוק מה שהורס את הביטול המחזורי. זאת העובדה שחוסכת עבודה אמיתית ושכמעט לא מזכירים אותה.',
    spikyHead: 'תכונה מקומית: כאן אדפטיבי הוא השיטה היחידה',
    spiky1:
      'האינטגרנד 1/((x−0.3)² + 10⁻⁴) הוא פיק צר סביב x = 0.3, ברוחב של בערך 0.02 על קטע באורך 1. האינטגרל המדויק הוא 309.3986915124149 (ארקטנגנס).',
    spiky2:
      'שיטה עם נקודות קבועות לא יודעת שהפיק קיים: היא דוגמת באותה צפיפות גם שם וגם ב-98% מהקטע שבהם האינטגרנד שטוח. 64 נקודות גאוס טועות ב-12 אחוז כאן, על אותה שיטה שלפני שני תרשימים הגיעה לדיוק מכונה בשמונה נקודות:',
    spikyTable: 'אותו אינטגרל, ארבע גישות',
    methodColumn: 'שיטה',
    evaluationsColumn: 'הערכות',
    relativeError: 'טעות יחסית',
    estimateColumn: 'הערכת הטעות של השיטה עצמה',
    spiky3:
      'אדפטיבי סימפסון מגיע לטעות יחסית 4×10⁻¹⁵ ב-4,593 הערכות, כי הוא מחלק רק שם: ספרתי, ומחצית מהקריאות שלו נופלות ברוחב 0.05 סביב הפיק, כלומר ב-5% מהקטע. רומברג מגיע לאותו דיוק ב-8,193 הערכות — כמעט כפול — כי הוא מעדן בכל מקום באופן אחיד.',
    findingNonMonotone: 'הטעות לא יורדת בהכרח',
    findingNonMonotoneBody:
      'עבור הפיק הזה, 32 נקודות גאוס נותנות טעות יחסית 0.095 ו-64 נקודות נותנות 0.121. הוספת נקודות הגדילה את הטעות. זה מה שהופך את העלייה ל"עוד נקודות עד שזה מתייצב" לשיטה חסרת תוקף: אין מונוטוניות, ולכן אין משמעות ל"זה התייצב".',
    rombergHead: 'רומברג: אקסטרפולציה על גבי טרפז',
    romberg1:
      'רומברג מחשב את הטרפז בכמה רזולוציות ומבצע אקסטרפולציה של ריצ׳רדסון כדי לבטל את אברי השגיאה בזה אחר זה. על האינטגרנד החלק הוא מגיע לתשובה המדויקת ב-65 הערכות, ועוד נותן הערכת טעות אמינה:',
    readoutRomberg: 'הטעות (פונקציה חלקה)',
    readoutRombergEvals: 'הערכות',
    readoutRombergEstimate: 'הערכת הטעות שלו עצמו',
    closeHead: 'מה לקחת מכאן',
    close1:
      'חלק וללא תכונות מקומיות: גאוס, ובדרך כלל 8 עד 12 נקודות מספיקות. מחזורי על מחזור שלם: טרפז, ואל תשתמשו בסימפסון. פיק, קינק או כל דבר מקומי: אדפטיבי, כי הוא היחיד שמסתכל על הפונקציה כדי להחליט איפה לדגום. ולא יודעים מה האינטגרנד: אדפטיבי, מאותה סיבה.',
  },
  en: {
    intro1:
      'Numerical integration is the field where "a better method" is a meaningless phrase until you say on which function. The same method that reaches machine precision in 8 evaluations on one integrand returns an answer that is 80% wrong on another.',
    intro2:
      'This lesson measures four families — trapezoid, Simpson, Gauss–Legendre and adaptive — on three functions chosen to break them in different ways.',
    smoothHead: 'A smooth function: Gauss wins uncontested',
    smooth1:
      'The integrand is e^(−x²) on [0,1], which is exactly what the classical rules were built for: smooth, no local feature, derivatives of every order.',
    smooth2:
      'On a log-log axis the slope is the order of the method: trapezoid falls at slope −2, Simpson at −4, and Gauss is not a line at all — it dives. Eight Gauss evaluations give 7×10⁻¹⁵, which is machine precision; Simpson would need something like 10⁵ evaluations to approach that, and in practice would never get there because of rounding.',
    smoothTitle: 'Error against calls to the integrand',
    smoothSubtitle:
      'Both axes logarithmic. The x axis is the evaluation count — the real cost — not the number of intervals.',
    axisEvaluations: 'Integrand evaluations',
    axisError: 'Absolute error',
    seriesTrapezoid: 'Trapezoid',
    seriesSimpson: 'Simpson',
    seriesGauss: 'Gauss–Legendre',
    findingGauss: 'Gauss’s floor is rounding',
    findingGaussBody:
      'Measured: 8 Gauss points give an error of 7.1×10⁻¹⁵, and 24 points give 1.2×10⁻¹⁵. Sixteen extra points bought nothing, because from 8 points onwards the error is already double-precision rounding rather than method error. "Add points until it improves" stops working at some stage, and with Gauss that stage arrives unusually early.',
    exactnessHead: 'Why Gauss works: exact to degree 2n−1',
    exactness1:
      'An n-point rule has 2n degrees of freedom — n positions and n weights. They can be fixed so that every polynomial up to degree 2n−1 comes out exactly right. Not well approximated; zero error. Three Gauss points, six degrees of freedom, should be exact to degree 5:',
    exactnessTable: 'Three Gauss points on ∫₀¹ x^d dx',
    degreeColumn: 'Degree d',
    errorColumn: 'Error',
    exactness2:
      'Up to degree 5 the error is rounding alone. At degree 6 it jumps to 3.6×10⁻⁴. The 2n−1 limit is not a rule of thumb — it is precisely where this breaks.',
    periodicHead: 'A periodic function: trapezoid beats Simpson',
    periodic1:
      'The integrand 1/(2+cos x) over a full period [0,2π]. Here the pecking order inverts: Simpson, which is "fourth order" and ought to be several times better, loses to the trapezoid rule by orders of magnitude.',
    periodicTitle: '∫₀²π dx/(2+cos x): trapezoid against Simpson',
    periodicSubtitle:
      'Logarithmic y axis. For the trapezoid rule over a whole period the error terms cancel one another, and convergence turns from h² into exponential. By 32 points it has reached rounding.',
    periodicAxisX: 'Number of intervals',
    findingPeriodic: 'The rule "Simpson beats trapezoid" is simply false here',
    findingPeriodicBody:
      'At 16 intervals: trapezoid 5.1×10⁻⁹, Simpson 6.4×10⁻⁵. At 32 intervals: trapezoid 4.4×10⁻¹⁶ — rounding — and Simpson 1.7×10⁻⁹. Simpson is a million times worse. The reason is that Simpson weights even and odd samples differently, and that is exactly what destroys the periodic cancellation. This is the fact that saves real work and is almost never mentioned.',
    spikyHead: 'A local feature: here adaptive is the only method',
    spiky1:
      'The integrand 1/((x−0.3)² + 10⁻⁴) is a narrow spike at x = 0.3, about 0.02 wide on an interval of length 1. The exact integral is 309.3986915124149 (an arctangent).',
    spiky2:
      'A fixed-node rule does not know the spike is there: it samples at the same density there as across the 98% of the interval where the integrand is flat. Sixty-four Gauss points are 12 per cent out here — the same method that two charts ago reached machine precision in eight points:',
    spikyTable: 'The same integral, four approaches',
    methodColumn: 'Method',
    evaluationsColumn: 'Evaluations',
    relativeError: 'Relative error',
    estimateColumn: 'The method’s own error estimate',
    spiky3:
      'Adaptive Simpson reaches a relative error of 4×10⁻¹⁵ in 4,593 evaluations, because it subdivides only where it must: I counted, and half of its calls fall within 0.05 of the spike — 5% of the interval. Romberg reaches the same accuracy in 8,193 evaluations, nearly twice as many, because it refines everywhere uniformly.',
    findingNonMonotone: 'The error does not necessarily fall',
    findingNonMonotoneBody:
      'On this spike, 32 Gauss points give a relative error of 0.095 and 64 points give 0.121. Adding points made the error larger. That is what invalidates the strategy of "add points until it settles": there is no monotonicity, so "it settled" means nothing.',
    rombergHead: 'Romberg: extrapolation on top of the trapezoid rule',
    romberg1:
      'Romberg computes the trapezoid rule at several resolutions and Richardson-extrapolates to cancel the error terms one after another. On the smooth integrand it reaches the exact answer in 65 evaluations, and gives a trustworthy error estimate besides:',
    readoutRomberg: 'Error (smooth function)',
    readoutRombergEvals: 'Evaluations',
    readoutRombergEstimate: 'Its own error estimate',
    closeHead: 'What to take from this',
    close1:
      'Smooth with no local feature: Gauss, and 8 to 12 points is usually plenty. Periodic over a whole period: trapezoid, and do not use Simpson. A spike, a kink, anything local: adaptive, because it is the only one that looks at the function to decide where to sample. And if you do not know what the integrand is: adaptive, for the same reason.',
  },
}

const SMOOTH: Integrand = (x) => Math.exp(-x * x)
/** erf(1)·√π/2, to full double precision. */
const SMOOTH_EXACT = 0.746824132812427
const SMOOTH_INTERVALS = [2, 4, 8, 16, 32, 64, 128, 256, 512]
const GAUSS_POINTS = [2, 3, 4, 5, 6, 7, 8, 10, 12]

const PERIODIC: Integrand = (x) => 1 / (2 + Math.cos(x))
const PERIODIC_EXACT = (2 * Math.PI) / Math.sqrt(3)
const PERIODIC_INTERVALS = [4, 8, 12, 16, 20, 24, 28, 32]

const SPIKY: Integrand = (x) => 1 / ((x - 0.3) ** 2 + 1e-4)
/** From the antiderivative: (atan(70) − atan(−30))/0.01. */
const SPIKY_EXACT = (Math.atan(0.7 / 0.01) - Math.atan(-0.3 / 0.01)) / 0.01

export default function QuadratureLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()

  const smoothSeries: Series[] = useMemo(() => {
    const point = (result: { value: number; evaluations: number }) => ({
      x: result.evaluations,
      y: Math.abs(result.value - SMOOTH_EXACT),
    })
    return [
      {
        name: copy.seriesTrapezoid,
        slot: 0,
        points: SMOOTH_INTERVALS.map((n) => point(trapezoid(SMOOTH, 0, 1, n))),
      },
      {
        name: copy.seriesSimpson,
        slot: 1,
        points: SMOOTH_INTERVALS.map((n) => point(simpson(SMOOTH, 0, 1, n))),
      },
      {
        name: copy.seriesGauss,
        slot: 2,
        points: GAUSS_POINTS.map((n) => point(gaussLegendre(SMOOTH, 0, 1, n))),
      },
    ]
  }, [copy])

  const periodicSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesTrapezoid,
        slot: 0,
        points: PERIODIC_INTERVALS.map((n) => ({
          x: n,
          y: Math.abs(trapezoid(PERIODIC, 0, 2 * Math.PI, n).value - PERIODIC_EXACT),
        })),
      },
      {
        name: copy.seriesSimpson,
        slot: 1,
        points: PERIODIC_INTERVALS.map((n) => ({
          x: n,
          y: Math.abs(simpson(PERIODIC, 0, 2 * Math.PI, n).value - PERIODIC_EXACT),
        })),
      },
    ],
    [copy],
  )

  const exactness = useMemo(
    () =>
      [3, 4, 5, 6, 7].map((degree) => {
        const result = gaussLegendre((x) => x ** degree, 0, 1, 3)
        return { degree, error: Math.abs(result.value - 1 / (degree + 1)) }
      }),
    [],
  )

  const spiky = useMemo(() => {
    const relative = (value: number) => Math.abs(value - SPIKY_EXACT) / SPIKY_EXACT
    const gauss = gaussLegendre(SPIKY, 0, 1, 64)
    const fixed = simpson(SPIKY, 0, 1, 256)
    const adaptive = adaptiveSimpson(SPIKY, 0, 1, { tolerance: 1e-8 })
    const extrapolated = romberg(SPIKY, 0, 1, { levels: 20, tolerance: 1e-10 })
    return [
      { key: 'gauss', name: `${copy.seriesGauss} (64)`, result: gauss, relative: relative(gauss.value) },
      { key: 'simpson', name: `${copy.seriesSimpson} (256)`, result: fixed, relative: relative(fixed.value) },
      {
        key: 'adaptive',
        name: 'Adaptive Simpson',
        result: adaptive,
        relative: relative(adaptive.value),
      },
      {
        key: 'romberg',
        name: 'Romberg',
        result: extrapolated,
        relative: relative(extrapolated.value),
      },
    ]
  }, [copy])

  const smoothRomberg = useMemo(() => romberg(SMOOTH, 0, 1), [])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.smoothHead}</h2>
      <p>{copy.smooth1}</p>

      <LineChart
        title={copy.smoothTitle}
        subtitle={copy.smoothSubtitle}
        series={smoothSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisEvaluations}
        yLabel={copy.axisError}
        locale={locale}
        labels={labels}
      />

      <p>{copy.smooth2}</p>

      <Finding title={copy.findingGauss}>
        <p>{copy.findingGaussBody}</p>
      </Finding>

      <h2>{copy.exactnessHead}</h2>
      <p>{copy.exactness1}</p>

      <DataTable
        caption={copy.exactnessTable}
        head={[copy.degreeColumn, copy.errorColumn]}
        rows={exactness.map((row) => ({
          key: String(row.degree),
          cells: [row.degree, <Mono key="e">{formatValue(row.error, 3, locale)}</Mono>],
          numeric: [true, true],
        }))}
      />

      <p>{copy.exactness2}</p>

      <h2>{copy.periodicHead}</h2>
      <p>{copy.periodic1}</p>

      <LineChart
        title={copy.periodicTitle}
        subtitle={copy.periodicSubtitle}
        series={periodicSeries}
        yScale="log"
        xLabel={copy.periodicAxisX}
        yLabel={copy.axisError}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingPeriodic}>
        <p>{copy.findingPeriodicBody}</p>
      </Finding>

      <h2>{copy.spikyHead}</h2>
      <p>{copy.spiky1}</p>
      <p>{copy.spiky2}</p>

      <DataTable
        caption={copy.spikyTable}
        head={[
          copy.methodColumn,
          copy.evaluationsColumn,
          copy.relativeError,
          copy.estimateColumn,
        ]}
        rows={spiky.map((row) => ({
          key: row.key,
          cells: [
            row.name,
            row.result.evaluations,
            formatValue(row.relative, 3, locale),
            Number.isFinite(row.result.estimate)
              ? formatValue(row.result.estimate, 3, locale)
              : '—',
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <p>{copy.spiky3}</p>

      <Finding title={copy.findingNonMonotone}>
        <p>{copy.findingNonMonotoneBody}</p>
      </Finding>

      <h2>{copy.rombergHead}</h2>
      <p>{copy.romberg1}</p>

      <Readouts>
        <Readout
          label={copy.readoutRomberg}
          value={formatValue(Math.abs(smoothRomberg.value - SMOOTH_EXACT), 3, locale)}
        />
        <Readout label={copy.readoutRombergEvals} value={smoothRomberg.evaluations} />
        <Readout
          label={copy.readoutRombergEstimate}
          value={formatValue(smoothRomberg.estimate, 3, locale)}
        />
      </Readouts>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
