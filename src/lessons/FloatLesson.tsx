import { useMemo, useState } from 'react'
import { LineChart } from '../charts/LineChart'
import { useChartLabels } from '../charts/useChartLabels'
import { formatValue } from '../charts/scale'
import {
  EPSILON,
  MIN_SUBNORMAL,
  correctDigits,
  decompose,
  digitsLostSubtracting,
  quadraticNaive,
  quadraticStable,
  sumKahan,
  sumNaive,
  sumNeumaier,
  sumPairwise,
  ulp,
} from '../numerics/float'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'anatomyHead'
  | 'anatomy1'
  | 'anatomy2'
  | 'signLabel'
  | 'exponentLabel'
  | 'significandLabel'
  | 'kindLabel'
  | 'exactLabel'
  | 'pickNumber'
  | 'tenthHead'
  | 'tenth1'
  | 'tenth2'
  | 'thirdFinding'
  | 'thirdFindingBody'
  | 'ulpHead'
  | 'ulp1'
  | 'ulp2'
  | 'ulpChartTitle'
  | 'ulpChartSubtitle'
  | 'ulpAxisX'
  | 'ulpAxisY'
  | 'epsilonHead'
  | 'epsilon1'
  | 'epsilonFinding'
  | 'epsilonFindingBody'
  | 'epsilonLabel'
  | 'subnormalLabel'
  | 'ratioLabel'
  | 'cancelHead'
  | 'cancel1'
  | 'cancel2'
  | 'cancelSlider'
  | 'cancelLost'
  | 'cancelNaive'
  | 'cancelStable'
  | 'cancelDigits'
  | 'cancelChartTitle'
  | 'cancelChartSubtitle'
  | 'cancelAxisX'
  | 'cancelAxisY'
  | 'cancelNaiveSeries'
  | 'cancelStableSeries'
  | 'sumHead'
  | 'sum1'
  | 'sum2'
  | 'sumFinding'
  | 'sumFindingBody'
  | 'sumTableCaption'
  | 'sumMethod'
  | 'sumResult'
  | 'sumError'
  | 'sumChartTitle'
  | 'sumChartSubtitle'
  | 'sumAxisX'
  | 'sumAxisY'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'מחשב מחזיק מספר ממשי ב-64 ביט: ביט סימן אחד, 11 ביט לחזקה של שתיים, ו-52 ביט למנטיסה. מכאן שיש בדיוק 2⁶⁴ מספרים שאפשר להחזיק, ואין שום דרך להחזיק את כל השאר. כל מספר שאינו אחד מהם מעוגל לשכן הקרוב ביותר — ומשם הוא הופך להיות המספר שעליו המחשב עובד.',
    intro2:
      'זה לא פגם בתקן. זה התקן. השאלה היחידה היא עד כמה העיגול הזה משנה, ובאיזה מקומות הוא מצטבר עד שהוא כן משנה.',
    anatomyHead: 'מה בעצם מאוחסן',
    anatomy1:
      'הנה פירוק של מספר לשדות שהוא באמת עשוי מהם. הביט הראשון הוא הסימן, 11 הבאים הם החזקה כפי שהיא מאוחסנת, וה-52 האחרונים הם המנטיסה — בלי ה-1 שלפני הנקודה, שלא נשמר אלא מונח.',
    anatomy2:
      'ה-1 המונח הוא הסיבה שאפשר לדחוס 53 ביט של דיוק ל-52 ביט של אחסון. גם הסיבה שיש מספרים תת-נורמליים: כששדה החזקה הוא אפס, ה-1 המונח נעלם, והחזקה נתקעת בתחתית הטווח במקום להמשיך לרדת.',
    signLabel: 'סימן',
    exponentLabel: 'חזקה (אחרי הסרת ההיסט)',
    significandLabel: 'מנטיסה',
    kindLabel: 'סוג',
    exactLabel: 'הערך המדויק שמאוחסן',
    pickNumber: 'מספר',
    tenthHead: 'למה 0.1 + 0.2 אינו 0.3',
    tenth1:
      'עשירית אינה ניתנת לייצוג בבסיס שתיים, בדיוק כפי ששליש אינו ניתן לייצוג בבסיס עשר. מה שמאוחסן בפועל הוא השבר הבינארי הקרוב ביותר, והערך העשרוני המדויק שלו הוא זה:',
    tenth2:
      'הסכום של שתי הטעויות האלה הוא הטעות השלישית, ואף אחת מהן אינה אפס. הביטוי 0.1 + 0.2 === 0.3 הוא שקר, וזה השקר המפורסם ביותר בתחום — אבל הוא גם מטעה, כי הוא מרמז שהבעיה היא בחיבור. הבעיה קרתה כבר בכתיבת הספרות.',
    thirdFinding: 'והפוך: לפעמים העיגולים מתקזזים',
    thirdFindingBody:
      'כתבתי כאן בתחילה ש-(1/3)·3 אינו 1. הוא כן, בדיוק. 1/3 מעוגל למטה, והכפל ב-3 מעוגל חזרה למעלה אל 1 בדיוק. "לא מדויק" אינו אומר "לא נכון" — זה אומר שאי אפשר לדעת בלי לבדוק.',
    ulpHead: 'הרווח בין שני מספרים שכנים',
    ulp1:
      'המרחק למספר הבא (ה-ulp, unit in the last place) אינו קבוע. הוא פרופורציונלי לגודל: סביב 1 הוא כ-2.2·10⁻¹⁶, סביב מיליון הוא כ-10⁻¹⁰, וסביב 2⁵³ הוא 2 — כלומר שם אין בכלל מספרים שלמים אי-זוגיים.',
    ulp2:
      'זו הסיבה שלשאול "מה הדיוק של double" אין תשובה במספרים מוחלטים. יש תשובה אחת ביחסיים, והיא כ-16 ספרות עשרוניות, בכל סדר גודל.',
    ulpChartTitle: 'הרווח בין שכנים גדל עם הגודל',
    ulpChartSubtitle:
      'שני הצירים לוגריתמיים, ולכן הקו הישר הוא העובדה עצמה: הרווח פרופורציונלי לערך. הקפיצות הן מעברי חזקה.',
    ulpAxisX: 'הערך',
    ulpAxisY: 'המרחק למספר הבא',
    epsilonHead: 'אפסילון של מכונה הוא דיוק יחסי',
    epsilon1:
      'אפסילון של מכונה הוא הרווח בין 1 לבין המספר שאחריו. הוא אינו המספר הקטן ביותר שאפשר להחזיק — זה מספר אחר לגמרי, קטן ממנו פי 10²⁹².',
    epsilonFinding: 'מלכודת ב-.NET',
    epsilonFindingBody:
      'ב-C#, double.Epsilon הוא לא אפסילון של מכונה אלא המספר התת-נורמלי הקטן ביותר — הפוך מכמעט כל שפה אחרת. קוד שמשתמש בו כסף לטולרנס משווה למעשה לאפס, והטעות שקטה לגמרי. בפורט ל-C# של האוסף הזה היה צריך להגדיר Float.Epsilon בנפרד בדיוק מהסיבה הזאת.',
    epsilonLabel: 'אפסילון של מכונה',
    subnormalLabel: 'התת-נורמלי הקטן ביותר',
    ratioLabel: 'היחס ביניהם',
    cancelHead: 'חיסור שמוחק ספרות',
    cancel1:
      'כשמחסרים שני מספרים קרובים, הספרות המשותפות שלהם מתבטלות — ומה שנשאר הוא הספרות הנמוכות, שהן בדיוק אלה שבהן יש הכי פחות מידע. הפעולה עצמה מדויקת; המידע אבד לפני שהגיע אליה.',
    cancel2:
      'הנוסחה לפתרון משוואה ריבועית היא המקרה הקלאסי. כאשר b² גדול בהרבה מ-4ac, אחד משני השורשים מחושב כהפרש של שני מספרים כמעט שווים. הנוסחה החלופית — דרך מכפלת השורשים — נותנת את אותו שורש בלי החיסור.',
    cancelSlider: 'גודל המקדם b',
    cancelLost: 'ספרות שאבדו בחיסור',
    cancelNaive: 'השורש הקטן, בנוסחה הרגילה',
    cancelStable: 'אותו שורש, דרך המכפלה',
    cancelDigits: 'ספרות נכונות בנוסחה הרגילה',
    cancelChartTitle: 'שתי נוסחאות לאותו שורש',
    cancelChartSubtitle:
      'כמה ספרות עשרוניות נכונות יש בשורש הקטן, כפונקציה של b. הנוסחה היציבה שומרת על כל 16; הרגילה מאבדת שתיים לכל סדר גודל.',
    cancelAxisX: 'b',
    cancelAxisY: 'ספרות נכונות',
    cancelNaiveSeries: 'הנוסחה הרגילה',
    cancelStableSeries: 'דרך מכפלת השורשים',
    sumHead: 'לסכום הרבה מספרים',
    sum1:
      'חיבור של רשימה ארוכה בלופ פשוט מצטבר טעות: בכל שלב הסכום הרץ גדול מהאיבר הבא, ולכן העיגול מוחק חלק מהאיבר. סכימה מפוצה שומרת את מה שנמחק ומחזירה אותו בשלב הבא.',
    sum2:
      'שתי הגרסאות המקובלות הן של Kahan ושל Neumaier. ההבדל ביניהן מתגלה רק כשאיבר בודד גדול בהרבה מהסכום הרץ — וזה בדיוק המקרה שבדוגמה הבאה.',
    sumFinding: 'קהאן אינו הבטחה',
    sumFindingBody:
      'הדוגמה הזאת נמצאה בטעות: בפורט ל-C# הוקלדה רשימה עם שבע יחידות במקום תשע. התוצאה הנכונה היא 7. סכימה נאיבית מחזירה 0, Neumaier מחזיר 7 בדיוק, ו-Kahan מחזיר 8. סכימה מפוצה היא שיפור גדול, לא אחריות.',
    sumTableCaption: 'סכום של [10¹⁶, 1, 1, 1, 1, 1, 1, 1, −10¹⁶]',
    sumMethod: 'שיטה',
    sumResult: 'תוצאה',
    sumError: 'טעות',
    sumChartTitle: 'טעות הסכימה גדלה עם מספר האיברים',
    sumChartSubtitle:
      'סכימה של n עותקים של 0.1, שהסכום המדויק שלהם ידוע. ציר ה-y לוגריתמי; קו שבור הוא טעות שהתאפסה בדיוק.',
    sumAxisX: 'מספר האיברים',
    sumAxisY: 'טעות מוחלטת',
    closeHead: 'מה לקחת מכאן',
    close1:
      'לא "לא לסמוך על מספרים ממשיים". אלא: הטעות היחסית בכל פעולה בודדת היא בגודל אפסילון, וזה כלום. מה שמסוכן הוא הצטברות — וחיסור של מספרים קרובים, שמגדיל טעות קיימת בסדרי גודל במכה אחת. שאר השיעורים כאן הם בעצם וריאציות על שני המשפטים האלה.',
  },
  en: {
    intro1:
      'A computer holds a real number in 64 bits: one sign bit, 11 for a power of two, and 52 for the significand. So there are exactly 2⁶⁴ numbers it can hold, and no way at all to hold any of the others. Anything that is not one of them is rounded to the nearest one that is — and from then on, that is the number the computer is working with.',
    intro2:
      'This is not a flaw in the standard. It is the standard. The only question is how much the rounding matters, and where it accumulates until it does.',
    anatomyHead: 'What is actually stored',
    anatomy1:
      'Here is a number pulled apart into the fields it is really made of. The first bit is the sign, the next 11 are the exponent as stored, and the last 52 are the significand — without the leading 1 before the point, which is not stored but assumed.',
    anatomy2:
      'That assumed 1 is how 53 bits of precision fit into 52 bits of storage. It is also where the subnormal numbers come from: when the exponent field is zero the assumed 1 disappears, and the exponent pins at the bottom of its range instead of continuing downwards.',
    signLabel: 'Sign',
    exponentLabel: 'Exponent (bias removed)',
    significandLabel: 'Significand',
    kindLabel: 'Kind',
    exactLabel: 'The exact value stored',
    pickNumber: 'Number',
    tenthHead: 'Why 0.1 + 0.2 is not 0.3',
    tenth1:
      'A tenth is not representable in base two, exactly as a third is not representable in base ten. What gets stored is the nearest binary fraction, and its exact decimal value is this:',
    tenth2:
      'The sum of those two errors is not the third error, and none of them is zero. So 0.1 + 0.2 === 0.3 is false, which is the most famous fact in this subject — and also a misleading one, because it suggests the problem is in the addition. The problem happened when the digits were written down.',
    thirdFinding: 'And the other way: sometimes the roundings cancel',
    thirdFindingBody:
      'I first wrote here that (1/3)·3 is not 1. It is, exactly. 1/3 rounds down, and multiplying by 3 rounds back up to exactly 1. "Inexact" does not mean "wrong" — it means there is no way to know without checking.',
    ulpHead: 'The gap between neighbours',
    ulp1:
      'The distance to the next number — the ulp, for unit in the last place — is not constant. It is proportional to magnitude: around 1 it is about 2.2·10⁻¹⁶, around a million about 10⁻¹⁰, and around 2⁵³ it is 2, which is to say there are no odd integers up there at all.',
    ulp2:
      'That is why "how precise is a double" has no answer in absolute terms. It has one answer in relative terms — about 16 decimal digits — and that answer holds at every magnitude.',
    ulpChartTitle: 'The gap between neighbours grows with magnitude',
    ulpChartSubtitle:
      'Both axes logarithmic, so the straight line is the fact itself: the gap is proportional to the value. The steps are the exponent boundaries.',
    ulpAxisX: 'Value',
    ulpAxisY: 'Distance to the next number',
    epsilonHead: 'Machine epsilon is a relative precision',
    epsilon1:
      'Machine epsilon is the gap between 1 and the next number after it. It is not the smallest number a double can hold — that is a completely different number, smaller by a factor of 10²⁹².',
    epsilonFinding: 'A trap in .NET',
    epsilonFindingBody:
      'In C#, double.Epsilon is not machine epsilon but the smallest subnormal — the opposite of nearly every other language. Code that uses it as a tolerance is in effect comparing against zero, and the mistake is completely silent. The C# port of this collection had to define its own Float.Epsilon for exactly this reason.',
    epsilonLabel: 'Machine epsilon',
    subnormalLabel: 'Smallest subnormal',
    ratioLabel: 'The ratio between them',
    cancelHead: 'Subtraction that erases digits',
    cancel1:
      'Subtracting two nearby numbers cancels the digits they share, and what survives is the low-order digits — which are exactly the ones carrying the least information. The operation itself is exact; the information was gone before it got there.',
    cancel2:
      'The quadratic formula is the classic case. When b² is much larger than 4ac, one of the two roots is computed as the difference of two nearly equal numbers. The alternative form — through the product of the roots — gets the same root without the subtraction.',
    cancelSlider: 'Size of the coefficient b',
    cancelLost: 'Digits lost in the subtraction',
    cancelNaive: 'The small root, by the usual formula',
    cancelStable: 'The same root, through the product',
    cancelDigits: 'Correct digits in the usual formula',
    cancelChartTitle: 'Two formulas for the same root',
    cancelChartSubtitle:
      'How many correct decimal digits the small root has, against b. The stable form keeps all 16; the usual one loses two per order of magnitude.',
    cancelAxisX: 'b',
    cancelAxisY: 'Correct digits',
    cancelNaiveSeries: 'The usual formula',
    cancelStableSeries: 'Through the product of roots',
    sumHead: 'Adding up a lot of numbers',
    sum1:
      'Adding a long list in a plain loop accumulates error: at each step the running total is larger than the next term, so the rounding erases part of that term. Compensated summation keeps what was erased and feeds it back in at the next step.',
    sum2:
      'The two standard versions are Kahan’s and Neumaier’s. The difference between them only shows when a single term dwarfs the running total — which is exactly the case in the example below.',
    sumFinding: 'Kahan is not a guarantee',
    sumFindingBody:
      'This example was found by accident: the C# port mistyped the list with seven ones instead of nine. The right answer is 7. Naive summation returns 0, Neumaier returns exactly 7, and Kahan returns 8. Compensated summation is a large improvement, not an assurance.',
    sumTableCaption: 'The sum of [10¹⁶, 1, 1, 1, 1, 1, 1, 1, −10¹⁶]',
    sumMethod: 'Method',
    sumResult: 'Result',
    sumError: 'Error',
    sumChartTitle: 'Summation error grows with the number of terms',
    sumChartSubtitle:
      'Adding n copies of 0.1, whose exact sum is known. The y axis is logarithmic, so a break in a line is an error of exactly zero.',
    sumAxisX: 'Number of terms',
    sumAxisY: 'Absolute error',
    closeHead: 'What to take from this',
    close1:
      'Not "do not trust floating point". Rather: the relative error of any single operation is about epsilon, and that is nothing. What is dangerous is accumulation — and subtracting nearby numbers, which inflates an existing error by orders of magnitude in one step. Most of the other lessons here are variations on those two sentences.',
  },
}

