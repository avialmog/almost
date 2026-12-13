import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  type Observation,
  evaluatePolynomial,
  exponentialDecay,
  fitExponentialByLogs,
  fitNonlinear,
  fitNonlinearMultiStart,
  fitPolynomial,
  saturating,
  sinusoid,
  syntheticData,
} from '../applications/fitting'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'twoRoutesHead'
  | 'routes1'
  | 'routes2'
  | 'expHead'
  | 'exp1'
  | 'noiseLabel'
  | 'expTitle'
  | 'expSubtitle'
  | 'axisX'
  | 'axisY'
  | 'seriesData'
  | 'seriesNonlinear'
  | 'seriesLogs'
  | 'seriesTruth'
  | 'expTable'
  | 'routeColumn'
  | 'amplitudeColumn'
  | 'rateColumn'
  | 'rssColumn'
  | 'evaluationsColumn'
  | 'exp2'
  | 'findingLogs'
  | 'findingLogsBody'
  | 'rsquaredHead'
  | 'rsquared1'
  | 'rsquared2'
  | 'rsquaredTable'
  | 'modelColumn'
  | 'rsquaredColumn'
  | 'standardErrorColumn'
  | 'predictionColumn'
  | 'findingRsquared'
  | 'findingRsquaredBody'
  | 'extrapolationTitle'
  | 'extrapolationSubtitle'
  | 'seriesPolynomial'
  | 'polynomialWord'
  | 'seriesSaturating'
  | 'localHead'
  | 'local1'
  | 'local2'
  | 'startLabel'
  | 'localTable'
  | 'startColumn'
  | 'foundColumn'
  | 'findingMirror'
  | 'findingMirrorBody'
  | 'readoutMulti'
  | 'readoutMultiRss'
  | 'readoutMultiCost'
  | 'scalingHead'
  | 'scaling1'
  | 'findingScaling'
  | 'findingScalingBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'התאמת מודל לנתונים היא מינימיזציה: סכום ריבועי השאריות הוא פונקציה של הפרמטרים, וההתאמה היא המינימום שלה. זה כל מה שיש, וזה כולל את כל הבעיות של מינימיזציה.',
    intro2:
      'השיעור הזה עוסק פחות באיכות ההתאמה ויותר בשלוש דרכים להטעות את עצמך איתה: טרנספורמציה שמשנה את השאלה, מדד טוב שמסכים עם מודל שגוי, ומינימום מקומי שנראה כמו תשובה.',
    twoRoutesHead: 'שני סוגי התאמה, ורק אחד מהם בטוח',
    routes1:
      'אם המודל לינארי בפרמטרים — פולינום, סכום פונקציות בסיס — יש פתרון סגור ויחיד, והוא מגיע מפירוק QR של השיעור על אלגברה לינארית. אין ניחוש התחלתי, אין התכנסות, אין מינימום מקומי.',
    routes2:
      'אם המודל אינו לינארי בפרמטרים — a·e^(−kx), גאוסיאן, סינוס — אין נוסחה, ומה שנשאר הוא מינימיזציה נומרית. כל מה שנלדר־מיד לא מבטיח, ההתאמה הזאת לא מבטיחה.',
    expHead: 'דעיכה אקספוננציאלית: ההתאמה שאפשר לרמות בה',
    exp1:
      'a·e^(−kx) נראה כמו מקרה לא לינארי, אבל לקיחת לוג הופכת אותו ל-ln a − kx, שהוא לינארי. הטריק עובד, ושווה לדעת מה הוא עושה:',
    noiseLabel: 'רעש',
    expTitle: 'הנתונים ושתי ההתאמות',
    expSubtitle:
      'הקו המקוקו הוא האמת שממנה נולדו הנתונים (a = 5, k = 0.7). הנתונים דטרמיניסטיים: אותו זרע, אותם מספרים בכל טעינה.',
    axisX: 'x',
    axisY: 'y',
    seriesData: 'הנתונים',
    seriesNonlinear: 'התאמה לא לינארית',
    seriesLogs: 'התאמה בלוגים',
    seriesTruth: 'האמת',
    expTable: 'אותם נתונים, שתי דרכים',
    routeColumn: 'דרך',
    amplitudeColumn: 'a',
    rateColumn: 'k',
    rssColumn: 'סכום ריבועי שאריות',
    evaluationsColumn: 'הערכות',
    exp2:
      'ההתאמה בלוגים מגיעה לתשובה בפעולה אחת וללא ניחוש. ההתאמה הלא לינארית צריכה בסביבות 180 הערכות של הפונקציה.',
    findingLogs: 'הלוג משנה את השאלה, לא רק את הדרך',
    findingLogsBody:
      'ריבועים פחותים על הלוגריתמים ממזער טעות יחסית, לא מוחלטת, ולכן נותן משקל גדול בהרבה למדידות הקטנות. ברעש 0.1 מדדתי: ההתאמה הלא לינארית נותנת a = 4.9761 ו-k = 0.6995, וההתאמה בלוגים a = 4.9531 ו-k = 0.6968 — הלוגים רחוקים יותר מהאמת בשתי הפרמטרים. שתי התשובות נכונות לשתי שאלות שונות; רק אחת מהן נשאלה.',
    rsquaredHead: 'R² מסכים עם מודל שגוי',
    rsquared1:
      'הנתונים כאן נולדו ממודל רוויה, v = Vmax·x/(K+x), עם רעש. אתאים להם פולינומים בדרגות עולות, ואקרא את R²:',
    rsquared2:
      'פולינום בדרגה 3 מקבל R² = 0.999, שזה מצוין בכל קריטריון שבו משתמשים. המודל הנכון מקבל 0.9998. ההבדל בין השניים זניח — עד שמנסים לחזות.',
    rsquaredTable: 'ארבעה מודלים לאותם נתונים',
    modelColumn: 'מודל',
    rsquaredColumn: 'R²',
    standardErrorColumn: 'שגיאת תקן',
    predictionColumn: 'תחזית ב-x = 20',
    findingRsquared: '0.999 ותחזית שגויה פי 40',
    findingRsquaredBody:
      'הנתונים מגיעים עד x = 4.8. בנקודה x = 20 האמת היא 9.09. מודל הרוויה חוזה 9.13. הפולינום בדרגה 3, עם R² של 0.99904, חוזה 364.89. R² מודד עד כמה המודל עובר דרך הנתונים שראה, ולא שום דבר אחר — והוא עולה אוטומטית עם כל פרמטר שמוסיפים.',
    extrapolationTitle: 'אותן שתי התאמות, מורחבות מעבר לנתונים',
    extrapolationSubtitle:
      'האזור שמימין ל-x = 4.8 הוא מחוץ לנתונים. שתי העקומות זהות בתוך הנתונים; מחוצה להם אחת מהן מתפוצצת.',
    seriesPolynomial: 'פולינום, דרגה 3',
    polynomialWord: 'פולינום',
    seriesSaturating: 'מודל רוויה',
    localHead: 'מינימום מקומי בלבוש של התאמה',
    local1:
      'מודל סינוס, A·sin(ωx+φ)+c, הוא הדוגמה הקלאסית: לנוף של סכום הריבועים יש מינימום מקומי בכל תדר הרמוני בקירוב, ולכן הניחוש של ω הוא כל ההבדל.',
    local2: 'ארבעה ניחושים התחלתיים לאותם נתונים, שנולדו מ-A = 2, ω = 3, φ = 0.5, c = 1:',
    startLabel: 'הניחוש ההתחלתי',
    localTable: 'הניחוש קובע את התשובה',
    startColumn: 'ניחוש',
    foundColumn: 'הפרמטרים שנמצאו',
    findingMirror: 'שתי תשובות שונות, אותה פונקציה',
    findingMirrorBody:
      'מהניחוש (1,1,0,0) יצאה התשובה A = −2, φ = −2.641, ומהניחוש (1,3,0,1) יצאה A = 2, φ = 0.5. סכום הריבועים זהה עד הספרה האחרונה. זה לא שתי התאמות אחת טובה ואחת רעה — זה אותו מודל בדיוק, כי A·sin(θ) = (−A)·sin(θ+π). הפרמטריזציה אינה יחידה, ולכן "הפרמטרים שיצאו שונים" אינו בהכרח באג.',
    readoutMulti: 'התחלות מרובות: הפרמטרים',
    readoutMultiRss: 'סכום ריבועי השאריות',
    readoutMultiCost: 'הערכות',
    scalingHead: 'סקאלת הפרמטרים',
    scaling1:
      'הסימפלקס צועד צעדים בסדר גודל דומה בכל הכיוונים. מודל שבו פרמטר אחד הוא בסדר 10⁶ ואחר בסדר 10⁻⁶ נחפש על נוף שמתוח על שנים־עשר סדרי גודל, והוא יזחל.',
    findingScaling: 'אותו מודל, אותם נתונים, תשובה שגויה',
    findingScalingBody:
      'לקחתי את אותה דעיכה אקספוננציאלית והחלפתי את יחידת x למיקרו־יחידות, כך ש-k האמיתי הוא 7×10⁻⁷. מהניחוש (1, 1) ההתאמה מחזירה k = 0.577 עם סכום ריבועים 77.3 — תשובה חסרת פשר, בלי שום הודעת שגיאה. מהניחוש (1, 10⁻⁶) היא מחזירה 7.000000×10⁻⁷ עם סכום ריבועים 1.8×10⁻²¹. התיקון אינו קוד נוסף; הוא לבחור יחידות שבהן הפרמטרים מסדר גודל אחד.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'אם המודל לינארי בפרמטרים, השתמשו בדרך הסגורה — היא לא יכולה להיכשל. אם לא, הריצו מכמה ניחושים, דאגו שהפרמטרים יהיו מסדר גודל אחד, ואל תדווחו R² בלי לדווח גם תחזית מחוץ לטווח. ואם לקחתם לוג, ציינו זאת — זאת שאלה אחרת, לא פתרון חכם לאותה שאלה.',
  },
  en: {
    intro1:
      'Fitting a model to data is minimisation: the sum of squared residuals is a function of the parameters, and the fit is its minimum. That is all it is, and that includes every problem minimisation has.',
    intro2:
      'This lesson is less about how good a fit is and more about three ways of fooling yourself with one: a transform that changes the question, a good score that agrees with a wrong model, and a local minimum that looks like an answer.',
    twoRoutesHead: 'Two kinds of fit, and only one is safe',
    routes1:
      'If the model is linear in its parameters — a polynomial, a sum of basis functions — there is a unique closed-form answer, and it comes from the Householder QR of the linear algebra lesson. No starting guess, no convergence, no local minimum.',
    routes2:
      'If the model is not linear in its parameters — a·e^(−kx), a Gaussian, a sinusoid — there is no formula, and what remains is numerical minimisation. Everything Nelder–Mead does not promise, this fit does not promise either.',
    expHead: 'Exponential decay: the fit you can cheat at',
    exp1:
      'a·e^(−kx) looks like a nonlinear case, but taking logs turns it into ln a − kx, which is linear. The trick works, and it is worth knowing what it does:',
    noiseLabel: 'Noise',
    expTitle: 'The data and both fits',
    expSubtitle:
      'The dashed line is the truth the data came from (a = 5, k = 0.7). The data is deterministic: the same seed, the same numbers on every load.',
    axisX: 'x',
    axisY: 'y',
    seriesData: 'The data',
    seriesNonlinear: 'Nonlinear fit',
    seriesLogs: 'Fit on logarithms',
    seriesTruth: 'The truth',
    expTable: 'The same data, two routes',
    routeColumn: 'Route',
    amplitudeColumn: 'a',
    rateColumn: 'k',
    rssColumn: 'Sum of squared residuals',
    evaluationsColumn: 'Evaluations',
    exp2:
      'The log fit gets there in one operation and needs no guess. The nonlinear fit needs about 180 evaluations of the function.',
    findingLogs: 'The log changes the question, not just the route',
    findingLogsBody:
      'Least squares on logarithms minimises relative rather than absolute error, so it weights the small measurements far more heavily. At noise 0.1 I measured: the nonlinear fit gives a = 4.9761 and k = 0.6995, and the log fit a = 4.9531 and k = 0.6968 — the log fit is further from the truth in both parameters. Both answers are right for two different questions; only one of them was asked.',
    rsquaredHead: 'R² agrees with a wrong model',
    rsquared1:
      'The data here came from a saturation model, v = Vmax·x/(K+x), with noise. I will fit polynomials of increasing degree to it and read R²:',
    rsquared2:
      'A cubic scores R² = 0.999, which is excellent by any criterion anybody uses. The correct model scores 0.9998. The difference between them is negligible — until you try to predict.',
    rsquaredTable: 'Four models for the same data',
    modelColumn: 'Model',
    rsquaredColumn: 'R²',
    standardErrorColumn: 'Standard error',
    predictionColumn: 'Prediction at x = 20',
    findingRsquared: '0.999, and a prediction 40 times out',
    findingRsquaredBody:
      'The data runs to x = 4.8. At x = 20 the truth is 9.09. The saturation model predicts 9.13. The cubic, with its R² of 0.99904, predicts 364.89. R² measures how well a model passes through the data it has seen and nothing else — and it rises automatically with every parameter added.',
    extrapolationTitle: 'The same two fits, extended beyond the data',
    extrapolationSubtitle:
      'Everything to the right of x = 4.8 is outside the data. The two curves are identical inside it; outside, one of them explodes.',
    seriesPolynomial: 'Polynomial, degree 3',
    polynomialWord: 'Polynomial',
    seriesSaturating: 'Saturation model',
    localHead: 'A local minimum dressed as a fit',
    local1:
      'A sinusoidal model, A·sin(ωx+φ)+c, is the classic case: the sum-of-squares landscape has a local minimum near every harmonic frequency, so the guess at ω is the whole difference.',
    local2:
      'Four starting guesses for the same data, generated from A = 2, ω = 3, φ = 0.5, c = 1:',
    startLabel: 'Starting guess',
    localTable: 'The guess decides the answer',
    startColumn: 'Guess',
    foundColumn: 'Parameters found',
    findingMirror: 'Two different answers, the same function',
    findingMirrorBody:
      'From the guess (1,1,0,0) the answer came back as A = −2, φ = −2.641, and from (1,3,0,1) as A = 2, φ = 0.5. The sums of squares agree to the last digit. These are not a good fit and a bad one — they are exactly the same model, because A·sin(θ) = (−A)·sin(θ+π). The parameterisation is not unique, so "the parameters came out different" is not necessarily a bug.',
    readoutMulti: 'Multi-start: the parameters',
    readoutMultiRss: 'Sum of squared residuals',
    readoutMultiCost: 'Evaluations',
    scalingHead: 'The scaling of the parameters',
    scaling1:
      'The simplex takes steps of comparable size in every direction. A model with one parameter near 10⁶ and another near 10⁻⁶ is being searched on a landscape stretched across twelve orders of magnitude, and it will crawl.',
    findingScaling: 'Same model, same data, wrong answer',
    findingScalingBody:
      'I took the same exponential decay and changed the unit of x to micro-units, so the true k is 7×10⁻⁷. From the guess (1, 1) the fit returns k = 0.577 with a sum of squares of 77.3 — a meaningless answer, with no error message of any kind. From the guess (1, 10⁻⁶) it returns 7.000000×10⁻⁷ with a sum of squares of 1.8×10⁻²¹. The fix is not extra code; it is choosing units in which the parameters are of order one.',
    closeHead: 'What to take from this',
    close1:
      'If the model is linear in its parameters, use the closed-form route — it cannot fail. If it is not, run from several guesses, keep the parameters within an order of magnitude of each other, and never report R² without also reporting a prediction outside the range. And if you took logs, say so — that is a different question, not a clever solution to the same one.',
  },
}

