import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  type Matrix,
  apply,
  conditionNumber,
  hilbert,
  leastSquares,
  leastSquaresNormalEquations,
  normMax,
  residual,
  solve,
  vandermonde,
} from '../numerics/linalg'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'pivotHead'
  | 'pivot1'
  | 'pivot2'
  | 'pivotTable'
  | 'pivotColumn'
  | 'withPivot'
  | 'withoutPivot'
  | 'exactAnswer'
  | 'errorColumn'
  | 'residualColumn'
  | 'findingPivot'
  | 'findingPivotBody'
  | 'condHead'
  | 'cond1'
  | 'cond2'
  | 'condChartTitle'
  | 'condChartSubtitle'
  | 'condAxisX'
  | 'condAxisY'
  | 'condSeriesCond'
  | 'condSeriesError'
  | 'condSeriesResidual'
  | 'residualHead'
  | 'residual1'
  | 'residual2'
  | 'sizeLabel'
  | 'readoutCond'
  | 'readoutError'
  | 'readoutResidual'
  | 'readoutDigits'
  | 'digitsNote'
  | 'findingResidual'
  | 'findingResidualBody'
  | 'qrHead'
  | 'qr1'
  | 'qr2'
  | 'degreeLabel'
  | 'qrTable'
  | 'methodColumn'
  | 'coefficientError'
  | 'fitResidual'
  | 'qr3'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'פתרון מערכת משוואות לינארית הוא השלב שנמצא בתוך כמעט כל חישוב אחר: התאמת עקומה, סימולציה, אופטימיזציה. ולכן השאלה המעניינת בו אינה "איך פותרים" — חילוץ גאוס לימדו בתיכון — אלא מתי התשובה שיוצאת היא בכלל תשובה.',
    intro2:
      'שני דברים מספיקים כדי להרוס פתרון: בחירת ציר (pivot) גרועה, ומטריצה שהבעיה עצמה שלה רגישה. הראשון הוא באג שאפשר לתקן בשורת קוד; השני אינו באג כלל, והוא הגבול של מה שאפשר לדעת.',
    pivotHead: 'בחירת ציר אינה אופטימיזציה',
    pivot1:
      'המערכת הזאת פתירה לחלוטין, והמקדמים שלה פשוטים. חילוץ גאוס ללא החלפת שורות מחשב אותה לא נכון — לא במעט, אלא לגמרי:',
    pivot2:
      'הסיבה היא שהציר הראשון, 10⁻²⁰, קטן בצורה שרירותית. חילוק בו מכפיל את כל השורה ב-10²⁰, והאיבר המקורי בשורה השנייה נעלם לגמרי בעיגול. החלפת שורות — כלומר לקיחת האיבר הגדול בעמודה כציר — פותרת זאת בלי שום עלות מדידה.',
    pivotTable: 'אותה מערכת, עם החלפת שורות ובלעדיה',
    pivotColumn: 'שיטה',
    withPivot: 'עם החלפת שורות',
    withoutPivot: 'בלי החלפת שורות',
    exactAnswer: 'הפתרון המדויק',
    errorColumn: 'טעות',
    residualColumn: 'שארית',
    findingPivot: 'כישלון רועש, והבא בתור שקט',
    findingPivotBody:
      'בלי החלפת שורות התשובה היא x₁ = 0 בדיוק: הנעלם נמחק לגמרי, והשארית יוצאת 1. הכישלון הזה רועש, ובדיקה פשוטה הייתה תופסת אותו. זה בדיוק מה שהופך את החלק הבא למסוכן יותר — שם הטעות גדולה והשארית נשארת בגודל של עיגול.',
    condHead: 'מספר המצב: מה מותר לצפות',
    cond1:
      'מספר המצב של מטריצה הוא עד כמה היא מגדילה שגיאה יחסית. הוא לא מספר על האלגוריתם אלא על הבעיה: קלט שהשתנה בספרה האחרונה יכול להוציא פתרון שהשתנה ב-κ פעמים יותר, לא משנה איך חישבתם אותו.',
    cond2:
      'מטריצת הילברט, H[i][j] = 1/(i+j+1), היא הדוגמה הקלאסית. היא סימטרית, חיובית לחלוטין, וכל איבר בה הוא מספר קטן ונעים — ומספר המצב שלה גדל בערך פי 10 בכל שורה נוספת.',
    condChartTitle: 'מטריצת הילברט: מספר מצב, טעות ושארית',
    condChartSubtitle:
      'ציר y לוגריתמי. הטעות עולה יחד עם מספר המצב, פחות או יותר בשיפוע 1 — כלומר מספר המצב הוא תחזית, לא רק אזהרה. השארית נשארת למטה כל הזמן.',
    condAxisX: 'גודל המטריצה',
    condAxisY: 'יחס',
    condSeriesCond: 'מספר מצב κ',
    condSeriesError: 'טעות ביחס לפתרון הידוע',
    condSeriesResidual: 'שארית',
    residualHead: 'שארית מול טעות',
    residual1:
      'הגדירו גודל והסתכלו על שתי השורות התחתונות. כאן הפתרון האמיתי ידוע — בניתי את צד ימין מהווקטור שכולו אחדות — ולכן ניתן למדוד גם את הטעות האמיתית וגם את השארית.',
    residual2:
      'הכלל האצבע: מספר הספרות הנכונות הוא בערך 16 פחות log₁₀(κ). ברגע ש-κ עובר 10¹⁶ אין אפילו ספרה אחת, והפתרון הוא רעש בצורת ווקטור.',
    sizeLabel: 'גודל המטריצה n',
    readoutCond: 'מספר מצב κ',
    readoutError: 'טעות מקסימלית',
    readoutResidual: 'שארית מקסימלית',
    readoutDigits: 'ספרות נכונות (חזוי)',
    digitsNote: '16 − log₁₀ κ',
    findingResidual: 'השארית אינה בדיקה',
    findingResidualBody:
      'בגודל 12 השארית היא 8.9×10⁻¹⁶ — עיגול טהור — והטעות היא 0.36, כלומר שליש מהגודל של התשובה עצמה. בגודל 14 השארית עדיין 2.7×10⁻¹⁵ והטעות היא 91. הצבה חזרה במשוואה, מה שנראה כמו הבדיקה המתבקשת, נותנת אישור מלא לפתרון שאין בו אף ספרה נכונה.',
    qrHead: 'התאמה בריבועים פחותים: שתי דרכים, לא שוות',
    qr1:
      'התאמת פולינום מדגימות היא מערכת לא מרובעת, והדרך שכתובה בכל ספר לימוד היא "המשוואות הנורמליות": להכפיל ב-Aᵗ ולפתור מערכת מרובעת. היא נכונה מתמטית, והיא מרבעת את מספר המצב.',
    qr2:
      'הדרך השנייה היא פירוק QR של האוסהולדר: לסובב את A למשולשית מבלי לבנות AᵗA בכלל. אותה תשובה בדיוק באריתמטיקה מדויקת, ומספר מצב שהוא השורש של השני.',
    degreeLabel: 'דרגת הפולינום',
    qrTable: 'התאמת פולינום בדרגה נתונה ל-40 נקודות, במקדמים שאני יודע מראש',
    methodColumn: 'שיטה',
    coefficientError: 'טעות מקסימלית במקדמים',
    fitResidual: 'שארית ההתאמה',
    qr3:
      'עד דרגה 4 שתי השיטות שוות ושתיהן נכונות ל-13 ספרות. בדרגה 6 הן נפרדות: QR טועה ב-5×10⁻¹², המשוואות הנורמליות ב-1.2×10⁻⁸. בדרגה 12 QR טועה ב-2.2×10⁻⁸ והמשוואות הנורמליות ב-8.6 — כלומר במקדם שאמור להיות 1 אין שום אינפורמציה. ושימו לב לעמודה הימנית: השארית של המשוואות הנורמליות שם היא 7×10⁻⁸, קטנה למדי, בעוד המקדמים חסרי משמעות. אותו שיעור, פעם שנייה.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שתי שורות: החלף שורות — זו תיקון של באג, לא כיוונון. ואל תבדוק פתרון לינארי לפי השארית שלו; בדוק לפי מספר המצב מה בכלל היה אפשר לצפות.',
  },
  en: {
    intro1:
      'Solving a linear system is the step buried inside almost every other computation: curve fitting, simulation, optimisation. So the interesting question is not how to solve one — Gaussian elimination is school material — but when the answer that comes out is an answer at all.',
    intro2:
      'Two things are enough to destroy a solution: a bad pivot choice, and a matrix whose problem is itself sensitive. The first is a bug fixable in one line of code; the second is not a bug at all, and it is the limit of what can be known.',
    pivotHead: 'Pivoting is not an optimisation',
    pivot1:
      'This system is perfectly solvable and its coefficients are simple. Gaussian elimination without row swaps computes it wrongly — not slightly, but completely:',
    pivot2:
      'The reason is that the first pivot, 10⁻²⁰, is arbitrarily small. Dividing by it multiplies the whole row by 10²⁰, and the second row’s original entry vanishes entirely in the rounding. Swapping rows — taking the largest entry in the column as the pivot — fixes this at no measurable cost.',
    pivotTable: 'The same system, with row swaps and without',
    pivotColumn: 'Method',
    withPivot: 'With row swaps',
    withoutPivot: 'Without row swaps',
    exactAnswer: 'The exact solution',
    errorColumn: 'Error',
    residualColumn: 'Residual',
    findingPivot: 'A loud failure, and then a quiet one',
    findingPivotBody:
      'Without row swaps the answer is x₁ = 0 exactly: the unknown is erased altogether, and the residual comes out at 1. This failure is loud, and a simple check would have caught it. That is what makes the next section the dangerous one — there the error is large and the residual stays at the size of a rounding error.',
    condHead: 'The condition number: what you are entitled to expect',
    cond1:
      'A matrix’s condition number is how much it amplifies relative error. It says nothing about the algorithm and everything about the problem: an input nudged in its last digit can produce a solution nudged κ times as far, however you computed it.',
    cond2:
      'The Hilbert matrix, H[i][j] = 1/(i+j+1), is the classic example. It is symmetric, positive definite, and every entry in it is a small friendly number — and its condition number grows by roughly a factor of ten per extra row.',
    condChartTitle: 'The Hilbert matrix: condition, error and residual',
    condChartSubtitle:
      'Logarithmic y axis. The error rises with the condition number at roughly slope 1 — which is to say the condition number is a prediction, not just a warning. The residual stays at the bottom throughout.',
    condAxisX: 'Matrix size',
    condAxisY: 'Ratio',
    condSeriesCond: 'Condition number κ',
    condSeriesError: 'Error against the known solution',
    condSeriesResidual: 'Residual',
    residualHead: 'Residual against error',
    residual1:
      'Set a size and look at the bottom two figures. The true solution here is known — I built the right-hand side from the all-ones vector — so both the real error and the residual can be measured.',
    residual2:
      'The rule of thumb: the number of correct digits is about 16 minus log₁₀(κ). Once κ passes 10¹⁶ there is not one digit left, and the solution is noise in the shape of a vector.',
    sizeLabel: 'Matrix size n',
    readoutCond: 'Condition number κ',
    readoutError: 'Largest error',
    readoutResidual: 'Largest residual',
    readoutDigits: 'Correct digits (predicted)',
    digitsNote: '16 − log₁₀ κ',
    findingResidual: 'The residual is not a check',
    findingResidualBody:
      'At size 12 the residual is 8.9×10⁻¹⁶ — pure rounding — and the error is 0.36, a third of the size of the answer itself. At size 14 the residual is still 2.7×10⁻¹⁵ and the error is 91. Substituting back into the equation, which looks like the obvious check, gives a clean bill of health to a solution with no correct digit in it.',
    qrHead: 'Least squares: two routes, not equivalent',
    qr1:
      'Fitting a polynomial to samples is an overdetermined system, and the route written in every textbook is the normal equations: multiply by Aᵗ and solve a square system. It is mathematically correct, and it squares the condition number.',
    qr2:
      'The other route is a Householder QR factorisation: rotate A to triangular without ever forming AᵗA. Exactly the same answer in exact arithmetic, at the square root of the condition number.',
    degreeLabel: 'Polynomial degree',
    qrTable: 'Fitting a polynomial of the given degree to 40 points whose coefficients I chose',
    methodColumn: 'Method',
    coefficientError: 'Largest coefficient error',
    fitResidual: 'Fit residual',
    qr3:
      'Up to degree 4 the two routes are equivalent and both are right to thirteen digits. At degree 6 they part: QR is out by 5×10⁻¹², the normal equations by 1.2×10⁻⁸. At degree 12 QR is out by 2.2×10⁻⁸ and the normal equations by 8.6 — which is to say a coefficient that should be 1 carries no information at all. And look at the residual column: the normal equations’ residual there is 7×10⁻⁸, perfectly small, while their coefficients are meaningless. The same lesson, a second time.',
    closeHead: 'What to take from this',
    close1:
      'Two lines: swap rows — that is a bug fix, not a tuning knob. And never judge a linear solution by its residual; judge it by what the condition number says was ever possible.',
  },
}

