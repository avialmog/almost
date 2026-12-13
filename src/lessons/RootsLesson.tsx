import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  type RootResult,
  bisection,
  brent,
  falsePosition,
  newton,
  observedOrder,
  secant,
} from '../numerics/roots'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'problemHead'
  | 'problem1'
  | 'pickProblem'
  | 'costHead'
  | 'cost1'
  | 'cost2'
  | 'tableCaption'
  | 'method'
  | 'steps'
  | 'evaluations'
  | 'result'
  | 'stopColumn'
  | 'orderColumn'
  | 'orderHead'
  | 'order1'
  | 'order2'
  | 'orderChartTitle'
  | 'orderChartSubtitle'
  | 'orderAxisX'
  | 'orderAxisY'
  | 'findingTermination'
  | 'findingTerminationBody'
  | 'findingTrace'
  | 'findingTraceBody'
  | 'failHead'
  | 'fail1'
  | 'fail2'
  | 'failChartTitle'
  | 'failChartSubtitle'
  | 'failAxisX'
  | 'failAxisY'
  | 'brentHead'
  | 'brent1'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'למצוא היכן פונקציה מתאפסת היא הבעיה הנומרית הראשונה שרוב האנשים נתקלים בה, והיא גם המקום הנקי ביותר לראות את הסחר-חליפין המרכזי של כל התחום: מהירות מול ביטחון.',
    intro2:
      'חצייה לא יכולה להיכשל ולא יכולה להזדרז — היא קונה בדיוק ביט אחד בכל צעד, לנצח. ניוטון מכפיל את מספר הספרות הנכונות בכל צעד, וכשהוא נכשל הוא נכשל לגמרי. בין שתי הנקודות האלה נמצאות כל השיטות האחרות.',
    problemHead: 'אותה בעיה, חמש שיטות',
    problem1:
      'שלוש פונקציות, שנבחרו כל אחת מסיבה אחרת: פולינום נעים, פונקציה עם נגזרת שמתאפסת ליד השורש, ופונקציה שבה המשיק מצביע הרחק מהתשובה.',
    pickProblem: 'הפונקציה',
    costHead: 'מה כל שיטה גובה',
    cost1:
      'העמודה שחשובה היא "הערכות" — מספר הקריאות לפונקציה. צעד של ניוטון דורש שתי הערכות (הפונקציה והנגזרת), צעד של חצייה דורש אחת, וכשהפונקציה היא סימולציה שלמה זה ההבדל היחיד שמעניין.',
    cost2:
      'ניוטון מגיע לדיוק כפול בעשירית הצעדים של חצייה. זה לא אומר שהוא תמיד הבחירה: הוא דורש נגזרת, והוא לא מבטיח כלום.',
    tableCaption: 'חמש שיטות על אותה פונקציה, לאותה טולרנס',
    method: 'שיטה',
    steps: 'צעדים',
    evaluations: 'הערכות',
    result: 'השורש',
    stopColumn: 'סיום',
    orderColumn: 'סדר נמדד',
    orderHead: 'סדר ההתכנסות, כפי שהוא נמדד',
    order1:
      'סדר התכנסות הוא מה שקורה לטעות בצעד הבא: לינארי מכפיל אותה בקבוע, ריבועי מעלה אותה בריבוע. בציר לוגריתמי זה נראה כקו ישר לחצייה וכעיקול שצולל לניוטון.',
    order2:
      'הציר האנכי הוא הטעות המוחלטת בכל צעד. שימו לב איפה כל קו נעצר: הוא נעצר כשהטעות הגיעה לרמת העיגול של double, כלומר כשאין יותר מה לשפר.',
    orderChartTitle: 'הטעות בכל צעד',
    orderChartSubtitle:
      'ציר y לוגריתמי. חצייה היא קו ישר — ביט בכל צעד. ניוטון מכפיל את מספר הספרות בכל צעד, ולכן הקו שלו נופל במהירות גוברת.',
    orderAxisX: 'צעד',
    orderAxisY: 'טעות מוחלטת',
    findingTermination: 'באג: לופ אינסופי בטולרנס אפס',
    findingTerminationBody:
      'תנאי העצירה המקורי שלי בדק רק אם |f(mid)| קטן מהטולרנס. עם טולרנס 0 זה לא קורה אף פעם — וגם b − a לא מתאפס, כי ברגע ש-a ו-b הם מספרים שכנים, a + (b−a)/2 מעגל חזרה ל-a. הסוגריים צריכים לכלול גם mid === a || mid === b, וזה הסוג של תנאי שקל מאוד להשמיט.',
    findingTrace: 'באג: נקודת מסלול כפולה',
    findingTraceBody:
      'ניוטון וסקאנט רשמו את הנקודה האחרונה שלהם פעמיים. התוצאה: סדר ההתכנסות הנמדד יצא לינארי לשיטה ריבועית, כי הצעד האחרון "לא שיפר כלום". הבאג היה ברישום, לא באלגוריתם — וללא מדידת הסדר הוא לא היה מתגלה בכלל.',
    failHead: 'איפה ניוטון נשבר',
    fail1:
      'ניוטון עוקב אחרי המשיק. כשהנגזרת קרובה לאפס המשיק כמעט אופקי, והצעד הבא נזרק למרחק שרירותי. כשהפונקציה סימטרית סביב נקודת ההתחלה, הוא יכול לקפוץ בין שתי נקודות לנצח.',
    fail2:
      'התרשים מראה את המסלול עצמו: המקום שבו הקו עוזב את הטווח הוא הצעד שבו המשיק הצביע לכיוון הלא נכון.',
    failChartTitle: 'מסלול ניוטון על ארקטנגנס, מנקודת התחלה רחוקה',
    failChartSubtitle:
      'arctan(x) שטוחה רחוק מהאפס, ולכן המשיק שם כמעט אופקי. מנקודת התחלה 2 ניוטון מתכנס; מ-1.4 ומעלה הוא מתבדר. חצייה על אותו טווח מתכנסת בלי יוצא מן הכלל.',
    failAxisX: 'צעד',
    failAxisY: 'x',
    brentHead: 'השיטה שבוחרים בפועל',
    brent1:
      'השיטה של ברנט שומרת סוגריים — ולכן לא יכולה להיכשל — אבל מנסה בכל צעד אינטרפולציה ריבועית הפוכה, ונופלת חזרה לחצייה רק כשזו לא מתקדמת. זה מה שנמצא מאחורי fzero וכל פונקציה דומה בכל ספרייה: ביטחון של חצייה במהירות שקרובה לניוטון, בלי צורך בנגזרת.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שיטה שאינה יכולה להיכשל איטית, ושיטה מהירה יכולה להיכשל. הפתרון המעשי אינו לבחור אחת מהן אלא לשלב: להחזיק סוגריים כביטחון, ולנסות צעד מהיר בתוכם. זה גם התבנית שחוזרת בכל שאר השיעורים.',
  },
  en: {
    intro1:
      'Finding where a function crosses zero is the first numerical problem most people meet, and it is also the cleanest place to see the central trade of the whole subject: speed against safety.',
    intro2:
      'Bisection cannot fail and cannot be hurried — it buys exactly one bit per step, forever. Newton doubles the number of correct digits every step, and when it fails it fails completely. Every other method sits between those two points.',
    problemHead: 'The same problem, five methods',
    problem1:
      'Three functions, each chosen for a different reason: a well-behaved polynomial, one whose derivative nearly vanishes at the root, and one where the tangent points away from the answer.',
    pickProblem: 'Function',
    costHead: 'What each method costs',
    cost1:
      'The column that matters is "evaluations" — how many times the function was called. A Newton step costs two (the function and its derivative), a bisection step costs one, and when the function is an entire simulation that is the only difference anybody cares about.',
    cost2:
      'Newton reaches twice the accuracy in a tenth of bisection’s steps. That does not make it the right choice: it needs a derivative, and it promises nothing.',
    tableCaption: 'Five methods on the same function, to the same tolerance',
    method: 'Method',
    steps: 'Steps',
    evaluations: 'Evaluations',
    result: 'Root',
    stopColumn: 'Stopped because',
    orderColumn: 'Measured order',
    orderHead: 'The convergence order, as measured',
    order1:
      'Convergence order is what happens to the error at the next step: linear multiplies it by a constant, quadratic squares it. On a logarithmic axis that is a straight line for bisection and a curve that dives for Newton.',
    order2:
      'The vertical axis is the absolute error at each step. Notice where each line stops: it stops when the error reaches the rounding level of a double, which is to say when there is nothing left to improve.',
    orderChartTitle: 'The error at each step',
    orderChartSubtitle:
      'Logarithmic y axis. Bisection is a straight line — one bit per step. Newton doubles the number of digits each step, so its line falls at an increasing rate.',
    orderAxisX: 'Step',
    orderAxisY: 'Absolute error',
    findingTermination: 'A bug: an infinite loop at tolerance zero',
    findingTerminationBody:
      'My original stopping test only checked whether |f(mid)| was below the tolerance. At a tolerance of zero that never happens — and neither does b − a reaching zero, because once a and b are adjacent doubles, a + (b−a)/2 rounds back to a. The condition also needs mid === a || mid === b, and that is exactly the kind of clause that is easy to leave out.',
    findingTrace: 'A bug: a duplicated trace point',
    findingTraceBody:
      'Newton and the secant method each recorded their final point twice. The consequence: the measured convergence order came out linear for a quadratic method, because the last step "improved nothing". The bug was in the recording, not the algorithm — and without measuring the order it would never have surfaced.',
    failHead: 'Where Newton breaks',
    fail1:
      'Newton follows the tangent. When the derivative is near zero the tangent is nearly horizontal and the next step is thrown an arbitrary distance. When the function is symmetric about the starting point, it can bounce between two points forever.',
    fail2:
      'The chart shows the trajectory itself: where the line leaves the plot is the step at which the tangent pointed the wrong way.',
    failChartTitle: 'Newton on arctangent, from a distant start',
    failChartSubtitle:
      'arctan(x) is flat far from zero, so the tangent out there is nearly horizontal. From a start of 2 Newton converges; from about 1.4 outwards it diverges. Bisection on the same interval converges without exception.',
    failAxisX: 'Step',
    failAxisY: 'x',
    brentHead: 'The method you actually reach for',
    brent1:
      'Brent’s method keeps a bracket — so it cannot fail — but tries an inverse quadratic interpolation at every step, falling back to bisection only when that makes no progress. This is what sits behind fzero and every similar library function: bisection’s safety at close to Newton’s speed, with no derivative required.',
    closeHead: 'What to take from this',
    close1:
      'A method that cannot fail is slow, and a fast method can fail. The practical answer is not to pick one but to combine them: hold a bracket for safety and try a fast step inside it. That is also the pattern that recurs through every other lesson here.',
  },
}

