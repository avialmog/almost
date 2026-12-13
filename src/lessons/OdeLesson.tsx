import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  type Derivative,
  type Solution,
  dormandPrince,
  euler,
  implicitEuler,
  midpoint,
  observedOdeOrder,
  rk4,
} from '../numerics/ode'
import { Choices, Controls, DataTable, Finding, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'orderHead'
  | 'order1'
  | 'order2'
  | 'orderTitle'
  | 'orderSubtitle'
  | 'axisStep'
  | 'axisError'
  | 'orderTable'
  | 'methodColumn'
  | 'claimedOrder'
  | 'measuredOrder'
  | 'costColumn'
  | 'driftHead'
  | 'drift1'
  | 'drift2'
  | 'driftTitle'
  | 'driftSubtitle'
  | 'axisTime'
  | 'axisEnergy'
  | 'seriesEuler'
  | 'seriesMidpoint'
  | 'seriesRk4'
  | 'seriesImplicit'
  | 'seriesExact'
  | 'findingDrift'
  | 'findingDriftBody'
  | 'stabilityHead'
  | 'stability1'
  | 'stability2'
  | 'stepLabel'
  | 'stiffTitle'
  | 'stiffSubtitle'
  | 'axisY'
  | 'findingStability'
  | 'findingStabilityBody'
  | 'adaptiveHead'
  | 'adaptive1'
  | 'adaptive2'
  | 'bellTable'
  | 'maxStepColumn'
  | 'valueColumn'
  | 'stepsColumn'
  | 'evaluationsColumn'
  | 'findingBell'
  | 'findingBellBody'
  | 'adaptive3'
  | 'readoutDpSteps'
  | 'readoutDpMax'
  | 'readoutDpRejected'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'פתרון נומרי של משוואה דיפרנציאלית נכשל בשלוש דרכים שונות, ורק אחת מהן היא "לא מדויק מספיק". השתיים האחרות — סחיפה ואי־יציבות — נראות אחרת לגמרי, ואין להן שום קשר לסדר השיטה.',
    intro2:
      'השיעור עובר על שלושתן בסדר הזה, ומסיים במקום שבו גם פותר אדפטיבי מודרני נכשל בשקט מוחלט.',
    orderHead: 'כישלון ראשון: דיוק',
    order1:
      'הסדר של שיטה הוא החזק שבו הטעות קטנה כשמקטינים את הצעד. אוילר הוא סדר 1, אמצע הקטע סדר 2, RK4 סדר 4. בציר לוג-לוג זה בדיוק השיפוע.',
    order2:
      'מדדתי את הסדר מתוך הקוד עצמו, ולא לקחתי אותו מהתיאוריה: 1.02, 2.03, 4.03 ו-0.99 לאוילר הסמוי. ההבדל בין סדר 1 לסדר 4 הוא לא "פי ארבעה יותר מדויק" — הוא שהקטנת הצעד פי 10 קונה ספרה אחת לעומת ארבע.',
    orderTitle: 'הטעות בסוף האינטגרציה מול גודל הצעד',
    orderSubtitle:
      'y′ = −y מ-0 עד 1, שהפתרון שלו הוא e⁻ᵗ. שני הצירים לוגריתמיים, והשיפוע הוא הסדר. הקווים נעצרים כשהעיגול משתלט.',
    axisStep: 'גודל צעד h',
    axisError: 'טעות בסוף',
    orderTable: 'סדר נמדד, לא מצוטט',
    methodColumn: 'שיטה',
    claimedOrder: 'סדר תיאורטי',
    measuredOrder: 'סדר נמדד',
    costColumn: 'הערכות נגזרת לצעד',
    driftHead: 'כישלון שני: סחיפה',
    drift1:
      'מתנד הרמוני, y″ = −y, שהאנרגיה שלו (y² + y′²) אמורה להישאר 1 לנצח. אינטגרציה של 50 מחזורים בצעד 0.01 ומדידת האנרגיה:',
    drift2:
      'אוילר המפורש מגיע לאנרגיה 23.1 — הוא ניפח את המתנד פי 23. אוילר הסמוי מגיע ל-0.043, כלומר דיכא 96% ממנו. שתי השיטות הן סדר 1, שתיהן "לא מדויקות באותה מידה", והן שוגות בכיוונים הפוכים.',
    driftTitle: 'האנרגיה של מתנד הרמוני על פני 50 מחזורים',
    driftSubtitle:
      'ציר y לוגריתמי. האנרגיה האמיתית היא 1 — הקו המקוקו. הטעות אינה מתפזרת כרעש; היא מצטברת לכיוון אחד, וזה מה שמבדיל סחיפה מחוסר דיוק.',
    axisTime: 't',
    axisEnergy: 'y² + y′²',
    seriesEuler: 'אוילר מפורש',
    seriesMidpoint: 'אמצע הקטע',
    seriesRk4: 'RK4',
    seriesImplicit: 'אוילר סמוי',
    seriesExact: 'הפתרון המדויק',
    findingDrift: 'דיוק וסחיפה הם שני דברים',
    findingDriftBody:
      'אוילר הסמוי מדויק בדיוק כמו אוילר המפורש — שתיהן סדר 1, והטעות לצעד זהה בסדר הגודל. ובכל זאת אחת מהן מפוצצת את המתנד והשנייה מכבה אותו. מי שבוחר שיטה לפי "סדר" בלבד לא רואה את הציר הזה בכלל.',
    stabilityHead: 'כישלון שלישי: יציבות',
    stability1:
      'המשוואה y′ = −100(y − cos t) − sin t נקראת "קשה" (stiff): הפתרון שלה הוא cos t, חלק לגמרי ומשתנה לאט, אבל יש בה קצב פנימי של 100. שיטה מפורשת חייבת לצעוד בקצב הפנימי, גם כשהפתרון לא דורש זאת.',
    stability2:
      'גבול היציבות של אוילר המפורש הוא h < 2/100 = 0.02. הזיזו את הצעד סביב הגבול:',
    stepLabel: 'גודל צעד h',
    stiffTitle: 'y′ = −100(y − cos t) − sin t, פתרון מדויק cos t',
    stiffSubtitle:
      'הציר האנכי חתוך ל-±3 כדי שהפתרון יישאר נראה. אוילר הסמוי יציב בכל צעד שתבחרו; המפורש יציב רק מתחת ל-0.02.',
    axisY: 'y',
    findingStability: 'מעבר הגבול אינו הדרגתי',
    findingStabilityBody:
      'ב-h = 0.02 אוילר המפורש נותן ‎−1.990 במקום ‎−0.990: גרוע, אבל סופי. ב-h = 0.025 — עלייה של 25% — הוא נותן ‎−1.35×10²¹. ב-h = 0.05 הוא נותן ‎−1.33×10³⁶. אי־יציבות היא לא "טעות שגדלה"; היא מכפלה בגורם גדול מ-1 בכל צעד, ולכן היא אקספוננציאלית בזמן.',
    adaptiveHead: 'והכישלון שנשאר גם בפותר אדפטיבי',
    adaptive1:
      'דורמנד־פרינס RK45 — השיטה שמאחורי ode45 — מודד את הטעות של כל צעד ובוחר את הצעד הבא לפיה. זה מה שהופך דיוק לבקשה של הקורא במקום לניחוש של הקורא. יש לזה חור אחד, והוא לא ניתן לתיקון מתוך השיטה.',
    adaptive2:
      'האינטגרנד כאן הוא פעמון ברוחב 0.014 על קטע באורך 10: y′ = exp(−(t−5)²/0.0002), שהאינטגרל שלו הוא 0.0250663. הפותר מתחיל ב-t = 0, שם הנגזרת היא אפס מדויק, הטעות המוערכת היא אפס, והבקר מגדיל את הצעד בגורם המקסימלי בכל פעם:',
    bellTable: 'אותה בעיה, עם ובלי תקרה לגודל הצעד',
    maxStepColumn: 'maxStep',
    valueColumn: 'התוצאה',
    stepsColumn: 'צעדים',
    evaluationsColumn: 'הערכות',
    findingBell: 'התשובה 5×10⁻⁶³, בלי שום אזהרה',
    findingBellBody:
      'בלי תקרה הפותר חוצה את כל הקטע בחמישה צעדים, מדלג על הפעמון לגמרי, ומחזיר 5.4×10⁻⁶³ במקום 0.0250663 — שגיאה של 61 סדרי גודל. אפס צעדים נדחו. הערכת הטעות שלו עצמו הייתה מצוינת, כי הפעמון לא נמצא באף אחת מהדגימות שלו. המידע פשוט לא היה שם.',
    adaptive3:
      'התיקון אינו אלגוריתמי אלא ידע של הקורא: maxStep הוא המקום שבו אומרים לפותר מה התכונה הצרה ביותר ששווה לראות. זה לא כיוונון ביצועים — זה תנאי נחיצות.',
    readoutDpSteps: 'צעדים על הבעיה הקשה',
    readoutDpMax: 'הצעד הגדול ביותר שהתקבל',
    readoutDpRejected: 'צעדים שנדחו',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שלוש שאלות לפני שבוחרים פותר, ורק הראשונה נוגעת לדיוק. האם יש בפתרון כמות נשמרת שאכפת לי ממנה (סחיפה)? האם יש בבעיה קצב מהיר שאינו מעניין אותי (קושי/stiffness)? והאם יש תכונה צרה שהפותר יכול לדלג עליה (maxStep)? שיטה מסדר גבוה לא עונה על אף אחת מהשתיים האחרונות.',
  },
  en: {
    intro1:
      'Solving a differential equation numerically fails in three different ways, and only one of them is "not accurate enough". The other two — drift and instability — look nothing like it, and have nothing to do with the order of the method.',
    intro2:
      'This lesson walks through all three in that order, and ends at the place where even a modern adaptive solver fails in complete silence.',
    orderHead: 'Failure one: accuracy',
    order1:
      'A method’s order is the power by which its error shrinks as the step shrinks. Euler is order 1, the midpoint method order 2, RK4 order 4. On a log-log axis that is exactly the slope.',
    order2:
      'I measured the order from the code rather than taking it from theory: 1.02, 2.03, 4.03, and 0.99 for implicit Euler. The gap between order 1 and order 4 is not "four times as accurate" — it is that a tenfold smaller step buys one digit against four.',
    orderTitle: 'Error at the end of the integration against step size',
    orderSubtitle:
      'y′ = −y from 0 to 1, whose solution is e⁻ᵗ. Both axes logarithmic, and the slope is the order. The lines stop where rounding takes over.',
    axisStep: 'Step size h',
    axisError: 'Error at the end',
    orderTable: 'The order as measured, not as quoted',
    methodColumn: 'Method',
    claimedOrder: 'Theoretical order',
    measuredOrder: 'Measured order',
    costColumn: 'Derivative calls per step',
    driftHead: 'Failure two: drift',
    drift1:
      'A harmonic oscillator, y″ = −y, whose energy (y² + y′²) should stay at 1 forever. Integrate 50 periods at a step of 0.01 and measure the energy:',
    drift2:
      'Explicit Euler arrives at an energy of 23.1 — it has inflated the oscillator twenty-three-fold. Implicit Euler arrives at 0.043, having damped 96% of it away. Both are first-order methods, both are "equally inaccurate", and they are wrong in opposite directions.',
    driftTitle: 'The energy of a harmonic oscillator over 50 periods',
    driftSubtitle:
      'Logarithmic y axis. The true energy is 1 — the dashed line. The error does not scatter as noise; it accumulates in one direction, and that is what distinguishes drift from inaccuracy.',
    axisTime: 't',
    axisEnergy: 'y² + y′²',
    seriesEuler: 'Explicit Euler',
    seriesMidpoint: 'Midpoint',
    seriesRk4: 'RK4',
    seriesImplicit: 'Implicit Euler',
    seriesExact: 'Exact',
    findingDrift: 'Accuracy and drift are two things',
    findingDriftBody:
      'Implicit Euler is exactly as accurate as explicit Euler — both are order 1, and their per-step error is the same size. Yet one blows the oscillator up and the other switches it off. Choosing a method by its order alone does not see this axis at all.',
    stabilityHead: 'Failure three: stability',
    stability1:
      'The equation y′ = −100(y − cos t) − sin t is called stiff: its solution is cos t, perfectly smooth and slowly varying, but the equation contains an internal rate of 100. An explicit method has to step at the internal rate, even when the solution does not require it.',
    stability2:
      'Explicit Euler’s stability limit is h < 2/100 = 0.02. Move the step across the limit:',
    stepLabel: 'Step size h',
    stiffTitle: 'y′ = −100(y − cos t) − sin t, exact solution cos t',
    stiffSubtitle:
      'The vertical axis is clipped to ±3 so the solution stays visible. Implicit Euler is stable at any step you pick; the explicit one only below 0.02.',
    axisY: 'y',
    findingStability: 'Crossing the limit is not gradual',
    findingStabilityBody:
      'At h = 0.02 explicit Euler returns −1.990 instead of −0.990: bad, but finite. At h = 0.025 — a 25% increase — it returns −1.35×10²¹. At h = 0.05 it returns −1.33×10³⁶. Instability is not "error that grows"; it is multiplication by a factor larger than 1 at every step, so it is exponential in time.',
    adaptiveHead: 'And the failure that survives into an adaptive solver',
    adaptive1:
      'Dormand–Prince RK45 — the method behind ode45 — measures the error of each step and chooses the next step from it. That is what turns accuracy into something the caller asks for rather than guesses at. It has one hole, and the method cannot close it from inside.',
    adaptive2:
      'The integrand here is a bell 0.014 wide on an interval of length 10: y′ = exp(−(t−5)²/0.0002), whose integral is 0.0250663. The solver starts at t = 0, where the derivative is exactly zero, so the estimated error is zero and the controller grows the step by its maximum factor every time:',
    bellTable: 'The same problem, with and without a ceiling on the step',
    maxStepColumn: 'maxStep',
    valueColumn: 'Result',
    stepsColumn: 'Steps',
    evaluationsColumn: 'Evaluations',
    findingBell: 'The answer 5×10⁻⁶³, with no warning at all',
    findingBellBody:
      'With no ceiling the solver crosses the whole interval in five steps, misses the bell entirely, and returns 5.4×10⁻⁶³ instead of 0.0250663 — wrong by 61 orders of magnitude. Not one step was rejected. Its own error estimate was excellent, because the bell was in none of its samples. The information simply was not there.',
    adaptive3:
      'The fix is not algorithmic but the caller’s knowledge: maxStep is where you tell the solver the narrowest feature worth seeing. It is not a performance knob — it is a condition for the answer being an answer.',
    readoutDpSteps: 'Steps on the stiff problem',
    readoutDpMax: 'Largest accepted step',
    readoutDpRejected: 'Rejected steps',
    closeHead: 'What to take from this',
    close1:
      'Three questions before choosing a solver, and only the first is about accuracy. Does the solution have a conserved quantity I care about (drift)? Does the problem contain a fast rate I do not care about (stiffness)? And is there a narrow feature the solver could step over (maxStep)? A higher-order method answers neither of the last two.',
  },
}