/** The textbook pivoting counter-example: a tiny leading entry and an otherwise harmless system. */
const TINY_PIVOT: Matrix = [
  [1e-20, 1],
  [1, 1],
]
const TINY_RHS = [1, 2]
// Solving by hand: x = (2 − 1e-20·… ) — to working precision the answer is (1, 1).
const TINY_EXACT = [1, 1]

const HILBERT_SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]

/** The Hilbert system whose answer is the all-ones vector, so the error is a real error. */
function hilbertCase(size: number) {
  const a = hilbert(size)
  const exact = Array.from({ length: size }, () => 1)
  const b = apply(a, exact)
  const x = solve(a, b)
  return {
    condition: conditionNumber(a),
    error: normMax(x.map((value, i) => value - exact[i]!)),
    residual: residual(a, x, b),
  }
}

const FIT_POINTS = 40
/** Coefficients chosen so every one of them matters: no zeros to hide behind. */
const FIT_COEFFICIENTS = [1, -2, 3, -1, 0.5, 2, -1.5, 0.25, 1, -0.75, 0.5, -0.25, 1]

function fitCase(degree: number) {
  const target = FIT_COEFFICIENTS.slice(0, degree + 1)
  // Samples on [0, 1]: the interval where the powers of x are most nearly parallel, which is
  // what makes a Vandermonde matrix ill-conditioned in the first place.
  const xs = Array.from({ length: FIT_POINTS }, (_, i) => i / (FIT_POINTS - 1))
  const a = vandermonde(xs, degree)
  const b = apply(a, target)

  const measure = (coefficients: number[]) => ({
    coefficients,
    error: normMax(coefficients.map((value, i) => value - target[i]!)),
    residual: residual(a, coefficients, b),
  })

  return {
    qr: measure(leastSquares(a, b)),
    normal: measure(leastSquaresNormalEquations(a, b)),
  }
}

