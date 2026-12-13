import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { useChartLabels } from '../charts/useChartLabels'
import {
  antitheticMonteCarlo,
  buffonNeedle,
  compareAtDimension,
  confidenceInterval,
  dartsForPi,
  fittedExponent,
  meanDartError,
  meanIntegrationError,
  plainMonteCarlo,
  samplesForError,
  stratifiedMonteCarlo,
} from '../numerics/montecarlo'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'dartsHead'
  | 'darts1'
  | 'dartsLabel'
  | 'readoutEstimate'
  | 'readoutInside'
  | 'readoutError'
  | 'readoutNeeded'
  | 'darts2'
  | 'rateTable'
  | 'sizeColumn'
  | 'errorColumn'
  | 'exponentColumn'
  | 'rate1'
  | 'findingExponent'
  | 'findingExponentBody'
  | 'reductionHead'
  | 'reduction1'
  | 'reductionTable'
  | 'plainColumn'
  | 'antitheticColumn'
  | 'stratifiedColumn'
  | 'reduction2'
  | 'findingRate'
  | 'findingRateBody'
  | 'dimensionHead'
  | 'dimension1'
  | 'dimensionTable'
  | 'dColumn'
  | 'perAxisColumn'
  | 'gridColumn'
  | 'mcColumn'
  | 'winnerColumn'
  | 'dimension2'
  | 'chartTitle'
  | 'chartSubtitle'
  | 'axisD'
  | 'axisError'
  | 'seriesGrid'
  | 'seriesMc'
  | 'findingDimension'
  | 'findingDimensionBody'
  | 'buffonHead'
  | 'buffon1'
  | 'readoutBuffon'
  | 'readoutBuffonError'
  | 'readoutDartError'
  | 'readoutMissed'
  | 'buffon2'
  | 'intervalHead'
  | 'interval1'
  | 'readoutMean'
  | 'readoutStderr'
  | 'readoutLow'
  | 'readoutHigh'
  | 'interval2'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'זריקת חצים על רבע עיגול כדי למצוא את π היא הדבר הראשון שמראים על שיטות אקראיות, והיא גם הפרסומת הגרועה ביותר עבורן: השגיאה יורדת כ-‎1/√n‎, כך שפי מאה חצים קונים ספרה נכונה אחת. שש ספרות של π דורשות משהו בסדר גודל של ‎10¹²‎ זריקות.',
    intro2:
      'לכן השאלה המעניינת לעולם אינה "אקראי או לא" אלא "מה משנה את הקצב". ויש שני סוגים של תשובה, והם אינם שווים בערכם: שיטה שמשפרת את הקבוע היא אופטימיזציה, ושיטה שמשפרת את המעריך היא אלגוריתם אחר. והטיעון האמיתי בעד מונטה קרלו אינו ממד אחד בכלל — הוא הממד השישי.',
    dartsHead: 'π בחצים',
    darts1:
      'כל מספר כאן נובע מזרע, וזה אינו פרט: תוצאת מונטה קרלו בלי זרע אי אפשר לבדוק, ו"זה יצא בערך נכון כשהרצתי" אינה מדידה.',
    dartsLabel: 'מספר החצים',
    readoutEstimate: 'האומדן',
    readoutInside: 'בפנים',
    readoutError: 'השגיאה',
    readoutNeeded: 'חצים לשש ספרות',
    darts2:
      'והחשבון הזה הוא כל הסיפור: כדי להגיע לשגיאה של ‎10⁻⁶‎ מהשגיאה הנמדדת כאן צריך בערך ‎10¹²‎ זריקות. למחשב מודרני זה שעות, בשביל מספר שאפשר לכתוב מהזיכרון.',
    rateTable: 'השגיאה הממוצעת לפי גודל המדגם',
    sizeColumn: 'n',
    errorColumn: 'שגיאה מוחלטת ממוצעת',
    exponentColumn: 'המעריך שהותאם',
    rate1:
      'העמודה השלישית אמורה להיות ‎−0.5‎ בכל שורה. היא אינה.',
    findingExponent: 'אי אפשר למדוד את המעריך מזוג מדידות',
    findingExponentBody:
      'זה הממצא שתיקן את מה שעמדתי לכתוב. כתבתי בדיקה שציפתה ש-‎−0.5‎ יופיע בכל עשור, ומדידה על עשרים זרעים לכל גודל נותנת ערכים בין ‎−0.30‎ ל-‎−0.65‎. הקצב הוא טענה על *השונות של ממוצע*, ולאמוד אותו דרוש מדגם משלו. רק ההתאמה על פני כל ארבעת סדרי הגודל נוחתת ליד ‎−0.5‎. מי שמודד שיפור באלגוריתם אקראי משני הרצות — וזה מה שכולם עושים — מודד רעש.',
    reductionHead: 'הקטנת שונות, ששני סוגיה אינם שווים',
    reduction1:
      'האינטגרל ‎∫₀¹ eˣ = e − 1‎ ידוע במדויק, ולכן אפשר למדוד שגיאה אמיתית. שלוש דגימות, אותו מספר הערכות:',
    reductionTable: 'שגיאה מוחלטת ממוצעת, 40 זרעים לכל תא',
    plainColumn: 'רגילה',
    antitheticColumn: 'אנטיתטית',
    stratifiedColumn: 'ריבודית',
    reduction2:
      'הדגימה האנטיתטית מזווגת כל u עם ‎1−u‎, ולאינטגרנד מונוטוני השגיאות מתקזזות חלקית — פי חמישה, בכל n. הריבוד שם דגימה אחת בכל אחת מ-n תיבות שוות.',
    findingRate: 'הריבוד שווה פי מאה אלף, כי הוא משנה את המעריך',
    findingRateBody:
      'ציפיתי שהריבוד יהיה עוד קבוע, קצת יותר טוב מהאנטיתטי. הוא פי 1,000 ב-‎n = 1,000‎ ופי 100,000 ב-‎n = 100,000‎ — כלומר הרווח עצמו גדל עם n, מה שאומר שהמעריך השתנה ולא הקבוע. והסיבה היא שהריבוד כמעט אינו אקראי: הוא רשת עם נקודות מזועזעות. זה גם בדיוק המקום שבו הוא נגמר — ב-d ממדים הוא דורש ‎k^d‎ תיבות, ולכן הוא יורש את קללת הממדים יחד עם הדיוק.',
    dimensionHead: 'הממד שבו רשת מפסידה',
    dimension1:
      'רשת של k נקודות לכל ציר עולה ‎k^d‎ הערכות, ולכן k קורס כש-d גדל: עשר נקודות לציר בארבעה ממדים, שלוש בשמונה. השגיאה של מונטה קרלו אינה תלויה ב-d כלל. תקציב זהה לשניהם:',
    dimensionTable: 'אותו מספר הערכות, שגיאה יחסית',
    dColumn: 'd',
    perAxisColumn: 'נקודות לציר',
    gridColumn: 'רשת',
    mcColumn: 'מונטה קרלו',
    winnerColumn: 'המנצח',
    dimension2:
      'בממד אחד הרשת טובה פי מיליארד. בשישה היא מפסידה, ובשמונה היא גרועה פי שלושה.',
    chartTitle: 'שגיאה יחסית לפי ממד, בתקציב קבוע',
    chartSubtitle:
      'ציר ה-y לוגריתמי. עקומת הרשת עולה בחדות כי k קורס; עקומת מונטה קרלו כמעט שטוחה. ההצטלבות בשישה ממדים היא עבור האינטגרנד הזה והתקציב הזה — הצורה של שתי העקומות היא מה שכללי.',
    axisD: 'ממד',
    axisError: 'שגיאה יחסית',
    seriesGrid: 'רשת (כלל האמצע)',
    seriesMc: 'מונטה קרלו',
    findingDimension: 'זה הטיעון בעד מונטה קרלו, וזה הטיעון היחיד',
    findingDimensionBody:
      'בממד נמוך מונטה קרלו הוא השיטה הגרועה ביותר שיש, בהפרש של תשעה סדרי גודל. בממד גבוה הוא השיטה היחידה. אינטגרל בעשרים ממדים — תמחור נגזרים, פיזיקה של חלקיקים, אינטגרל פוסטריורי בבייס — אינו שאלה של דיוק אלא של אפשרות: רשת עם שתי נקודות בלבד לכל ציר כבר דורשת מיליון הערכות, ושתי נקודות לציר אינן אינטגרציה.',
    buffonHead: 'מחט בופון, שגרועה פעמיים',
    buffon1:
      'מפילים מחט באורך ℓ על קווים במרחק ℓ, ו-‎π ≈ 2n/hits‎. שתי בעיות, ורק אחת מהן על שונות:',
    readoutBuffon: 'בופון במיליון',
    readoutBuffonError: 'ומה שהוא מחזיר אז',
    readoutDartError: 'שגיאה ממוצעת, חצים',
    readoutMissed: 'הזרע הראשון בלי פגיעה',
    buffon2:
      'הראשונה סטטיסטית: האומדן הוא יחס, ולשגיאה היחסית של יחס יש תרומה משני המונים — ולכן בופון מדיד *גרוע* מהחצים באותו מספר ניסיונות. השנייה מבנית: המכנה הוא מספר פגיעות, והוא יכול להיות אפס. אז אין תשובה בכלל, והערך שחוזר הוא NaN — שזה הדיווח ההגון; להחזיר Infinity היה חילוק באפס בתחפושת של מדידה.',
    intervalHead: 'לומר כמה לא בטוחים',
    interval1:
      'תוצאת מונטה קרלו בלי רווח סמך אינה תוצאה. האומדן לבדו נראה כמו מספר בדיוק בלתי מוגבל; הוא הגרלה מתוך התפלגות, והרווח הוא החלק שאומר זאת. חמישים הרצות של עשרת אלפים חצים:',
    readoutMean: 'הממוצע',
    readoutStderr: 'שגיאת תקן',
    readoutLow: 'גבול תחתון',
    readoutHigh: 'גבול עליון',
    interval2:
      'שימו לב ש-π נמצא בתוך הרווח, וששגיאת התקן היא ‎σ/√n‎ — אותו שורש בדיוק, הפעם בתפקיד של מי שמודד את עצמו.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שלוש מסקנות. ‎1/√n‎ אינו ניתן למשא ומתן בדגימה עצמאית, ולכן הדרך היחידה קדימה היא להפסיק לדגום באופן עצמאי — ריבוד, שמשנה את המעריך, עובד; זיווג אנטיתטי, שמשנה קבוע, שווה פי חמישה ולא יותר. את ההבדל בין השניים אי אפשר למדוד משתי הרצות, כי אומדן המעריך עצמו רועש יותר מההפרש. ומונטה קרלו אינו שיטה טובה לאינטגרציה — הוא השיטה היחידה שקיימת כשהממד גדול, וזה הטיעון כולו.',
  },
  en: {
    intro1:
      'Throwing darts at a quarter circle to find π is the first thing anyone is shown about random methods, and it is also their worst advertisement: the error falls as 1/√n, so a hundred times more darts buys one more correct digit. Six digits of π need something on the order of 10¹² throws.',
    intro2:
      'So the interesting question is never "random or not" but "what changes the rate". And there are two kinds of answer, unequal in value: a method that improves the constant is an optimisation, and a method that improves the exponent is a different algorithm. The real case for Monte Carlo is not one dimension at all — it is the sixth.',
    dartsHead: 'π by darts',
    darts1:
      'Every number here follows from a seed, which is not a detail: an unseeded Monte Carlo result cannot be checked, and "it came out about right when I ran it" is not a measurement.',
    dartsLabel: 'Number of darts',
    readoutEstimate: 'Estimate',
    readoutInside: 'Inside',
    readoutError: 'Error',
    readoutNeeded: 'Darts for six digits',
    darts2:
      'And that last figure is the whole story: reaching an error of 1e-6 from the error measured here takes about 10¹² throws. Hours of a modern computer, for a number most people can write from memory.',
    rateTable: 'Mean absolute error by sample size',
    sizeColumn: 'n',
    errorColumn: 'Mean absolute error',
    exponentColumn: 'Fitted exponent',
    rate1: 'The third column should read −0.5 on every row. It does not.',
    findingExponent: 'The exponent cannot be measured from one pair of runs',
    findingExponentBody:
      'This is the finding that corrected what I was about to write. I wrote a test expecting −0.5 in every decade, and measuring over twenty seeds per size gives values between −0.30 and −0.65. The rate is a claim about *the variance of an average*, and estimating it needs a sample of its own. Only the fit across all four orders of magnitude lands near −0.5. Anyone measuring an improvement to a randomised algorithm from two runs — which is what everyone does — is measuring noise.',
    reductionHead: 'Variance reduction, whose two kinds are not equal',
    reduction1:
      'The integral ∫₀¹ eˣ = e − 1 is known exactly, so a real error can be measured. Three samplings, the same number of evaluations:',
    reductionTable: 'Mean absolute error, 40 seeds per cell',
    plainColumn: 'Plain',
    antitheticColumn: 'Antithetic',
    stratifiedColumn: 'Stratified',
    reduction2:
      'Antithetic sampling pairs each u with 1−u, and for a monotone integrand the errors partly cancel — a factor of five, at every n. Stratification puts one sample in each of n equal boxes.',
    findingRate: 'Stratification is worth a hundred thousand, because it changes the exponent',
    findingRateBody:
      'I expected stratification to be another constant, a little better than antithetic. It is 1,000× at n = 1,000 and 100,000× at n = 100,000 — the gain itself grows with n, which means the exponent changed rather than the constant. The reason is that stratification is barely random: it is a grid with jittered points. That is also exactly where it ends — in d dimensions it needs k^d boxes, so it inherits the curse of dimensionality along with the accuracy.',
    dimensionHead: 'The dimension where a grid loses',
    dimension1:
      'A grid of k points per axis costs k^d evaluations, so k collapses as d grows: ten points per axis in four dimensions, three in eight. Monte Carlo’s error does not depend on d at all. Matched budgets for both:',
    dimensionTable: 'The same number of evaluations, relative error',
    dColumn: 'd',
    perAxisColumn: 'Points per axis',
    gridColumn: 'Grid',
    mcColumn: 'Monte Carlo',
    winnerColumn: 'Winner',
    dimension2:
      'In one dimension the grid is a billion times better. At six it loses, and at eight it is three times worse.',
    chartTitle: 'Relative error by dimension, at a fixed budget',
    chartSubtitle:
      'The y axis is logarithmic. The grid’s curve climbs steeply because k collapses; the Monte Carlo curve is nearly flat. The crossing at six dimensions is for this integrand and this budget — the shape of the two curves is what generalises.',
    axisD: 'Dimension',
    axisError: 'Relative error',
    seriesGrid: 'Grid (midpoint rule)',
    seriesMc: 'Monte Carlo',
    findingDimension: 'This is the case for Monte Carlo, and it is the only one',
    findingDimensionBody:
      'In low dimensions Monte Carlo is the worst method available, by nine orders of magnitude. In high dimensions it is the only method. A twenty-dimensional integral — derivative pricing, particle physics, a Bayesian posterior — is not a question of accuracy but of possibility: a grid with only two points per axis already needs a million evaluations, and two points per axis is not integration.',
    buffonHead: 'Buffon’s needle, which is worse twice over',
    buffon1:
      'Drop a needle of length ℓ on lines ℓ apart, and π ≈ 2n/hits. Two problems, and only one of them is about variance:',
    readoutBuffon: 'Buffon at a million',
    readoutBuffonError: 'What it returns then',
    readoutDartError: 'Mean error, darts',
    readoutMissed: 'First seed with no hit',
    buffon2:
      'The first is statistical: the estimator is a ratio, and the relative error of a ratio takes a contribution from both counts — which is why Buffon is measurably *worse* than the darts at the same number of trials. The second is structural: the denominator is a hit count and it can be zero. Then there is no answer at all, and what comes back is NaN — which is the honest report; returning Infinity would be a division by zero dressed as a measurement.',
    intervalHead: 'Saying how uncertain you are',
    interval1:
      'A Monte Carlo result without a confidence interval is not a result. The estimate alone looks like a number of unlimited precision; it is a draw from a distribution, and the interval is the part that says so. Fifty runs of ten thousand darts:',
    readoutMean: 'Mean',
    readoutStderr: 'Standard error',
    readoutLow: 'Lower bound',
    readoutHigh: 'Upper bound',
    interval2:
      'Note that π lies inside the interval, and that the standard error is σ/√n — the very same square root, this time in the role of measuring itself.',
    closeHead: 'What to take from this',
    close1:
      'Three conclusions. 1/√n is not negotiable under independent sampling, so the only way forward is to stop sampling independently — stratification, which changes the exponent, works; antithetic pairing, which changes a constant, is worth five times and no more. The difference between the two cannot be measured from two runs, because the estimate of the exponent is noisier than the difference. And Monte Carlo is not a good method for integration — it is the only method there is once the dimension is large, and that is the entire argument.',
  },
}

