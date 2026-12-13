import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { varianceOnePass, varianceTwoPass, varianceWelford } from '../numerics/float'
import {
  ANSCOMBE,
  correlation,
  median,
  offsetSample,
  quantile,
  regression,
  summarise,
  trimmedMean,
} from '../numerics/statistics'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'negHead'
  | 'neg1'
  | 'neg2'
  | 'offsetLabel'
  | 'readoutNaive'
  | 'readoutTwoPass'
  | 'readoutWelford'
  | 'readoutSqrt'
  | 'neg3'
  | 'findingImpossible'
  | 'findingImpossibleBody'
  | 'errorTitle'
  | 'errorSubtitle'
  | 'axisOffset'
  | 'axisRelative'
  | 'seriesNaive'
  | 'seriesTwoPass'
  | 'seriesWelford'
  | 'findingWelford'
  | 'findingWelfordBody'
  | 'quantileHead'
  | 'quantile1'
  | 'quantileTable'
  | 'methodColumn'
  | 'q25Column'
  | 'q50Column'
  | 'q75Column'
  | 'quantile2'
  | 'findingQuantile'
  | 'findingQuantileBody'
  | 'meanHead'
  | 'mean1'
  | 'salaryTable'
  | 'statColumn'
  | 'withoutColumn'
  | 'withColumn'
  | 'mean2'
  | 'findingMean'
  | 'findingMeanBody'
  | 'trimTitle'
  | 'trimSubtitle'
  | 'axisTrim'
  | 'axisSalary'
  | 'seriesTrimmed'
  | 'seriesMedian'
  | 'anscombeHead'
  | 'anscombe1'
  | 'anscombeTable'
  | 'setColumn'
  | 'meanXColumn'
  | 'varYColumn'
  | 'corrColumn'
  | 'lineColumn'
  | 'anscombe2'
  | 'anscombeTitle'
  | 'anscombeSubtitle'
  | 'statMean'
  | 'axisX'
  | 'axisY'
  | 'findingFour'
  | 'findingFourBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'שונות היא סכום של ריבועים חלקי מספר. סכום של ריבועים אינו יכול להיות שלילי. הנוסחה שמופיעה כמעט בכל ספר לימוד מחזירה שונות שלילית על נתונים רגילים לחלוטין, והיא עדיין מופיעה שם.',
    intro2:
      'השיעור הזה הוא על ארבעה דברים שמחושבים לא נכון בשקט: שונות, אחוזון, ממוצע, וקורלציה. אף אחד מהם אינו בעיה של "דיוק" — בכל אחד מהם התוצאה היא מספר שנראה סביר ואינו התשובה.',
    negHead: 'השונות השלילית',
    neg1:
      'הנוסחה בת-המעבר-האחד היא Σx²/n − (Σx/n)². היא נכונה אלגברית ומחסלת את עצמה חשבונית: שני האיברים גדולים כמעט באותה מידה, וההפרש ביניהם — התשובה — קטן מהם בהרבה סדרי גודל. זו חיסור של שני מספרים כמעט שווים, שהוא הדבר היחיד שנקודה צפה באמת לא יודעת לעשות.',
    neg2:
      'הסרגל מזיז את כל הדגימה [4, 7, 13, 16] בקבוע. השונות האמיתית היא 22.5 ואינה משתנה — הזזת כל הנתונים באותו קבוע אינה משנה את פיזורם:',
    offsetLabel: 'ההזזה (10^k)',
    readoutNaive: 'מעבר אחד',
    readoutTwoPass: 'שני מעברים',
    readoutWelford: 'ולפורד',
    readoutSqrt: 'שורש התוצאה הנאיבית',
    neg3:
      'בהזזה 10⁹ התוצאה הנאיבית היא ‎−128 בדיוק. הערך האמיתי הוא 22.5. סטיית התקן, שהיא השורש, היא NaN — והיא תתפשט לכל מרווח סמך, לכל ציון תקן ולכל מבחן מובהקות שמחושב ממנה, במרחק כמה שלבים מהשורה שגרמה לזה.',
    findingImpossible: 'לא שגויה — בלתי אפשרית',
    findingImpossibleBody:
      'מדדתי לפני שכתבתי, והמדידה תיקנה אותי פעמיים. בהזזה 10⁹ הדגימה [1,2,3,4] מחזירה אפס בדיוק — שגוי, אך עדיין לא בלתי אפשרי. נדרשה הדגימה [4,7,13,16] כדי לקבל ‎−128. ההבדל חשוב: אפס הוא תשובה שאפשר לטעות ולהאמין לה, ושלילי הוא תשובה שאף בדיקה במורד הזרם לא יכולה להציל. ההבחנה הזאת היא כל ההבדל בין באג שנתפס לבאג שמתפרסם.',
    errorTitle: 'השגיאה היחסית מול גודל ההזזה',
    errorSubtitle:
      'שני הצירים לוגריתמיים. השגיאה של הנוסחה הנאיבית חוצה אחוז אחד סביב 10⁸ — שזה חותמת זמן יוניקס רגילה, קואורדינטת רשת רגילה, ומספר רגיל של אגורות בתקציב.',
    axisOffset: 'הזזה',
    axisRelative: 'שגיאה יחסית',
    seriesNaive: 'מעבר אחד',
    seriesTwoPass: 'שני מעברים',
    seriesWelford: 'ולפורד',
    findingWelford: 'גם ולפורד אינו חסין, וזה קורה מאוחר יותר ממה שחשבתי',
    findingWelfordBody:
      'כתבתי שב-10¹⁵ ולפורד כבר נשבר, ומדדתי: ב-10¹⁵ המרווח בין מספרים סמוכים הוא 0.125 וכל תשעת הערכים שורדים שלמים. ב-10¹⁶ המרווח הוא 2, ארבעה זוגות מתמזגים, והשונות יוצאת 16 במקום 6.67. ב-10¹⁸ כל הדגימה היא מספר אחד חוזר והשונות היא אפס מדויק. ולפורד חישב את שלושת המקרים נכון — הנתונים הושמדו לפני שהגיעו אליו.',
    quantileHead: 'איזה אחוזון?',
    quantile1:
      'אין הגדרה אחת לאחוזון. יש תשע בתקן של R, שתיים ב-Excel שחלוקות ביניהן, ועוד אחת ב-NumPy. על אותם נתונים הן נותנות מספרים שונים, והן כולן נכונות — כל אחת עונה על שאלה מעט אחרת על מה שבין שתי תצפיות.',
    quantileTable: 'אותם נתונים, ארבע הגדרות',
    methodColumn: 'שיטה',
    q25Column: 'רבעון ראשון',
    q50Column: 'חציון',
    q75Column: 'רבעון שלישי',
    quantile2:
      'החציון זהה בכולן, כי הוא נופל על תצפית. הרבעונים נבדלים. דוח שמצטט "הרבעון התחתון" בלי לומר איזו הגדרה הוא משתמש בה אינו ניתן לשחזור, גם כשהנתונים מצורפים אליו.',
    findingQuantile: 'ההגדרה היא חלק מהממשק',
    findingQuantileBody:
      'המודול דורש לקבל את שם השיטה במפורש ואין לו ברירת מחדל שקטה: ‎linear, exclusive, nearest, midpoint. הבחירה הזאת עולה למתקשר שורה אחת, וחוסכת ממנו את הגילוי שהמספר בדוח שלו השתנה כשספרייה התעדכנה.',
    meanHead: 'הממוצע והחציון',
    mean1:
      'עשר משכורות בין 31 ל-44 אלף, ואחת של 400. הממוצע והחציון עונים כאן על שתי שאלות שונות, ורק אחת מהן נשאלה.',
    salaryTable: 'עשר משכורות, ואז אחת עשרה',
    statColumn: 'מדד',
    withoutColumn: 'בלי המנהל',
    withColumn: 'עם המנהל',
    mean2:
      'הממוצע עלה מ-37.2 ל-70.18. החציון זז בצעד אחד, מ-37 ל-38.',
    findingMean: 'הממוצע אינו משכורת אפשרית',
    findingMeanBody:
      'כתבתי בתחילה "הממוצע זז בעשירית", כי זה מה שנשמע סביר מהוספת תצפית אחת מתוך אחת-עשרה. המדידה: 772 חלקי 11 הוא 70.18 — גבוה מכל משכורת בדגימה חוץ מאחת. הממוצע כאן אינו משכורת טיפוסית, והוא אפילו לא משכורת שמישהו מקבל.',
    trimTitle: 'ממוצע גזום מול שיעור הגזימה',
    trimSubtitle:
      'החציון כקו ייחוס. העשירון הראשון עושה את כל העבודה — כי הוא העשירון שמסיר את החריג.',
    axisTrim: 'שיעור הגזימה',
    axisSalary: 'אלפי ש״ח',
    seriesTrimmed: 'ממוצע גזום',
    seriesMedian: 'חציון',
    anscombeHead: 'ארבע קבוצות שמסכימות על הכול',
    anscombe1:
      'הרביעייה של אנסקומב משנת 1973 היא ארבע קבוצות נתונים שמסכימות על הממוצע, על השונות, על הקורלציה ועל קו הרגרסיה — עד שתי ספרות. הן אינן דומות זו לזו בשום צורה.',
    anscombeTable: 'הסיכום המספרי של ארבע הקבוצות',
    setColumn: 'קבוצה',
    meanXColumn: 'ממוצע x',
    varYColumn: 'שונות y',
    corrColumn: 'קורלציה',
    lineColumn: 'הקו',
    anscombe2:
      'אותן ארבע קבוצות, מצוירות. זה כל הטיעון בעד לצייר את הנתונים לפני שמסכמים אותם — ואחרי.',
    anscombeTitle: 'הרביעייה של אנסקומב',
    anscombeSubtitle:
      'ארבע קבוצות עם אותו ממוצע, אותה שונות, אותה קורלציה ואותו קו רגרסיה. הנקודות מחוברות לפי סדר x כדי שהצורה תיקרא: II היא פרבולה, III היא קו עם חריג אחד, IV היא עמודה אחת ונקודה.',
    axisX: 'x',
    axisY: 'y',
    statMean: 'ממוצע',
    findingFour: 'קבוצה IV: הקו נשען על נקודה אחת, ובכל זאת חוזר מספר',
    findingFourBody:
      'ציפיתי שבלי הנקודה החריגה אי אפשר יהיה לחשב את הקו — לכל שאר הנקודות אותו x, ולכן השיפוע מתחלק באפס. מדדתי, והמצב גרוע יותר: שיטת הריבועים הפחותים מחזירה שיפוע של 4.2·10¹³ וחיתוך של ‎−3.3·10¹⁴, ושני המספרים האבסורדיים האלה הם תשובה נכונה. עם ערך x אחד, כל ישר שעובר ב-(8, ממוצע y) מתאים באותה מידה; הפותר בחר אחד מתוך אינסוף, והזוג שבחר מנבא 7 ב-x=8, וזה מדויק. שום דבר בערך המוחזר אינו מסגיר שהשיפוע חסר משמעות. זה לא קריסה ולא NaN — זו תשובה אמינה למראה לשאלה שאין לה תשובה יחידה.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'ארבעת המקרים כאן חולקים מבנה אחד: התוצאה סבירה למראה, היא עוברת כל בדיקת שפיות שמסתכלת על הסוג ולא על הערך, והיא שגויה. הנוסחה בת-המעבר-האחד חוסכת מעבר אחד על הנתונים ועולה בכל הספרות; ההגדרה הסמויה של אחוזון חוסכת פרמטר ועולה בשחזור; הממוצע חוסך הסבר ועולה במשמעות. בכל אחד מהם התיקון עולה שורה, ואי-התיקון לא עולה דבר עד הרגע שבו הוא עולה הכול.',
  },
  en: {
    intro1:
      'A variance is a sum of squares divided by a count. A sum of squares cannot be negative. The formula that appears in almost every textbook returns a negative variance on entirely ordinary data, and it is still there.',
    intro2:
      'This lesson is about four things that are quietly computed wrong: a variance, a quantile, a mean, and a correlation. None of them is a question of "precision" — in every one the result is a plausible-looking number that is not the answer.',
    negHead: 'The negative variance',
    neg1:
      'The one-pass formula is Σx²/n − (Σx/n)². It is algebraically correct and arithmetically self-destructive: the two terms are almost the same size, and their difference — the answer — is smaller than either by many orders of magnitude. That is a subtraction of two nearly equal numbers, which is the one thing floating point genuinely cannot do.',
    neg2:
      'The slider shifts the whole sample [4, 7, 13, 16] by a constant. The true variance is 22.5 and does not change — moving every value by the same amount does not change their spread:',
    offsetLabel: 'The offset (10^k)',
    readoutNaive: 'One pass',
    readoutTwoPass: 'Two passes',
    readoutWelford: 'Welford',
    readoutSqrt: 'Square root of the naive result',
    neg3:
      'At an offset of 1e9 the naive result is exactly −128. The true value is 22.5. The standard deviation, being the square root, is NaN — and it will propagate into every confidence interval, every z-score and every significance test computed from it, several steps away from the line that caused it.',
    findingImpossible: 'Not wrong — impossible',
    findingImpossibleBody:
      'I measured before writing, and the measurement corrected me twice. At an offset of 1e9 the sample [1,2,3,4] returns exactly zero — wrong, but not yet impossible. It took [4,7,13,16] to get −128. The difference matters: zero is an answer one can mistakenly believe, and a negative is an answer no check downstream can rescue. That distinction is the whole difference between a bug that gets caught and a bug that gets published.',
    errorTitle: 'Relative error against the size of the offset',
    errorSubtitle:
      'Both axes logarithmic. The naive formula crosses one per cent of error around 1e8 — which is an ordinary Unix timestamp, an ordinary grid easting, and an ordinary number of pennies in a budget.',
    axisOffset: 'Offset',
    axisRelative: 'Relative error',
    seriesNaive: 'One pass',
    seriesTwoPass: 'Two passes',
    seriesWelford: 'Welford',
    findingWelford: 'Welford is not immune either, and it happens later than I thought',
    findingWelfordBody:
      'I wrote that Welford breaks down at 1e15, and then measured it: at 1e15 the spacing between neighbouring doubles is 0.125 and all nine values survive intact. At 1e16 the spacing is 2, four pairs of values merge, and the variance comes out 16 instead of 6.67. At 1e18 the whole sample is one repeated number and the variance is exactly zero. Welford computed all three correctly — the data was destroyed before it arrived.',
    quantileHead: 'Which quantile?',
    quantile1:
      'There is no single definition of a quantile. R has nine, Excel has two that disagree with each other, and NumPy adds another. On the same data they give different numbers, and all of them are correct — each answers a slightly different question about what lies between two observations.',
    quantileTable: 'The same data, four definitions',
    methodColumn: 'Method',
    q25Column: 'First quartile',
    q50Column: 'Median',
    q75Column: 'Third quartile',
    quantile2:
      'The median agrees across all of them, because it lands on an observation. The quartiles do not. A report quoting "the lower quartile" without naming its definition is not reproducible, even with the data attached.',
    findingQuantile: 'The definition is part of the interface',
    findingQuantileBody:
      'The module requires the method by name and has no quiet default: linear, exclusive, nearest, midpoint. That choice costs the caller one line, and saves them from discovering that the number in their report changed when a library was updated.',
    meanHead: 'The mean against the median',
    mean1:
      'Ten salaries between 31 and 44 thousand, and one of 400. The mean and the median answer two different questions here, and only one of them was asked.',
    salaryTable: 'Ten salaries, and then eleven',
    statColumn: 'Statistic',
    withoutColumn: 'Without the boss',
    withColumn: 'With the boss',
    mean2: 'The mean went from 37.2 to 70.18. The median moved one step, from 37 to 38.',
    findingMean: 'The mean is not a salary anybody earns',
    findingMeanBody:
      'I first wrote "the mean moves by a tenth", because that is what adding one observation in eleven sounds like it should do. Measured: 772 divided by 11 is 70.18 — higher than every salary in the sample but one. The mean here is not a typical salary, and it is not even a possible one.',
    trimTitle: 'The trimmed mean against the trimming fraction',
    trimSubtitle:
      'The median as a reference line. The first tenth does all the work — because it is the tenth that drops the outlier.',
    axisTrim: 'Trimming fraction',
    axisSalary: 'Thousands',
    seriesTrimmed: 'Trimmed mean',
    seriesMedian: 'Median',
    anscombeHead: 'Four sets that agree about everything',
    anscombe1:
      "Anscombe's quartet, from 1973, is four datasets that agree on the mean, the variance, the correlation and the regression line — to two decimal places. They are not alike in any way.",
    anscombeTable: 'The numerical summary of all four',
    setColumn: 'Set',
    meanXColumn: 'Mean x',
    varYColumn: 'Variance y',
    corrColumn: 'Correlation',
    lineColumn: 'The line',
    anscombe2:
      'The same four sets, drawn. This is the entire argument for plotting the data before summarising it — and after.',
    anscombeTitle: "Anscombe's quartet",
    anscombeSubtitle:
      'Four sets with the same mean, variance, correlation and regression line. The points are joined in x order so the shape reads: II is a parabola, III is a clean line with one outlier, IV is one column and a point.',
    axisX: 'x',
    axisY: 'y',
    statMean: 'Mean',
    findingFour: 'Set IV: the line rests on one point, and still returns a number',
    findingFourBody:
      'I expected that without the outlier the line could not be computed at all — every remaining x is 8, so the slope divides by a zero spread. Measured, it is worse: least squares returns a slope of 4.2e13 and an intercept of −3.3e14, and those two absurd numbers are a correct answer. With one distinct x, every line through (8, mean y) fits equally well; the solver picked one of the infinitely many, and the pair it picked predicts 7 at x = 8, which is right. Nothing in the return value says the slope is meaningless. Not a crash and not a NaN — a plausible-looking answer to a question with no unique answer.',
    closeHead: 'What to take from this',
    close1:
      'The four cases here share one shape: the result looks plausible, it passes every sanity check that inspects the type rather than the value, and it is wrong. The one-pass formula saves one pass over the data and costs every digit; the implicit quantile definition saves a parameter and costs reproducibility; the mean saves an explanation and costs the meaning. In each of them the fix costs a line, and not fixing it costs nothing at all until the moment it costs everything.',
  },
}

