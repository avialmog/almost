import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  PLANETS,
  eccentricAnomaly,
  keplerResidual,
  orbitalPeriod,
  positionAt,
  solveKeplerEveryWay,
  traceOrbit,
} from '../applications/kepler'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'equationHead'
  | 'equation1'
  | 'equation2'
  | 'methodsHead'
  | 'methods1'
  | 'eccentricityLabel'
  | 'anomalyLabel'
  | 'methodsTable'
  | 'methodColumn'
  | 'stepsColumn'
  | 'stopColumn'
  | 'rootColumn'
  | 'methods2'
  | 'findingGuess'
  | 'findingGuessBody'
  | 'findingScan'
  | 'findingScanBody'
  | 'readoutWrapper'
  | 'readoutWrapperSteps'
  | 'readoutResidual'
  | 'shapeHead'
  | 'shape1'
  | 'shape2'
  | 'planetLabel'
  | 'orbitTitle'
  | 'orbitSubtitle'
  | 'axisX'
  | 'axisY'
  | 'seriesOrbit'
  | 'seriesFocus'
  | 'secondLawHead'
  | 'second1'
  | 'radiusTitle'
  | 'radiusSubtitle'
  | 'axisFraction'
  | 'axisRadius'
  | 'seriesRadius'
  | 'second2'
  | 'readoutPeriod'
  | 'readoutPerihelion'
  | 'readoutAphelion'
  | 'readoutInside'
  | 'insideNote'
  | 'thirdHead'
  | 'third1'
  | 'thirdTable'
  | 'nameColumn'
  | 'axisColumn'
  | 'eccentricityColumn'
  | 'periodColumn'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'עד כאן השיעורים היו על שיטות. מכאן הם על בעיות שהשיטות נבנו בשבילן, והראשונה היא גם זו שבגללה מצאו את שיטת ניוטון: לדעת איפה נמצא גוף במסלול שלו בזמן נתון.',
    intro2:
      'התשובה אינה נוסחה. משוואת קפלר, M = E − e·sin E, אינה פתירה אנליטית ל-E, וזה לא כי לא ניסו מספיק — זה משפט. כל אפמריס, כל שיגור וכל חישוב מסלול עובר בפתרון נומרי של המשוואה הזאת.',
    equationHead: 'שלוש זוויות, ורק אחת מהן שעון',
    equation1:
      'התנועה האמיתית אינה במהירות קבועה: לפי החוק השני של קפלר הגוף מואץ בפריהליון ומאט באפהליון. לכן מפרידים בין שלוש זוויות. האנומליה הממוצעת M היא שעון — היא מתקדמת בקצב קבוע ואינה זווית של שום דבר. האנומליה האקסצנטרית E היא זווית במעגל שממנו האליפסה נמחצה. האנומליה האמיתית היא מה שרואים בטלסקופ.',
    equation2:
      'רק הראשונה לינארית בזמן. המעבר מ-M ל-E הוא פתרון השורש, וכל השאר נגזר ממנו בנוסחאות מפורשות. לבלבל בין השלוש הוא הבאג הרגיל בקוד מסלולים.',
    methodsHead: 'אותה משוואה, שלוש שיטות',
    methods1:
      'הזיזו את האקסצנטריות ואת מקום הגוף במסלול וראו מה כל שיטה עושה. השיטות מתחילות כאן מ-E = M, שהוא הניחוש הנאיבי:',
    eccentricityLabel: 'אקסצנטריות e',
    anomalyLabel: 'אנומליה ממוצעת M',
    methodsTable: 'פתרון M = E − e·sin E, מניחוש התחלתי E = M',
    methodColumn: 'שיטה',
    stepsColumn: 'צעדים',
    stopColumn: 'סיום',
    rootColumn: 'E',
    methods2:
      'באקסצנטריות קטנה ניוטון מסיים בשני צעדים ובסיסקציה צריכה 41. ככל שהאקסצנטריות עולה, וספציפית ליד הפריהליון, התמונה משתנה: sin E כמעט מבטל את E, הנגזרת 1 − e·cos E מתקרבת לאפס, והמשיק מצביע לאן שהוא רוצה.',
    findingGuess: 'ניוטון מתבדר ל-−16,242',
    findingGuessBody:
      'ב-e = 0.9899 ו-M = 0.1257, ניוטון מניחוש E = M מגיע אחרי 100 צעדים ל-−16,242.9 ומדווח exhausted. סקאנט מגיע לתשובה בשמונה צעדים ובסיסקציה ב-41. הניחוש ההתחלתי הוא לא פרט — הוא ההבדל בין שיטה שעובדת לשיטה שלא.',
    findingScan: 'שלוש כשלונות מתוך 10,201',
    findingScanBody:
      'סרקתי רשת של 101×101 זוגות (e, M) על כל התחום של מסלול סגור. ניוטון מהניחוש הנאיבי נכשל בשלוש נקודות — כולן באקסצנטריות גבוהה וקרוב לפריהליון. העטיפה שבמודול הזה מחליפה את הניחוש ל-M ± 0.85e כשה-e גדול מ-0.8, ואז, על 40,401 נקודות רשת, היא לא נזקקה לגיבוי אף פעם. הגיבוי קיים בכל זאת, כי "לא נזקקתי לו ב-40 אלף מקרים" אינו הוכחה.',
    readoutWrapper: 'העטיפה: E',
    readoutWrapperSteps: 'צעדים, ושיטה',
    readoutResidual: 'השארית M − (E − e·sin E)',
    shapeHead: 'המסלול עצמו',
    shape1:
      'כשיש E, המקום הוא נוסחה: x = a(cos E − e), y = a√(1−e²)·sin E, והמרחק מהמוקד הוא a(1 − e·cos E). התרשים מדגים 64 נקודות בזמנים שווים.',
    shape2:
      'הצפיפות הלא אחידה של הנקודות היא החוק השני של קפלר, ישירות: הגוף מבלה את רוב זמנו רחוק.',
    planetLabel: 'הגוף',
    orbitTitle: 'המסלול, 64 דגימות במרווחי זמן שווים',
    orbitSubtitle:
      'המוקד — השמש — בראשית. פריהליון בכיוון +x. המרחק בין נקודות סמוכות הוא המהירות: ליד הפריהליון הגוף חותך מרחק גדול באותו פרק זמן.',
    axisX: 'x (AU)',
    axisY: 'y (AU)',
    seriesOrbit: 'המסלול',
    seriesFocus: 'השמש',
    secondLawHead: 'המרחק כפונקציה של הזמן',
    second1:
      'אותו דבר בצורה שקל יותר למדוד ממנה: המרחק מהשמש לאורך מחזור אחד. עבור הארץ זה כמעט קו ישר; עבור הלי זה דוקרן.',
    radiusTitle: 'המרחק מהשמש לאורך מחזור אחד',
    radiusSubtitle:
      'ציר x הוא שבריר המחזור מהפריהליון. השיא באמצע הוא האפהליון. העקומה שטוחה כמעט בכל המחזור, ואת זה אי אפשר לנחש מתוך האליפסה בציור.',
    axisFraction: 'שבריר המחזור',
    axisRadius: 'מרחק (AU)',
    seriesRadius: 'מרחק מהמוקד',
    second2:
      'להלי יש מחזור של 75.3 שנים, פריהליון ב-0.589 AU ואפהליון ב-35.08 AU. הוא מבלה 0.75% מהמחזור — 206 יום — בתוך 2 AU, שזה כל הזמן שבו הוא נראה. שאר 74.7 השנים הוא בחוץ.',
    readoutPeriod: 'מחזור (שנים)',
    readoutPerihelion: 'פריהליון (AU)',
    readoutAphelion: 'אפהליון (AU)',
    readoutInside: 'חלק המחזור בתוך 2 AU',
    insideNote: 'נמדד ב-2000 דגימות',
    thirdHead: 'החוק השלישי, שהוא שורה אחת',
    third1:
      'T = 2π√(a³/GM), ובשנים ויחידות אסטרונומיות סביב השמש זה פשוט T = a^1.5. קפלר מצא את זה מתוך נתונים, חמישים שנה לפני שניוטון הסביר למה.',
    thirdTable: 'מה שיוצא מהנוסחה',
    nameColumn: 'גוף',
    axisColumn: 'a (AU)',
    eccentricityColumn: 'e',
    periodColumn: 'T (שנים)',
    closeHead: 'מה לקחת מכאן',
    close1:
      'בעיה אמיתית אחת, ושלושה דברים מהשיעורים הקודמים נדרשים בה: ניוטון בשביל השורש, ניחוש התחלתי שתלוי בבעיה כי בלעדיו ניוטון מתבדר, ובסיסקציה בתור גיבוי שאינו יכול להיכשל. זאת גם התבנית המעשית של כל מודול נומרי: שיטה מהירה, ניחוש טוב, וגיבוי שתמיד עובד.',
  },
  en: {
    intro1:
      'So far the lessons have been about methods. From here they are about the problems the methods were built for, and the first is also the one Newton’s method was found for: knowing where a body is in its orbit at a given time.',
    intro2:
      'The answer is not a formula. Kepler’s equation, M = E − e·sin E, cannot be solved analytically for E — not for want of trying, but as a theorem. Every ephemeris, every launch and every orbit calculation passes through a numerical solution of it.',
    equationHead: 'Three angles, and only one of them is a clock',
    equation1:
      'The real motion is not at constant speed: by Kepler’s second law the body accelerates at perihelion and slows at aphelion. So three angles are kept distinct. The mean anomaly M is a clock — it advances at a constant rate and is not an angle anything is at. The eccentric anomaly E is an angle in the circle the ellipse was squashed from. The true anomaly is what a telescope sees.',
    equation2:
      'Only the first is linear in time. Getting from M to E is the root solve, and everything else follows from it in explicit formulae. Conflating the three is the standard bug in orbit code.',
    methodsHead: 'The same equation, three methods',
    methods1:
      'Move the eccentricity and the place in the orbit and watch what each method does. The methods here all start from E = M, which is the naive guess:',
    eccentricityLabel: 'Eccentricity e',
    anomalyLabel: 'Mean anomaly M',
    methodsTable: 'Solving M = E − e·sin E from the starting guess E = M',
    methodColumn: 'Method',
    stepsColumn: 'Steps',
    stopColumn: 'Stopped',
    rootColumn: 'E',
    methods2:
      'At low eccentricity Newton finishes in two steps and bisection needs 41. As the eccentricity rises, and specifically near perihelion, the picture changes: sin E nearly cancels E, the derivative 1 − e·cos E approaches zero, and the tangent points wherever it likes.',
    findingGuess: 'Newton diverges to −16,242',
    findingGuessBody:
      'At e = 0.9899 and M = 0.1257, Newton from the guess E = M reaches −16,242.9 after 100 steps and reports exhausted. The secant method gets the answer in eight steps and bisection in 41. The starting guess is not a detail — it is the difference between a method that works and one that does not.',
    findingScan: 'Three failures out of 10,201',
    findingScanBody:
      'I swept a 101×101 grid of (e, M) pairs across the whole domain of a closed orbit. Newton from the naive guess fails at three points, all at high eccentricity and close to perihelion. The wrapper in this module switches the guess to M ± 0.85e once e exceeds 0.8, and across 40,401 grid points it then never needed its fallback. The fallback is there anyway, because "I did not need it in forty thousand cases" is not a proof.',
    readoutWrapper: 'The wrapper: E',
    readoutWrapperSteps: 'Steps, and method',
    readoutResidual: 'Residual M − (E − e·sin E)',
    shapeHead: 'The orbit itself',
    shape1:
      'Once E is known the position is a formula: x = a(cos E − e), y = a√(1−e²)·sin E, and the distance from the focus is a(1 − e·cos E). The chart samples 64 equally spaced times.',
    shape2:
      'The uneven spacing of those points is Kepler’s second law, directly: the body spends most of its time far out.',
    planetLabel: 'Body',
    orbitTitle: 'The orbit, 64 samples at equal time intervals',
    orbitSubtitle:
      'The focus — the Sun — at the origin. Perihelion along +x. The spacing between adjacent points is the speed: near perihelion the body covers much more ground in the same interval.',
    axisX: 'x (AU)',
    axisY: 'y (AU)',
    seriesOrbit: 'The orbit',
    seriesFocus: 'The Sun',
    secondLawHead: 'Distance as a function of time',
    second1:
      'The same thing in a form that is easier to measure from: distance from the Sun across one period. For Earth it is almost a straight line; for Halley it is a spike.',
    radiusTitle: 'Distance from the Sun across one period',
    radiusSubtitle:
      'The x axis is the fraction of the period since perihelion. The peak in the middle is aphelion. The curve is nearly flat for most of the period, which is not guessable from a drawing of the ellipse.',
    axisFraction: 'Fraction of the period',
    axisRadius: 'Distance (AU)',
    seriesRadius: 'Distance from the focus',
    second2:
      'Halley has a period of 75.3 years, a perihelion at 0.589 AU and an aphelion at 35.08 AU. It spends 0.75% of its period — 206 days — inside 2 AU, which is the whole of the time it is visible. The other 74.7 years it is outside.',
    readoutPeriod: 'Period (years)',
    readoutPerihelion: 'Perihelion (AU)',
    readoutAphelion: 'Aphelion (AU)',
    readoutInside: 'Fraction of the period inside 2 AU',
    insideNote: 'measured over 2000 samples',
    thirdHead: 'The third law, which is one line',
    third1:
      'T = 2π√(a³/GM), and in years and astronomical units around the Sun that is simply T = a^1.5. Kepler found it in data, fifty years before Newton explained why.',
    thirdTable: 'What the formula gives',
    nameColumn: 'Body',
    axisColumn: 'a (AU)',
    eccentricityColumn: 'e',
    periodColumn: 'T (years)',
    closeHead: 'What to take from this',
    close1:
      'One real problem, and three things from the earlier lessons are needed in it: Newton for the root, a problem-specific starting guess because without one Newton diverges, and bisection as a fallback that cannot fail. That is also the practical shape of every numerical module: a fast method, a good guess, and a fallback that always works.',
  },
}