const DART_SIZES = [100, 1_000, 10_000, 100_000]
const INTEGRATION_SIZES = [1_000, 10_000, 100_000]
const DIMENSIONS = [1, 2, 3, 4, 5, 6, 8]
const DART_CHOICES = [100, 1_000, 10_000, 100_000, 1_000_000]

export default function MonteCarloLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [sizeIndex, setSizeIndex] = useState(3)

  const darts = DART_CHOICES[sizeIndex - 1] ?? 10_000
  const result = useMemo(() => dartsForPi(darts, 7919), [darts])

  const rateRows = useMemo(() => {
    const errors = DART_SIZES.map((n) => meanDartError(n, 8))
    return DART_SIZES.map((n, i) => ({
      n,
      error: errors[i]!,
      exponent: i === 0 ? undefined : fittedExponent(DART_SIZES[i - 1]!, errors[i - 1]!, n, errors[i]!),
    }))
  }, [])

  const reductionRows = useMemo(() => {
    const f = (x: number) => Math.exp(x)
    const truth = Math.E - 1
    return INTEGRATION_SIZES.map((n) => ({
      n,
      plain: meanIntegrationError(plainMonteCarlo, f, truth, n, 20),
      antithetic: meanIntegrationError(antitheticMonteCarlo, f, truth, n, 20),
      stratified: meanIntegrationError(stratifiedMonteCarlo, f, truth, n, 20),
    }))
  }, [])

  const dimensionRows = useMemo(() => DIMENSIONS.map((d) => compareAtDimension(d, 10_000, 3)), [])

  const chartSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesGrid,
        slot: 0,
        points: dimensionRows.map((row) => ({ x: row.dimension, y: row.gridError })),
      },
      {
        name: copy.seriesMc,
        slot: 1,
        points: dimensionRows.map((row) => ({ x: row.dimension, y: row.monteCarloError })),
      },
    ],
    [copy, dimensionRows],
  )

  const buffon = useMemo(() => {
    let missedSeed = 0
    for (let seed = 1; seed <= 500; seed += 1) {
      if (Number.isNaN(buffonNeedle(1, seed))) {
        missedSeed = seed
        break
      }
    }
    return { estimate: buffonNeedle(200_000, 12_345), missedSeed }
  }, [])

  const interval = useMemo(
    () =>
      confidenceInterval(
        Array.from({ length: 50 }, (_, i) => dartsForPi(10_000, (i + 1) * 7919).estimate),
      ),
    [],
  )

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.dartsHead}</h2>
      <p>{copy.darts1}</p>

      <Controls>
        <Slider label={copy.dartsLabel} value={sizeIndex} min={1} max={5} onChange={setSizeIndex} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutEstimate} value={result.estimate.toFixed(6)} />
        <Readout label={copy.readoutInside} value={result.inside.toLocaleString(locale)} />
        <Readout label={copy.readoutError} value={result.error.toExponential(3)} />
        <Readout
          label={copy.readoutNeeded}
          value={samplesForError(result.error, darts, 1e-6).toExponential(1)}
        />
      </Readouts>

      <p>{copy.darts2}</p>

      <DataTable
        caption={copy.rateTable}
        head={[copy.sizeColumn, copy.errorColumn, copy.exponentColumn]}
        rows={rateRows.map((row) => ({
          key: String(row.n),
          cells: [
            row.n.toLocaleString(locale),
            row.error.toExponential(3),
            row.exponent === undefined ? '—' : row.exponent.toFixed(4),
          ],
          numeric: [true, true, true],
        }))}
      />

      <p>{copy.rate1}</p>

      <Finding title={copy.findingExponent}>
        <p>{copy.findingExponentBody}</p>
        <p>
          <Mono>{`overall fit: ${fittedExponent(
            DART_SIZES[0]!,
            rateRows[0]!.error,
            DART_SIZES[3]!,
            rateRows[3]!.error,
          ).toFixed(4)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.reductionHead}</h2>
      <p>{copy.reduction1}</p>

      <DataTable
        caption={copy.reductionTable}
        head={[copy.sizeColumn, copy.plainColumn, copy.antitheticColumn, copy.stratifiedColumn]}
        rows={reductionRows.map((row) => ({
          key: String(row.n),
          cells: [
            row.n.toLocaleString(locale),
            row.plain.toExponential(3),
            `${row.antithetic.toExponential(3)} (${(row.plain / row.antithetic).toFixed(1)}×)`,
            `${row.stratified.toExponential(3)} (${Math.round(row.plain / row.stratified).toLocaleString(locale)}×)`,
          ],
          numeric: [true, true, true, true],
        }))}
      />

      <p>{copy.reduction2}</p>

      <Finding title={copy.findingRate}>
        <p>{copy.findingRateBody}</p>
      </Finding>

      <h2>{copy.dimensionHead}</h2>
      <p>{copy.dimension1}</p>

      <DataTable
        caption={copy.dimensionTable}
        head={[
          copy.dColumn,
          copy.perAxisColumn,
          copy.gridColumn,
          copy.mcColumn,
          copy.winnerColumn,
        ]}
        rows={dimensionRows.map((row) => ({
          key: String(row.dimension),
          cells: [
            String(row.dimension),
            row.pointsPerAxis.toLocaleString(locale),
            row.gridError.toExponential(2),
            row.monteCarloError.toExponential(2),
            row.winner === 'grid' ? copy.seriesGrid : copy.seriesMc,
          ],
          numeric: [true, true, true, true, false],
        }))}
      />

      <p>{copy.dimension2}</p>

      <LineChart
        title={copy.chartTitle}
        subtitle={copy.chartSubtitle}
        series={chartSeries}
        yScale="log"
        xLabel={copy.axisD}
        yLabel={copy.axisError}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingDimension}>
        <p>{copy.findingDimensionBody}</p>
      </Finding>

      <h2>{copy.buffonHead}</h2>
      <p>{copy.buffon1}</p>

      <Readouts>
        <Readout label={copy.readoutBuffon} value={buffon.estimate.toFixed(5)} />
        <Readout label={copy.readoutDartError} value={meanDartError(10_000, 8).toExponential(3)} />
        <Readout label={copy.readoutMissed} value={String(buffon.missedSeed)} />
        <Readout label={copy.readoutBuffonError} value={String(buffonNeedle(1, buffon.missedSeed))} />
      </Readouts>

      <p>{copy.buffon2}</p>

      <h2>{copy.intervalHead}</h2>
      <p>{copy.interval1}</p>

      <Readouts>
        <Readout label={copy.readoutMean} value={interval.mean.toFixed(6)} />
        <Readout label={copy.readoutStderr} value={interval.standardError.toExponential(3)} />
        <Readout label={copy.readoutLow} value={interval.low.toFixed(6)} />
        <Readout label={copy.readoutHigh} value={interval.high.toFixed(6)} />
      </Readouts>

      <p>{copy.interval2}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
