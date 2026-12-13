import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  chebyshevNodes,
  cubicSpline,
  lagrange,
  linearInterpolation,
  runge,
  sample,
  uniformNodes,
  worstError,
} from '../numerics/interp'
import { Controls, DataTable, Finding, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'rungeHead'
  | 'runge1'
  | 'runge2'
  | 'nodeLabel'
  | 'shapeTitle'
  | 'shapeSubtitle'
  | 'axisX'
  | 'axisY'
  | 'seriesTruth'
  | 'seriesUniform'
  | 'seriesChebyshev'
  | 'seriesSpline'
  | 'seriesLinear'
  | 'readoutUniform'
  | 'readoutChebyshev'
  | 'readoutSpline'
  | 'convergenceHead'
  | 'convergence1'
  | 'convergence2'
  | 'errorTitle'
  | 'errorSubtitle'
  | 'errorAxisX'
  | 'errorAxisY'
  | 'findingFive'
  | 'findingFiveBody'
  | 'findingSpline'
  | 'findingSplineBody'
  | 'tableHead'
  | 'nodesColumn'
  | 'splineHead'
  | 'spline1'
  | 'spline2'
  | 'spline3'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'אינטרפולציה היא לקחת מספר נקודות ולהעמיד ביניהן פונקציה. הדרך המובנת מאליה — פולינום יחיד שעובר בכולן — קיימת, יחידה, ושגויה כמעט תמיד.',
    intro2:
      'השיעור הזה הוא בעיקר הפגנה אחת: מה שמתקלקל כשמוסיפים נקודות. האינטואיציה אומרת שיותר מידע הוא יותר דיוק. בפולינום על נקודות שוות־מרווח ההיפך הוא הנכון, והוא ההיפך בצורה מרהיבה.',
    rungeHead: 'תופעת רונגה',
    runge1:
      'הפונקציה 1/(1+25x²) על הקטע [−1,1] חלקה לגמרי, חסומה בין 0 ל-1, ואין בה שום דבר מאיים. הזיזו את מספר הנקודות וראו מה הפולינום עושה בקצוות:',
    runge2:
      'הקו האדום הוא הפולינום על נקודות שוות־מרווח. באמצע הוא מצוין. בקצוות הוא מתנדנד, והאמפליטודה של ההתנדנדות גדלה — לא קטנה — עם כל נקודה שמוסיפים. ב-25 נקודות הטעות המקסימלית היא 257, על פונקציה שכל הערכים שלה בין 0 ל-1.',
    nodeLabel: 'מספר נקודות',
    shapeTitle: 'האינטרפולנטים עצמם',
    shapeSubtitle:
      'הקו המקוקו הוא הפונקציה האמיתית. שימו לב שההתנדנדות מרוכזת בקצוות: שם הנקודות שוות־המרווח דלילות ביחס למה שהפולינום צריך.',
    axisX: 'x',
    axisY: 'f(x)',
    seriesTruth: 'הפונקציה',
    seriesUniform: 'פולינום, נקודות שוות',
    seriesChebyshev: 'פולינום, נקודות צ׳בישב',
    seriesSpline: 'ספליין קובי',
    seriesLinear: 'אינטרפולציה לינארית',
    readoutUniform: 'טעות מקס׳, נקודות שוות',
    readoutChebyshev: 'טעות מקס׳, צ׳בישב',
    readoutSpline: 'טעות מקס׳, ספליין',
    convergenceHead: 'מה שתי התרופות עושות',
    convergence1:
      'שתי תרופות, שונות באופן יסודי. הראשונה: לשמור על הפולינום ולהזיז את הנקודות — נקודות צ׳בישב, שמתקבצות בקצוות בדיוק במקום שבו הפולינום צריך אותן. השנייה: לזרוק את הפולינום היחיד ולהחליף אותו בחבורה של קוביות קצרות — ספליין.',
    convergence2:
      'בציר לוגריתמי: נקודות שוות־מרווח עולות, צ׳בישב יורד, הספליין יורד מהר יותר, ואינטרפולציה לינארית יורדת לאט (h² במקום h⁴).',
    errorTitle: 'הטעות המקסימלית כפונקציה של מספר הנקודות',
    errorSubtitle:
      'ציר y לוגריתמי. הקו היחיד שעולה הוא הפולינום על נקודות שוות־מרווח — זאת לא התכנסות איטית, זאת התבדרות.',
    errorAxisX: 'מספר נקודות',
    errorAxisY: 'טעות מקסימלית',
    findingFive: 'ב-5 נקודות צ׳בישב גרוע יותר',
    findingFiveBody:
      'מדדתי: ב-5 נקודות הטעות על נקודות שוות־מרווח היא 0.438 ועל נקודות צ׳בישב 0.460. צ׳בישב מפסיד. הוא מבטיח התנהגות אסימפטוטית, לא עליונות בכל מקרה — ואם הייתי כותב "צ׳בישב תמיד טוב יותר" בלי למדוד, הייתי טועה בדיוק בנקודה שבה קורא סקפטי היה בודק.',
    findingSpline: 'הספליין מנצח את הפולינום הטוב',
    findingSplineBody:
      'ב-25 נקודות: צ׳בישב 8.2×10⁻³, ספליין קובי על נקודות שוות־מרווח 1.9×10⁻³. הספליין מדויק פי ארבעה, על נקודות גרועות יותר. זאת הסיבה שבפועל כמעט תמיד בוחרים ספליין: הוא לא דורש לשלוט במקום הדגימה, וזה בדיוק מה שאין כשהנתונים מגיעים ממדידה.',
    tableHead: 'טעות מקסימלית על [−1,1], נמדדת ב-1001 נקודות',
    nodesColumn: 'נקודות',
    splineHead: 'מה הספליין מחליף',
    spline1:
      'ספליין קובי הוא קוביה נפרדת על כל קטע, מחוברות כך שהערך, השיפוע והעיקול מתלכדים בכל קשר. המערכת שפותרים היא טרידיאגונלית, והיא דומיננטית אלכסונית — אחד המקרים הנדירים שבהם חילוץ בלי החלפת שורות בטוח להוכחה.',
    spline2:
      'השליטה המקומית היא העיקר: בפולינום בדרגה 24 כל נקודה קשורה לכל נקודה אחרת, והזזת נקודה אחת משנה את העקומה בכל מקום. בספליין היא משנה בעיקר את השכנים שלה.',
    spline3:
      'מחיר אחד שכדאי לדעת: תנאי הקצה "הטבעי" — עיקול אפס בקצוות — אינו נכון לרוב הנתונים האמיתיים, והוא מוריד את סדר ההתכנסות הגלובלי ל-2 במקום 4. כשהשיפועים בקצוות ידועים, clamped עדיף.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'אם מותר לבחור איפה לדגום, בחרו נקודות צ׳בישב. אם לא — וזה המצב הרגיל — השתמשו בספליין, ואל תגדילו את דרגת הפולינום כדי לשפר התאמה. הגדלת דרגה היא הכלי שנראה כמו שיפור ואינו.',
  },
  en: {
    intro1:
      'Interpolation is taking a handful of points and putting a function between them. The obvious route — a single polynomial through all of them — exists, is unique, and is almost always wrong.',
    intro2:
      'This lesson is mostly one demonstration: what breaks when you add points. Intuition says more data means more accuracy. For a polynomial on evenly spaced points the opposite is true, and it is spectacularly the opposite.',
    rungeHead: 'The Runge phenomenon',
    runge1:
      'The function 1/(1+25x²) on [−1,1] is perfectly smooth, bounded between 0 and 1, and contains nothing threatening. Move the node count and watch what the polynomial does at the ends:',
    runge2:
      'The second line is the polynomial on evenly spaced nodes. In the middle it is excellent. At the ends it oscillates, and the amplitude of that oscillation grows — not shrinks — with every node added. At 25 nodes its largest error is 257, on a function whose every value lies between 0 and 1.',
    nodeLabel: 'Number of nodes',
    shapeTitle: 'The interpolants themselves',
    shapeSubtitle:
      'The dashed line is the true function. The oscillation is concentrated at the ends: that is where evenly spaced nodes are sparse relative to what the polynomial needs.',
    axisX: 'x',
    axisY: 'f(x)',
    seriesTruth: 'The function',
    seriesUniform: 'Polynomial, even nodes',
    seriesChebyshev: 'Polynomial, Chebyshev nodes',
    seriesSpline: 'Cubic spline',
    seriesLinear: 'Linear interpolation',
    readoutUniform: 'Worst error, even nodes',
    readoutChebyshev: 'Worst error, Chebyshev',
    readoutSpline: 'Worst error, spline',
    convergenceHead: 'What the two cures do',
    convergence1:
      'Two cures, fundamentally different. The first: keep the polynomial and move the nodes — Chebyshev nodes, which cluster at the ends exactly where the polynomial needs them. The second: throw out the single polynomial and replace it with a gang of short cubics — a spline.',
    convergence2:
      'On a logarithmic axis: evenly spaced nodes rise, Chebyshev falls, the spline falls faster, and linear interpolation falls slowly (h² rather than h⁴).',
    errorTitle: 'Worst error against node count',
    errorSubtitle:
      'Logarithmic y axis. The one line that rises is the polynomial on evenly spaced nodes — that is not slow convergence, it is divergence.',
    errorAxisX: 'Number of nodes',
    errorAxisY: 'Worst error',
    findingFive: 'At five nodes Chebyshev is worse',
    findingFiveBody:
      'Measured: at 5 nodes the error on evenly spaced nodes is 0.438 and on Chebyshev nodes 0.460. Chebyshev loses. It promises asymptotic behaviour, not superiority in every case — and had I written "Chebyshev is always better" without measuring, I would have been wrong at precisely the point a sceptical reader would check.',
    findingSpline: 'The spline beats the good polynomial',
    findingSplineBody:
      'At 25 nodes: Chebyshev 8.2×10⁻³, a cubic spline on evenly spaced nodes 1.9×10⁻³. The spline is four times as accurate, on worse nodes. This is why splines are what people actually use: they do not require control over where the samples are, which is exactly what you do not have when the data came from a measurement.',
    tableHead: 'Worst error on [−1,1], measured at 1001 sample points',
    nodesColumn: 'Nodes',
    splineHead: 'What the spline trades away',
    spline1:
      'A cubic spline is a separate cubic on each interval, joined so that value, slope and curvature all agree at every knot. The system that construction solves is tridiagonal and diagonally dominant — one of the rare cases where elimination without row swaps is provably safe.',
    spline2:
      'Local control is the point: in a degree-24 polynomial every point is tied to every other, and moving one point changes the curve everywhere. In a spline it mostly changes its neighbours.',
    spline3:
      'One cost worth knowing: the "natural" end condition — zero curvature at the ends — is wrong for most real data, and it drops the global convergence order to 2 rather than 4. Where the end slopes are known, clamped is better.',
    closeHead: 'What to take from this',
    close1:
      'If you get to choose where to sample, choose Chebyshev nodes. If you do not — the usual case — use a spline, and do not raise the polynomial degree to improve a fit. Raising the degree is the tool that looks like an improvement and is not.',
  },
}

