import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { useChartLabels } from '../charts/useChartLabels'
import {
  LARGEST_EXACT_FACTORIAL,
  LARGEST_FINITE_FACTORIAL,
  binomialExact,
  binomialMultiplicative,
  binomialViaFactorials,
  binomialViaLogs,
  catalan,
  catalanExact,
  factorial,
  factorialExact,
  isExactly,
  largestExactCatalan,
  logBinomial,
  logFactorial,
  pascalRow,
  permutations,
  stirling,
} from '../numerics/combinatorics'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'factorialHead'
  | 'factorial1'
  | 'nLabel'
  | 'readoutDouble'
  | 'readoutExact'
  | 'readoutIsExact'
  | 'readoutDigits'
  | 'factorial2'
  | 'findingTwos'
  | 'findingTwosBody'
  | 'factorial3'
  | 'findingBand'
  | 'findingBandBody'
  | 'stirlingHead'
  | 'stirling1'
  | 'stirlingTable'
  | 'nColumn'
  | 'relColumn'
  | 'predictedColumn'
  | 'ratioColumn'
  | 'stirling2'
  | 'binomHead'
  | 'binom1'
  | 'binomTable'
  | 'pairColumn'
  | 'factorialRouteColumn'
  | 'multiplicativeColumn'
  | 'exactColumn'
  | 'binom2'
  | 'findingVisible'
  | 'findingVisibleBody'
  | 'chartTitle'
  | 'chartSubtitle'
  | 'axisN'
  | 'axisValue'
  | 'seriesExact'
  | 'seriesMultiplicative'
  | 'seriesLogs'
  | 'pascalHead'
  | 'pascal1'
  | 'readoutRow'
  | 'readoutRowExact'
  | 'readoutCentral'
  | 'readoutCentralExact'
  | 'pascal2'
  | 'logHead'
  | 'log1'
  | 'readoutLog'
  | 'readoutExp'
  | 'readoutBigLog'
  | 'readoutLogFact'
  | 'log2'
  | 'findingLogs'
  | 'findingLogsBody'
  | 'catalanHead'
  | 'catalan1'
  | 'catalanTable'
  | 'indexColumn'
  | 'doubleColumn'
  | 'integerColumn'
  | 'catalan2'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'מקדם בינומי הוא ספירה של תת־קבוצות. הוא שלם מעצם הגדרתו, ואין דבר כזה 155,117,519.99999997 תת־קבוצות — אבל זה בדיוק מה שהנוסחה מהספר, ‎n! / (k!(n−k)!)‎, מחזירה עבור ‎C(30, 15)‎, כי היא מחלקת double מעוגל אחד בשני.',
    intro2:
      'שלוש דרכים לאותה ספירה, וכל אחת נכשלת אחרת: דרך העצרות מתה ראשונה; הדרך הכפלית, גורם אחד בכל פעם, נשארת מדויקת הרבה יותר רחוק; ובלוגריתמים לעולם אינה עולה על גדותיה ולעולם אינה מדויקת. אין "הכי טובה" — יש מדויקת, מדויקת־בטווח, וכזו שעונה כשהתשובה גדולה מכל מספר.',
    factorialHead: 'העצרת, וכמה רחוק double נושא אותה',
    factorial1:
      'ציפיתי שהתשובה תהיה העצרת האחרונה מתחת ל-‎2⁵³‎, כלומר ‎18!‎. המדידה אומרת 22, ו-‎22!‎ הוא ‎1.12 × 10²¹‎ — בערך פי 125 מ-‎2⁵³‎:',
    nLabel: 'n',
    readoutDouble: 'n! כ-double',
    readoutExact: 'n! מדויק',
    readoutIsExact: 'ה-double מדויק?',
    readoutDigits: 'ספרות',
    factorial2:
      'הגבול הוא על ביטים משמעותיים, לא על גודל. ערבוב השניים הוא השגיאה שכל האוסף הזה חוזר אליה.',
    findingTwos: 'הסיבה היא תשעה־עשר אפסים בסוף',
    findingTwosBody:
      'עצרת צוברת גורמי שתיים: ב-‎22!‎ יש תשעה־עשר מהם. double שהמנטיסה שלו מסתיימת באפסים מייצג מספר שלם גדול בהרבה במדויק, ולכן ‎22!‎ נכנס בשלמות למרות שהוא גדול פי 125 מהגבול ה"רגיל". ‎23!‎ כבר שגוי — בדיוק ב-1,572,864, שהוא בעצמו חזקת שתיים כפול מספר קטן, כפי שכל double מעוגל חייב להיות.',
    factorial3:
      'והעצרת הסופית האחרונה היא ‎170!‎. בין "מדויק" ל"אינסוף" יש 148 עצרות, וכל אחת מהן מחזירה משהו שהקורא ישתמש בו.',
    findingBand: 'מאה ארבעים ושמונה תשובות סבירות ושגויות',
    findingBandBody:
      '‎170!‎ סופי, נראה לגמרי תקין, ושגוי בשגיאה יחסית של כ-‎7 × 10⁻¹⁶‎ — ulp אחד של מספר בן 307 ספרות. ‎171!‎ הוא Infinity, וזה דווקא הגון: Infinity אי אפשר לבלבל עם תשובה. הטווח המסוכן הוא בדיוק זה שבו התוצאה סופית.',
    stirlingHead: 'הקירוב של סטירלינג, שהשגיאה שלו היא התיקון הראשון שלו',
    stirling1:
      '‎√(2πn)(n/e)ⁿ‎ הוא הקירוב, והשגיאה היחסית שלו היא כמעט בדיוק ‎1/(12n)‎ — האיבר הראשון בטור האסימפטוטי. הבדיקה כאן אינה מול סבילות אלא מול המספר הזה:',
    stirlingTable: 'השגיאה הנמדדת מול 1/(12n)',
    nColumn: 'n',
    relColumn: 'שגיאה יחסית',
    predictedColumn: '1/(12n)',
    ratioColumn: 'היחס',
    stirling2:
      'היחס מתכנס ל-1 מלמטה: 0.990 ב-‎n = 5‎ ו-0.9998 ב-‎n = 170‎. בפועל: ארבע ספרות נכונות עבור מספר שיש לו 307.',
    binomHead: 'שלוש דרכים לספור תת־קבוצות',
    binom1:
      'אותה ספירה בדיוק, בשלושה מימושים. השורה הראשונה היא כל הסיפור: מספר תת־הקבוצות בגודל 15 מתוך 30 אינו מספר שלם.',
    binomTable: 'C(n, k) בשלוש דרכים',
    pairColumn: 'הזוג',
    factorialRouteColumn: 'דרך עצרות',
    multiplicativeColumn: 'כפלית',
    exactColumn: 'מדויק',
    binom2:
      'הדרך הכפלית מכפילה ומחלקת לסירוגין, וכל ביניים הוא בעצמו מקדם בינומי — ‎C(n−m+i, i)‎ — ולכן כל חילוק מדויק בשלמים. היא מדויקת עד ‎C(56, 28)‎, ומעל זה היא עולה על גדותיה במקום להמשיך בשקט.',
    findingVisible: 'התשובה הלא־שלמה היא המקרה בר המזל',
    findingVisibleBody:
      '‎C(60, 30)‎ דרך עצרות מחזיר מספר שלם למראית עין, והוא שגוי ב-48. קורא שבודק ‎Number.isInteger‎ כמבחן שפיות היה מקבל את זה ודוחה את התשובה ההגונה שמעליו. ועוד שכבה: כתבתי 46, מההפרש בין שני הערכים *המודפסים* — והערך המודפס אינו הערך. JavaScript מדפיסה ‎118264581564861470‎, העשרוני הקצר ביותר שחוזר לאותו double; ה-double עצמו הוא ‎118264581564861472‎. גם לקרוא את התשובה השגויה מהמסך נותן דיווח שגוי על גודל השגיאה.',
    chartTitle: 'המקדם המרכזי C(n, n/2) לפי שלוש הדרכים',
    chartSubtitle:
      'ציר ה-y לוגריתמי. שלושתן חופפות עד ‎n = 56‎, ואז דרך העצרות הופכת ל-NaN, הכפלית ממשיכה עד שהיא עולה על גדותיה, ודרך הלוגריתמים רצה עד שה-double עצמו נגמר.',
    axisN: 'n',
    axisValue: 'C(n, n/2)',
    seriesExact: 'מדויק (BigInt)',
    seriesMultiplicative: 'כפלית',
    seriesLogs: 'דרך לוגריתמים',
    pascalHead: 'משולש פסקל, שמגיע בדיוק לאותה שורה',
    pascal1:
      'חיבור בלבד, בלי שום חילוק — והוא מפסיק להיות מדויק בשורה 56, בדיוק במקום שבו הדרך הכפלית מפסיקה. הגבול הוא תכונה של המספרים, לא של השיטה: שם המקדם המרכזי דורש יותר מ-53 ביטים משמעותיים.',
    readoutRow: 'השורה',
    readoutRowExact: 'כל השורה מדויקת?',
    readoutCentral: 'המקדם המרכזי',
    readoutCentralExact: 'המרכזי מדויק',
    pascal2:
      'שתי שיטות עצמאיות לחלוטין — חיבור בלבד מול כפל וחילוק — נעצרות על אותו מספר בדיוק. זה האישור שהגבול אינו באג באחת מהן.',
    logHead: 'מרחב הלוגריתמים, שאסור לצאת ממנו',
    log1:
      '‎log Γ(n+1) = log n!‎, וזו העצרת של מספר שאין לו עצרת — הדרך שכל ספריית סטטיסטיקה הולכת בה. השגיאה היחסית היא סביב ‎10⁻¹⁵‎, והיא גדלה עם n:',
    readoutLog: 'log C(1030, 515)',
    readoutExp: 'exp של זה',
    readoutBigLog: 'log C(10⁶, 500000)',
    readoutLogFact: 'log(10⁶!)',
    log2:
      'הלוגריתם של ‎C(1030, 515)‎ הוא 710.2 — מספר קטן ונוח לחלוטין. האקספוננט שלו הוא Infinity.',
    findingLogs: 'לחזור למרחב הליניארי זורק את כל היתרון',
    findingLogsBody:
      'שגרה שעובדת בלוגריתמים ואז מחזירה ‎Math.exp‎ נכשלת בדיוק באותו מקום שבו הדרך הכפלית נכשלת — היא רק עשתה יותר עבודה כדי להגיע לשם. התשובה היא להישאר בלוגריתמים: המקדם הזה הוא כמעט תמיד חלק מהסתברות, ולהסתברות רוצים ממילא לוגריתם. ‎log C(10⁶, 500000)‎ הוא 693,140 — מספר שאין לו שום ייצוג אחר ב-double.',
    catalanHead: 'ומספרי קטלן, ששוגים בלי לשנות צורה',
    catalan1:
      '‎C(2n, n)/(n+1)‎ יורש את הגבול של המקדם המרכזי, והחילוק ב-‎n+1‎ יכול להנחית ערך שכבר אינו מדויק בחזרה על מספר שלם:',
    catalanTable: 'מספרי קטלן, double מול מדויק',
    indexColumn: 'n',
    doubleColumn: 'כ-double',
    integerColumn: 'מדויק',
    catalan2:
      '‎Catalan(31)‎ הוא מספר שלם, הוא חסר חמש, ואין בערך עצמו שום דבר שאומר מי משניהם. האחרון המדויק הוא 28.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'ספירה היא המקרה שבו אפשר לדעת שהתשובה שגויה בלי לדעת מה הנכונה — כי לספירה יש תכונה, היא שלמה, והתשובה מפרה אותה. זה גם מה שהופך את זה למלכודת: רוב התשובות השגויות כאן *כן* שלמות. הכלל המעשי הוא לדעת מה הטווח המדויק של המימוש — 22 לעצרת, ‎C(56, 28)‎ למקדם, 28 לקטלן — ומחוצה לו לבחור במפורש בין BigInt לבין לוגריתמים, ולא להניח שהמספר עדיין נכון.',
  },
  en: {
    intro1:
      'A binomial coefficient is a count of subsets. It is an integer by construction, and there is no such thing as 155,117,519.99999997 of anything — yet that is exactly what the textbook formula n! / (k!(n−k)!) returns for C(30, 15), because it divides one rounded double by another.',
    intro2:
      'Three routes to the same count, each failing differently: the factorial route dies first; the multiplicative route, one factor at a time, stays exact far longer; and the logarithmic route never overflows and is never exact. There is no "best" one — there is an exact route, a route that is exact over the range that fits, and a route that still answers when the answer is larger than any number.',
    factorialHead: 'The factorial, and how far a double carries it',
    factorial1:
      'I expected the answer to be the last factorial below 2⁵³, which would be 18!. Measured, it is 22, and 22! is 1.12 × 10²¹ — about 125 times larger than 2⁵³:',
    nLabel: 'n',
    readoutDouble: 'n! as a double',
    readoutExact: 'n! exactly',
    readoutIsExact: 'Is the double exact?',
    readoutDigits: 'Digits',
    factorial2:
      'The limit is on significant bits, not on magnitude. Conflating the two is the error this whole collection keeps returning to.',
    findingTwos: 'The reason is nineteen trailing zeros',
    findingTwosBody:
      'A factorial accumulates factors of two: 22! has nineteen of them. A double whose significand ends in zero bits represents a far larger integer exactly, which is how 22! fits whole despite being 125 times past the "usual" limit. 23! is already wrong — by exactly 1,572,864, which is itself a power of two times a small integer, as every rounded double must be.',
    factorial3:
      'And the last finite factorial is 170!. Between "exact" and "infinite" there are 148 factorials, and every one of them returns something a caller will use.',
    findingBand: 'A hundred and forty-eight plausible wrong answers',
    findingBandBody:
      '170! is finite, looks entirely reasonable, and is wrong by a relative error of about 7 × 10⁻¹⁶ — one ulp of a number with 307 digits. 171! is Infinity, which is the honest behaviour: Infinity cannot be mistaken for an answer. The dangerous range is precisely the one where the result is finite.',
    stirlingHead: 'Stirling’s approximation, whose error is its own first correction',
    stirling1:
      '√(2πn)(n/e)ⁿ is the approximation, and its relative error is almost exactly 1/(12n) — the first term of the asymptotic series. The test here is not against a tolerance but against that number:',
    stirlingTable: 'The measured error against 1/(12n)',
    nColumn: 'n',
    relColumn: 'Relative error',
    predictedColumn: '1/(12n)',
    ratioColumn: 'Ratio',
    stirling2:
      'The ratio converges to 1 from below: 0.990 at n = 5 and 0.9998 at n = 170. In practice: four correct digits for a number that has 307.',
    binomHead: 'Three ways to count subsets',
    binom1:
      'Exactly the same count, three implementations. The first row is the whole story: the number of 15-element subsets of a 30-element set is not a whole number.',
    binomTable: 'C(n, k) three ways',
    pairColumn: 'Pair',
    factorialRouteColumn: 'Via factorials',
    multiplicativeColumn: 'Multiplicative',
    exactColumn: 'Exact',
    binom2:
      'The multiplicative route alternates multiplying and dividing, and every intermediate is itself a binomial coefficient — C(n−m+i, i) — so every division is exact in the integers. It is exact to C(56, 28), and above that it overflows rather than going quietly wrong.',
    findingVisible: 'The non-integer is the lucky case',
    findingVisibleBody:
      'C(60, 30) by the factorial route returns an integral-looking number that is wrong by 48. A caller checking Number.isInteger as a sanity test would accept it and reject the honest answer above. And one layer further: I first wrote 46, from the difference between the two *printed* values — and the printed value is not the value. JavaScript prints 118264581564861470, the shortest decimal that round-trips to that double; the double itself is 118264581564861472. Even reading the wrong answer off the screen misreports how wrong it is.',
    chartTitle: 'The central coefficient C(n, n/2) by all three routes',
    chartSubtitle:
      'The y axis is logarithmic. All three coincide to n = 56; then the factorial route becomes NaN, the multiplicative route continues until it overflows, and the logarithmic route runs until the double itself runs out.',
    axisN: 'n',
    axisValue: 'C(n, n/2)',
    seriesExact: 'Exact (BigInt)',
    seriesMultiplicative: 'Multiplicative',
    seriesLogs: 'Via logarithms',
    pascalHead: 'Pascal’s triangle, which reaches exactly the same row',
    pascal1:
      'Addition only, no division anywhere — and it stops being exact at row 56, precisely where the multiplicative route stops. The boundary is a property of the numbers, not of the method: that is where the central coefficient needs more than 53 significant bits.',
    readoutRow: 'Row',
    readoutRowExact: 'Whole row exact?',
    readoutCentral: 'Central coefficient',
    readoutCentralExact: 'Central exact',
    pascal2:
      'Two entirely independent methods — addition alone against multiplication and division — stop at exactly the same number. That is the confirmation that the boundary is not a bug in either of them.',
    logHead: 'Log space, which you must not leave',
    log1:
      'log Γ(n+1) = log n!, the factorial of a number that has no factorial, and the route every statistical library takes. The relative error is around 10⁻¹⁵ and grows with n:',
    readoutLog: 'log C(1030, 515)',
    readoutExp: 'Its exponential',
    readoutBigLog: 'log C(1e6, 500000)',
    readoutLogFact: 'log(1e6!)',
    log2:
      'The logarithm of C(1030, 515) is 710.2 — a small, entirely comfortable number. Its exponential is Infinity.',
    findingLogs: 'Returning to linear space throws away the whole advantage',
    findingLogsBody:
      'A routine that works in logs and then returns Math.exp fails at exactly the point the multiplicative route fails — it has merely done more work to get there. The answer is to stay in logs: this coefficient is almost always part of a probability, and a probability wants a logarithm anyway. log C(1e6, 500000) is 693,140, a number with no other representation in a double at all.',
    catalanHead: 'And the Catalan numbers, which go wrong without changing shape',
    catalan1:
      'C(2n, n)/(n+1) inherits the central coefficient’s boundary, and dividing by n+1 can land an already-inexact value back on a whole number:',
    catalanTable: 'Catalan numbers, double against exact',
    indexColumn: 'n',
    doubleColumn: 'As a double',
    integerColumn: 'Exact',
    catalan2:
      'Catalan(31) is an integer, is five short, and there is nothing in the value to say which. The last exact one is 28.',
    closeHead: 'What to take from this',
    close1:
      'Counting is the case where you can know the answer is wrong without knowing the right one — because a count has a property, integrality, and the answer violates it. That is also what makes it a trap: most of the wrong answers here *are* integers. The practical rule is to know your implementation’s exact range — 22 for the factorial, C(56, 28) for the coefficient, 28 for Catalan — and outside it to choose explicitly between BigInt and logarithms rather than assuming the number is still right.',
  },
}