/** A few numbers worth pulling apart, each for a different reason. */
const SPECIMENS = [0.1, 0.5, 1, 1 / 3, 2 ** 53, MIN_SUBNORMAL, 0, Number.POSITIVE_INFINITY]

/**
 * The exact decimal value of a double.
 *
 * Every double is a dyadic rational, so it has a terminating decimal expansion — and that
 * expansion is the honest answer to "what is stored". JavaScript's own `toString` deliberately
 * prints the shortest string that round-trips, which for 0.1 is "0.1", hiding the whole point.
 * 55 places is enough to show the error on every specimen here and not so many as to be
 * unreadable. The spec allows toFixed up to 100 places; a linter that caps it at 20 is quoting
 * ES5, where it was capped at 20 and threw above it.
 */
function exactDecimal(value: number): string {
  if (!Number.isFinite(value)) return String(value)
  // oxlint-disable-next-line number-arg-out-of-range -- 55 is legal since ES2018; see above
  return value.toFixed(55).replace(/0+$/, '').replace(/\.$/, '')
}

export default function FloatLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [specimen, setSpecimen] = useState(0)
  const [bExponent, setBExponent] = useState(6)

  const value = SPECIMENS[specimen]!
  const parts = decompose(value)

  const ulpSeries = useMemo(() => {
    const points: { x: number; y: number }[] = []
    for (let power = -10; power <= 20; power += 0.25) {
      const at = 10 ** power
      points.push({ x: at, y: ulp(at) })
    }
    return [{ name: 'ulp', points }]
  }, [])

  const b = 10 ** bExponent
  const naive = quadraticNaive(1, b, 1)
  const stable = quadraticStable(1, b, 1)
  const lost = digitsLostSubtracting(b, Math.sqrt(b * b - 4))

  const quadraticSeries = useMemo(() => {
    const naivePoints: { x: number; y: number }[] = []
    const stablePoints: { x: number; y: number }[] = []
    for (let power = 1; power <= 9; power += 0.25) {
      const coefficient = 10 ** power
      // Reference answer: the product of the roots is c/a = 1, so the small root is the
      // reciprocal of the large one — and the large one is computed by an addition, which is
      // not subject to cancellation at all. So this reference is itself trustworthy.
      const large = (coefficient + Math.sqrt(coefficient * coefficient - 4)) / 2
      const exact = 1 / large
      naivePoints.push({
        x: coefficient,
        y: correctDigits(quadraticNaive(1, coefficient, 1)[0], exact),
      })
      stablePoints.push({
        x: coefficient,
        y: correctDigits(quadraticStable(1, coefficient, 1)[0], exact),
      })
    }
    return [
      { name: copy.cancelNaiveSeries, points: naivePoints, slot: 1 },
      { name: copy.cancelStableSeries, points: stablePoints, slot: 0 },
    ]
  }, [copy.cancelNaiveSeries, copy.cancelStableSeries])

  const sevenOnes = useMemo(() => [1e16, 1, 1, 1, 1, 1, 1, 1, -1e16], [])

  const summationSeries = useMemo(() => {
    const methods = [
      { name: 'naive', fn: sumNaive, slot: 1 },
      { name: 'pairwise', fn: sumPairwise, slot: 3 },
      { name: 'Kahan', fn: sumKahan, slot: 2 },
      { name: 'Neumaier', fn: sumNeumaier, slot: 0 },
    ]
    const counts: number[] = []
    for (let power = 1; power <= 6; power += 0.5) counts.push(Math.round(10 ** power))

    return methods.map((method) => ({
      name: method.name,
      slot: method.slot,
      points: counts.map((count) => {
        const values = Array.from({ length: count }, () => 0.1)
        // The exact sum of n tenths is n/10, and n/10 is computed in one correctly-rounded
        // division rather than n additions — so the reference carries one rounding, not n.
        const exact = count / 10
        return { x: count, y: Math.abs(method.fn(values) - exact) }
      }),
    }))
  }, [])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.anatomyHead}</h2>
      <p>{copy.anatomy1}</p>

      <Controls>
        <label className="control-field">
          <span>{copy.pickNumber}</span>
          <select
            value={specimen}
            onChange={(event) => setSpecimen(Number(event.target.value))}
          >
            {SPECIMENS.map((candidate, index) => (
              <option key={index} value={index}>
                {candidate === MIN_SUBNORMAL
                  ? '5e-324'
                  : candidate === 1 / 3
                    ? '1/3'
                    : candidate === 2 ** 53
                      ? '2^53'
                      : String(candidate)}
              </option>
            ))}
          </select>
        </label>
      </Controls>

      <Readouts>
        <Readout label={copy.signLabel} value={parts.sign === 1 ? '+' : '−'} />
        <Readout
          label={copy.exponentLabel}
          value={parts.exponent}
          note={`field ${parts.exponentField}`}
        />
        <Readout label={copy.significandLabel} value={formatValue(parts.significand, 10, locale)} />
        <Readout label={copy.kindLabel} value={parts.kind} />
      </Readouts>

      <p>
        <strong>{copy.exactLabel}:</strong>
      </p>
      <p>
        <Mono>{exactDecimal(value)}</Mono>
      </p>
      <p>{copy.anatomy2}</p>

      <h2>{copy.tenthHead}</h2>
      <p>{copy.tenth1}</p>

      <DataTable
        head={['', copy.exactLabel]}
        rows={[
          { key: '0.1', cells: [<Mono key="k">0.1</Mono>, <Mono key="v">{exactDecimal(0.1)}</Mono>] },
          { key: '0.2', cells: [<Mono key="k">0.2</Mono>, <Mono key="v">{exactDecimal(0.2)}</Mono>] },
          { key: '0.3', cells: [<Mono key="k">0.3</Mono>, <Mono key="v">{exactDecimal(0.3)}</Mono>] },
          {
            key: 'sum',
            cells: [
              <Mono key="k">0.1 + 0.2</Mono>,
              <Mono key="v">{exactDecimal(0.1 + 0.2)}</Mono>,
            ],
          },
        ]}
      />

      <p>{copy.tenth2}</p>

      <Finding title={copy.thirdFinding}>
        <p>{copy.thirdFindingBody}</p>
        <p>
          <Mono>(1 / 3) * 3 === 1</Mono> → <Mono>{String((1 / 3) * 3 === 1)}</Mono>
        </p>
      </Finding>

      <h2>{copy.ulpHead}</h2>
      <p>{copy.ulp1}</p>

      <LineChart
        title={copy.ulpChartTitle}
        subtitle={copy.ulpChartSubtitle}
        series={ulpSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.ulpAxisX}
        yLabel={copy.ulpAxisY}
        locale={locale}
        labels={labels}
      />

      <p>{copy.ulp2}</p>

      <h2>{copy.epsilonHead}</h2>
      <p>{copy.epsilon1}</p>

      <Readouts>
        <Readout label={copy.epsilonLabel} value={<Mono>{String(EPSILON)}</Mono>} />
        <Readout label={copy.subnormalLabel} value={<Mono>{String(MIN_SUBNORMAL)}</Mono>} />
        <Readout
          label={copy.ratioLabel}
          value={<Mono>{(EPSILON / MIN_SUBNORMAL).toExponential(2)}</Mono>}
        />
      </Readouts>

      <Finding title={copy.epsilonFinding}>
        <p>{copy.epsilonFindingBody}</p>
      </Finding>

      <h2>{copy.cancelHead}</h2>
      <p>{copy.cancel1}</p>
      <p>{copy.cancel2}</p>

      <Controls>
        <Slider
          label={copy.cancelSlider}
          min={1}
          max={9}
          step={1}
          value={bExponent}
          display={`10^${bExponent}`}
          onChange={setBExponent}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.cancelLost} value={lost} />
        <Readout label={copy.cancelNaive} value={<Mono>{naive[0].toExponential(12)}</Mono>} />
        <Readout label={copy.cancelStable} value={<Mono>{stable[0].toExponential(12)}</Mono>} />
        <Readout
          label={copy.cancelDigits}
          value={correctDigits(naive[0], stable[0])}
          note={`of ${16}`}
        />
      </Readouts>

      <LineChart
        title={copy.cancelChartTitle}
        subtitle={copy.cancelChartSubtitle}
        series={quadraticSeries}
        xScale="log"
        xLabel={copy.cancelAxisX}
        yLabel={copy.cancelAxisY}
        includeZero
        locale={locale}
        labels={labels}
      />

      <h2>{copy.sumHead}</h2>
      <p>{copy.sum1}</p>
      <p>{copy.sum2}</p>

      <Finding title={copy.sumFinding}>
        <p>{copy.sumFindingBody}</p>
      </Finding>

      <DataTable
        caption={copy.sumTableCaption}
        head={[copy.sumMethod, copy.sumResult, copy.sumError]}
        rows={[
          { name: 'naive', fn: sumNaive },
          { name: 'Kahan', fn: sumKahan },
          { name: 'Neumaier', fn: sumNeumaier },
          { name: 'pairwise', fn: sumPairwise },
        ].map((method) => {
          const got = method.fn(sevenOnes)
          return {
            key: method.name,
            cells: [method.name, <Mono key="r">{got}</Mono>, <Mono key="e">{got - 7}</Mono>],
            numeric: [false, true, true],
          }
        })}
      />

      <LineChart
        title={copy.sumChartTitle}
        subtitle={copy.sumChartSubtitle}
        series={summationSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.sumAxisX}
        yLabel={copy.sumAxisY}
        locale={locale}
        labels={labels}
      />

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
