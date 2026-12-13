import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  bestStep,
  centralDifference,
  centralOptimalStep,
  complexStep,
  differentiate,
  expDual,
  forwardDifference,
  forwardOptimalStep,
  multiplyDual,
  richardson,
  sinComplex,
  sinDual,
  stepSweep,
} from '../numerics/derivatives'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'sweepHead'
  | 'sweep1'
  | 'stepLabel'
  | 'readoutStep'
  | 'readoutForward'
  | 'readoutCentral'
  | 'readoutExact'
  | 'sweepTable'
  | 'stepColumn'
  | 'forwardColumn'
  | 'centralColumn'
  | 'sweep2'
  | 'chartTitle'
  | 'chartSubtitle'
  | 'axisStep'
  | 'axisError'
  | 'seriesForward'
  | 'seriesCentral'
  | 'findingHalf'
  | 'findingHalfBody'
  | 'findingZero'
  | 'findingZeroBody'
  | 'optimalHead'
  | 'optimal1'
  | 'optimal2'
  | 'richardsonHead'
  | 'richardson1'
  | 'richardsonTable'
  | 'richardsonColumn'
  | 'richardson2'
  | 'findingRichardson'
  | 'findingRichardsonBody'
  | 'complexHead'
  | 'complex1'
  | 'complex2'
  | 'complexTable'
  | 'methodColumn'
  | 'valueColumn'
  | 'errorColumn'
  | 'findingComplex'
  | 'findingComplexBody'
  | 'dualHead'
  | 'dual1'
  | 'dual2'
  | 'findingDual'
  | 'findingDualBody'
  | 'closeHead'
  | 'close1'
  | 'forwardName'
  | 'centralName'
  | 'richardsonName'
  | 'complexName'
  | 'dualName'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'נגזרת היא גבול כאשר h שואף לאפס, ונוסחת הפרשים סופיים היא אותו גבול שנעצר מוקדם. העצירה המוקדמת עולה שגיאת *קטימה*, פרופורציונית ל-h. אבל הנוסחה גם מחלקת ב-h, והחיסור במונה שלה מתבטל — ולכן שגיאת העיגול פרופורציונית ל-ε/h. מקטינים את h, ושגיאה אחת יורדת בעוד השנייה עולה.',
    intro2:
      'זה כל הנושא, ויש לו מסקנה מדויקת: קיים h מיטבי, הוא רחוק מאוד מאפס, והדיוק שהוא קונה הוא בערך *מחצית* הספרות ש-double מחזיק. שמונה ספרות נכונות מתוך שש־עשרה, בהפרש קדמי, בלי קשר לכמה בזהירות נכתב הקוד. אחר כך שתי שיטות שעוקפות את זה לגמרי, כי הן לעולם אינן מחסרות.',
    sweepHead: 'ה-U של שתי השגיאות',
    sweep1:
      'sin ב-x = 1, שהנגזרת שלו היא cos(1) = 0.5403. גררו את h וראו את שתי השגיאות מתחלפות בשליטה:',
    stepLabel: 'החזקה של h',
    readoutStep: 'h',
    readoutForward: 'הפרש קדמי',
    readoutCentral: 'הפרש מרכזי',
    readoutExact: 'cos(1)',
    sweepTable: 'שגיאה יחסית לפי גודל הצעד',
    stepColumn: 'h',
    forwardColumn: 'קדמי',
    centralColumn: 'מרכזי',
    sweep2:
      'ההפרש הקדמי משתפר פי עשר לכל פי עשר ב-h — דיוק מסדר ראשון, נראה כ-7.8·10⁻², 7.8·10⁻³, 7.8·10⁻⁴ — עד שהעיגול משתלט והוא מתחיל להחמיר. ההפרש המרכזי משתפר פי מאה לכל פי עשר, באותן שתי קריאות לפונקציה בדיוק.',
    chartTitle: 'שגיאה יחסית מול גודל הצעד',
    chartSubtitle:
      'שני הצירים לוגריתמיים. הענף הימני הוא קטימה והשמאלי הוא עיגול; המינימום הוא המקום שבו הם נפגשים. להפרש המרכזי יש מינימום נמוך יותר וגם h מיטבי גדול יותר.',
    axisStep: 'h',
    axisError: 'שגיאה יחסית',
    seriesForward: 'הפרש קדמי',
    seriesCentral: 'הפרש מרכזי',
    findingHalf: 'מחצית הספרות, וזו תכונה של הנוסחה',
    findingHalfBody:
      'המינימום של ההפרש הקדמי הוא 5.5·10⁻⁹ ב-h = 10⁻⁸. שמונה ספרות מתוך שש־עשרה — לא תכונה של הקוד הזה אלא של הנוסחה: האיזון בין שגיאת קטימה מסדר h לשגיאת עיגול מסדר ε/h נמצא ב-√ε, וב-√ε השגיאה היא גם √ε. ההפרש המרכזי מגיע ל-2.1·10⁻¹¹ — אחת־עשרה ספרות, שני שלישים — באותה עלות בדיוק. אין שום טיעון לטובת ההפרש הקדמי מבחינת דיוק.',
    findingZero: 'ב-h קטן מספיק, הנגזרת של הסינוס מדווחת כאפס',
    findingZeroBody:
      'סוף העקומה, והסיבה ש"קח h קטן יותר" אינה עצה. ב-h = 10⁻¹⁶ הערכים sin(1 + h) ו-sin(1) הם אותו double, המונה הוא 0 מדויק, והנגזרת של פונקציה שמשתנה בקצב 0.54 חוזרת כלא־כלום. אין חריגה, אין אזהרה, ואין דבר בערך המוחזר שמעיד שהוא נבנה מחיסור של מספר מעצמו.',
    optimalHead: 'כמה שווה כלל האצבע',
    optimal1:
      '√ε חוזה 1.49·10⁻⁸ להפרש הקדמי, כשנקודת הרשת הטובה ביותר בסריקה היא 10⁻⁸. השגיאה בצעד החזוי היא 1.28·10⁻⁸ מול 5.5·10⁻⁹ ברשת — כלומר הנוסחה גרועה פי שניים מחיפוש.',
    optimal2:
      'להפרש המרכזי ∛ε חוזה 6.06·10⁻⁶ ונותן 9.3·10⁻¹² — טוב יותר מכל נקודה בסריקה, כי הרשת גסה ליד המינימום. כלל אצבע שמגיע לכדי פי שניים מהאופטימום הוא כלל אצבע טוב; מה שהוא אינו הוא תחליף למדידה.',
    richardsonHead: 'אקסטרפולציית ריצ׳רדסון',
    richardson1:
      'D(h) = D + c·h² + O(h⁴), ולכן ‎(4·D(h/2) − D(h)) / 3‎ מבטל את איבר ה-h². קריאה אחת נוספת לפונקציה קונה שתי מדרגות של דיוק — ואותו תעלול שחוזר על עצמו הוא אינטגרציית רומברג, מאותה סיבה בדיוק:',
    richardsonTable: 'ריצ׳רדסון מול ההפרש המרכזי שהוא מרחיב',
    richardsonColumn: 'ריצ׳רדסון',
    richardson2:
      'ב-h = 10⁻³ השגיאה היא 6.6·10⁻¹⁴ מול 1.7·10⁻⁷ של ההפרש המרכזי — שישה סדרי גודל עבור קריאה אחת.',
    findingRichardson: 'ה-h המיטבי של ההרחבה גדול מזה של הנוסחה שהיא מרחיבה',
    findingRichardsonBody:
      'התעלול מסיר שגיאת קטימה בלבד, ולכן מתחת ל-h = 10⁻³ שגיאת העיגול שהוא אינו נוגע בה משתלטת והתשובה מחמירה: 2.0·10⁻¹² ב-10⁻⁴ ו-2.0·10⁻¹¹ ב-10⁻⁵. מי שמכוון את ההרחבה לפי ה-h הטוב של ההפרש המרכזי מקבל תוצאה גרועה פי מאה ממה שהיא יכולה לתת.',
    complexHead: 'הצעד המרוכב, שאינו מחסר',
    complex1:
      'הפיתוח של f(x + ih) הוא f(x) + ih·f′(x) − h²f″(x)/2 − …, ולכן החלק המדומה הוא h·f′(x) + O(h³) והחלק הממשי אינו נכנס לחילוק כלל. אין מה להתבטל, ולכן h יכול להיות קטן באופן אבסורדי:',
    complex2:
      'Squire ו-Trapp, 1998, אף שהזהות עצמה היא של Lyness ו-Moler מ-1967. המחיר אמיתי: צריך לכתוב את f באריתמטיקה מרוכבת, כך ש-abs, max והשוואות בגוף הפונקציה דורשות מחשבה מחדש. לפונקציה שבנויה מאריתמטיקה ומהטרנסצנדנטיות הרגילות — זו נגזרת מדויקת בחינם.',
    complexTable: 'חמש השיטות על sin ב-x = 1, כל אחת בהגדרה הטובה שלה',
    methodColumn: 'שיטה',
    valueColumn: 'הערך',
    errorColumn: 'שגיאה יחסית',
    findingComplex: 'אותו double בדיוק, ועדיין מדויק ב-h = 10⁻²⁰⁰',
    findingComplexBody:
      'התוצאה שהופכת את כל מנגנון ההפרשים הסופיים לעקיפה. הערך המוחזר *הוא* Math.cos(1) — לא קרוב אליו, זהה לו — ב-10⁻²⁰, ב-10⁻¹⁰⁰ וב-10⁻²⁰⁰. אין צעד לכוון, אין U למצוא את התחתית שלו, ואין חצי מהספרות ללכת לאיבוד.',
    dualHead: 'מספרים דואליים: אין צעד כלל',
    dual1:
      'ערך ונגזרת נישאים יחד דרך כל פעולה. זו אינה קירוב ואינה גזירה סימבולית: לא נבנה ביטוי ולא מפושט דבר. כל פעולה אריתמטית מפעילה את כלל השרשרת על הזוג שכבר בידה, כך שהנגזרת מגיעה יחד עם הערך — כפל של דואלים *הוא* כלל המכפלה.',
    dual2:
      'למעשה זהו אותו רעיון של הצעד המרוכב, בלי החלק הממשי המיותר: i² = ‎−1 מוחלף ב-ε² = 0, וכך איבר ה-O(h³) שהצעד המרוכב עוד נושא נעלם אף הוא.',
    findingDual: 'גזירה אוטומטית מדויקת בכלל, לא בעיגול',
    findingDualBody:
      'תיקון שהמדידה כפתה. "גזירה אוטומטית היא מדויקת" — והיא מדויקת ב*כלל*: אין צעד, אין קטימה, אין גבול. היא אינה מדויקת בעיגול. עבור x²e^x ב-x = 2 היא מחזירה 59.1124487914452 כאשר 8e² הוא 59.112448791445196 — יחידה אחת במקום האחרון, כי שני הביטויים מכפילים את אותם מספרים בסדר שונה. חמש־עשרה ספרות, במקום שבעה שההפרש המרכזי הטוב ביותר משיג.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'אם הפונקציה היא קוד שאתם כותבים — גזירה אוטומטית, ואין על מה להתווכח: אין פרמטר לכוון ואין ספרות שהולכות לאיבוד. אם היא קוד שאתם יכולים להריץ באריתמטיקה מרוכבת — הצעד המרוכב, באותו דיוק. אם היא קופסה שחורה שמקבלת double ומחזירה double — הפרש מרכזי ב-∛ε, ודעו שיש לכם אחת־עשרה ספרות ולא שש־עשרה. ומה שאף פעם לא: הפרש קדמי, שעולה בדיוק כמו המרכזי ומחזיר שלוש ספרות פחות.',
    forwardName: 'הפרש קדמי',
    centralName: 'הפרש מרכזי',
    richardsonName: 'ריצ׳רדסון',
    complexName: 'צעד מרוכב',
    dualName: 'מספרים דואליים',
  },
  en: {
    intro1:
      'A derivative is a limit as h goes to zero, and a finite-difference formula is that limit stopped early. Stopping early costs *truncation* error, proportional to h. But the formula also divides by h, and the subtraction in its numerator cancels — so the rounding error is proportional to ε/h. Shrink h and one error falls while the other rises.',
    intro2:
      'That is the whole subject, and it has an exact consequence: there is a best h, it is nowhere near zero, and the accuracy it buys is roughly *half* the digits a double holds. Eight correct digits out of sixteen, for the forward difference, no matter how carefully the code is written. Then two methods that sidestep it entirely, because they never subtract.',
    sweepHead: 'The U of the two errors',
    sweep1:
      'sin at x = 1, whose derivative is cos(1) = 0.5403. Drag h and watch which of the two errors is in charge:',
    stepLabel: 'The exponent of h',
    readoutStep: 'h',
    readoutForward: 'Forward difference',
    readoutCentral: 'Central difference',
    readoutExact: 'cos(1)',
    sweepTable: 'Relative error by step size',
    stepColumn: 'h',
    forwardColumn: 'Forward',
    centralColumn: 'Central',
    sweep2:
      'The forward difference improves by a factor of ten per factor of ten in h — first-order accuracy, visible as 7.8e-2, 7.8e-3, 7.8e-4 — until rounding takes over and it starts getting worse. The central difference improves by a hundred per factor of ten, for exactly the same two function evaluations.',
    chartTitle: 'Relative error against step size',
    chartSubtitle:
      'Both axes logarithmic. The right branch is truncation and the left is rounding; the minimum is where they meet. The central difference has both a lower minimum and a larger optimal h.',
    axisStep: 'h',
    axisError: 'Relative error',
    seriesForward: 'Forward difference',
    seriesCentral: 'Central difference',
    findingHalf: 'Half the digits, and that is a property of the formula',
    findingHalfBody:
      'The forward difference bottoms out at 5.5e-9, at h = 1e-8. Eight digits out of sixteen — not a property of this code but of the formula: the balance between a truncation error of order h and a rounding error of order ε/h sits at √ε, and at √ε the error is also √ε. The central difference reaches 2.1e-11 — eleven digits, two thirds — at identical cost. There is no accuracy argument for the forward difference at all.',
    findingZero: 'At a small enough h, the derivative of the sine is reported as zero',
    findingZeroBody:
      'The end of the curve, and the reason "use a smaller h" is not advice. At h = 1e-16, sin(1 + h) and sin(1) are the same double, the numerator is exactly 0, and the derivative of a function changing at a rate of 0.54 comes back as nothing at all. No exception, no warning, and nothing in the returned value to say it was built by subtracting a number from itself.',
    optimalHead: 'What the rule of thumb is worth',
    optimal1:
      '√ε predicts 1.49e-8 for the forward difference, where the sweep’s best grid point is 1e-8. The predicted step’s error is 1.28e-8 against the grid’s 5.5e-9 — so the formula is a factor of two worse than a search.',
    optimal2:
      'For the central difference ∛ε predicts 6.06e-6 and gives 9.3e-12 — better than any point in the sweep, because the grid is coarse near the minimum. A rule of thumb that lands within a factor of two of the optimum is a good rule of thumb; what it is not is a substitute for measuring.',
    richardsonHead: 'Richardson extrapolation',
    richardson1:
      'D(h) = D + c·h² + O(h⁴), so (4·D(h/2) − D(h)) / 3 cancels the h² term. One more function evaluation buys two more orders of accuracy — and the same trick applied repeatedly is Romberg integration, for exactly the same reason:',
    richardsonTable: 'Richardson against the central difference it extrapolates',
    richardsonColumn: 'Richardson',
    richardson2:
      'At h = 1e-3 the error is 6.6e-14 against the central difference’s 1.7e-7 — six orders of magnitude for one extra call.',
    findingRichardson: 'The extrapolation’s best h is larger than that of the formula it extrapolates',
    findingRichardsonBody:
      'The trick removes truncation error only, so below h = 1e-3 the rounding error it cannot touch takes over and the answer gets worse: 2.0e-12 at 1e-4 and 2.0e-11 at 1e-5. Tuning the extrapolation with the central difference’s own best h gives a result a hundred times worse than it can deliver.',
    complexHead: 'The complex step, which does not subtract',
    complex1:
      'The expansion of f(x + ih) is f(x) + ih·f′(x) − h²f″(x)/2 − …, so the imaginary part is h·f′(x) + O(h³) and the real part never enters the division. There is nothing to cancel, so h can be taken absurdly small:',
    complex2:
      'Squire and Trapp, 1998, though the identity itself is Lyness and Moler’s from 1967. The cost is real: f has to be written in complex arithmetic, so abs, max and comparisons in its body need rethinking. For a function made of arithmetic and the usual transcendentals, it is a free exact derivative.',
    complexTable: 'Five methods on sin at x = 1, each at its own best setting',
    methodColumn: 'Method',
    valueColumn: 'Value',
    errorColumn: 'Relative error',
    findingComplex: 'The same double exactly, and still exact at h = 1e-200',
    findingComplexBody:
      'The result that makes the whole finite-difference apparatus look like a workaround. The returned value *is* Math.cos(1) — not close to it, identical to it — at 1e-20, at 1e-100 and at 1e-200. There is no step to tune, no U to find the bottom of, and no half of the digits to lose.',
    dualHead: 'Dual numbers: no step at all',
    dual1:
      'A value and its derivative carried together through every operation. Not an approximation and not symbolic differentiation either: no expression is built and nothing is simplified. Each arithmetic operation applies the chain rule to the pair it already holds, so the derivative arrives with the value — multiplication of duals *is* the product rule.',
    dual2:
      'It is in fact the same idea as the complex step with the redundant real part removed: i² = −1 becomes ε² = 0, and the O(h³) term the complex step still carries disappears with it.',
    findingDual: 'Automatic differentiation is exact in the rule, not in the rounding',
    findingDualBody:
      'A correction the measurement forced. "Automatic differentiation is exact" — and it is exact in the *rule*: no step, no truncation, no limit. It is not exact in the rounding. For x²e^x at x = 2 it returns 59.1124487914452 where 8e² is 59.112448791445196 — one unit in the last place apart, because the two expressions multiply the same numbers in a different order. Fifteen digits, where the best central difference manages seven.',
    closeHead: 'What to take from this',
    close1:
      'If the function is code you write — automatic differentiation, and there is nothing to argue about: no parameter to tune and no digits to lose. If it is code you can run in complex arithmetic — the complex step, at the same accuracy. If it is a black box that takes a double and returns a double — the central difference at ∛ε, knowing that you have eleven digits and not sixteen. And never the forward difference, which costs exactly what the central one costs and returns three fewer digits.',
    forwardName: 'Forward difference',
    centralName: 'Central difference',
    richardsonName: 'Richardson',
    complexName: 'Complex step',
    dualName: 'Dual numbers',
  },
}

