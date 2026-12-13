import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { useChartLabels } from '../charts/useChartLabels'
import {
  compareByOrdering,
  compareBySubtraction,
  isSorted,
  isStable,
  log2Factorial,
  mergeSortComparisons,
  orderingFailures,
  quickselect,
  quickselectLastPivot,
  selectBySorting,
  sortDefault,
  sortRecords,
  sortWith,
} from '../numerics/sorting'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'defaultHead'
  | 'default1'
  | 'defaultTable'
  | 'inputColumn'
  | 'defaultColumn'
  | 'comparatorColumn'
  | 'default2'
  | 'findingSpec'
  | 'findingSpecBody'
  | 'nanHead'
  | 'nan1'
  | 'nan2'
  | 'readoutRaw'
  | 'readoutSubtraction'
  | 'readoutOrdering'
  | 'readoutChecked'
  | 'findingGuard'
  | 'findingGuardBody'
  | 'nan3'
  | 'failuresTable'
  | 'propertyColumn'
  | 'countColumn'
  | 'antisymmetry'
  | 'transitivity'
  | 'totality'
  | 'findingNoTotal'
  | 'findingNoTotalBody'
  | 'stableHead'
  | 'stable1'
  | 'stableTable'
  | 'tagColumn'
  | 'keyColumn'
  | 'positionColumn'
  | 'selectHead'
  | 'select1'
  | 'sizeLabel'
  | 'readoutSelect'
  | 'readoutSort'
  | 'readoutRatio'
  | 'readoutValue'
  | 'select2'
  | 'chartTitle'
  | 'chartSubtitle'
  | 'axisSize'
  | 'axisComparisons'
  | 'seriesSelect'
  | 'seriesSort'
  | 'seriesPivot'
  | 'findingPivot'
  | 'findingPivotBody'
  | 'boundHead'
  | 'bound1'
  | 'boundTable'
  | 'shapeColumn'
  | 'usedColumn'
  | 'ratioColumn'
  | 'bound2'
  | 'findingBound'
  | 'findingBoundBody'
  | 'closeHead'
  | 'close1'
  | 'ascending'
  | 'identical'
  | 'structured'
  | 'pseudorandom'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'בכל שאר השיעורים כאן נמדדת תשובה מול תשובה נכונה. כאן אין מה למדוד: מיון מחזיר *סדר*, ואם הסדר שגוי אין ערך להשוות אליו. התקינות כולה יושבת בפונקציית ההשוואה, והיא טענה על שלוש תכונות — אנטי־סימטריה, טרנזיטיביות ושלמות. אם אחת מהן נשברת, שום דבר לא מדווח על כך.',
    intro2:
      'שלושת הכישלונות כאן: ברירת המחדל של השפה שממיינת מספרים כטקסט, NaN שאין לו מקום בשום סדר, וחיפוש חציון שעושה פי שלושה עבודה מהנדרש. הראשון מתועד בתקן, השני בלתי ניתן לתיקון בפונקציית ההשוואה, והשלישי הוא השאלה מתי כדאי בכלל להחליף אלגוריתם.',
    defaultHead: 'ברירת המחדל ממיינת מספרים כטקסט',
    default1:
      'ECMA-262 קובע שפונקציית ההשוואה המשתמעת ממירה כל איבר ל-String ומשווה יחידות קוד. זו לא תקלה במנוע — זה מה שכתוב בתקן, וזה הופך את הפעולה הנפוצה ביותר בשפה, על מספרים, בלי ארגומנט, לסדר כמעט נכון:',
    defaultTable: 'אותו מערך, שתי השוואות',
    inputColumn: 'הקלט',
    defaultColumn: 'sort() בלי ארגומנט',
    comparatorColumn: 'עם פונקציית השוואה',
    default2:
      'השורה השלישית היא הגרועה: המינוס הוא תו, ולכן ‎−10 מגיע לפני ‎−2. התוצאה נראית ממוינת בשורות הראשונות, וזה בדיוק מה שמאפשר לה לעבור בדיקה חזותית.',
    findingSpec: 'תשובה כמעט נכונה גרועה מתשובה שגויה',
    findingSpecBody:
      'אילו ‎sort()‎ היה מחזיר את הקלט כפי שהוא, כל קורא היה שם לב. במקום זה הוא מחזיר ‎[1, 10, 5, 50]‎ — שלושה מתוך ארבעה במקום הנכון. בטבלה של מאה מחירים השגיאה מתחבאת לגמרי, והדרך היחידה לגלות אותה היא לדעת מראש שהיא שם.',
    nanHead: 'NaN, שאין לו מקום בשום סדר',
    nan1:
      'כתבתי את ‎compareByOrdering‎ — שלוש השוואות במקום חיסור — מתוך הנחה שהחיסור ‎a - b‎ מאבד דיוק במספרים גדולים ונמחק במספרים זעירים. מדדתי, ושתי ההנחות שגויות בשפה הזאת: 2⁵³ ו-2⁵³+1 הם *אותו* double, ולכן "שווים" היא התשובה הנכונה; וחיסור של שני תת־נורמליים ב-10⁻³²⁰ מדויק לחלוטין. אפילו ‎Infinity − Infinity = NaN‎ נופל על התשובה הנכונה, כי שני אינסופים אכן שווים.',
    nan2:
      'מה שבאמת שובר את שתיהן הוא NaN, ובדיוק באותו אופן: NaN אינו ניתן להשוואה מול אף ערך, כולל עצמו. אין סדר מלא על ה-doubles שכוללים אותו, ומיון הוא בקשה לסדר כזה:',
    readoutRaw: 'הקלט',
    readoutSubtraction: 'ממוין בחיסור',
    readoutOrdering: 'ממוין בהשוואות',
    readoutChecked: 'isSorted על הפלט',
    findingGuard: 'הבדיקה שהייתה תופסת את זה מתעוורת מאותו NaN',
    findingGuardBody:
      'זו התגלית של הפרק. ‎isSorted‎ משווה זוגות סמוכים, כל השוואה מול NaN מחזירה 0, ו-0 פירושו "בסדר" — כך ש-‎[5, NaN, 1]‎ עובר את הבדיקה ו-‎[5, 1]‎ נכשל בה. המשמר והבאג חולקים את אותה נקודה עיוורת, וזו הסיבה שבדיקת "האם המערך ממוין" אינה מגנה כאן על כלום.',
    nan3:
      'והפלט אינו אקראי — הוא ממוין חלקית: אחד־עשר מתוך ארבעה־עשר במקום, שני ה-NaN באמצע, ו-10 ו-11 תקועים מאחוריהם. חיפוש בינארי על מערך כזה ייכשל בשקט.',
    failuresTable: 'מה בדיוק נשבר, בספירה',
    propertyColumn: 'התכונה',
    countColumn: 'הפרות',
    antisymmetry: 'אנטי־סימטריה',
    transitivity: 'טרנזיטיביות',
    totality: 'שלמות',
    findingNoTotal: 'שתי פונקציות ההשוואה נכשלות זהה, ולכן אחת מהן מיותרת',
    findingNoTotalBody:
      'המסקנה הכנה: שלוש ההשוואות אינן קונות דבר מול החיסור, כי הבעיה אינה אריתמטית. התרופה היחידה היא להוציא את ה-NaN לפני המיון או להחליט במפורש איפה הוא יושב — לא לכתוב פונקציית השוואה זהירה יותר. והמקור הנפוץ ל-NaN אינו חישוב אלא שדה חסר: ‎a.score - b.score‎ כשאחד משני הציונים חסר.',
    stableHead: 'יציבות, שהשפה הבטיחה רק ב-2019',
    stable1:
      'מיון יציב משאיר מפתחות שווים בסדר הקלט. ‎Array.prototype.sort‎ חויב להיות יציב רק ב-ES2019; לפני כן V8 השתמש ב-quicksort לא יציב מעל עשרה איברים, כך שאותו קוד החזיר תשובה אחת למערך קצר ואחרת לארוך. קוד שנכתב מול ההתנהגות הישנה עדיין רץ, וקוד שנכתב מול החדשה אינו מצהיר שהוא תלוי בה.',
    stableTable: 'אותם מפתחות, אחרי מיון לפי המפתח בלבד',
    tagColumn: 'זהות',
    keyColumn: 'מפתח',
    positionColumn: 'מיקום בקלט',
    selectHead: 'חציון בלי מיון',
    select1:
      'חציון הוא שאלה על איבר אחד, ומיון עונה על השאלה עבור כל האיברים. quickselect מחלק ונכנס לצד אחד בלבד — O(n) בתוחלת מול O(n log n). ההפרש הנמדד קטן מההפרש האסימפטוטי, וזה החלק המעניין:',
    sizeLabel: 'מספר הערכים',
    readoutSelect: 'quickselect',
    readoutSort: 'דרך מיון',
    readoutRatio: 'היחס',
    readoutValue: 'החציון',
    select2:
      'ב-10,001 ערכים: 43,345 השוואות מול 119,147 — פי 2.75. log₂ של 10,001 הוא 13.3, כך שרוב היתרון האסימפטוטי נאכל על ידי הקבועים. 2.75 הוא המספר הכן.',
    chartTitle: 'השוואות מול גודל הקלט',
    chartSubtitle:
      'שני הצירים לוגריתמיים. quickselect עם ציר במרכז גדל ליניארית; מיון מלא גדל כ-n log n; ו-quickselect עם ציר אחרון על קלט *ממוין* גדל ריבועית — זה אותו אלגוריתם, בהבדל של שורה אחת.',
    axisSize: 'מספר הערכים',
    axisComparisons: 'השוואות',
    seriesSelect: 'quickselect, ציר אמצעי',
    seriesSort: 'מיון מלא',
    seriesPivot: 'ציר אחרון, קלט ממוין',
    findingPivot: 'הקלט הגרוע ביותר הוא הקלט הנפוץ ביותר',
    findingPivotBody:
      'מערך ממוין אינו קלט עוין, הוא *הקלט*. בחירת האיבר האחרון כציר — הגרסה שברוב ספרי הלימוד — עולה 1,499,500 השוואות על 2,000 ערכים ממוינים, שהם שלושה רבעים מ-n²/2. בחירת האיבר האמצעי עולה 3,995, שהם פי שניים מ-n. פי 375, בהבדל של שורה אחת במימוש.',
    boundHead: 'מה שמיון השוואות לא יכול לעבור',
    bound1:
      'יש ‎n!‎ סדרים אפשריים וכל השוואה מחזירה ביט אחד, ולכן דרושות לפחות log₂(n!) השוואות. לאלף ערכים זה 8,529. כתבתי בדיקה שטוענת שמיון מיזוג נוחת מעט מעל המספר הזה, והמדידה הכריחה אותי לשכתב אותה:',
    boundTable: 'מיון מיזוג על אלף ערכים, לפי צורת הקלט',
    shapeColumn: 'צורת הקלט',
    usedColumn: 'השוואות',
    ratioColumn: 'יחס לחסם',
    bound2:
      'שלושה מתוך הארבעה האלה *מתחת* לחסם, ומתוך שש צורות הקלט שנמדדו — ארבע. מערך ממוין עולה 4,932 השוואות, וכך גם אלף ערכים זהים, כי המיזוגים לעולם אינם משתלבים.',
    findingBound: 'חסם תחתון על המקרה הגרוע אינו חסם על הקלט שלפניך',
    findingBoundBody:
      'אין כאן הפרה. החסם אומר שלכל מיון השוואות *קיים* קלט שדורש log₂(n!) השוואות; הוא אינו אומר דבר על קלט מסוים. להצטט אותו כאילו הוא אומר זאת — זה האופן שבו מיון O(n log n) נחשד בכך שהוא איטי על נתונים כמעט מסודרים, כשלמעשה הוא עושה בדיוק 58% מהעבודה שהחסם מרשה לו.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'פונקציית השוואה היא טענה, לא העדפה. ברירת המחדל בשפה אינה מספרית וזה מתועד; NaN אינו ניתן לסידור ואת זה שום פונקציית השוואה לא תתקן; והבדיקה "האם הפלט ממוין" אינה תקפה כשהקלט מכיל ערך שאינו ניתן להשוואה. אשר לביצועים: הבחירה בין quickselect למיון שווה פי 2.75, והבחירה בין ציר אמצעי לציר אחרון שווה פי 375 — כלומר השורה שחשובה אינה זו שרוב הדיונים עוסקים בה.',
    ascending: 'ממוין',
    identical: 'אלף ערכים זהים',
    structured: 'תמורה מבנית',
    pseudorandom: 'פסאודו־אקראי',
  },
  en: {
    intro1:
      'Every other lesson here measures an answer against a correct answer. Here there is nothing to measure: a sort returns an *order*, and if the order is wrong there is no value to compare it with. All the correctness lives in the comparator, which is a claim about three properties — antisymmetry, transitivity and totality. Break one and nothing reports it.',
    intro2:
      'The three failures: the language’s default comparator, which sorts numbers as text; NaN, which has no place in any order; and finding a median by doing three times the necessary work. The first is specified, the second cannot be fixed in a comparator, and the third is the question of when changing algorithm is worth it at all.',
    defaultHead: 'The default comparator sorts numbers as text',
    default1:
      'ECMA-262 says the implicit comparator converts each element with String and compares code units. This is not an engine bug — it is what the standard says, and it turns the most common operation in the language, applied to numbers, with no argument, into an order that is almost right:',
    defaultTable: 'The same array, two comparisons',
    inputColumn: 'Input',
    defaultColumn: 'sort() with no argument',
    comparatorColumn: 'With a comparator',
    default2:
      'The third row is the worst: the minus is a character, so −10 comes before −2. The output looks sorted in its first rows, which is exactly what lets it survive a visual check.',
    findingSpec: 'An almost-right answer is worse than a wrong one',
    findingSpecBody:
      'If sort() returned the input untouched, every reader would notice. Instead it returns [1, 10, 5, 50] — three of four in the right place. In a table of a hundred prices the error disappears entirely, and the only way to find it is to know in advance that it is there.',
    nanHead: 'NaN, which has no place in any order',
    nan1:
      'I wrote compareByOrdering — three comparisons instead of a subtraction — assuming that a - b loses precision at large magnitudes and vanishes at tiny ones. Measured, both assumptions are false in this language: 2^53 and 2^53 + 1 are the *same* double, so "equal" is the correct answer; and a subtraction of two subnormals at 1e-320 is exact. Even Infinity − Infinity = NaN lands on the right answer, because two infinities really are equal.',
    nan2:
      'What breaks both of them is NaN, and in precisely the same way: NaN is unordered against every value including itself. There is no total order on the doubles that contain it, and a sort is a request for one:',
    readoutRaw: 'Input',
    readoutSubtraction: 'Sorted by subtraction',
    readoutOrdering: 'Sorted by comparisons',
    readoutChecked: 'isSorted on the output',
    findingGuard: 'The check that would catch it is blinded by the same NaN',
    findingGuardBody:
      'This is the section’s finding. isSorted compares adjacent pairs, every comparison against a NaN returns 0, and 0 means "in order" — so [5, NaN, 1] passes the check and [5, 1] fails it. The guard and the bug share a blind spot, which is why "is the array sorted" protects nothing here.',
    nan3:
      'And the output is not random — it is partially sorted: eleven of fourteen in place, the two NaNs in the middle, and 10 and 11 stranded behind them. A binary search over that array fails silently.',
    failuresTable: 'What exactly broke, counted',
    propertyColumn: 'Property',
    countColumn: 'Violations',
    antisymmetry: 'Antisymmetry',
    transitivity: 'Transitivity',
    totality: 'Totality',
    findingNoTotal: 'Both comparators fail identically, so one of them is pointless',
    findingNoTotalBody:
      'The honest conclusion: three comparisons buy nothing over a subtraction, because the problem is not arithmetic. The only cure is to remove the NaN before sorting or decide explicitly where it sits — not to write a more careful comparator. And the common source of the NaN is not a computation but a missing field: a.score - b.score with one of the two scores missing.',
    stableHead: 'Stability, which the language only promised in 2019',
    stable1:
      'A stable sort leaves equal keys in input order. Array.prototype.sort was only required to be stable in ES2019; before that V8 used an unstable quicksort above ten elements, so the same code gave one answer for a short array and another for a long one. Code written against the old behaviour is still running, and code written against the new one does not declare that it depends on it.',
    stableTable: 'The same keys, after sorting on the key alone',
    tagColumn: 'Tag',
    keyColumn: 'Key',
    positionColumn: 'Input position',
    selectHead: 'A median without a sort',
    select1:
      'A median is a question about one element, and a sort answers it for every element. Quickselect partitions and descends into one side only — O(n) expected against O(n log n). The measured gap is smaller than the asymptotic one, which is the interesting part:',
    sizeLabel: 'Number of values',
    readoutSelect: 'quickselect',
    readoutSort: 'Via a sort',
    readoutRatio: 'Ratio',
    readoutValue: 'The median',
    select2:
      'At 10,001 values: 43,345 comparisons against 119,147 — a factor of 2.75. log₂ of 10,001 is 13.3, so the constants eat most of the asymptotic advantage. 2.75 is the honest number.',
    chartTitle: 'Comparisons against input size',
    chartSubtitle:
      'Both axes logarithmic. Quickselect with a middle pivot grows linearly; a full sort grows as n log n; and quickselect with a last pivot on *sorted* input grows quadratically — the same algorithm, one line apart.',
    axisSize: 'Number of values',
    axisComparisons: 'Comparisons',
    seriesSelect: 'quickselect, middle pivot',
    seriesSort: 'Full sort',
    seriesPivot: 'Last pivot, sorted input',
    findingPivot: 'The worst input is the commonest input',
    findingPivotBody:
      'A sorted array is not an adversarial input, it is *the* input. Taking the last element as the pivot — the version in most textbooks — costs 1,499,500 comparisons on 2,000 sorted values, three quarters of n²/2. Taking the middle element costs 3,995, which is twice n. A factor of 375, one line apart in the implementation.',
    boundHead: 'What a comparison sort cannot beat',
    bound1:
      'There are n! possible orders and each comparison returns one bit, so at least log₂(n!) comparisons are needed. For a thousand values that is 8,529. I wrote a test asserting that a merge sort lands just above it, and the measurement forced me to rewrite it:',
    boundTable: 'Merge sort on a thousand values, by the shape of the input',
    shapeColumn: 'Input shape',
    usedColumn: 'Comparisons',
    ratioColumn: 'Ratio to the bound',
    bound2:
      'Three of these four are *below* the bound, and of the six input shapes measured, four are. A sorted array costs 4,932 comparisons, and so do a thousand identical values, because the merges never interleave.',
    findingBound: 'A lower bound on the worst case is not a bound on the case in front of you',
    findingBoundBody:
      'There is no violation here. The bound says that for every comparison sort there *exists* an input requiring log₂(n!) comparisons; it says nothing about any particular input. Quoting it as though it did is how an O(n log n) sort gets suspected of being slow on nearly ordered data, when it is in fact doing 58% of the work the bound permits.',
    closeHead: 'What to take from this',
    close1:
      'A comparator is a claim, not a preference. The language’s default is not numeric and that is documented; NaN is unorderable and no comparator fixes it; and "is the output sorted" is not a valid check when the input holds a value that cannot be compared. On performance: choosing quickselect over a sort is worth a factor of 2.75, and choosing a middle pivot over a last pivot is worth a factor of 375 — so the line that matters is not the one most discussions are about.',
    ascending: 'Sorted',
    identical: 'A thousand identical values',
    structured: 'A structured permutation',
    pseudorandom: 'Pseudorandom',
  },
}

