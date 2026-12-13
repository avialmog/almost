import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  HIMMELBLAU_MINIMA,
  type SimplexStep,
  himmelblau,
  nelderMead,
  nelderMeadMultiStart,
  rosenbrock,
} from '../numerics/neldermead'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'nameHead'
  | 'name1'
  | 'name2'
  | 'walkHead'
  | 'walk1'
  | 'walk2'
  | 'startLabel'
  | 'walkTitle'
  | 'walkSubtitle'
  | 'axisIteration'
  | 'axisValue'
  | 'seriesBest'
  | 'seriesWorst'
  | 'pathTitle'
  | 'pathSubtitle'
  | 'axisX'
  | 'axisY'
  | 'seriesPath'
  | 'seriesMinimum'
  | 'movesHead'
  | 'moves1'
  | 'movesTable'
  | 'moveColumn'
  | 'countColumn'
  | 'shareColumn'
  | 'moves2'
  | 'readoutIterations'
  | 'readoutEvaluations'
  | 'readoutValue'
  | 'readoutStop'
  | 'toleranceHead'
  | 'tolerance1'
  | 'findingTolerance'
  | 'findingToleranceBody'
  | 'localHead'
  | 'local1'
  | 'local2'
  | 'basinTable'
  | 'startColumn'
  | 'foundColumn'
  | 'minimumColumn'
  | 'findingBasin'
  | 'findingBasinBody'
  | 'multiHead'
  | 'multi1'
  | 'readoutMulti'
  | 'readoutMultiCost'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'הסימפלקס היורד של נלדר־מיד הוא המינימיזר שמשתמשים בו כשאין נגזרת: כשהפונקציה היא סימולציה, מדידה, או קוד של מישהו אחר. הוא עובד על ידי החזקת n+1 נקודות — סימפלקס — וגלגול שלו במדרון.',
    intro2:
      'הוא פופולרי מסיבה טובה: הוא דורש רק הערכות של הפונקציה עצמה. והוא מסוכן מסיבה אחת: אין לו שום הוכחת התכנסות, והוא תמיד מדווח על משהו.',
    nameHead: 'שני אלגוריתמים, שם אחד',
    name1:
      'יש שני דברים שונים לגמרי שנקראים "שיטת הסימפלקס", וכמעט כל בלבול בנושא מתחיל כאן. זה שבשיעור הזה מחפש מינימום של פונקציה לא לינארית כלשהי, ואין לו שום קשר לתכנון לינארי.',
    name2:
      'השני — זה של דנציג — פותר תכנית לינארית בכך שהוא הולך בין פינות של פוליהדרון. הוא נמצא בשיעור הבא. המשותף לשניהם הוא המילה סימפלקס, שמשמעותה גוף פשוט בעל n+1 קודקודים; בנלדר־מיד הגוף הזה הוא כלי החיפוש, ובדנציג הוא התחום. זה כל הקשר.',
    walkHead: 'איך זה נראה',
    walk1:
      'פונקציית רוזנברוק, (1−x)² + 100(y−x²)², היא העמק הצר הקלאסי: קל למצוא את התחתית, קשה מאוד לנוע לאורכה. המינימום הוא ב-(1,1) והערך שם הוא 0.',
    walk2:
      'הקו הראשון הוא הערך בקודקוד הטוב, השני בקודקוד הגרוע. המרחק ביניהם הוא מה שמודד "כמה הסימפלקס עוד לא יודע", והוא זה שצריך להתאפס — לא רק הערך הטוב.',
    startLabel: 'נקודת התחלה',
    walkTitle: 'הערך בקודקוד הטוב ובקודקוד הגרוע, לפי איטרציה',
    walkSubtitle:
      'ציר y לוגריתמי. שני הקווים מתכנסים אחד לשני, וזה בדיוק תנאי העצירה: סימפלקס קטן שבו גם הערכים קרובים.',
    axisIteration: 'איטרציה',
    axisValue: 'f',
    seriesBest: 'הקודקוד הטוב',
    seriesWorst: 'הקודקוד הגרוע',
    pathTitle: 'המסלול של הקודקוד הטוב במרחב',
    pathSubtitle:
      'אותה ריצה, במישור (x,y). העיקול החד הוא תחתית העמק: הסימפלקס מגיע אליה מהר ואחר כך נוסע לאורכה לאט.',
    axisX: 'x',
    axisY: 'y',
    seriesPath: 'המסלול',
    seriesMinimum: 'המינימום (1,1)',
    movesHead: 'אנטומיה של התנועות',
    moves1:
      'לסימפלקס חמש תנועות: שיקוף, הרחבה, כיווץ חיצוני, כיווץ פנימי וצמצום. ההתפלגות שלהן היא אופי האלגוריתם על בעיה נתונה, ולא פרט מימוש:',
    movesTable: 'התפלגות התנועות על רוזנברוק מ-(−1.2, 1)',
    moveColumn: 'תנועה',
    countColumn: 'מספר',
    shareColumn: 'שיעור',
    moves2:
      'יותר ממחצית התנועות הן כיווץ פנימי. העמק הצר אומר שכמעט כל שיקוף מחמיץ, ולכן הסימפלקס מעדיף להתכרבל במקום להתקדם. זה ההסבר למה המספר של 242 הערכות נראה גדול לבעיה דו־ממדית.',
    readoutIterations: 'איטרציות',
    readoutEvaluations: 'הערכות של f',
    readoutValue: 'הערך שנמצא',
    readoutStop: 'סיבת העצירה',
    toleranceHead: 'שני תנאי עצירה, לא אחד',
    tolerance1:
      'הקריאה המובנת מאליה היא לעצור כשהערכים בקודקודים קרובים זה לזה. היא שגויה, ואפשר להראות את זה בממד אחד.',
    findingTolerance: 'סימפלקס שחובק את המינימום',
    findingToleranceBody:
      'עבור f(x) = (x−10)², סימפלקס עם קודקודים ב-9 וב-11 נותן שני ערכים זהים לגמרי. הפער בערכים הוא אפס מדויק, כלומר כל תנאי עצירה שמסתכל רק עליו מדווח התכנסות. הרצתי זאת עם סובלנות גודל ענקית והתשובה הייתה 11 עם ערך 1 — יחידה שלמה מהתשובה, ו"converged" בשדה הסיבה. לכן נדרשים שני התנאים ביחד, לא אחד מהם.',
    localHead: 'אגן המשיכה אינו שכונה',
    local1:
      'לפונקציית הימלבלאו ארבעה מינימומים באותו עומק בדיוק. אופטימיזר שמוצא אחד מהם נכון; אופטימיזר שמדווח עליו כ"המינימום" אומר יותר ממה שהוא יודע.',
    local2: 'ארבע נקודות התחלה, אחת בכל רביע, ועוד שתיים:',
    basinTable: 'לאיזה מינימום מגיעים מאיפה',
    startColumn: 'נקודת התחלה',
    foundColumn: 'הנקודה שנמצאה',
    minimumColumn: 'איזה מינימום',
    findingBasin: 'הרביע אינו האגן',
    findingBasinBody:
      'ציפיתי שכל רביע יוביל למינימום שנמצא בו. מתוך ארבע נקודות ההתחלה, שלוש אכן מגיעות למינימום שבאותו רביע — ו-(−1,−1) מגיעה ל-(−2.805, 3.131), כלומר חוצה לרביע השני. המינימום ב-(−3.779, −3.283) לא מתקבל מאף אחת מהארבע. אגן המשיכה הוא לא שכונה גיאומטרית, וזאת הסיבה שלא ניתן להסיק מ"התחלתי קרוב" שום דבר.',
    multiHead: 'מה שעושים בפועל',
    multi1:
      'התשובה המעשית היא התחלות מרובות: להריץ מכמה נקודות ולקחת את הטובה. זה לא פתרון — אין פתרון לבעיה הגלובלית — אבל זה הופך את מספר ההתחלות לפרמטר שהקורא שולט בו, במקום להפוך את נקודת ההתחלה היחידה לגורל.',
    readoutMulti: 'הטוב מבין ארבע התחלות',
    readoutMultiCost: 'סך ההערכות',
    closeHead: 'מה לקחת מכאן',
    close1:
      'נלדר־מיד הוא הכלי הנכון כשאין נגזרת, בתנאי שקוראים את שדה הסיבה, בודקים את שני תנאי העצירה ומריצים מכמה התחלות. מה שהוא לא עושה הוא להבטיח: "converged" פירושו שהסימפלקס התכנס, לא שהמינימום נמצא.',
  },
  en: {
    intro1:
      'The Nelder–Mead downhill simplex is the minimiser you reach for when there is no derivative: when the function is a simulation, a measurement, or somebody else’s code. It works by holding n+1 points — a simplex — and tumbling it downhill.',
    intro2:
      'It is popular for a good reason: it needs nothing but evaluations of the function itself. And it is dangerous for one reason: it has no convergence proof at all, and it always reports something.',
    nameHead: 'Two algorithms, one name',
    name1:
      'There are two completely different things called "the simplex method", and nearly every confusion on the subject starts here. The one in this lesson minimises an arbitrary nonlinear function, and has nothing whatever to do with linear programming.',
    name2:
      'The other — Dantzig’s — solves a linear program by walking between corners of a polyhedron. It is the next lesson. What they share is the word simplex, meaning a simple body with n+1 vertices; in Nelder–Mead that body is the search tool, and in Dantzig’s it is the domain. That is the entire connection.',
    walkHead: 'What it looks like',
    walk1:
      'Rosenbrock’s function, (1−x)² + 100(y−x²)², is the classic narrow valley: easy to find the floor, very hard to travel along it. The minimum is at (1,1) and the value there is 0.',
    walk2:
      'The first line is the value at the best vertex, the second at the worst. The gap between them measures how much the simplex still does not know, and it is the one that has to close — not just the best value.',
    startLabel: 'Starting point',
    walkTitle: 'The value at the best and worst vertex, by iteration',
    walkSubtitle:
      'Logarithmic y axis. The two lines converge on each other, which is precisely the stopping condition: a small simplex whose values also agree.',
    axisIteration: 'Iteration',
    axisValue: 'f',
    seriesBest: 'Best vertex',
    seriesWorst: 'Worst vertex',
    pathTitle: 'The best vertex’s path through the plane',
    pathSubtitle:
      'The same run, in the (x,y) plane. The sharp bend is the floor of the valley: the simplex reaches it quickly and then travels along it slowly.',
    axisX: 'x',
    axisY: 'y',
    seriesPath: 'The path',
    seriesMinimum: 'The minimum (1,1)',
    movesHead: 'The anatomy of the moves',
    moves1:
      'The simplex has five moves: reflect, expand, contract outside, contract inside and shrink. Their distribution is the algorithm’s character on a given problem rather than an implementation detail:',
    movesTable: 'The distribution of moves on Rosenbrock from (−1.2, 1)',
    moveColumn: 'Move',
    countColumn: 'Count',
    shareColumn: 'Share',
    moves2:
      'More than half of the moves are inside contractions. The narrow valley means almost every reflection overshoots, so the simplex prefers to curl up rather than advance. That is the explanation for 242 evaluations looking like a lot for a two-dimensional problem.',
    readoutIterations: 'Iterations',
    readoutEvaluations: 'Evaluations of f',
    readoutValue: 'Value found',
    readoutStop: 'Why it stopped',
    toleranceHead: 'Two stopping conditions, not one',
    tolerance1:
      'The obvious reading is to stop when the values at the vertices agree. It is wrong, and one dimension is enough to show it.',
    findingTolerance: 'A simplex straddling the minimum',
    findingToleranceBody:
      'For f(x) = (x−10)², a simplex with vertices at 9 and 11 gives two identical values. The spread in value is exactly zero, so any stopping test that looks only at it reports convergence. I ran it with an enormous size tolerance and the answer came back as 11 with a value of 1 — a whole unit out, with "converged" in the reason field. Hence both conditions together, not either.',
    localHead: 'A basin of attraction is not a neighbourhood',
    local1:
      'Himmelblau’s function has four minima at exactly the same depth. An optimiser that finds one of them is right; an optimiser that reports it as the minimum is claiming more than it knows.',
    local2: 'Four starting points, one per quadrant, and two more:',
    basinTable: 'Which minimum is reached from where',
    startColumn: 'Start',
    foundColumn: 'Point found',
    minimumColumn: 'Which minimum',
    findingBasin: 'The quadrant is not the basin',
    findingBasinBody:
      'I expected each quadrant to lead to the minimum inside it. Of the four starts, three do reach the minimum in their own quadrant — and (−1,−1) reaches (−2.805, 3.131), crossing into the second. The minimum at (−3.779, −3.283) is reached from none of the four. A basin of attraction is not a geometric neighbourhood, which is why "I started nearby" implies nothing at all.',
    multiHead: 'What is actually done',
    multi1:
      'The practical answer is multiple starts: run from several points and take the best. That is not a solution — there is no solution to the global problem — but it makes the number of starts a parameter the caller controls, rather than making a single starting point into fate.',
    readoutMulti: 'Best of four starts',
    readoutMultiCost: 'Total evaluations',
    closeHead: 'What to take from this',
    close1:
      'Nelder–Mead is the right tool when there is no derivative, provided you read the reason field, check both stopping conditions and run from several starts. What it does not do is promise: "converged" means the simplex converged, not that the minimum was found.',
  },
}