const STIRLING_NS = [5, 10, 20, 50, 100, 170]
const BINOM_PAIRS: [number, number][] = [
  [30, 15],
  [56, 28],
  [60, 30],
  [100, 50],
  [200, 100],
]
const CATALAN_NS = [10, 20, 28, 30, 31, 35]
const CHART_NS = [10, 20, 30, 40, 50, 56, 60, 80, 100, 200, 400, 800, 1000]

export default function CountingLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [n, setN] = useState(22)
  const [row, setRow] = useState(56)

  const exact = factorialExact(BigInt(n))

  const chartSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesExact,
        slot: 0,
        points: CHART_NS.map((size) => ({
          x: size,
          y: Number(binomialExact(BigInt(size), BigInt(size / 2))),
        })).filter((point) => Number.isFinite(point.y) && point.y > 0),
      },
      {
        name: copy.seriesMultiplicative,
        slot: 1,
        points: CHART_NS.map((size) => ({ x: size, y: binomialMultiplicative(size, size / 2) })).filter(
          (point) => Number.isFinite(point.y) && point.y > 0,
        ),
      },
      {
        name: copy.seriesLogs,
        slot: 2,
        points: CHART_NS.map((size) => ({ x: size, y: binomialViaLogs(size, size / 2) })).filter(
          (point) => Number.isFinite(point.y) && point.y > 0,
        ),
      },
    ],
    [copy],
  )

  const pascal = pascalRow(row)
  const central = pascal[Math.floor(row / 2)]!

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.factorialHead}</h2>
      <p>{copy.factorial1}</p>

      <Controls>
        <Slider label={copy.nLabel} value={n} min={15} max={30} onChange={setN} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutDouble} value={factorial(n).toExponential(6)} />
        <Readout label={copy.readoutExact} value={`${exact}`.slice(0, 14) + '…'} />
        <Readout label={copy.readoutIsExact} value={String(isExactly(factorial(n), exact))} />
        <Readout label={copy.readoutDigits} value={String(`${exact}`.length)} />
      </Readouts>

      <p>{copy.factorial2}</p>

      <Finding title={copy.findingTwos}>
        <p>{copy.findingTwosBody}</p>
        <p>
          <Mono>{`largest exact factorial: ${LARGEST_EXACT_FACTORIAL}`}</Mono>
          <br />
          <Mono>{`22! = ${factorialExact(22n)}`}</Mono>
          <br />
          <Mono>{`23! short by ${factorialExact(23n) - BigInt(factorial(23))}`}</Mono>
        </p>
      </Finding>

      <p>{copy.factorial3}</p>

      <Finding title={copy.findingBand}>
        <p>{copy.findingBandBody}</p>
        <p>
          <Mono>{`${LARGEST_FINITE_FACTORIAL}! = ${factorial(170).toExponential(6)}`}</Mono>
          <br />
          <Mono>{`171! = ${factorial(171)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.stirlingHead}</h2>
      <p>{copy.stirling1}</p>

      <DataTable
        caption={copy.stirlingTable}
        head={[copy.nColumn, copy.relColumn, copy.predictedColumn, copy.ratioColumn]}
        rows={STIRLING_NS.map((size) => {
          const truth = Number(factorialExact(BigInt(size)))
          const relative = Math.abs(stirling(size) - truth) / truth
          return {
            key: String(size),
            cells: [
              String(size),
              relative.toExponential(3),
              (1 / (12 * size)).toExponential(3),
              (relative / (1 / (12 * size))).toFixed(4),
            ],
            numeric: [true, true, true, true],
          }
        })}
      />

      <p>{copy.stirling2}</p>

      <h2>{copy.binomHead}</h2>
      <p>{copy.binom1}</p>

      <DataTable
        caption={copy.binomTable}
        head={[
          copy.pairColumn,
          copy.factorialRouteColumn,
          copy.multiplicativeColumn,
          copy.exactColumn,
        ]}
        rows={BINOM_PAIRS.map(([size, k]) => ({
          key: `${size},${k}`,
          cells: [
            <Mono key="p">{`C(${size}, ${k})`}</Mono>,
            <Mono key="f">{String(binomialViaFactorials(size, k))}</Mono>,
            <Mono key="m">{String(binomialMultiplicative(size, k))}</Mono>,
            <Mono key="e">{`${binomialExact(BigInt(size), BigInt(k))}`.slice(0, 20)}</Mono>,
          ],
          numeric: [false, false, false, false],
        }))}
      />

      <p>{copy.binom2}</p>

      <Finding title={copy.findingVisible}>
        <p>{copy.findingVisibleBody}</p>
        <p>
          <Mono>{`printed: ${binomialViaFactorials(60, 30)}`}</Mono>
          <br />
          <Mono>{`actual:  ${BigInt(binomialViaFactorials(60, 30))}`}</Mono>
          <br />
          <Mono>{`exact:   ${binomialExact(60n, 30n)}`}</Mono>
        </p>
      </Finding>

      <LineChart
        title={copy.chartTitle}
        subtitle={copy.chartSubtitle}
        series={chartSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisN}
        yLabel={copy.axisValue}
        locale={locale}
        labels={labels}
      />

      <h2>{copy.pascalHead}</h2>
      <p>{copy.pascal1}</p>

      <Controls>
        <Slider label={copy.readoutRow} value={row} min={50} max={62} onChange={setRow} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutRow} value={String(row)} />
        <Readout
          label={copy.readoutRowExact}
          value={String(pascal.every((value, k) => isExactly(value, binomialExact(BigInt(row), BigInt(k)))))}
        />
        <Readout label={copy.readoutCentral} value={String(central)} />
        <Readout
          label={copy.readoutCentralExact}
          value={String(binomialExact(BigInt(row), BigInt(Math.floor(row / 2))))}
        />
      </Readouts>

      <p>{copy.pascal2}</p>

      <h2>{copy.logHead}</h2>
      <p>{copy.log1}</p>

      <Readouts>
        <Readout label={copy.readoutLog} value={logBinomial(1030, 515).toFixed(4)} />
        <Readout label={copy.readoutExp} value={String(binomialViaLogs(1030, 515))} />
        <Readout label={copy.readoutBigLog} value={logBinomial(1_000_000, 500_000).toFixed(3)} />
        <Readout label={copy.readoutLogFact} value={logFactorial(1_000_000).toFixed(3)} />
      </Readouts>

      <p>{copy.log2}</p>

      <Finding title={copy.findingLogs}>
        <p>{copy.findingLogsBody}</p>
        <p>
          <Mono>{`permutations(52, 5) = ${permutations(52, 5).toLocaleString(locale)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.catalanHead}</h2>
      <p>{copy.catalan1}</p>

      <DataTable
        caption={copy.catalanTable}
        head={[copy.indexColumn, copy.doubleColumn, copy.integerColumn]}
        rows={CATALAN_NS.map((size) => ({
          key: String(size),
          cells: [
            String(size),
            <Mono key="d">{String(catalan(size))}</Mono>,
            <Mono key="e">{String(catalanExact(BigInt(size)))}</Mono>,
          ],
          numeric: [true, false, false],
        }))}
      />

      <p>{copy.catalan2}</p>

      <p>
        <Mono>{`largest exact Catalan: ${largestExactCatalan()}`}</Mono>
      </p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