const XS = Array.from({ length: 25 }, (_, i) => i * 0.2)
const TRUE_DECAY = [5, 0.7]
const TRUE_SATURATION = [10, 2]
const TRUE_SINE = [2, 3, 0.5, 1]
const SINE_STARTS: [number, number, number, number][] = [
  [1, 1, 0, 0],
  [1, 3, 0, 1],
  [1, 6, 0, 0],
  [2, 2.9, 0.5, 1],
]
const EXTRAPOLATE_TO = 20

export default function FittingLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [noise, setNoise] = useState(0.1)

  const decay = useMemo(() => {
    const data = syntheticData(exponentialDecay, TRUE_DECAY, XS, noise)
    return {
      data,
      nonlinear: fitNonlinear(data, exponentialDecay, [1, 1]),
      logs: fitExponentialByLogs(data),
    }
  }, [noise])

  const decaySeries: Series[] = [
    { name: copy.seriesData, slot: 0, points: decay.data.map(({ x, y }) => ({ x, y })) },
    {
      name: copy.seriesNonlinear,
      slot: 1,
      points: XS.map((x) => ({ x, y: exponentialDecay(decay.nonlinear.parameters, x) })),
    },
    {
      name: copy.seriesLogs,
      slot: 2,
      points: XS.map((x) => ({ x, y: exponentialDecay(decay.logs.parameters, x) })),
    },
    {
      name: copy.seriesTruth,
      slot: 7,
      reference: true,
      points: XS.map((x) => ({ x, y: exponentialDecay(TRUE_DECAY, x) })),
    },
  ]

  const saturation = useMemo(() => {
    const data: Observation[] = syntheticData(saturating, TRUE_SATURATION, XS, 0.1)
    const polynomials = [1, 2, 3].map((degree) => ({
      degree,
      fit: fitPolynomial(data, degree),
    }))
    const correct = fitNonlinear(data, saturating, [1, 1])
    return { data, polynomials, correct }
  }, [])

  const cubic = saturation.polynomials[2]!.fit
  const extrapolation: Series[] = [
    {
      name: copy.seriesData,
      slot: 0,
      points: saturation.data.map(({ x, y }) => ({ x, y })),
    },
    {
      name: copy.seriesPolynomial,
      slot: 1,
      points: Array.from({ length: 101 }, (_, i) => {
        const x = (EXTRAPOLATE_TO * i) / 100
        return { x, y: evaluatePolynomial(cubic.parameters, x) }
      }),
    },
    {
      name: copy.seriesSaturating,
      slot: 2,
      points: Array.from({ length: 101 }, (_, i) => {
        const x = (EXTRAPOLATE_TO * i) / 100
        return { x, y: saturating(saturation.correct.parameters, x) }
      }),
    },
    {
      name: copy.seriesTruth,
      slot: 7,
      reference: true,
      points: Array.from({ length: 101 }, (_, i) => {
        const x = (EXTRAPOLATE_TO * i) / 100
        return { x, y: saturating(TRUE_SATURATION, x) }
      }),
    },
  ]

  const sine = useMemo(() => {
    const data = syntheticData(sinusoid, TRUE_SINE, XS, 0.05)
    return {
      data,
      runs: SINE_STARTS.map((start) => ({ start, fit: fitNonlinear(data, sinusoid, start) })),
      multi: fitNonlinearMultiStart(data, sinusoid, [
        [1, 1, 0, 0],
        [1, 3, 0, 1],
        [1, 6, 0, 0],
        [1, 4.5, 0, 0],
      ]),
    }
  }, [])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.twoRoutesHead}</h2>
      <p>{copy.routes1}</p>
      <p>{copy.routes2}</p>

      <h2>{copy.expHead}</h2>
      <p>{copy.exp1}</p>

      <Controls>
        <Slider
          label={copy.noiseLabel}
          value={noise}
          min={0}
          max={0.4}
          step={0.02}
          onChange={setNoise}
          display={noise.toFixed(2)}
        />
      </Controls>

      <LineChart
        title={copy.expTitle}
        subtitle={copy.expSubtitle}
        series={decaySeries}
        xLabel={copy.axisX}
        yLabel={copy.axisY}
        includeZero
        locale={locale}
        labels={labels}
      />

      <DataTable
        caption={copy.expTable}
        head={[
          copy.routeColumn,
          copy.amplitudeColumn,
          copy.rateColumn,
          copy.rssColumn,
          copy.evaluationsColumn,
        ]}
        rows={[
          {
            key: 'nonlinear',
            cells: [
              copy.seriesNonlinear,
              formatValue(decay.nonlinear.parameters[0]!, 6, locale),
              formatValue(decay.nonlinear.parameters[1]!, 6, locale),
              formatValue(decay.nonlinear.residualSumOfSquares, 3, locale),
              decay.nonlinear.evaluations,
            ],
            numeric: [false, true, true, true, true],
          },
          {
            key: 'logs',
            cells: [
              copy.seriesLogs,
              formatValue(decay.logs.parameters[0]!, 6, locale),
              formatValue(decay.logs.parameters[1]!, 6, locale),
              formatValue(decay.logs.residualSumOfSquares, 3, locale),
              decay.logs.evaluations,
            ],
            numeric: [false, true, true, true, true],
          },
          {
            key: 'truth',
            cells: [copy.seriesTruth, '5', '0.7', '—', '—'],
            numeric: [false, true, true, true, true],
          },
        ]}
      />

      <p>{copy.exp2}</p>

      <Finding title={copy.findingLogs}>
        <p>{copy.findingLogsBody}</p>
      </Finding>

      <h2>{copy.rsquaredHead}</h2>
      <p>{copy.rsquared1}</p>

      <DataTable
        caption={copy.rsquaredTable}
        head={[
          copy.modelColumn,
          copy.rsquaredColumn,
          copy.standardErrorColumn,
          copy.predictionColumn,
        ]}
        rows={[
          ...saturation.polynomials.map(({ degree, fit }) => ({
            key: `poly${degree}`,
            cells: [
              `${copy.polynomialWord}, ${degree}`,
              fit.rSquared.toFixed(5),
              formatValue(fit.standardError, 3, locale),
              formatValue(evaluatePolynomial(fit.parameters, EXTRAPOLATE_TO), 5, locale),
            ],
            numeric: [false, true, true, true],
          })),
          {
            key: 'correct',
            cells: [
              copy.seriesSaturating,
              saturation.correct.rSquared.toFixed(5),
              formatValue(saturation.correct.standardError, 3, locale),
              formatValue(saturating(saturation.correct.parameters, EXTRAPOLATE_TO), 5, locale),
            ],
            numeric: [false, true, true, true],
          },
          {
            key: 'truth',
            cells: [
              copy.seriesTruth,
              '—',
              '—',
              formatValue(saturating(TRUE_SATURATION, EXTRAPOLATE_TO), 5, locale),
            ],
            numeric: [false, true, true, true],
          },
        ]}
      />

      <p>{copy.rsquared2}</p>

      <LineChart
        title={copy.extrapolationTitle}
        subtitle={copy.extrapolationSubtitle}
        series={extrapolation}
        xLabel={copy.axisX}
        yLabel={copy.axisY}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingRsquared}>
        <p>{copy.findingRsquaredBody}</p>
      </Finding>

      <h2>{copy.localHead}</h2>
      <p>{copy.local1}</p>
      <p>{copy.local2}</p>

      <DataTable
        caption={copy.localTable}
        head={[copy.startColumn, copy.foundColumn, copy.rssColumn]}
        rows={sine.runs.map(({ start, fit }) => ({
          key: start.join(','),
          cells: [
            <Mono key="s">{`(${start.join(', ')})`}</Mono>,
            <Mono key="p">{fit.parameters.map((v) => v.toFixed(3)).join(', ')}</Mono>,
            formatValue(fit.residualSumOfSquares, 3, locale),
          ],
          numeric: [true, true, true],
        }))}
      />

      <Finding title={copy.findingMirror}>
        <p>{copy.findingMirrorBody}</p>
      </Finding>

      <Readouts>
        <Readout
          label={copy.readoutMulti}
          value={<Mono>{sine.multi.parameters.map((v) => v.toFixed(3)).join(', ')}</Mono>}
        />
        <Readout
          label={copy.readoutMultiRss}
          value={formatValue(sine.multi.residualSumOfSquares, 3, locale)}
        />
        <Readout label={copy.readoutMultiCost} value={sine.multi.evaluations} />
      </Readouts>

      <h2>{copy.scalingHead}</h2>
      <p>{copy.scaling1}</p>

      <Finding title={copy.findingScaling}>
        <p>{copy.findingScalingBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