const EXPONENTS = [-1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -12, -14, -16]
const TABLE_EXPONENTS = [-2, -4, -6, -8, -10, -14, -16]
const RICHARDSON_STEPS = [1e-1, 1e-2, 1e-3, 1e-4, 1e-5]
const EXACT = Math.cos(1)

export default function DerivativesLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [exponent, setExponent] = useState(-8)

  const h = 10 ** exponent
  const rows = useMemo(() => stepSweep(Math.sin, 1, EXACT, EXPONENTS), [])

  const chartSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesForward,
        slot: 0,
        points: rows.map((row) => ({
          x: row.h,
          y: row.forwardError === 0 ? Number.NaN : row.forwardError,
        })),
      },
      {
        name: copy.seriesCentral,
        slot: 1,
        points: rows.map((row) => ({
          x: row.h,
          y: row.centralError === 0 ? Number.NaN : row.centralError,
        })),
      },
    ],
    [copy, rows],
  )

  const comparison = useMemo(
    () => [
      {
        name: copy.forwardName,
        value: forwardDifference(Math.sin, 1, forwardOptimalStep(1)),
      },
      {
        name: copy.centralName,
        value: centralDifference(Math.sin, 1, centralOptimalStep(1)),
      },
      { name: copy.richardsonName, value: richardson(Math.sin, 1, 1e-3) },
      { name: copy.complexName, value: complexStep(sinComplex, 1) },
      { name: copy.dualName, value: differentiate(sinDual, 1) },
    ],
    [copy],
  )

  const productAutomatic = differentiate(
    (d) => multiplyDual(multiplyDual(d, d), expDual(d)),
    2,
  )

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.sweepHead}</h2>
      <p>{copy.sweep1}</p>

      <Controls>
        <Slider label={copy.stepLabel} value={exponent} min={-16} max={-1} onChange={setExponent} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutStep} value={h.toExponential(0)} />
        <Readout
          label={copy.readoutForward}
          value={formatValue(forwardDifference(Math.sin, 1, h), 10, locale)}
        />
        <Readout
          label={copy.readoutCentral}
          value={formatValue(centralDifference(Math.sin, 1, h), 10, locale)}
        />
        <Readout label={copy.readoutExact} value={formatValue(EXACT, 10, locale)} />
      </Readouts>

      <DataTable
        caption={copy.sweepTable}
        head={[copy.stepColumn, copy.forwardColumn, copy.centralColumn]}
        rows={TABLE_EXPONENTS.map((at) => {
          const row = rows.find((candidate) => Math.round(Math.log10(candidate.h)) === at)!
          return {
            key: String(at),
            cells: [
              `1e${at}`,
              row.forwardError === 0 ? '0' : row.forwardError.toExponential(2),
              row.centralError === 0 ? '0' : row.centralError.toExponential(2),
            ],
            numeric: [false, true, true],
          }
        })}
      />

      <p>{copy.sweep2}</p>

      <LineChart
        title={copy.chartTitle}
        subtitle={copy.chartSubtitle}
        series={chartSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisStep}
        yLabel={copy.axisError}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingHalf}>
        <p>{copy.findingHalfBody}</p>
        <p>
          <Mono>{`best forward h = ${bestStep(rows, 'forward').h.toExponential(0)}, error ${bestStep(
            rows,
            'forward',
          ).forwardError.toExponential(3)}`}</Mono>
          <br />
          <Mono>{`sqrt(EPSILON)  = ${Math.sqrt(Number.EPSILON).toExponential(3)}`}</Mono>
        </p>
      </Finding>

      <Finding title={copy.findingZero}>
        <p>{copy.findingZeroBody}</p>
        <p>
          <Mono>{`forwardDifference(Math.sin, 1, 1e-16) = ${forwardDifference(Math.sin, 1, 1e-16)}`}</Mono>
          <br />
          <Mono>{`Math.sin(1 + 1e-16) === Math.sin(1)   = ${Math.sin(1 + 1e-16) === Math.sin(1)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.optimalHead}</h2>
      <p>{copy.optimal1}</p>
      <p>{copy.optimal2}</p>

      <h2>{copy.richardsonHead}</h2>
      <p>{copy.richardson1}</p>

      <DataTable
        caption={copy.richardsonTable}
        head={[copy.stepColumn, copy.centralColumn, copy.richardsonColumn]}
        rows={RICHARDSON_STEPS.map((step) => ({
          key: String(step),
          cells: [
            step.toExponential(0),
            (Math.abs(centralDifference(Math.sin, 1, step) - EXACT) / EXACT).toExponential(2),
            (Math.abs(richardson(Math.sin, 1, step) - EXACT) / EXACT).toExponential(2),
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.richardson2}</p>

      <Finding title={copy.findingRichardson}>
        <p>{copy.findingRichardsonBody}</p>
      </Finding>

      <h2>{copy.complexHead}</h2>
      <p>{copy.complex1}</p>
      <p>
        <Mono>{`complexStep(sin, 1, 1e-20)  = ${complexStep(sinComplex, 1, 1e-20)}`}</Mono>
        <br />
        <Mono>{`complexStep(sin, 1, 1e-200) = ${complexStep(sinComplex, 1, 1e-200)}`}</Mono>
        <br />
        <Mono>{`Math.cos(1)                 = ${EXACT}`}</Mono>
      </p>
      <p>{copy.complex2}</p>

      <Finding title={copy.findingComplex}>
        <p>{copy.findingComplexBody}</p>
        <p>
          <Mono>{`complexStep(sin, 1, 1e-200) === Math.cos(1) = ${
            complexStep(sinComplex, 1, 1e-200) === EXACT
          }`}</Mono>
        </p>
      </Finding>

      <h2>{copy.dualHead}</h2>
      <p>{copy.dual1}</p>
      <p>{copy.dual2}</p>

      <DataTable
        caption={copy.complexTable}
        head={[copy.methodColumn, copy.valueColumn, copy.errorColumn]}
        rows={comparison.map((row) => ({
          key: row.name,
          cells: [
            row.name,
            <Mono key="v">{row.value.toPrecision(17)}</Mono>,
            row.value === EXACT ? '0' : (Math.abs(row.value - EXACT) / EXACT).toExponential(2),
          ],
          numeric: [false, true, true],
        }))}
      />

      <Finding title={copy.findingDual}>
        <p>{copy.findingDualBody}</p>
        <p>
          <Mono>{`dual  (x^2 e^x)'(2) = ${productAutomatic}`}</Mono>
          <br />
          <Mono>{`8 e^2               = ${8 * Math.E ** 2}`}</Mono>
          <br />
          <Mono>{`central difference  = ${centralDifference(
            (x) => x * x * Math.exp(x),
            2,
            centralOptimalStep(2),
          )}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