const COUNTS = [5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25]
const DOMAIN = [-1, 1] as const
/** Where the curves are drawn. Dense enough to show the oscillation rather than alias it. */
const PLOT_XS = Array.from({ length: 301 }, (_, i) => -1 + (2 * i) / 300)

function errorsFor(count: number) {
  const even = sample(runge, uniformNodes(...DOMAIN, count))
  const chebyshev = sample(runge, chebyshevNodes(...DOMAIN, count))
  const spline = cubicSpline(even)
  const piecewise = linearInterpolation(even)
  return {
    even: worstError((x) => lagrange(even, x), runge, ...DOMAIN),
    chebyshev: worstError((x) => lagrange(chebyshev, x), runge, ...DOMAIN),
    spline: worstError((x) => spline.at(x), runge, ...DOMAIN),
    linear: worstError(piecewise, runge, ...DOMAIN),
  }
}

export default function InterpLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [count, setCount] = useState(13)

  const shapes: Series[] = useMemo(() => {
    const even = sample(runge, uniformNodes(...DOMAIN, count))
    const chebyshev = sample(runge, chebyshevNodes(...DOMAIN, count))
    const spline = cubicSpline(even)
    return [
      {
        name: copy.seriesTruth,
        reference: true,
        slot: 7,
        points: PLOT_XS.map((x) => ({ x, y: runge(x) })),
      },
      {
        name: copy.seriesUniform,
        slot: 0,
        points: PLOT_XS.map((x) => ({ x, y: lagrange(even, x) })),
      },
      {
        name: copy.seriesChebyshev,
        slot: 1,
        points: PLOT_XS.map((x) => ({ x, y: lagrange(chebyshev, x) })),
      },
      { name: copy.seriesSpline, slot: 2, points: PLOT_XS.map((x) => ({ x, y: spline.at(x) })) },
    ]
  }, [count, copy])

  const current = useMemo(() => errorsFor(count), [count])
  const sweep = useMemo(() => COUNTS.map((n) => ({ n, ...errorsFor(n) })), [])

  const errorSeries: Series[] = [
    { name: copy.seriesUniform, slot: 0, points: sweep.map((row) => ({ x: row.n, y: row.even })) },
    {
      name: copy.seriesChebyshev,
      slot: 1,
      points: sweep.map((row) => ({ x: row.n, y: row.chebyshev })),
    },
    { name: copy.seriesSpline, slot: 2, points: sweep.map((row) => ({ x: row.n, y: row.spline })) },
    { name: copy.seriesLinear, slot: 3, points: sweep.map((row) => ({ x: row.n, y: row.linear })) },
  ]

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.rungeHead}</h2>
      <p>{copy.runge1}</p>

      <Controls>
        <Slider
          label={copy.nodeLabel}
          value={count}
          min={5}
          max={25}
          step={2}
          onChange={setCount}
          display={String(count)}
        />
      </Controls>

      <LineChart
        title={copy.shapeTitle}
        subtitle={copy.shapeSubtitle}
        series={shapes}
        xLabel={copy.axisX}
        yLabel={copy.axisY}
        locale={locale}
        labels={labels}
      />

      <Readouts>
        <Readout label={copy.readoutUniform} value={formatValue(current.even, 3, locale)} />
        <Readout label={copy.readoutChebyshev} value={formatValue(current.chebyshev, 3, locale)} />
        <Readout label={copy.readoutSpline} value={formatValue(current.spline, 3, locale)} />
      </Readouts>

      <p>{copy.runge2}</p>

      <h2>{copy.convergenceHead}</h2>
      <p>{copy.convergence1}</p>

      <LineChart
        title={copy.errorTitle}
        subtitle={copy.errorSubtitle}
        series={errorSeries}
        yScale="log"
        xLabel={copy.errorAxisX}
        yLabel={copy.errorAxisY}
        locale={locale}
        labels={labels}
      />

      <p>{copy.convergence2}</p>

      <DataTable
        caption={copy.tableHead}
        head={[
          copy.nodesColumn,
          copy.seriesUniform,
          copy.seriesChebyshev,
          copy.seriesSpline,
          copy.seriesLinear,
        ]}
        rows={sweep
          .filter((row) => row.n % 4 === 1)
          .map((row) => ({
            key: String(row.n),
            cells: [
              row.n,
              formatValue(row.even, 3, locale),
              formatValue(row.chebyshev, 3, locale),
              formatValue(row.spline, 3, locale),
              formatValue(row.linear, 3, locale),
            ],
            numeric: [true, true, true, true, true],
          }))}
      />

      <Finding title={copy.findingFive}>
        <p>{copy.findingFiveBody}</p>
      </Finding>

      <Finding title={copy.findingSpline}>
        <p>{copy.findingSplineBody}</p>
      </Finding>

      <h2>{copy.splineHead}</h2>
      <p>{copy.spline1}</p>
      <p>{copy.spline2}</p>
      <p>{copy.spline3}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