const STARTS: Record<string, [number, number]> = {
  'classic': [-1.2, 1],
  'origin': [0, 0],
  'far': [5, 5],
  'below': [-3, -4],
}

const QUADRANTS: [number, number][] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
  [0, 0],
  [5, 5],
]

const MOVE_NAMES: Record<SimplexStep['move'], string> = {
  initial: 'initial',
  reflect: 'reflect',
  expand: 'expand',
  'contract-outside': 'contract-outside',
  'contract-inside': 'contract-inside',
  shrink: 'shrink',
}

export default function NelderMeadLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [startId, setStartId] = useState('classic')
  const start = STARTS[startId]!

  const run = useMemo(() => nelderMead(rosenbrock, start, { trace: true }), [start])

  const valueSeries: Series[] = [
    {
      name: copy.seriesBest,
      slot: 0,
      points: run.iterations.map((step) => ({ x: step.iteration, y: step.values[0]! })),
    },
    {
      name: copy.seriesWorst,
      slot: 1,
      points: run.iterations.map((step) => ({
        x: step.iteration,
        y: step.values.at(-1)!,
      })),
    },
  ]

  const pathSeries: Series[] = [
    {
      name: copy.seriesPath,
      slot: 2,
      points: run.iterations.map((step) => ({ x: step.vertices[0]![0]!, y: step.vertices[0]![1]! })),
    },
    {
      name: copy.seriesMinimum,
      slot: 7,
      reference: true,
      points: [{ x: 1, y: 1 }],
    },
  ]

  const moves = useMemo(() => {
    const counts = new Map<SimplexStep['move'], number>()
    const classic = nelderMead(rosenbrock, [-1.2, 1], { trace: true })
    for (const step of classic.iterations) {
      counts.set(step.move, (counts.get(step.move) ?? 0) + 1)
    }
    const total = classic.iterations.length
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([move, count]) => ({ move, count, share: count / total }))
  }, [])

  const basins = useMemo(
    () =>
      QUADRANTS.map((point) => {
        const result = nelderMead(himmelblau, point)
        const index = HIMMELBLAU_MINIMA.findIndex(
          ([x, y]) => Math.hypot(x - result.point[0]!, y - result.point[1]!) < 1e-3,
        )
        return { start: point, result, index }
      }),
    [],
  )

  const multi = useMemo(
    () => nelderMeadMultiStart(himmelblau, QUADRANTS.slice(0, 4)),
    [],
  )

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.nameHead}</h2>
      <p>{copy.name1}</p>
      <p>{copy.name2}</p>

      <h2>{copy.walkHead}</h2>
      <p>{copy.walk1}</p>

      <Controls>
        <Choices
          label={copy.startLabel}
          value={startId}
          options={Object.entries(STARTS).map(([id, point]) => ({
            value: id,
            label: `(${point[0]}, ${point[1]})`,
          }))}
          onChange={setStartId}
        />
      </Controls>

      <LineChart
        title={copy.walkTitle}
        subtitle={copy.walkSubtitle}
        series={valueSeries}
        yScale="log"
        xLabel={copy.axisIteration}
        yLabel={copy.axisValue}
        locale={locale}
        labels={labels}
      />

      <p>{copy.walk2}</p>

      <LineChart
        title={copy.pathTitle}
        subtitle={copy.pathSubtitle}
        series={pathSeries}
        xLabel={copy.axisX}
        yLabel={copy.axisY}
        locale={locale}
        labels={labels}
      />

      <Readouts>
        <Readout label={copy.readoutIterations} value={run.iterations.length} />
        <Readout label={copy.readoutEvaluations} value={run.evaluations} />
        <Readout label={copy.readoutValue} value={formatValue(run.value, 3, locale)} />
        <Readout label={copy.readoutStop} value={run.stop} />
      </Readouts>

      <h2>{copy.movesHead}</h2>
      <p>{copy.moves1}</p>

      <DataTable
        caption={copy.movesTable}
        head={[copy.moveColumn, copy.countColumn, copy.shareColumn]}
        rows={moves.map((row) => ({
          key: row.move,
          cells: [
            <Mono key="m">{MOVE_NAMES[row.move]}</Mono>,
            row.count,
            `${(row.share * 100).toFixed(0)}%`,
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.moves2}</p>

      <h2>{copy.toleranceHead}</h2>
      <p>{copy.tolerance1}</p>

      <Finding title={copy.findingTolerance}>
        <p>{copy.findingToleranceBody}</p>
        <p>
          <Mono>{'nelderMead(f, [0], { sizeTolerance: 1e10 }) → 11, value 1, "converged"'}</Mono>
        </p>
      </Finding>

      <h2>{copy.localHead}</h2>
      <p>{copy.local1}</p>
      <p>{copy.local2}</p>

      <DataTable
        caption={copy.basinTable}
        head={[copy.startColumn, copy.foundColumn, copy.minimumColumn]}
        rows={basins.map((row) => ({
          key: row.start.join(','),
          cells: [
            <Mono key="s">{`(${row.start[0]}, ${row.start[1]})`}</Mono>,
            <Mono key="f">{`(${formatValue(row.result.point[0]!, 5, locale)}, ${formatValue(
              row.result.point[1]!,
              5,
              locale,
            )})`}</Mono>,
            row.index >= 0 ? `#${row.index + 1}` : '—',
          ],
          numeric: [true, true, true],
        }))}
      />

      <Finding title={copy.findingBasin}>
        <p>{copy.findingBasinBody}</p>
      </Finding>

      <h2>{copy.multiHead}</h2>
      <p>{copy.multi1}</p>

      <Readouts>
        <Readout
          label={copy.readoutMulti}
          value={
            <Mono>{`(${formatValue(multi.point[0]!, 5, locale)}, ${formatValue(
              multi.point[1]!,
              5,
              locale,
            )})`}</Mono>
          }
          note={formatValue(multi.value, 3, locale)}
        />
        <Readout label={copy.readoutMultiCost} value={multi.evaluations} />
      </Readouts>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