export default function LinalgLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [size, setSize] = useState(10)
  const [degree, setDegree] = useState('8')

  const pivoted = useMemo(() => solve(TINY_PIVOT, TINY_RHS, { pivot: true }), [])
  const unpivoted = useMemo(() => solve(TINY_PIVOT, TINY_RHS, { pivot: false }), [])

  const hilbertRuns = useMemo(() => HILBERT_SIZES.map((n) => ({ n, ...hilbertCase(n) })), [])
  const current = useMemo(() => hilbertCase(size), [size])
  const fit = useMemo(() => fitCase(Number(degree)), [degree])

  const conditionSeries: Series[] = [
    {
      name: copy.condSeriesCond,
      slot: 0,
      points: hilbertRuns.map((run) => ({ x: run.n, y: run.condition })),
    },
    {
      name: copy.condSeriesError,
      slot: 1,
      points: hilbertRuns.map((run) => ({ x: run.n, y: run.error })),
    },
    {
      name: copy.condSeriesResidual,
      slot: 2,
      points: hilbertRuns.map((run) => ({ x: run.n, y: run.residual })),
    },
  ]

  const predictedDigits = Math.max(0, 16 - Math.log10(current.condition))

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.pivotHead}</h2>
      <p>{copy.pivot1}</p>

      <p>
        <Mono>{'[ 1e-20  1 ] [x₁]   [1]'}</Mono>
        <br />
        <Mono>{'[ 1      1 ] [x₂] = [2]'}</Mono>
      </p>

      <DataTable
        caption={copy.pivotTable}
        head={[copy.pivotColumn, 'x₁', 'x₂', copy.errorColumn, copy.residualColumn]}
        rows={[
          {
            key: 'with',
            cells: [
              copy.withPivot,
              <Mono key="a">{formatValue(pivoted[0]!, 10, locale)}</Mono>,
              <Mono key="b">{formatValue(pivoted[1]!, 10, locale)}</Mono>,
              formatValue(normMax(pivoted.map((v, i) => v - TINY_EXACT[i]!)), 3, locale),
              formatValue(residual(TINY_PIVOT, pivoted, TINY_RHS), 3, locale),
            ],
            numeric: [false, true, true, true, true],
          },
          {
            key: 'without',
            cells: [
              copy.withoutPivot,
              <Mono key="a">{formatValue(unpivoted[0]!, 10, locale)}</Mono>,
              <Mono key="b">{formatValue(unpivoted[1]!, 10, locale)}</Mono>,
              formatValue(normMax(unpivoted.map((v, i) => v - TINY_EXACT[i]!)), 3, locale),
              formatValue(residual(TINY_PIVOT, unpivoted, TINY_RHS), 3, locale),
            ],
            numeric: [false, true, true, true, true],
          },
          {
            key: 'exact',
            cells: [copy.exactAnswer, <Mono key="a">1</Mono>, <Mono key="b">1</Mono>, '0', '0'],
            numeric: [false, true, true, true, true],
          },
        ]}
      />

      <p>{copy.pivot2}</p>

      <Finding title={copy.findingPivot}>
        <p>{copy.findingPivotBody}</p>
      </Finding>

      <h2>{copy.condHead}</h2>
      <p>{copy.cond1}</p>
      <p>{copy.cond2}</p>

      <LineChart
        title={copy.condChartTitle}
        subtitle={copy.condChartSubtitle}
        series={conditionSeries}
        yScale="log"
        xLabel={copy.condAxisX}
        yLabel={copy.condAxisY}
        locale={locale}
        labels={labels}
      />

      <h2>{copy.residualHead}</h2>
      <p>{copy.residual1}</p>

      <Controls>
        <Slider
          label={copy.sizeLabel}
          value={size}
          min={2}
          max={14}
          onChange={setSize}
          display={String(size)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutCond} value={formatValue(current.condition, 3, locale)} />
        <Readout label={copy.readoutError} value={formatValue(current.error, 3, locale)} />
        <Readout label={copy.readoutResidual} value={formatValue(current.residual, 3, locale)} />
        <Readout
          label={copy.readoutDigits}
          value={predictedDigits.toFixed(1)}
          note={copy.digitsNote}
        />
      </Readouts>

      <p>{copy.residual2}</p>

      <Finding title={copy.findingResidual}>
        <p>{copy.findingResidualBody}</p>
      </Finding>

      <h2>{copy.qrHead}</h2>
      <p>{copy.qr1}</p>
      <p>{copy.qr2}</p>

      <Controls>
        <Choices
          label={copy.degreeLabel}
          value={degree}
          options={['2', '4', '6', '8', '10', '12'].map((value) => ({ value, label: value }))}
          onChange={setDegree}
        />
      </Controls>

      <DataTable
        caption={copy.qrTable}
        head={[copy.methodColumn, copy.coefficientError, copy.fitResidual]}
        rows={[
          {
            key: 'qr',
            cells: [
              'Householder QR',
              formatValue(fit.qr.error, 3, locale),
              formatValue(fit.qr.residual, 3, locale),
            ],
            numeric: [false, true, true],
          },
          {
            key: 'normal',
            cells: [
              'AᵗA',
              formatValue(fit.normal.error, 3, locale),
              formatValue(fit.normal.residual, 3, locale),
            ],
            numeric: [false, true, true],
          },
        ]}
      />

      <p>{copy.qr3}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