const DECAY: Derivative = (_t, y) => [-y[0]!]
const DECAY_EXACT = (t: number) => [Math.exp(-t)]
const OSCILLATOR: Derivative = (_t, y) => [y[1]!, -y[0]!]
const STIFF: Derivative = (t, y) => [-100 * (y[0]! - Math.cos(t)) - Math.sin(t)]
const BELL: Derivative = (t) => [Math.exp(-((t - 5) ** 2) / 0.0002)]
const BELL_EXACT = Math.sqrt(Math.PI * 0.0002)

const STEPS = [0.5, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002, 0.001]

const METHODS = [
  { id: 'euler', method: euler, order: 1, calls: 1 },
  { id: 'midpoint', method: midpoint, order: 2, calls: 2 },
  { id: 'rk4', method: rk4, order: 4, calls: 4 },
  { id: 'implicit', method: implicitEuler, order: 1, calls: Number.NaN },
] as const

/** Sample a solution's energy sparsely: 10,000 points would be noise on a 720px chart. */
function energyTrace(solution: Solution, keep = 200) {
  const stride = Math.max(1, Math.floor(solution.steps.length / keep))
  return solution.steps
    .filter((_, index) => index % stride === 0)
    .map((step) => ({ x: step.t, y: step.y[0]! ** 2 + step.y[1]! ** 2 }))
}

