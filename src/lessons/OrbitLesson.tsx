import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { PLANETS, traceOrbit } from '../applications/kepler'
import {
  type OrbitRun,
  energy,
  fromVector,
  perihelionDrift,
  runOrbit,
} from '../applications/orbit'
import { Choices, Controls, DataTable, Finding, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'pictureHead'
  | 'picture1'
  | 'picture2'
  | 'revolutionsLabel'
  | 'orbitTitle'
  | 'orbitSubtitle'
  | 'axisX'
  | 'axisY'
  | 'seriesEuler'
  | 'seriesRk4'
  | 'seriesDp'
  | 'seriesExact'
  | 'driftHead'
  | 'drift1'
  | 'driftTitle'
  | 'driftSubtitle'
  | 'axisTime'
  | 'axisDrift'
  | 'drift2'
  | 'readoutEnergy'
  | 'readoutMomentum'
  | 'readoutPosition'
  | 'readoutPerihelion'
  | 'readoutEvaluations'
  | 'findingPrecession'
  | 'findingPrecessionBody'
  | 'orderHead'
  | 'order1'
  | 'orderTable'
  | 'stepsColumn'
  | 'eulerColumn'
  | 'eulerRatio'
  | 'rk4Column'
  | 'rk4Ratio'
  | 'findingRatio'
  | 'findingRatioBody'
  | 'halleyHead'
  | 'halley1'
  | 'halley2'
  | 'halleyTable'
  | 'methodColumn'
  | 'energyColumn'
  | 'positionColumn'
  | 'evaluationsColumn'
  | 'halley3'
  | 'stepTitle'
  | 'stepSubtitle'
  | 'axisStep'
  | 'seriesStep'
  | 'findingAdaptive'
  | 'findingAdaptiveBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'השיעור הקודם חישב מסלול מהנוסחה המדויקת. כאן נשכח שיש נוסחה ונשלב את חוק הכבידה כמשוואה דיפרנציאלית — בדיוק מה שצריך לעשות כשיש שלושה גופים, גרר אטמוספרי או דחף.',
    intro2:
      'השכר על השכחה הזאת הוא שאפשר לבדוק: הפתרון המדויק קיים, ולכן אפשר למדוד את הטעות האמיתית ולא רק להעריך אותה. זה הופך את הבעיה הזאת למעבדה אידיאלית לפותרי ODE.',
    pictureHead: 'מה אוילר עושה למסלול',
    picture1:
      'אותו מסלול — הארץ, אקסצנטריות 0.0167 — בשלושה פותרים, 200 צעדים למחזור. התרשים הוא המסלול עצמו במישור:',
    picture2:
      'אוילר לא רק טועה; הוא יוצר ספירלה. הטעות שלו היא עלייה שיטתית באנרגיה, והמשמעות הפיזיקלית של זה היא שהפלנטה נזרקת החוצה. במחזור אחד הוא כבר 1.45 AU מהמקום הנכון, כלומר יותר מרדיוס המסלול כולו.',
    revolutionsLabel: 'מחזורים',
    orbitTitle: 'המסלול, לפי פותר',
    orbitSubtitle:
      'השמש בראשית, פריהליון ב-+x. הקו המקוקו הוא האליפסה המדויקת מהשיעור הקודם. RK4 ודורמנד־פרינס מונחים עליה ואינם נראים בנפרד — זה הכוונה.',
    axisX: 'x (AU)',
    axisY: 'y (AU)',
    seriesEuler: 'אוילר',
    seriesRk4: 'RK4',
    seriesDp: 'דורמנד־פרינס',
    seriesExact: 'קפלר (מדויק)',
    driftHead: 'שלוש מדידות, ורק אחת מהן זמינה בבעיה אמיתית',
    drift1:
      'הטעות במקום היא המדידה הישירה, והיא זמינה רק כאן, כי דווקא לבעיה הזאת יש פתרון סגור. בבעיה אמיתית מה שנשאר הוא הכמויות הנשמרות: האנרגיה והתנע הזוויתי. שתיהן אמורות להישאר קבועות בדיוק, ולכן כל שינוי בהן הוא טעות נטו.',
    driftTitle: 'הסחיפה היחסית באנרגיה, לאורך הריצה',
    driftSubtitle:
      'ציר y לוגריתמי. הסחיפה גדלה לינארית בזמן בכל השיטות — זה מה ש"מצטבר" אומר — אבל הרמה שונה בתשעה סדרי גודל.',
    axisTime: 'זמן (שנים)',
    axisDrift: 'סחיפה יחסית באנרגיה',
    drift2:
      'הזווית של הקו היא מה שחשוב, לא הגובה: השיטה שהקו שלה שטוח יותר שומרת על הפיזיקה לאורך זמן, ולא רק מדויקת יותר בצעד אחד.',
    readoutEnergy: 'סחיפת אנרגיה',
    readoutMomentum: 'סחיפת תנע זוויתי',
    readoutPosition: 'טעות מקום (AU)',
    readoutPerihelion: 'סחיפת פריהליון (רדיאן)',
    readoutEvaluations: 'הערכות נגזרת',
    findingPrecession: 'נסיגת פריהליון מיוצרת',
    findingPrecessionBody:
      'במחזור אחד של הארץ, אוילר מסובב את הפריהליון ב-1.30 רדיאן — 74 מעלות. הנסיגה האמיתית של מרקורי, שהיא אפקט רלטיביסטי שלקח חצי מאה להסביר, היא 43 שניות קשת למאה שנים. כלומר פותר גרוע מייצר אפקט גדול פי מיליונים מזה שחיפשו, באותו כיוון בדיוק. זאת מלכודת שקיימת בהיסטוריה של החישוב הזה, ולא היפותזה.',
    orderHead: 'הסדר, במחיר',
    order1:
      'הכפלת מספר הצעדים צריכה לחלק את הטעות ב-2 עבור אוילר וב-16 עבור RK4. מה שנמדד:',
    orderTable: 'טעות מקום אחרי מחזור אחד, מול צעדים למחזור',
    stepsColumn: 'צעדים למחזור',
    eulerColumn: 'אוילר',
    eulerRatio: 'יחס',
    rk4Column: 'RK4',
    rk4Ratio: 'יחס',
    findingRatio: 'היחס מתקרב מלמטה',
    findingRatioBody:
      'ל-RK4 היחסים שנמדדו הם 20.4, 18.4, 17.0, 16.5 — הם מתקרבים ל-16 מלמעלה. לאוילר: 1.42, 1.58, 1.74, 1.86 — מתקרבים ל-2 מלמטה. הסדר הוא התנהגות אסימפטוטית, לא חוק שתקף בצעד הראשון, ומי שמודד יחס אחד ומסיק ממנו סדר מקבל מספר שאינו אף אחד מהשניים.',
    halleyHead: 'הלי: המקום שבו צעד קבוע נשבר',
    halley1:
      'מסלול הלי הוא בין 0.589 ל-35.08 AU. ליד הפריהליון הוא חותך מרחק גדול בזמן קצר; באפהליון הוא כמעט עומד. פותר בצעד קבוע חייב לבחור צעד אחד לשני המשטרים האלה.',
    halley2: 'RK4 עם 2,000 צעדים למחזור, מול דורמנד־פרינס שבוחר לעצמו:',
    halleyTable: 'מחזור אחד של הלי',
    methodColumn: 'שיטה',
    energyColumn: 'סחיפת אנרגיה',
    positionColumn: 'טעות מקום (AU)',
    evaluationsColumn: 'הערכות',
    halley3:
      'RK4 משתמש ב-8,000 הערכות ומקבל טעות של 23.3 AU — כלומר מאבד לגמרי את הגוף. דורמנד־פרינס משתמש ב-4,235 הערכות, חצי מזה, ומקבל 3.6×10⁻⁷. זה לא שיפור של אחוזים אלא שינוי בסוג התוצאה, בחצי המחיר.',
    stepTitle: 'גודל הצעד שדורמנד־פרינס בחר, לאורך מסלול הלי',
    stepSubtitle:
      'ציר y לוגריתמי. הצעד הקטן ביותר הוא 5.4×10⁻⁴ שנה והגדול ביותר 0.942 שנה: פער של פי 1,740 באותה ריצה. זה בדיוק מה שצעד קבוע לא יכול לעשות.',
    axisStep: 'גודל צעד (שנים)',
    seriesStep: 'הצעד שנבחר',
    findingAdaptive: 'מדויק יותר וזול יותר, יחד',
    findingAdaptiveBody:
      'בארץ, שהיא מסלול כמעט עגול, דורמנד־פרינס עולה 1,414 הערכות מול 800 של RK4 — הוא יקר יותר, ומדויק יותר בשני סדרי גודל. בהלי הוא זול יותר ומדויק יותר בשמונה סדרי גודל. ההבדל אינו בשיטה אלא בכמה הבעיה לא אחידה, וזה המדד שכדאי לשאול עליו לפני שבוחרים.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'בעיה שיש לה כמות נשמרת היא בעיה שאפשר לבדוק גם בלי פתרון מדויק — מדדו אותה, היא הסימן המוקדם. ובעיה שהקצב שלה משתנה לאורך הפתרון היא בעיה לפותר אדפטיבי, לא כי זה מדויק יותר אלא כי צעד קבוע חייב להיות הגרוע משני העולמות.',
  },
  en: {
    intro1:
      'The previous lesson computed an orbit from the exact formula. Here we forget there is a formula and integrate the law of gravity as a differential equation — exactly what has to be done once there are three bodies, atmospheric drag or thrust.',
    intro2:
      'The reward for that amnesia is that it can be checked: the exact solution exists, so the real error can be measured rather than estimated. Which makes this problem an ideal laboratory for ODE solvers.',
    pictureHead: 'What Euler does to an orbit',
    picture1:
      'The same orbit — Earth, eccentricity 0.0167 — under three solvers at 200 steps per revolution. The chart is the orbit itself in the plane:',
    picture2:
      'Euler is not merely inaccurate; it spirals. Its error is a systematic gain in energy, and the physical meaning of that is a planet being flung outwards. After one revolution it is already 1.45 AU from where it should be, which is more than the whole radius of the orbit.',
    revolutionsLabel: 'Revolutions',
    orbitTitle: 'The orbit, by solver',
    orbitSubtitle:
      'The Sun at the origin, perihelion along +x. The dashed line is the exact ellipse from the previous lesson. RK4 and Dormand–Prince lie on top of it and cannot be seen separately — that is the point.',
    axisX: 'x (AU)',
    axisY: 'y (AU)',
    seriesEuler: 'Euler',
    seriesRk4: 'RK4',
    seriesDp: 'Dormand–Prince',
    seriesExact: 'Kepler (exact)',
    driftHead: 'Three measurements, and only one is available on a real problem',
    drift1:
      'Position error is the direct measurement, and it is available only here, because this particular problem happens to have a closed-form solution. On a real problem what remains is the conserved quantities: energy and angular momentum. Both should stay exactly constant, so any change in them is pure error.',
    driftTitle: 'Relative energy drift across the run',
    driftSubtitle:
      'Logarithmic y axis. The drift grows linearly in time for every method — that is what "accumulates" means — but the level differs by nine orders of magnitude.',
    axisTime: 'Time (years)',
    axisDrift: 'Relative energy drift',
    drift2:
      'The slope of the line is what matters rather than its height: the method whose line is flatter preserves the physics over time, not merely one step more accurately.',
    readoutEnergy: 'Energy drift',
    readoutMomentum: 'Angular momentum drift',
    readoutPosition: 'Position error (AU)',
    readoutPerihelion: 'Perihelion drift (radians)',
    readoutEvaluations: 'Derivative evaluations',
    findingPrecession: 'Manufactured perihelion precession',
    findingPrecessionBody:
      'Over one revolution of Earth, Euler rotates the perihelion by 1.30 radians — 74 degrees. Mercury’s real precession, a relativistic effect that took half a century to explain, is 43 arcseconds per century. A bad solver manufactures an effect millions of times larger than the one people were looking for, in exactly the same direction. That is a trap in the history of this calculation, not a hypothetical.',
    orderHead: 'The order, at its price',
    order1:
      'Doubling the step count should divide the error by 2 for Euler and by 16 for RK4. What was measured:',
    orderTable: 'Position error after one revolution against steps per revolution',
    stepsColumn: 'Steps per revolution',
    eulerColumn: 'Euler',
    eulerRatio: 'Ratio',
    rk4Column: 'RK4',
    rk4Ratio: 'Ratio',
    findingRatio: 'The ratio approaches its limit',
    findingRatioBody:
      'For RK4 the measured ratios are 20.4, 18.4, 17.0, 16.5 — approaching 16 from above. For Euler: 1.42, 1.58, 1.74, 1.86 — approaching 2 from below. The order is asymptotic behaviour, not a law that holds at the first step, and measuring one ratio and inferring the order from it gives a number that is neither.',
    halleyHead: 'Halley: where a fixed step breaks',
    halley1:
      'Halley’s orbit runs between 0.589 and 35.08 AU. Near perihelion it covers a lot of ground quickly; at aphelion it almost stands still. A fixed-step solver has to pick one step for both regimes.',
    halley2: 'RK4 at 2,000 steps per revolution, against Dormand–Prince choosing for itself:',
    halleyTable: 'One revolution of Halley',
    methodColumn: 'Method',
    energyColumn: 'Energy drift',
    positionColumn: 'Position error (AU)',
    evaluationsColumn: 'Evaluations',
    halley3:
      'RK4 spends 8,000 evaluations and gets a 23.3 AU error — it loses the body entirely. Dormand–Prince spends 4,235, half as many, and gets 3.6×10⁻⁷. That is not a percentage improvement but a change in the kind of result, at half the price.',
    stepTitle: 'The step size Dormand–Prince chose along Halley’s orbit',
    stepSubtitle:
      'Logarithmic y axis. The smallest step is 5.4×10⁻⁴ years and the largest 0.942 years: a factor of 1,740 within one run. That is precisely what a fixed step cannot do.',
    axisStep: 'Step size (years)',
    seriesStep: 'Chosen step',
    findingAdaptive: 'More accurate and cheaper, together',
    findingAdaptiveBody:
      'On Earth, a nearly circular orbit, Dormand–Prince costs 1,414 evaluations against RK4’s 800 — it is more expensive, and two orders of magnitude more accurate. On Halley it is cheaper and eight orders of magnitude more accurate. The difference is not in the method but in how non-uniform the problem is, and that is the quantity worth asking about before choosing.',
    closeHead: 'What to take from this',
    close1:
      'A problem with a conserved quantity is a problem you can check without an exact solution — measure it, it is the early warning. And a problem whose rate changes along the solution is a problem for an adaptive solver, not because that is more accurate but because a fixed step has to be the worst of both worlds.',
  },
}