const SPREAD = [4, 7, 13, 16]
const NINE = [1, 2, 3, 4, 5, 6, 7, 8, 9]
const SALARIES = [31, 33, 34, 35, 36, 38, 39, 40, 42, 44]
const OFFSETS = [1e2, 1e4, 1e6, 1e8, 1e10, 1e12]
const TRIM_FRACTIONS = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4]
const QUANTILE_METHODS = ['linear', 'exclusive', 'nearest', 'midpoint'] as const
const TWENTY = Array.from({ length: 20 }, (_, i) => (i + 1) * 5)

export default function StatisticsLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [exponent, setExponent] = useState(9)

  const offset = 10 ** exponent
  const shifted = useMemo(() => offsetSample(offset, SPREAD), [offset])
  const naive = varianceOnePass(shifted)

  const errorSeries: Series[] = useMemo(() => {
    const exact = varianceWelford(NINE)
    const of = (f: (values: readonly number[]) => number): { x: number; y: number }[] =>
      OFFSETS.map((at) => {
        const error = Math.abs(f(offsetSample(at, NINE)) - exact) / exact
        // A relative error of exactly zero has no place on a log axis and inventing a floor for it
        // would be inventing data. NaN leaves a gap, which the chart already knows how to draw.
        return { x: at, y: error === 0 ? Number.NaN : error }
      })
    return [
      { name: copy.seriesNaive, slot: 0, points: of(varianceOnePass) },
      { name: copy.seriesTwoPass, slot: 1, points: of(varianceTwoPass) },
      { name: copy.seriesWelford, slot: 2, points: of(varianceWelford) },
    ]
  }, [copy])

  const withBoss = useMemo(() => [...SALARIES, 400], [])

  const trimSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesTrimmed,
        slot: 0,
        points: TRIM_FRACTIONS.map((fraction) => ({
          x: fraction,
          y: trimmedMean(withBoss, fraction),
        })),
      },
      {
        name: copy.seriesMedian,
        slot: 7,
        reference: true,
        points: [
          { x: 0, y: median(withBoss) },
          { x: 0.4, y: median(withBoss) },
        ],
      },
    ],
    [copy, withBoss],
  )

  const anscombeSeries: Series[] = useMemo(
    () =>
      ANSCOMBE.map((set, index) => ({
        name: set.name,
        slot: index,
        // Joined in x order rather than scattered: the shared chart draws lines, and adding a
        // scatter mode to a component twenty-two lessons depend on, for one figure, is the wrong
        // trade. In x order the shape still reads — II is visibly a parabola, III is a line with
        // one spike, and IV becomes a vertical bar and a spur, which is exactly what it is.
        points: set.xs
          .map((x, i) => ({ x, y: set.ys[i]! }))
          .sort((a, b) => a.x - b.x || a.y - b.y),
      })),
    [],
  )

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.negHead}</h2>
      <p>{copy.neg1}</p>
      <p>{copy.neg2}</p>

      <Controls>
        <Slider
          label={copy.offsetLabel}
          value={exponent}
          min={0}
          max={12}
          onChange={setExponent}
          display={`10^${exponent}`}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutNaive} value={formatValue(naive, 6, locale)} />
        <Readout label={copy.readoutTwoPass} value={formatValue(varianceTwoPass(shifted), 6, locale)} />
        <Readout label={copy.readoutWelford} value={formatValue(varianceWelford(shifted), 6, locale)} />
        <Readout
          label={copy.readoutSqrt}
          value={Number.isNaN(Math.sqrt(naive)) ? 'NaN' : formatValue(Math.sqrt(naive), 6, locale)}
        />
      </Readouts>

      <p>{copy.neg3}</p>

      <Finding title={copy.findingImpossible}>
        <p>{copy.findingImpossibleBody}</p>
        <p>
          <Mono>{`varianceOnePass(offsetSample(1e9, [4,7,13,16])) = ${varianceOnePass(
            offsetSample(1e9, SPREAD),
          )}`}</Mono>
          <br />
          <Mono>{`varianceOnePass(offsetSample(1e9, [1,2,3,4]))  = ${varianceOnePass(
            offsetSample(1e9, [1, 2, 3, 4]),
          )}`}</Mono>
        </p>
      </Finding>

      <LineChart
        title={copy.errorTitle}
        subtitle={copy.errorSubtitle}
        series={errorSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisOffset}
        yLabel={copy.axisRelative}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingWelford}>
        <p>{copy.findingWelfordBody}</p>
        <p>
          <Mono>{`1e15: ${new Set(offsetSample(1e15, NINE)).size} distinct, variance ${formatValue(
            varianceWelford(offsetSample(1e15, NINE)),
            4,
            'en',
          )}`}</Mono>
          <br />
          <Mono>{`1e16: ${new Set(offsetSample(1e16, NINE)).size} distinct, variance ${formatValue(
            varianceWelford(offsetSample(1e16, NINE)),
            4,
            'en',
          )}`}</Mono>
          <br />
          <Mono>{`1e18: ${new Set(offsetSample(1e18, NINE)).size} distinct, variance ${formatValue(
            varianceWelford(offsetSample(1e18, NINE)),
            4,
            'en',
          )}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.quantileHead}</h2>
      <p>{copy.quantile1}</p>

      <DataTable
        caption={copy.quantileTable}
        head={[copy.methodColumn, copy.q25Column, copy.q50Column, copy.q75Column]}
        rows={QUANTILE_METHODS.map((method) => ({
          key: method,
          cells: [
            method,
            formatValue(quantile(TWENTY, 0.25, method), 4, locale),
            formatValue(quantile(TWENTY, 0.5, method), 4, locale),
            formatValue(quantile(TWENTY, 0.75, method), 4, locale),
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <p>{copy.quantile2}</p>

      <Finding title={copy.findingQuantile}>
        <p>{copy.findingQuantileBody}</p>
      </Finding>

      <h2>{copy.meanHead}</h2>
      <p>{copy.mean1}</p>

      <DataTable
        caption={copy.salaryTable}
        head={[copy.statColumn, copy.withoutColumn, copy.withColumn]}
        rows={[
          {
            key: 'mean',
            cells: [
              copy.statMean,
              formatValue(summarise(SALARIES).mean, 4, locale),
              formatValue(summarise(withBoss).mean, 4, locale),
            ],
            numeric: [false, true, true],
          },
          {
            key: 'median',
            cells: [
              copy.seriesMedian,
              formatValue(median(SALARIES), 4, locale),
              formatValue(median(withBoss), 4, locale),
            ],
            numeric: [false, true, true],
          },
          {
            key: 'trimmed',
            cells: [
              copy.seriesTrimmed,
              formatValue(trimmedMean(SALARIES, 0.2), 5, locale),
              formatValue(trimmedMean(withBoss, 0.2), 5, locale),
            ],
            numeric: [false, true, true],
          },
        ]}
      />

      <p>{copy.mean2}</p>

      <Finding title={copy.findingMean}>
        <p>{copy.findingMeanBody}</p>
      </Finding>

      <LineChart
        title={copy.trimTitle}
        subtitle={copy.trimSubtitle}
        series={trimSeries}
        xLabel={copy.axisTrim}
        yLabel={copy.axisSalary}
        locale={locale}
        labels={labels}
      />

      <h2>{copy.anscombeHead}</h2>
      <p>{copy.anscombe1}</p>

      <DataTable
        caption={copy.anscombeTable}
        head={[copy.setColumn, copy.meanXColumn, copy.varYColumn, copy.corrColumn, copy.lineColumn]}
        rows={ANSCOMBE.map((set) => {
          const line = regression(set.xs, set.ys)
          return {
            key: set.name,
            cells: [
              set.name,
              formatValue(summarise(set.xs).mean, 4, locale),
              formatValue(summarise(set.ys).sampleVariance, 4, locale),
              formatValue(correlation(set.xs, set.ys), 4, locale),
              `y = ${formatValue(line.slope, 3, locale)}x + ${formatValue(line.intercept, 3, locale)}`,
            ],
            numeric: [false, true, true, true, false],
          }
        })}
      />

      <p>{copy.anscombe2}</p>

      <LineChart
        title={copy.anscombeTitle}
        subtitle={copy.anscombeSubtitle}
        series={anscombeSeries}
        xLabel={copy.axisX}
        yLabel={copy.axisY}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingFour}>
        <p>{copy.findingFourBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