export default function OdeLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [stiffStep, setStiffStep] = useState('0.02')

  const names: Record<string, string> = {
    euler: copy.seriesEuler,
    midpoint: copy.seriesMidpoint,
    rk4: copy.seriesRk4,
    implicit: copy.seriesImplicit,
  }

  const orderSeries: Series[] = useMemo(
    () =>
      METHODS.map((entry, slot) => ({
        name: names[entry.id]!,
        slot,
        points: STEPS.map((h) => {
          const solution = entry.method(DECAY, 0, [1], h, Math.round(1 / h))
          const last = solution.steps.at(-1)!
          return { x: h, y: Math.abs(last.y[0]! - Math.exp(-1)) }
        }),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [copy],
  )

  const measuredOrders = useMemo(
    () =>
      METHODS.map((entry) => ({
        ...entry,
        measured: observedOdeOrder(entry.method, DECAY, 0, [1], 1, DECAY_EXACT),
      })),
    [],
  )

  const energySeries: Series[] = useMemo(() => {
    const periods = 50
    const end = periods * 2 * Math.PI
    const h = 0.01
    const count = Math.round(end / h)
    return [
      ...METHODS.map((entry, slot) => ({
        name: names[entry.id]!,
        slot,
        points: energyTrace(entry.method(OSCILLATOR, 0, [1, 0], h, count)),
      })),
      {
        name: copy.seriesExact,
        slot: 7,
        reference: true,
        points: [
          { x: 0, y: 1 },
          { x: end, y: 1 },
        ],
      },
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copy])

  const stiffSeries: Series[] = useMemo(() => {
    const h = Number(stiffStep)
    const end = 3
    const count = Math.round(end / h)
    // A diverging Euler run reaches 10³⁶, which would flatten the exact solution to a line at
    // zero. Rather than clamp — which draws a value the data does not contain — anything past
    // ±3 is handed over as NaN, which the chart treats as undrawable: the line breaks there and
    // the table view marks the points as off scale. The reader sees that it left, not a fake wall.
    const trace = (solution: Solution) =>
      solution.steps.map((step) => ({
        x: step.t,
        y: Math.abs(step.y[0]!) > 3 ? Number.NaN : step.y[0]!,
      }))
    return [
      { name: copy.seriesEuler, slot: 0, points: trace(euler(STIFF, 0, [0], h, count)) },
      {
        name: copy.seriesImplicit,
        slot: 3,
        points: trace(implicitEuler(STIFF, 0, [0], h, count)),
      },
      {
        name: copy.seriesExact,
        slot: 7,
        reference: true,
        points: Array.from({ length: 201 }, (_, i) => {
          const t = (end * i) / 200
          return { x: t, y: Math.cos(t) }
        }),
      },
    ]
  }, [stiffStep, copy])

  const bellRuns = useMemo(
    () =>
      [Number.POSITIVE_INFINITY, 1, 0.1, 0.01].map((maxStep) => ({
        maxStep,
        solution: dormandPrince(BELL, 0, 10, [0], { tolerance: 1e-8, maxStep, maxSteps: 200_000 }),
      })),
    [],
  )

  const stiffAdaptive = useMemo(() => {
    const solution = dormandPrince(STIFF, 0, 3, [0], { tolerance: 1e-8 })
    const gaps = solution.steps
      .slice(1)
      .map((step, index) => step.t - solution.steps[index]!.t)
    return { solution, largest: Math.max(...gaps) }
  }, [])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.orderHead}</h2>
      <p>{copy.order1}</p>

      <LineChart
        title={copy.orderTitle}
        subtitle={copy.orderSubtitle}
        series={orderSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisStep}
        yLabel={copy.axisError}
        locale={locale}
        labels={labels}
      />

      <p>{copy.order2}</p>

      <DataTable
        caption={copy.orderTable}
        head={[copy.methodColumn, copy.claimedOrder, copy.measuredOrder, copy.costColumn]}
        rows={measuredOrders.map((entry) => ({
          key: entry.id,
          cells: [
            names[entry.id]!,
            entry.order,
            formatValue(entry.measured, 3, locale),
            Number.isNaN(entry.calls) ? '—' : entry.calls,
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <h2>{copy.driftHead}</h2>
      <p>{copy.drift1}</p>

      <LineChart
        title={copy.driftTitle}
        subtitle={copy.driftSubtitle}
        series={energySeries}
        yScale="log"
        xLabel={copy.axisTime}
        yLabel={copy.axisEnergy}
        locale={locale}
        labels={labels}
      />

      <p>{copy.drift2}</p>

      <Finding title={copy.findingDrift}>
        <p>{copy.findingDriftBody}</p>
      </Finding>

      <h2>{copy.stabilityHead}</h2>
      <p>{copy.stability1}</p>
      <p>{copy.stability2}</p>

      <Controls>
        <Choices
          label={copy.stepLabel}
          value={stiffStep}
          options={['0.005', '0.01', '0.02', '0.025', '0.05'].map((value) => ({
            value,
            label: value,
          }))}
          onChange={setStiffStep}
        />
      </Controls>

      <LineChart
        title={copy.stiffTitle}
        subtitle={copy.stiffSubtitle}
        series={stiffSeries}
        xLabel={copy.axisTime}
        yLabel={copy.axisY}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingStability}>
        <p>{copy.findingStabilityBody}</p>
      </Finding>

      <h2>{copy.adaptiveHead}</h2>
      <p>{copy.adaptive1}</p>
      <p>{copy.adaptive2}</p>

      <DataTable
        caption={copy.bellTable}
        head={[
          copy.maxStepColumn,
          copy.valueColumn,
          copy.stepsColumn,
          copy.evaluationsColumn,
        ]}
        rows={[
          ...bellRuns.map((run) => ({
            key: String(run.maxStep),
            cells: [
              Number.isFinite(run.maxStep) ? run.maxStep : '∞',
              formatValue(run.solution.steps.at(-1)!.y[0]!, 6, locale),
              run.solution.steps.length,
              run.solution.evaluations,
            ],
            numeric: [true, true, true, true],
          })),
          {
            key: 'exact',
            cells: [copy.seriesExact, formatValue(BELL_EXACT, 6, locale), '—', '—'],
            numeric: [false, true, true, true],
          },
        ]}
      />

      <Finding title={copy.findingBell}>
        <p>{copy.findingBellBody}</p>
      </Finding>

      <p>{copy.adaptive3}</p>

      <Readouts>
        <Readout label={copy.readoutDpSteps} value={stiffAdaptive.solution.steps.length} />
        <Readout label={copy.readoutDpMax} value={formatValue(stiffAdaptive.largest, 3, locale)} />
        <Readout label={copy.readoutDpRejected} value={stiffAdaptive.solution.rejected} />
      </Readouts>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