const EARTH = { semiMajorAxis: 1, eccentricity: 0.0167 }
const HALLEY = PLANETS.find((planet) => planet.name === 'Halley')!
const STEP_COUNTS = [50, 100, 200, 400, 800]

/** Thin a path down to something a 720px chart can show without drawing 20,000 segments. */
function thin<T>(values: readonly T[], keep = 400): T[] {
  const stride = Math.max(1, Math.floor(values.length / keep))
  return values.filter((_, index) => index % stride === 0 || index === values.length - 1)
}

export default function OrbitLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [revolutions, setRevolutions] = useState('1')

  const runs = useMemo(() => {
    const count = Number(revolutions)
    return {
      euler: runOrbit(EARTH, count, 'euler'),
      rk4: runOrbit(EARTH, count, 'rk4'),
      dormandPrince: runOrbit(EARTH, count, 'dormandPrince'),
    }
  }, [revolutions])

  const pathOf = (run: OrbitRun): Series['points'] =>
    thin(run.solution.steps).map((step) => {
      const state = fromVector(step.y)
      return { x: state.x, y: state.y }
    })

  const orbitSeries: Series[] = [
    { name: copy.seriesEuler, slot: 0, points: pathOf(runs.euler) },
    { name: copy.seriesRk4, slot: 1, points: pathOf(runs.rk4) },
    { name: copy.seriesDp, slot: 2, points: pathOf(runs.dormandPrince) },
    {
      name: copy.seriesExact,
      slot: 7,
      reference: true,
      points: (() => {
        const trace = traceOrbit(EARTH, 128)
        return [...trace, trace[0]!].map((state) => ({ x: state.x, y: state.y }))
      })(),
    },
  ]

  const driftSeries: Series[] = useMemo(() => {
    const long = {
      euler: runOrbit(EARTH, 10, 'euler'),
      rk4: runOrbit(EARTH, 10, 'rk4'),
      dormandPrince: runOrbit(EARTH, 10, 'dormandPrince'),
    }
    const names = [copy.seriesEuler, copy.seriesRk4, copy.seriesDp]
    return Object.values(long).map((run, slot) => {
      const first = run.solution.steps[0]!
      const reference = energy(fromVector(first.y))
      return {
        name: names[slot]!,
        slot,
        points: thin(run.solution.steps.slice(1)).map((step) => ({
          x: step.t,
          y: Math.abs((energy(fromVector(step.y)) - reference) / reference),
        })),
      }
    })
  }, [copy])

  const orders = useMemo(
    () =>
      STEP_COUNTS.map((count) => ({
        count,
        euler: runOrbit(EARTH, 1, 'euler', { stepsPerRevolution: count }).positionError,
        rk4: runOrbit(EARTH, 1, 'rk4', { stepsPerRevolution: count }).positionError,
      })),
    [],
  )

  const halley = useMemo(
    () => ({
      rk4: runOrbit(HALLEY, 1, 'rk4', { stepsPerRevolution: 2000 }),
      dormandPrince: runOrbit(HALLEY, 1, 'dormandPrince'),
    }),
    [],
  )

  const stepSeries: Series[] = useMemo(() => {
    const steps = halley.dormandPrince.solution.steps
    return [
      {
        name: copy.seriesStep,
        slot: 2,
        points: thin(
          steps.slice(1).map((step, index) => ({ x: step.t, y: step.t - steps[index]!.t })),
        ),
      },
    ]
  }, [halley, copy])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.pictureHead}</h2>
      <p>{copy.picture1}</p>

      <Controls>
        <Choices
          label={copy.revolutionsLabel}
          value={revolutions}
          options={['1', '3', '10'].map((value) => ({ value, label: value }))}
          onChange={setRevolutions}
        />
      </Controls>

      <LineChart
        title={copy.orbitTitle}
        subtitle={copy.orbitSubtitle}
        series={orbitSeries}
        xLabel={copy.axisX}
        yLabel={copy.axisY}
        locale={locale}
        labels={labels}
      />

      <p>{copy.picture2}</p>

      <Readouts>
        <Readout
          label={`${copy.readoutEnergy} — ${copy.seriesEuler}`}
          value={formatValue(runs.euler.energyDrift, 3, locale)}
        />
        <Readout
          label={`${copy.readoutEnergy} — RK4`}
          value={formatValue(runs.rk4.energyDrift, 3, locale)}
        />
        <Readout
          label={`${copy.readoutEnergy} — ${copy.seriesDp}`}
          value={formatValue(runs.dormandPrince.energyDrift, 3, locale)}
        />
        <Readout
          label={`${copy.readoutPosition} — ${copy.seriesEuler}`}
          value={formatValue(runs.euler.positionError, 3, locale)}
        />
        <Readout
          label={`${copy.readoutPerihelion} — ${copy.seriesEuler}`}
          value={formatValue(perihelionDrift(runs.euler), 3, locale)}
        />
        <Readout
          label={`${copy.readoutEvaluations} — ${copy.seriesDp}`}
          value={runs.dormandPrince.solution.evaluations}
          note={`RK4: ${runs.rk4.solution.evaluations}`}
        />
      </Readouts>

      <h2>{copy.driftHead}</h2>
      <p>{copy.drift1}</p>

      <LineChart
        title={copy.driftTitle}
        subtitle={copy.driftSubtitle}
        series={driftSeries}
        yScale="log"
        xLabel={copy.axisTime}
        yLabel={copy.axisDrift}
        locale={locale}
        labels={labels}
      />

      <p>{copy.drift2}</p>

      <Finding title={copy.findingPrecession}>
        <p>{copy.findingPrecessionBody}</p>
      </Finding>

      <h2>{copy.orderHead}</h2>
      <p>{copy.order1}</p>

      <DataTable
        caption={copy.orderTable}
        head={[
          copy.stepsColumn,
          copy.eulerColumn,
          copy.eulerRatio,
          copy.rk4Column,
          copy.rk4Ratio,
        ]}
        rows={orders.map((row, index) => {
          const previous = orders[index - 1]
          return {
            key: String(row.count),
            cells: [
              row.count,
              formatValue(row.euler, 3, locale),
              previous ? formatValue(previous.euler / row.euler, 3, locale) : '—',
              formatValue(row.rk4, 3, locale),
              previous ? formatValue(previous.rk4 / row.rk4, 3, locale) : '—',
            ],
            numeric: [true, true, true, true, true],
          }
        })}
      />

      <Finding title={copy.findingRatio}>
        <p>{copy.findingRatioBody}</p>
      </Finding>

      <h2>{copy.halleyHead}</h2>
      <p>{copy.halley1}</p>
      <p>{copy.halley2}</p>

      <DataTable
        caption={copy.halleyTable}
        head={[
          copy.methodColumn,
          copy.energyColumn,
          copy.positionColumn,
          copy.evaluationsColumn,
        ]}
        rows={[
          {
            key: 'rk4',
            cells: [
              'RK4 (2000)',
              formatValue(halley.rk4.energyDrift, 3, locale),
              formatValue(halley.rk4.positionError, 3, locale),
              halley.rk4.solution.evaluations,
            ],
            numeric: [false, true, true, true],
          },
          {
            key: 'dp',
            cells: [
              copy.seriesDp,
              formatValue(halley.dormandPrince.energyDrift, 3, locale),
              formatValue(halley.dormandPrince.positionError, 3, locale),
              halley.dormandPrince.solution.evaluations,
            ],
            numeric: [false, true, true, true],
          },
        ]}
      />

      <p>{copy.halley3}</p>

      <LineChart
        title={copy.stepTitle}
        subtitle={copy.stepSubtitle}
        series={stepSeries}
        yScale="log"
        xLabel={copy.axisTime}
        yLabel={copy.axisStep}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingAdaptive}>
        <p>{copy.findingAdaptiveBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
