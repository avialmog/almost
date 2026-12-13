import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  PI_DIGITS,
  expTaylor,
  expTaylorReflected,
  expm1Naive,
  growthDirect,
  growthViaLog1p,
  horner,
  log1pNaive,
  naivePolynomial,
  reduceExact,
  reduceNaive,
  relativeError,
} from '../numerics/series'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'expHead'
  | 'exp1'
  | 'expLabel'
  | 'readoutTaylor'
  | 'readoutReflected'
  | 'readoutExact'
  | 'readoutLargest'
  | 'exp2'
  | 'findingNegative'
  | 'findingNegativeBody'
  | 'expTitle'
  | 'expSubtitle'
  | 'axisX'
  | 'axisError'
  | 'seriesTaylor'
  | 'seriesReflected'
  | 'findingReflect'
  | 'findingReflectBody'
  | 'oneHead'
  | 'one1'
  | 'oneTable'
  | 'xColumn'
  | 'naiveColumn'
  | 'libraryColumn'
  | 'errorColumn'
  | 'one2'
  | 'growthHead'
  | 'growth1'
  | 'growthTable'
  | 'periodsColumn'
  | 'directColumn'
  | 'log1pColumn'
  | 'growth2'
  | 'findingNotFifteen'
  | 'findingNotFifteenBody'
  | 'reduceHead'
  | 'reduce1'
  | 'reduce2'
  | 'readoutPi'
  | 'readoutTruePi'
  | 'readoutSinPi'
  | 'readoutMultiples'
  | 'reduceTable'
  | 'angleColumn'
  | 'naiveReducedColumn'
  | 'exactReducedColumn'
  | 'sinNaiveColumn'
  | 'sinTrueColumn'
  | 'reduce3'
  | 'findingReduce'
  | 'findingReduceBody'
  | 'hornerHead'
  | 'horner1'
  | 'hornerTable'
  | 'routeColumn'
  | 'valueColumn'
  | 'horner2'
  | 'findingHorner'
  | 'findingHornerBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'טור טיילור מתכנס לתשובה הנכונה. המשפט הזה עוסק במתמטיקה והוא נכון; הוא אינו אומר דבר על מה שמחשב מקבל, כי התכנסות היא טענה על הגבול, ומחשב עוצר.',
    intro2:
      'שלושת הכישלונות כאן נוגעים כולם למה שקורה לפני הגבול: ביטול בין איברים, ביטול מול 1, וצמצום ארגומנט. לשניים הראשונים התרופה אלגברית — טור אחר, או נוסחה אחרת לאותו גודל. לשלישי התרופה היא יותר דיוק ממה שיש ל-double, וזאת הסיבה שה-sin של הספרייה התקנית נושא מאות ביטים של π בתוכו וצמצום שנכתב ביד לא.',
    expHead: 'הטור של e^x',
    exp1:
      'הטור נכון עבור x חיובי והרסני עבור x שלילי, והמימוש זהה — וזה העניין. שום דבר בקוד אינו מבדיל בין שני המקרים; הסימן של x מכריע אם האיברים מחזקים או מבטלים זה את זה, ושום זהירות בלולאה אינה יכולה לבטל ביטול שכבר קרה:',
    expLabel: 'הערך של x',
    readoutTaylor: 'הטור הישיר',
    readoutReflected: 'הטור עם היפוך',
    readoutExact: 'Math.exp',
    readoutLargest: 'האיבר הגדול ביותר בדרך',
    exp2:
      'ב-x = ‎−40 הטור סוכם 139 איברים, הגדול שבהם 1.5·10¹⁶, ומגיע ל-‎−3.17 במקום ל-4.2·10⁻¹⁸.',
    findingNegative: 'מספר שלילי, ו-e^x חיובי לכל x ממשי',
    findingNegativeBody:
      'זאת אותה תופעה כמו השונות השלילית בשיעור הסטטיסטיקה, ובשביל זה שניהם כאן: לא תשובה לא מדויקת אלא תשובה בלתי אפשרית. גם ‎−30 מחזיר שלילי, פחות דרמטית ובאותה מידה בלתי אפשרית. היחס בין האיבר הגדול לתשובה הוא מספר הספרות שהביטול אכל: ב-‎−5 הוא 3,900 ונשארות 13 ספרות; ב-‎−20 הוא 2·10¹⁶ ולא נשארת אף אחת.',
    expTitle: 'השגיאה היחסית של הטור מול x',
    expSubtitle:
      'ציר y לוגריתמי. הטור הישיר חוצה שגיאה יחסית של 1 — כלומר אפס ספרות נכונות — סביב x = ‎−20. הטור עם ההיפוך נשאר על 10⁻¹⁶ לכל אורך הטווח.',
    axisX: 'x',
    axisError: 'שגיאה יחסית',
    seriesTaylor: 'טור ישיר',
    seriesReflected: 'עם היפוך',
    findingReflect: 'חילוק אחד קונה בחזרה את כל הספרות',
    findingReflectBody:
      'התיקון כולו: מריצים את הטור במקום שבו כל האיברים חולקים סימן, ואז לוקחים הופכי. האיברים של e^|x| כולם חיוביים ולכן שום דבר לא מתבטל, וההופכי עולה חצי ulp. זה לא "שיפור" — זו תשובה נכונה במקום תשובה שגויה, בעלות של פעולה אחת.',
    oneHead: 'לחסר אחד ממשהו שהוא כמעט אחד',
    one1:
      'exp(x) − 1 עבור x קטן מחסר שני מספרים שמסכימים בכל ספרה שלקטן שבהם יש. expm1 קיים כי זה לא ניתן לתיקון במורד הזרם. log(1 + x) נכשל באותו מקום בדיוק ומאותה סיבה.',
    oneTable: 'expm1 ו-log1p מול הצורה המילולית',
    xColumn: 'x',
    naiveColumn: 'הצורה המילולית',
    libraryColumn: 'הפונקציה הייעודית',
    errorColumn: 'שגיאה יחסית',
    one2:
      'ב-1e-16 התוצאה היא אפס מדויק: exp(1e-16) מתעגל ל-1, ו-1 פחות 1 הוא 0. שיעור צמיחה של 1e-16 לצעד אינו קטן, הוא נעדר.',
    growthHead: 'ריבית קטנה מאוד, הרבה מאוד פעמים',
    growth1:
      '‎(1 + 1/n)^n שואף ל-e. בצורה הישירה, כבר ב-n = 10⁹ התוצאה שגויה בספרה השמינית; ב-10¹⁵ היא 3.035; וב-10¹⁶ היא 1 בדיוק, כי 1 + 1e-16 הוא 1 ו-1 בכל חזקה הוא 1. הריבית לא הפכה קטנה, היא נמחקה.',
    growthTable: 'אותו גבול בשתי דרכים',
    periodsColumn: 'תקופות',
    directColumn: 'ישיר',
    log1pColumn: 'דרך log1p',
    growth2:
      'ובריבית רגילה — 5% לשנה בהצמדה יומית לעשר שנים — שתי הצורות מסכימות עד הספרה ה-14. לדעת מתי שכתוב מיותר הוא אותו כישרון כמו לדעת מתי הוא הכרחי.',
    findingNotFifteen: 'גם הצורה הטובה מאבדת ספרות, ותיקנתי את עצמי על כך',
    findingNotFifteenBody:
      'כתבתי "חמש־עשרה ספרות" ונאלצתי לתקן. התוצאה של log1p נושאת שגיאה יחסית של כ-ulp, והכפלה ב-periods לפני ה-exp מעצימה אותה: ב-n = 10⁹ התשובה שגויה ב-1.4·10⁻⁹, לא ב-10⁻¹⁵. הצורה אינה מדויקת — היא *מותנית היטב*: השגיאה נשארת פרופורציונית לעיגול של פעולה אחת במקום לגדול עם n.',
    reduceHead: 'צמצום ארגומנט',
    reduce1:
      'Math.PI הוא 3.14159265358979311600 ו-π הוא 3.14159265358979323846. ההפרש — 1.2·10⁻¹⁶ — הוא כל הסיפור של הפרק הזה. ולכן sin(Math.PI) אינו 0: הוא הסינוס של המרחק בין Math.PI ל-π.',
    reduce2: 'השגיאה היא (מספר הכפולות שהוסרו) כפול (החוסר ב-2π):',
    readoutPi: 'Math.PI',
    readoutTruePi: 'π',
    readoutSinPi: 'sin(Math.PI)',
    readoutMultiples: 'כפולות שהוסרו ב-x הנוכחי',
    reduceTable: 'צמצום נאיבי מול צמצום מדויק',
    angleColumn: 'x',
    naiveReducedColumn: 'נאיבי',
    exactReducedColumn: 'מדויק',
    sinNaiveColumn: 'sin מהנאיבי',
    sinTrueColumn: 'Math.sin(x)',
    reduce3:
      'ב-x = 10¹⁶ הצמצום הנאיבי מחזיר ‎−4.0 — ערך שאינו אפילו בתוך (−π, π], כלומר הוא שגוי עוד לפני שהוא לא מדויק. הצמצום המדויק, ב-BigInt מול 36 ספרות של π, מסכים עם Math.sin עד עשר ספרות.',
    findingReduce: 'שתי ספריות שנכתבו בעשורים שונים מסכימות — וזה האימות',
    findingReduceBody:
      'הצמצום ב-BigInt כאן נושא 36 ספרות של π; ה-sin של המנוע נושא מאות ביטים בטבלה. שניהם מסכימים עד עשר ספרות על x = 10⁸, 10¹² ו-10¹⁶, והצמצום הנאיבי אינו מסכים עם אף אחד מהם. זה מה שהופך את המדידה לראיה: שני מימושים בלתי תלויים נותנים את אותה תשובה, והשלישי לא.',
    hornerHead: 'כלל הורנר, ומה שהוא לא מתקן',
    horner1:
      'הורנר משתמש ב-n כפלים מול n(n+1)/2 בצורה הנאיבית, והוא לעולם אינו יוצר חזקה של x. ציפיתי שהוא גם יציל פולינום בעל התניה גרועה. הוא לא:',
    hornerTable: '(x−1)⁸ מפותח למקדמים בינומיים, ב-x = 1.001',
    routeColumn: 'דרך',
    valueColumn: 'התוצאה',
    horner2:
      'הערך האמיתי הוא 10⁻²⁴. הורנר מחזיר 8.2·10⁻¹⁵ והסכום הנאיבי מחזיר ‎−1.6·10⁻¹⁴ — שלילי, לחזקה זוגית. שניהם רעש גמור.',
    findingHorner: 'ההתניה היא תכונה של המקדמים, לא של סדר החישוב',
    findingHornerBody:
      'זה תיקון שהמדידה כפתה עלי. הביטול כאן נמצא במקדמים — 1, ‎−8, 28, ‎−56, 70, ‎−56, 28, ‎−8, 1 — ושום סדר חישוב אינו יכול לבטל אותו. על פולינום מתנהג היטב מדרגה 29 הורנר והצורה הנאיבית מסכימים עד הספרה ה-15. הטענה של הורנר היא עלות, וזה כל מה שהיא.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שלוש תרופות לשלוש מחלות, ואף אחת מהן אינה "לחשב יותר בזהירות". לביטול בין איברים — טור אחר. לביטול מול אחד — expm1 ו-log1p, שקיימות בכל ספרייה תקנית בדיוק בשביל זה. לצמצום ארגומנט — יותר ביטים של π ממה שיש ב-double, כלומר לקרוא ל-sin של הספרייה ולא לכתוב צמצום. ומה שלא קיים: תיקון שמתקן את שלושתם.',
  },
  en: {
    intro1:
      'A Taylor series converges to the right answer. That sentence is about mathematics and it is true; it says nothing about what a computer gets, because convergence is a statement about the limit, and a computer stops.',
    intro2:
      'The three failures here are all about what happens before the limit: cancellation between terms, cancellation against 1, and argument reduction. For the first two the cure is algebraic — a different series, or a different formula for the same quantity. For the third the cure is more precision than a double has, which is why the standard library’s sin carries hundreds of bits of π internally and a hand-rolled reduction does not.',
    expHead: 'The series for e^x',
    exp1:
      'The series is correct for positive x and disastrous for negative x, and the implementation is identical — which is the point. Nothing in the code distinguishes the two cases; the sign of x decides whether the terms reinforce or cancel, and no care in the loop can undo a cancellation that has already happened:',
    expLabel: 'The value of x',
    readoutTaylor: 'Direct series',
    readoutReflected: 'Series with reflection',
    readoutExact: 'Math.exp',
    readoutLargest: 'Largest term along the way',
    exp2:
      'At x = −40 the series summed 139 terms, the largest of them 1.5e16, and arrived at −3.17 instead of 4.2e-18.',
    findingNegative: 'A negative number, and e^x is positive for every real x',
    findingNegativeBody:
      'This is the same phenomenon as the negative variance in the statistics lesson, and that is why both are here: not an inaccurate answer but an impossible one. −30 returns a negative too, less dramatically and just as impossibly. The ratio of the largest term to the answer is the number of digits the cancellation ate: at −5 it is 3,900 and 13 digits survive; at −20 it is 2e16 and none do.',
    expTitle: 'Relative error of the series against x',
    expSubtitle:
      'Logarithmic y axis. The direct series crosses a relative error of 1 — which is to say zero correct digits — around x = −20. The reflected series stays at 1e-16 across the whole range.',
    axisX: 'x',
    axisError: 'Relative error',
    seriesTaylor: 'Direct series',
    seriesReflected: 'With reflection',
    findingReflect: 'One division buys back every digit',
    findingReflectBody:
      'The whole repair: run the series where all the terms share a sign, then take a reciprocal. The terms of e^|x| are all positive so nothing cancels, and the reciprocal costs half an ulp. This is not an "improvement" — it is a correct answer instead of a wrong one, at the cost of one operation.',
    oneHead: 'Subtracting one from something that is nearly one',
    one1:
      'exp(x) − 1 for small x subtracts two numbers that agree to every digit the smaller one has. expm1 exists because that is not fixable downstream. log(1 + x) fails at exactly the same place for exactly the same reason.',
    oneTable: 'expm1 and log1p against the literal form',
    xColumn: 'x',
    naiveColumn: 'The literal form',
    libraryColumn: 'The dedicated function',
    errorColumn: 'Relative error',
    one2:
      'At 1e-16 the result is exactly zero: exp(1e-16) rounds to 1, and 1 minus 1 is 0. A growth rate of 1e-16 per step is not small, it is absent.',
    growthHead: 'A very small rate, a very large number of times',
    growth1:
      '(1 + 1/n)^n tends to e. In the direct form, already at n = 1e9 the result is wrong in the eighth digit; at 1e15 it is 3.035; and at 1e16 it is exactly 1, because 1 + 1e-16 is 1 and 1 to any power is 1. The rate did not become small, it was deleted.',
    growthTable: 'The same limit two ways',
    periodsColumn: 'Periods',
    directColumn: 'Direct',
    log1pColumn: 'Via log1p',
    growth2:
      'And at an ordinary rate — 5% a year compounded daily for ten years — the two forms agree to the fourteenth digit. Knowing when a rewrite is unnecessary is the same skill as knowing when it is not.',
    findingNotFifteen: 'Even the good form loses digits, and I had to correct myself about it',
    findingNotFifteenBody:
      'I wrote "fifteen digits" and had to correct it. log1p’s own result carries a relative error of about an ulp, and multiplying by periods before the exp amplifies it: at n = 1e9 the answer is off by 1.4e-9, not by 1e-15. The form is not exact — it is *well conditioned*: the error stays proportional to the rounding of one operation instead of growing with n.',
    reduceHead: 'Argument reduction',
    reduce1:
      'Math.PI is 3.14159265358979311600 and π is 3.14159265358979323846. The difference — 1.2e-16 — is the whole story of this section. And it is why sin(Math.PI) is not 0: it is the sine of how far Math.PI is from π.',
    reduce2: 'The error is (multiples removed) × (the shortfall in 2π):',
    readoutPi: 'Math.PI',
    readoutTruePi: 'π',
    readoutSinPi: 'sin(Math.PI)',
    readoutMultiples: 'Multiples removed at the current x',
    reduceTable: 'Naive reduction against exact reduction',
    angleColumn: 'x',
    naiveReducedColumn: 'Naive',
    exactReducedColumn: 'Exact',
    sinNaiveColumn: 'sin of the naive',
    sinTrueColumn: 'Math.sin(x)',
    reduce3:
      'At x = 1e16 the naive reduction returns −4.0 — a value that is not even inside (−π, π], so it is wrong before it is inaccurate. The exact reduction, in BigInt against 36 digits of π, agrees with Math.sin to ten digits.',
    findingReduce: 'Two libraries written decades apart agree — and that is the verification',
    findingReduceBody:
      'The BigInt reduction here carries 36 digits of π; the engine’s sin carries hundreds of bits in a table. The two agree to ten digits at x = 1e8, 1e12 and 1e16, and the naive reduction agrees with neither. That is what makes the measurement evidence: two independent implementations give the same answer, and the third does not.',
    hornerHead: "Horner's rule, and what it does not fix",
    horner1:
      'Horner uses n multiplications against the naive form’s n(n+1)/2, and it never forms a power of x. I expected it also to rescue an ill-conditioned polynomial. It does not:',
    hornerTable: '(x−1)^8 expanded into binomial coefficients, at x = 1.001',
    routeColumn: 'Route',
    valueColumn: 'Result',
    horner2:
      'The true value is 1e-24. Horner returns 8.2e-15 and the naive sum returns −1.6e-14 — negative, for an even power. Both are entirely noise.',
    findingHorner: 'Conditioning is a property of the coefficients, not of the evaluation order',
    findingHornerBody:
      'This is a correction the measurement forced on me. The cancellation here is in the coefficients — 1, −8, 28, −56, 70, −56, 28, −8, 1 — and no evaluation order can undo it. On a well-behaved degree-29 polynomial, Horner and the naive form agree to the fifteenth digit. Horner’s claim is cost, and that is all it is.',
    closeHead: 'What to take from this',
    close1:
      'Three cures for three diseases, and not one of them is "compute more carefully". For cancellation between terms — a different series. For cancellation against one — expm1 and log1p, which exist in every standard library for exactly this. For argument reduction — more bits of π than a double has, which means calling the library’s sin rather than writing a reduction. And what does not exist: one fix that addresses all three.',
  },
}