interface Problem {
  id: string
  label: string
  f: (x: number) => number
  df: (x: number) => number
  bracket: [number, number]
  start: number
  /** The exact root, so the error at each step is a real error rather than a self-comparison. */
  exact: number
}

const PROBLEMS: Problem[] = [
  {
    id: 'cubic',
    label: 'x³ − 2x − 5',
    f: (x) => x ** 3 - 2 * x - 5,
    df: (x) => 3 * x * x - 2,
    bracket: [2, 3],
    start: 2,
    // Newton's own historical example. The root is irrational; this is it to full precision.
    exact: 2.0945514815423265,
  },
  {
    id: 'double',
    label: '(x − 1)²·(x + 2)',
    f: (x) => (x - 1) ** 2 * (x + 2),
    df: (x) => 2 * (x - 1) * (x + 2) + (x - 1) ** 2,
    bracket: [0.5, 1.5],
    start: 1.6,
    exact: 1,
  },
  {
    id: 'arctan',
    label: 'arctan(x)',
    f: (x) => Math.atan(x),
    df: (x) => 1 / (1 + x * x),
    bracket: [-1, 2],
    start: 1.2,
    exact: 0,
  },
]

export default function RootsLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [problemId, setProblemId] = useState(PROBLEMS[0]!.id)
  const problem = PROBLEMS.find((candidate) => candidate.id === problemId)!

  const runs = useMemo(() => {
    const options = { tolerance: 1e-14, maxSteps: 80 }
    const entries: { name: string; result: RootResult }[] = [
      { name: 'bisection', result: bisection(problem.f, ...problem.bracket, options) },
      { name: 'false position', result: falsePosition(problem.f, ...problem.bracket, options) },
      { name: 'secant', result: secant(problem.f, problem.bracket[0], problem.bracket[1], options) },
      { name: 'Newton', result: newton(problem.f, problem.df, problem.start, options) },
      { name: 'Brent', result: brent(problem.f, ...problem.bracket, options) },
    ]
    return entries
  }, [problem])

  const errorSeries: Series[] = useMemo(
    () =>
      runs.map((run, index) => ({
        name: run.name,
        slot: index,
        points: run.result.iterations.map((iteration) => ({
          x: iteration.step,
          y: Math.abs(iteration.x - problem.exact),
        })),
      })),
    [runs, problem.exact],
  )

  const divergence: Series[] = useMemo(() => {
    const f = (x: number) => Math.atan(x)
    const df = (x: number) => 1 / (1 + x * x)
    return [1.2, 1.4, 2].map((start, index) => ({
      name: `x₀ = ${start}`,
      slot: index,
      points: newton(f, df, start, { tolerance: 1e-14, maxSteps: 12 }).iterations.map(
        (iteration) => ({ x: iteration.step, y: iteration.x }),
      ),
    }))
  }, [])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.problemHead}</h2>
      <p>{copy.problem1}</p>

      <Controls>
        <Choices
          label={copy.pickProblem}
          value={problemId}
          options={PROBLEMS.map((candidate) => ({
            value: candidate.id,
            label: candidate.label,
          }))}
          onChange={setProblemId}
        />
      </Controls>

      <h2>{copy.costHead}</h2>
      <p>{copy.cost1}</p>

      <DataTable
        caption={copy.tableCaption}
        head={[
          copy.method,
          copy.steps,
          copy.evaluations,
          copy.orderColumn,
          copy.result,
          copy.stopColumn,
        ]}
        rows={runs.map((run) => {
          const order = observedOrder(run.result, problem.exact)
          return {
            key: run.name,
            cells: [
              run.name,
              run.result.iterations.length,
              run.result.evaluations,
              Number.isFinite(order) ? formatValue(order, 3, locale) : '—',
              <Mono key="r">{formatValue(run.result.root, 12, locale)}</Mono>,
              run.result.stop,
            ],
            numeric: [false, true, true, true, true, false],
          }
        })}
      />

      <p>{copy.cost2}</p>

      <h2>{copy.orderHead}</h2>
      <p>{copy.order1}</p>

      <LineChart
        title={copy.orderChartTitle}
        subtitle={copy.orderChartSubtitle}
        series={errorSeries}
        yScale="log"
        xLabel={copy.orderAxisX}
        yLabel={copy.orderAxisY}
        locale={locale}
        labels={labels}
      />

      <p>{copy.order2}</p>

      <Finding title={copy.findingTermination}>
        <p>{copy.findingTerminationBody}</p>
        <p>
          <Mono>{'if (Math.abs(fmid) <= tolerance || mid === a || mid === b)'}</Mono>
        </p>
      </Finding>

      <Finding title={copy.findingTrace}>
        <p>{copy.findingTraceBody}</p>
      </Finding>

      <h2>{copy.failHead}</h2>
      <p>{copy.fail1}</p>

      <LineChart
        title={copy.failChartTitle}
        subtitle={copy.failChartSubtitle}
        series={divergence}
        xLabel={copy.failAxisX}
        yLabel={copy.failAxisY}
        locale={locale}
        labels={labels}
      />

      <p>{copy.fail2}</p>

      <Readouts>
        {[1.2, 1.4, 2].map((start) => {
          const run = newton(Math.atan, (x) => 1 / (1 + x * x), start, {
            tolerance: 1e-14,
            maxSteps: 40,
          })
          return (
            <Readout
              key={start}
              label={`x₀ = ${start}`}
              value={run.stop === 'tolerance' ? formatValue(run.root, 4, locale) : run.stop}
              note={`${run.iterations.length} ${copy.steps.toLowerCase()}`}
            />
          )
        })}
      </Readouts>

      <h2>{copy.brentHead}</h2>
      <p>{copy.brent1}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