export default function KeplerLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [eccentricity, setEccentricity] = useState(0.5)
  const [anomaly, setAnomaly] = useState(1.5)
  const [bodyName, setBodyName] = useState('Halley')

  const body = PLANETS.find((planet) => planet.name === bodyName)!

  const comparison = useMemo(
    () => solveKeplerEveryWay(anomaly, eccentricity),
    [anomaly, eccentricity],
  )
  const wrapped = useMemo(() => eccentricAnomaly(anomaly, eccentricity), [anomaly, eccentricity])
  const residual = useMemo(
    () => keplerResidual(anomaly, eccentricity)(wrapped.value),
    [anomaly, eccentricity, wrapped],
  )

  const orbitSeries: Series[] = useMemo(() => {
    const trace = traceOrbit(body, 64)
    return [
      {
        name: copy.seriesOrbit,
        slot: 0,
        // Closed by repeating the first sample, so the ellipse does not show a gap at perihelion.
        points: [...trace, trace[0]!].map((state) => ({ x: state.x, y: state.y })),
      },
      { name: copy.seriesFocus, slot: 7, reference: true, points: [{ x: 0, y: 0 }] },
    ]
  }, [body, copy])

  const radiusSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesRadius,
        slot: 1,
        points: Array.from({ length: 201 }, (_, i) => {
          const fraction = i / 200
          return { x: fraction, y: positionAt(body, fraction).radius }
        }),
      },
    ],
    [body, copy],
  )

  const inside = useMemo(() => {
    const samples = 2000
    let count = 0
    for (let i = 0; i < samples; i++) {
      if (positionAt(body, i / samples).radius < 2) count += 1
    }
    return count / samples
  }, [body])

  const period = orbitalPeriod(body.semiMajorAxis)

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.equationHead}</h2>
      <p>{copy.equation1}</p>
      <p>{copy.equation2}</p>

      <h2>{copy.methodsHead}</h2>
      <p>{copy.methods1}</p>

      <Controls>
        <Slider
          label={copy.eccentricityLabel}
          value={eccentricity}
          min={0}
          max={0.99}
          step={0.01}
          onChange={setEccentricity}
          display={eccentricity.toFixed(2)}
        />
        <Slider
          label={copy.anomalyLabel}
          value={anomaly}
          min={0.01}
          max={6.27}
          step={0.01}
          onChange={setAnomaly}
          display={anomaly.toFixed(2)}
        />
      </Controls>

      <DataTable
        caption={copy.methodsTable}
        head={[copy.methodColumn, copy.stepsColumn, copy.stopColumn, copy.rootColumn]}
        rows={Object.entries(comparison).map(([name, result]) => ({
          key: name,
          cells: [
            name,
            result.iterations.length,
            result.stop,
            <Mono key="r">{formatValue(result.root, 10, locale)}</Mono>,
          ],
          numeric: [false, true, false, true],
        }))}
      />

      <Readouts>
        <Readout
          label={copy.readoutWrapper}
          value={<Mono>{formatValue(wrapped.value, 10, locale)}</Mono>}
        />
        <Readout
          label={copy.readoutWrapperSteps}
          value={wrapped.iterations}
          note={wrapped.method}
        />
        <Readout label={copy.readoutResidual} value={formatValue(residual, 3, locale)} />
      </Readouts>

      <p>{copy.methods2}</p>

      <Finding title={copy.findingGuess}>
        <p>{copy.findingGuessBody}</p>
      </Finding>

      <Finding title={copy.findingScan}>
        <p>{copy.findingScanBody}</p>
        <p>
          <Mono>{'if (e > 0.8) start = M + (M < Math.PI ? 1 : -1) * 0.85 * e'}</Mono>
        </p>
      </Finding>

      <h2>{copy.shapeHead}</h2>
      <p>{copy.shape1}</p>

      <Controls>
        <Choices
          label={copy.planetLabel}
          value={bodyName}
          options={PLANETS.map((planet) => ({ value: planet.name, label: planet.name }))}
          onChange={setBodyName}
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

      <p>{copy.shape2}</p>

      <h2>{copy.secondLawHead}</h2>
      <p>{copy.second1}</p>

      <LineChart
        title={copy.radiusTitle}
        subtitle={copy.radiusSubtitle}
        series={radiusSeries}
        xLabel={copy.axisFraction}
        yLabel={copy.axisRadius}
        includeZero
        locale={locale}
        labels={labels}
      />

      <Readouts>
        <Readout label={copy.readoutPeriod} value={formatValue(period, 6, locale)} />
        <Readout
          label={copy.readoutPerihelion}
          value={formatValue(body.semiMajorAxis * (1 - body.eccentricity), 4, locale)}
        />
        <Readout
          label={copy.readoutAphelion}
          value={formatValue(body.semiMajorAxis * (1 + body.eccentricity), 4, locale)}
        />
        <Readout
          label={copy.readoutInside}
          value={`${(inside * 100).toFixed(2)}%`}
          note={copy.insideNote}
        />
      </Readouts>

      <p>{copy.second2}</p>

      <h2>{copy.thirdHead}</h2>
      <p>{copy.third1}</p>

      <DataTable
        caption={copy.thirdTable}
        head={[copy.nameColumn, copy.axisColumn, copy.eccentricityColumn, copy.periodColumn]}
        rows={PLANETS.map((planet) => ({
          key: planet.name,
          cells: [
            planet.name,
            formatValue(planet.semiMajorAxis, 6, locale),
            formatValue(planet.eccentricity, 4, locale),
            formatValue(orbitalPeriod(planet.semiMajorAxis), 6, locale),
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