const EXP_POINTS = [-40, -30, -25, -20, -15, -10, -5, -1, 1, 5, 10]
const SMALL_X = [1e-5, 1e-8, 1e-10, 1e-13, 1e-16]
const GROWTH_EXPONENTS = [9, 12, 15, 16, 17]
const ANGLES = [1e3, 1e8, 1e12, 1e16]
const EXPANDED = [1, -8, 28, -56, 70, -56, 28, -8, 1]
const WELL_BEHAVED = Array.from({ length: 30 }, (_, i) => 1 / (i + 1))

export default function SeriesLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [x, setX] = useState(-40)

  const direct = expTaylor(x)
  const reflected = expTaylorReflected(x)

  const expSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesTaylor,
        slot: 0,
        points: EXP_POINTS.map((at) => {
          const error = relativeError(expTaylor(at).value, Math.exp(at))
          return { x: at, y: error === 0 ? Number.NaN : error }
        }),
      },
      {
        name: copy.seriesReflected,
        slot: 1,
        points: EXP_POINTS.map((at) => {
          const error = relativeError(expTaylorReflected(at).value, Math.exp(at))
          return { x: at, y: error === 0 ? Number.NaN : error }
        }),
      },
    ],
    [copy],
  )

  const naiveReduction = reduceNaive(1e16)

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.expHead}</h2>
      <p>{copy.exp1}</p>

      <Controls>
        <Slider label={copy.expLabel} value={x} min={-40} max={10} onChange={setX} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutTaylor} value={formatValue(direct.value, 6, locale)} />
        <Readout label={copy.readoutReflected} value={formatValue(reflected.value, 6, locale)} />
        <Readout label={copy.readoutExact} value={formatValue(Math.exp(x), 6, locale)} />
        <Readout label={copy.readoutLargest} value={formatValue(direct.largestTerm, 4, locale)} />
      </Readouts>

      <p>{copy.exp2}</p>

      <Finding title={copy.findingNegative}>
        <p>{copy.findingNegativeBody}</p>
        <p>
          <Mono>{`expTaylor(-40).value = ${expTaylor(-40).value}`}</Mono>
          <br />
          <Mono>{`Math.exp(-40)        = ${Math.exp(-40)}`}</Mono>
        </p>
      </Finding>

      <LineChart
        title={copy.expTitle}
        subtitle={copy.expSubtitle}
        series={expSeries}
        yScale="log"
        xLabel={copy.axisX}
        yLabel={copy.axisError}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingReflect}>
        <p>{copy.findingReflectBody}</p>
      </Finding>

      <h2>{copy.oneHead}</h2>
      <p>{copy.one1}</p>

      <DataTable
        caption={copy.oneTable}
        head={[copy.xColumn, copy.naiveColumn, copy.libraryColumn, copy.errorColumn]}
        rows={SMALL_X.map((at) => ({
          key: String(at),
          cells: [
            at.toExponential(0),
            <Mono key="n">{expm1Naive(at).toExponential(6)}</Mono>,
            <Mono key="l">{Math.expm1(at).toExponential(6)}</Mono>,
            relativeError(expm1Naive(at), Math.expm1(at)).toExponential(2),
          ],
          numeric: [true, true, true, true],
        }))}
      />

      <p>{copy.one2}</p>
      <p>
        <Mono>{`log1pNaive(1e-16) = ${log1pNaive(1e-16)}, Math.log1p(1e-16) = ${Math.log1p(
          1e-16,
        )}`}</Mono>
      </p>

      <h2>{copy.growthHead}</h2>
      <p>{copy.growth1}</p>

      <DataTable
        caption={copy.growthTable}
        head={[copy.periodsColumn, copy.directColumn, copy.log1pColumn]}
        rows={GROWTH_EXPONENTS.map((exponent) => ({
          key: String(exponent),
          cells: [
            `10^${exponent}`,
            formatValue(growthDirect(10 ** -exponent, 10 ** exponent), 10, locale),
            formatValue(growthViaLog1p(10 ** -exponent, 10 ** exponent), 10, locale),
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.growth2}</p>

      <Finding title={copy.findingNotFifteen}>
        <p>{copy.findingNotFifteenBody}</p>
        <p>
          <Mono>{`relative error at n = 1e9: direct ${relativeError(
            growthDirect(1e-9, 1e9),
            Math.E,
          ).toExponential(2)}, via log1p ${relativeError(
            growthViaLog1p(1e-9, 1e9),
            Math.E,
          ).toExponential(2)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.reduceHead}</h2>
      <p>{copy.reduce1}</p>
      <p>{copy.reduce2}</p>

      <Readouts>
        <Readout label={copy.readoutPi} value={Math.PI.toPrecision(20)} />
        <Readout label={copy.readoutTruePi} value={PI_DIGITS.slice(0, 21)} />
        <Readout label={copy.readoutSinPi} value={Math.sin(Math.PI).toExponential(4)} />
        <Readout
          label={copy.readoutMultiples}
          value={naiveReduction.multiples.toExponential(2)}
        />
      </Readouts>

      <DataTable
        caption={copy.reduceTable}
        head={[
          copy.angleColumn,
          copy.naiveReducedColumn,
          copy.exactReducedColumn,
          copy.sinNaiveColumn,
          copy.sinTrueColumn,
        ]}
        rows={ANGLES.map((angle) => {
          const naive = reduceNaive(angle)
          const exact = reduceExact(angle)
          return {
            key: String(angle),
            cells: [
              angle.toExponential(0),
              naive.reduced.toFixed(7),
              exact.toFixed(7),
              Math.sin(naive.reduced).toFixed(9),
              Math.sin(angle).toFixed(9),
            ],
            numeric: [true, true, true, true, true],
          }
        })}
      />

      <p>{copy.reduce3}</p>

      <Finding title={copy.findingReduce}>
        <p>{copy.findingReduceBody}</p>
      </Finding>

      <h2>{copy.hornerHead}</h2>
      <p>{copy.horner1}</p>

      <DataTable
        caption={copy.hornerTable}
        head={[copy.routeColumn, copy.valueColumn]}
        rows={[
          {
            key: 'horner',
            cells: ['Horner', <Mono key="v">{horner(EXPANDED, 1.001).toExponential(6)}</Mono>],
            numeric: [false, true],
          },
          {
            key: 'naive',
            cells: [
              copy.naiveColumn,
              <Mono key="v">{naivePolynomial(EXPANDED, 1.001).toExponential(6)}</Mono>,
            ],
            numeric: [false, true],
          },
          {
            key: 'true',
            cells: ['(x−1)^8', <Mono key="v">{((1.001 - 1) ** 8).toExponential(6)}</Mono>],
            numeric: [false, true],
          },
        ]}
      />

      <p>{copy.horner2}</p>

      <Finding title={copy.findingHorner}>
        <p>{copy.findingHornerBody}</p>
        <p>
          <Mono>{`degree 29 at x = 1.5: Horner ${horner(WELL_BEHAVED, 1.5).toPrecision(
            17,
          )}, naive ${naivePolynomial(WELL_BEHAVED, 1.5).toPrecision(17)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