const DEFAULT_SAMPLES = [
  [1, 5, 10, 50],
  [10, 9, 8, 100],
  [-1, -2, -10, 3],
]

const NAN_SAMPLE = [9, 8, Number.NaN, 7, 6, 5, 4, 3, 2, 1, 0, Number.NaN, 11, 10]

const RECORDS = [
  { key: 2, tag: 'a' },
  { key: 1, tag: 'b' },
  { key: 2, tag: 'c' },
  { key: 1, tag: 'd' },
]

const CHART_SIZES = [101, 301, 1001, 3001, 10_001]

const show = (values: readonly number[]) =>
  `[${values.map((value) => (Number.isNaN(value) ? 'NaN' : value)).join(', ')}]`

function shuffled(size: number): number[] {
  return Array.from({ length: size }, (_, i) => ((i * 7919) % size) + 0.5)
}

export default function SortingLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [exponent, setExponent] = useState(3)

  const size = [101, 301, 1001, 3001, 10_001][exponent - 1] ?? 1001
  const sample = useMemo(() => shuffled(size), [size])
  const rank = Math.floor(size / 2)
  const selected = quickselect(sample, rank)
  const sorted = selectBySorting(sample, rank)

  const chartSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesSelect,
        slot: 0,
        points: CHART_SIZES.map((n) => ({
          x: n,
          y: quickselect(shuffled(n), Math.floor(n / 2)).comparisons,
        })),
      },
      {
        name: copy.seriesSort,
        slot: 1,
        points: CHART_SIZES.map((n) => ({
          x: n,
          y: selectBySorting(shuffled(n), Math.floor(n / 2)).comparisons,
        })),
      },
      {
        name: copy.seriesPivot,
        slot: 2,
        points: CHART_SIZES.map((n) => ({
          x: n,
          y: quickselectLastPivot(
            Array.from({ length: n }, (_, i) => i),
            Math.floor(n / 2),
          ).comparisons,
        })),
      },
    ],
    [copy],
  )

  const bySubtraction = sortWith(NAN_SAMPLE, compareBySubtraction)
  const failures = orderingFailures([3, Number.NaN, 1, 2], compareBySubtraction)
  const stableSorted = sortRecords(RECORDS)

  const boundRows = useMemo(() => {
    const n = 1000
    const bound = log2Factorial(n)
    let state = 12_345
    const inputs: { label: string; values: number[] }[] = [
      { label: copy.ascending, values: Array.from({ length: n }, (_, i) => i) },
      { label: copy.identical, values: Array.from({ length: n }, () => 7) },
      { label: copy.structured, values: shuffled(n) },
      {
        label: copy.pseudorandom,
        values: Array.from({ length: n }, () => {
          state = (state * 1_103_515_245 + 12_345) % 2 ** 31
          return state
        }),
      },
    ]
    return inputs.map(({ label, values }) => {
      const used = mergeSortComparisons(values).comparisons
      return { label, used, ratio: used / bound }
    })
  }, [copy])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.defaultHead}</h2>
      <p>{copy.default1}</p>

      <DataTable
        caption={copy.defaultTable}
        head={[copy.inputColumn, copy.defaultColumn, copy.comparatorColumn]}
        rows={DEFAULT_SAMPLES.map((values) => ({
          key: values.join(','),
          cells: [
            <Mono key="i">{show(values)}</Mono>,
            <Mono key="d">{show(sortDefault(values))}</Mono>,
            <Mono key="c">{show(sortWith(values, compareByOrdering))}</Mono>,
          ],
          numeric: [false, false, false],
        }))}
      />

      <p>{copy.default2}</p>

      <Finding title={copy.findingSpec}>
        <p>{copy.findingSpecBody}</p>
      </Finding>

      <h2>{copy.nanHead}</h2>
      <p>{copy.nan1}</p>
      <p>{copy.nan2}</p>

      <Readouts>
        <Readout label={copy.readoutRaw} value={show(NAN_SAMPLE.slice(0, 6))} />
        <Readout label={copy.readoutSubtraction} value={show(bySubtraction)} />
        <Readout
          label={copy.readoutOrdering}
          value={show(sortWith(NAN_SAMPLE, compareByOrdering))}
        />
        <Readout
          label={copy.readoutChecked}
          value={String(isSorted(bySubtraction, compareByOrdering))}
        />
      </Readouts>

      <p>{copy.nan3}</p>

      <Finding title={copy.findingGuard}>
        <p>{copy.findingGuardBody}</p>
        <p>
          <Mono>{`isSorted([5, NaN, 1]) = ${isSorted([5, Number.NaN, 1], compareByOrdering)}`}</Mono>
          <br />
          <Mono>{`isSorted([5, 1])      = ${isSorted([5, 1], compareByOrdering)}`}</Mono>
        </p>
      </Finding>

      <DataTable
        caption={copy.failuresTable}
        head={[copy.propertyColumn, copy.countColumn]}
        rows={[
          { key: 'a', cells: [copy.antisymmetry, String(failures.antisymmetry)], numeric: [false, true] },
          { key: 't', cells: [copy.transitivity, String(failures.transitivity)], numeric: [false, true] },
          { key: 'o', cells: [copy.totality, String(failures.totality)], numeric: [false, true] },
        ]}
      />

      <Finding title={copy.findingNoTotal}>
        <p>{copy.findingNoTotalBody}</p>
      </Finding>

      <h2>{copy.stableHead}</h2>
      <p>{copy.stable1}</p>

      <DataTable
        caption={copy.stableTable}
        head={[copy.tagColumn, copy.keyColumn, copy.positionColumn]}
        rows={stableSorted.map((record) => ({
          key: record.tag,
          cells: [
            <Mono key="t">{record.tag}</Mono>,
            String(record.key),
            String(RECORDS.findIndex((original) => original.tag === record.tag)),
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>
        <Mono>{`isStable = ${isStable(RECORDS, stableSorted)}`}</Mono>
      </p>

      <h2>{copy.selectHead}</h2>
      <p>{copy.select1}</p>

      <Controls>
        <Slider label={copy.sizeLabel} value={exponent} min={1} max={5} onChange={setExponent} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutSelect} value={selected.comparisons.toLocaleString(locale)} />
        <Readout label={copy.readoutSort} value={sorted.comparisons.toLocaleString(locale)} />
        <Readout
          label={copy.readoutRatio}
          value={(sorted.comparisons / selected.comparisons).toFixed(2)}
        />
        <Readout label={copy.readoutValue} value={String(selected.value)} />
      </Readouts>

      <p>{copy.select2}</p>

      <LineChart
        title={copy.chartTitle}
        subtitle={copy.chartSubtitle}
        series={chartSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisSize}
        yLabel={copy.axisComparisons}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingPivot}>
        <p>{copy.findingPivotBody}</p>
        <p>
          <Mono>{`last pivot, 2000 sorted:   ${quickselectLastPivot(
            Array.from({ length: 2000 }, (_, i) => i),
            1000,
          ).comparisons.toLocaleString(locale)}`}</Mono>
          <br />
          <Mono>{`middle pivot, 2000 sorted: ${quickselect(
            Array.from({ length: 2000 }, (_, i) => i),
            1000,
          ).comparisons.toLocaleString(locale)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.boundHead}</h2>
      <p>{copy.bound1}</p>

      <DataTable
        caption={copy.boundTable}
        head={[copy.shapeColumn, copy.usedColumn, copy.ratioColumn]}
        rows={boundRows.map((row) => ({
          key: row.label,
          cells: [row.label, row.used.toLocaleString(locale), row.ratio.toFixed(4)],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.bound2}</p>

      <Finding title={copy.findingBound}>
        <p>{copy.findingBoundBody}</p>
        <p>
          <Mono>{`log2(1000!) = ${log2Factorial(1000).toFixed(1)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
