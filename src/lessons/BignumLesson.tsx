import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  fromDigits,
  multiplicationCost,
  multiplyByFft,
  multiplyLong,
  multiplyPolynomials,
  roundingMargin,
  safeDigits,
  toDigits,
} from '../applications/bignum'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'sameHead'
  | 'same1'
  | 'same2'
  | 'same3'
  | 'costHead'
  | 'cost1'
  | 'costTitle'
  | 'costSubtitle'
  | 'axisDigits'
  | 'axisOperations'
  | 'seriesLong'
  | 'seriesTransform'
  | 'costTable'
  | 'digitsColumn'
  | 'longColumn'
  | 'transformColumn'
  | 'ratioColumn'
  | 'cost2'
  | 'findingCrossover'
  | 'findingCrossoverBody'
  | 'exactHead'
  | 'exact1'
  | 'exact2'
  | 'checkTable'
  | 'routeColumn'
  | 'productColumn'
  | 'exact3'
  | 'marginHead'
  | 'margin1'
  | 'baseLabel'
  | 'readoutLimit'
  | 'readoutMargin'
  | 'readoutExact'
  | 'readoutSize'
  | 'margin2'
  | 'findingBase'
  | 'findingBaseBody'
  | 'findingRefusal'
  | 'findingRefusalBody'
  | 'marginTitle'
  | 'marginSubtitle'
  | 'axisLength'
  | 'axisMargin'
  | 'seriesMargin'
  | 'seriesHalf'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'הכפלת שני מספרים בעלי מיליון ספרות היא אותה פעולה שלמדנו בכיתה ב׳, ועלותה בשיטה ההיא היא 10¹² פעולות — שעות. ה-FFT עושה אותה ב-10⁸, כלומר בשנייה. הקשר אינו מטפורה אחת.',
    intro2:
      'השיעור הזה הוא המקום שבו משפט ההתמרה — ההתמרה של קונבולוציה היא מכפלה נקודתית — הופך מזהות נאה לכלי. וגם המקום שבו רואים שאריתמטיקה של נקודה צפה יכולה להחזיר תשובה שלמה מדויקת, אם מודדים את השארית הנכונה.',
    sameHead: 'כפל ארוך הוא קונבולוציה',
    same1:
      'כשמכפילים 1234 ב-5678 בשיטה הארוכה, המקדם של כל חזקה הוא סכום של מכפלות ספרות שהאינדקסים שלהן מסתכמים לאותה חזקה. זאת בדיוק הגדרת הקונבולוציה. המספרים הם פולינומים, והבסיס הוא x.',
    same2:
      'ולכן מכפלה של שני מספרים היא מכפלה של שני פולינומים ועוד מעבר של נשאים. את מכפלת הפולינומים ה-FFT מבצע בזול: התמרה של שניהם, מכפלה נקודתית, התמרה הפוכה.',
    same3:
      'ההדגמה הזאת מראה את שלב הפולינום בלי הנשאים, כדי שיהיה אפשר לראות שהמקדמים הם אותם מספרים:',
    costHead: 'העלות, ואיפה היא נחתכת',
    cost1:
      'כפל ארוך הוא n² פעולות. הדרך דרך ההתמרה היא שלוש התמרות באורך ~2n, כלומר בסדר של n·log n, ועוד מכפלה נקודתית ומעבר נשאים. בציר לוג-לוג זה שני קווים בשיפועים שונים, ולכן הם נחתכים.',
    costTitle: 'עלות הכפל: שיטה ארוכה מול התמרה',
    costSubtitle:
      'שני הצירים לוגריתמיים. השיפוע 2 של הכפל הארוך מול שיפוע שקרוב ל-1 של ההתמרה — ולכן בקצה השמאלי ההתמרה דווקא יקרה יותר.',
    axisDigits: 'ספרות',
    axisOperations: 'פעולות',
    seriesLong: 'כפל ארוך, n²',
    seriesTransform: 'דרך ההתמרה',
    costTable: 'ספירת הפעולות',
    digitsColumn: 'ספרות',
    longColumn: 'כפל ארוך',
    transformColumn: 'התמרה',
    ratioColumn: 'יחס',
    cost2:
      'היחס בעשר ספרות הוא 0.2, כלומר ההתמרה יקרה פי חמש. במאה ספרות היא כבר משתלמת פי 1.6, ובמיליון פי 7,450.',
    findingCrossover: 'אלגוריתם אסימפטוטי טוב הוא בחירה גרועה בקטן',
    findingCrossoverBody:
      'מדדתי את ספירת הפעולות: ב-10 ספרות הכפל הארוך הוא 100 פעולות וההתמרה 512. ה-FFT מפסיד. זאת הסיבה שכל ספריית מספרים גדולים בפועל מכילה שלושה או ארבעה אלגוריתמים ועוברת ביניהם לפי גודל, ולא אלגוריתם אחד "הטוב".',
    exactHead: 'תשובה מדויקת מאריתמטיקה לא מדויקת',
    exact1:
      'כאן יש משהו שנראה כמו סתירה. ה-FFT עובד בנקודה צפה, עם שגיאות עיגול בכל פעולה. התשובה — מכפלת שני מספרים שלמים — היא מספר שלם מדויק. איך מגיעים ממקום אחד לשני?',
    exact2:
      'התשובה: המקדמים האמיתיים של הקונבולוציה הם מספרים שלמים. אם השגיאה הכוללת קטנה מחצי, Math.round מחזיר את המספר השלם הנכון, והתוצאה מדויקת לחלוטין — לא בקירוב טוב. הבדיקה כאן היא מול BigInt, שהוא מימוש בלתי תלוי:',
    checkTable: 'אותה מכפלה בשלוש דרכים',
    routeColumn: 'דרך',
    productColumn: 'המכפלה',
    exact3:
      'שלוש השורות זהות ספרה בספרה. זה המקום היחיד בכל השיעורים שבו נקודה צפה מחזירה תשובה שלמה מדויקת, והסיבה היא שהתשובה הנכונה היא נקודה מבודדת ברשת.',
    marginHead: 'השארית שקובעת אם זה עבד',
    margin1:
      'השגיאה גדלה עם גודל הבסיס ועם אורך המספרים, כי המקדמים גדולים יותר. ברגע שהיא עוברת חצי, התשובה שגויה — ולא בקצת, אלא בספרה שלמה — ובלי שום שגיאה שתסמן זאת. לכן המודול מחשב מראש את האורך המותר לכל בסיס:',
    baseLabel: 'הבסיס (10^k)',
    readoutLimit: 'מקדמים שמותרים בבסיס הזה',
    readoutMargin: 'השארית הגרועה שנמדדה',
    readoutExact: 'מדויק?',
    readoutSize: 'האורך שנבדק',
    margin2:
      'הגבול הוא לא המצאה: הוא נגזר מהחסם maxCoefficient·n·log₂n·ε עם גורם 4 ביטחון, ומשתווה למקום שבו השגיאה עוברת חצי.',
    findingBase: 'בסיס 10⁶ מוגבל ל-64 מקדמים',
    findingBaseBody:
      'בבסיס 10 מותרים יותר ממיליארד מקדמים. בבסיס 10⁴ רק 262,144. בבסיס 10⁶ — רק 64. הקפיצה הזאת מפתיעה, והיא ריבועית בבסיס: המקדם הגדול ביותר הוא (base−1)², ולכן הכפלת הבסיס פי 100 מחלקת את האורך המותר ב-10,000. "להשתמש בבסיס גדול כדי לחסוך פעולות" הוא בדיוק הדבר שהורג את הדיוק.',
    findingRefusal: 'המודול מסרב במקום להחזיר תשובה שגויה',
    findingRefusalBody:
      'קריאה שחורגת מהגבול זורקת שגיאה עם המספר המדויק: כמה מקדמים מותרים ולכמה הבקשה נזקקת. זה היה הדיון העיצובי היחיד שהיה לי כאן, והכרעתי אותו לטובת הסירוב: מכפלה שגויה בשקט היא הבאג הגרוע ביותר שספריית מספרים יכולה להחזיר, כי היא מתפשטת לכל מה שנבנה עליה.',
    marginTitle: 'השארית הגרועה מול אורך המספר',
    marginSubtitle:
      'ציר y לוגריתמי. הקו המקוקו הוא חצי — הגבול שמעליו התוצאה שגויה. בבסיס 10 השארית נשארת רחוקה מתחת; בבסיס 10⁶ היא מתקרבת מהר.',
    axisLength: 'מקדמים',
    axisMargin: 'שארית מרבית',
    seriesMargin: 'השארית שנמדדה',
    seriesHalf: 'הגבול (0.5)',
    closeHead: 'מה לקחת מכאן',
    close1:
      'אלגוריתם מהיר יותר אסימפטוטית אינו מהיר יותר — הוא מהיר יותר מעל גודל מסוים, ומתחתיו גרוע יותר. ואריתמטיקה משוערת יכולה להחזיר תשובה מדויקת כשהתשובה הנכונה בדידה והשגיאה חסומה מתחת לחצי המרווח; אבל אז הגבול הזה הוא חלק מהממשק, ולא פרט פנימי.',
  },
  en: {
    intro1:
      'Multiplying two million-digit numbers is the same operation taught in primary school, and by that method it costs 10¹² operations — hours. The FFT does it in 10⁸, which is a second. The connection is not a metaphor.',
    intro2:
      'This lesson is where the convolution theorem — the transform of a convolution is a pointwise product — turns from a neat identity into a tool. And it is also where floating-point arithmetic is seen returning an exactly correct integer, provided the right quantity is measured.',
    sameHead: 'Long multiplication is a convolution',
    same1:
      'When 1234 is multiplied by 5678 by hand, the coefficient of each power is a sum of digit products whose indices add to that power. That is exactly the definition of a convolution. The numbers are polynomials, and the base is x.',
    same2:
      'So a product of two numbers is a product of two polynomials plus a carry pass. The polynomial product is what the FFT does cheaply: transform both, multiply pointwise, transform back.',
    same3:
      'This demonstration shows the polynomial stage with the carries left off, so the coefficients can be seen to be the same numbers:',
    costHead: 'The cost, and where it crosses',
    cost1:
      'Long multiplication is n² operations. The transform route is three transforms of length ~2n, so on the order of n·log n, plus a pointwise product and a carry pass. On a log-log axis those are two lines of different slope, so they cross.',
    costTitle: 'The cost of multiplication: long against transform',
    costSubtitle:
      'Both axes logarithmic. Long multiplication’s slope of 2 against the transform’s slope near 1 — which is why at the left-hand end the transform is the more expensive one.',
    axisDigits: 'Digits',
    axisOperations: 'Operations',
    seriesLong: 'Long multiplication, n²',
    seriesTransform: 'The transform route',
    costTable: 'The operation count',
    digitsColumn: 'Digits',
    longColumn: 'Long',
    transformColumn: 'Transform',
    ratioColumn: 'Ratio',
    cost2:
      'At ten digits the ratio is 0.2, which is to say the transform costs five times as much. By a hundred digits it is 1.6 times cheaper, and by a million, 7,450 times.',
    findingCrossover: 'A good asymptotic algorithm is a bad choice when small',
    findingCrossoverBody:
      'I measured the operation count: at 10 digits long multiplication is 100 operations and the transform route 512. The FFT loses. That is why every real big-number library contains three or four algorithms and switches between them by size, rather than one best one.',
    exactHead: 'An exact answer from inexact arithmetic',
    exact1:
      'Here is something that looks like a contradiction. The FFT works in floating point, with rounding error at every operation. The answer — the product of two integers — is an exact integer. How does one get from the first to the second?',
    exact2:
      'The answer: the true coefficients of the convolution are integers. If the total error stays below a half, Math.round returns the correct integer, and the result is exactly right rather than a good approximation. The check here is against BigInt, which is an independent implementation:',
    checkTable: 'The same product three ways',
    routeColumn: 'Route',
    productColumn: 'Product',
    exact3:
      'All three rows agree digit for digit. This is the only place in these lessons where floating point returns an exactly correct integer, and the reason is that the correct answer is an isolated point on a lattice.',
    marginHead: 'The margin that decides whether it worked',
    margin1:
      'The error grows with the size of the base and with the length of the numbers, because the coefficients are larger. The moment it passes a half, the answer is wrong — not slightly, but by a whole digit — and nothing raises an error to say so. So the module computes the permitted length for each base in advance:',
    baseLabel: 'Base (10^k)',
    readoutLimit: 'Coefficients permitted in this base',
    readoutMargin: 'Worst margin measured',
    readoutExact: 'Exact?',
    readoutSize: 'Length tested',
    margin2:
      'The limit is not invented: it comes from the bound maxCoefficient·n·log₂n·ε with a factor of four in hand, and lands where the error would pass a half.',
    findingBase: 'Base 10⁶ is limited to 64 coefficients',
    findingBaseBody:
      'In base 10 more than a billion coefficients are permitted. In base 10⁴, only 262,144. In base 10⁶ — only 64. That jump is startling, and it is quadratic in the base: the largest coefficient is (base−1)², so multiplying the base by 100 divides the permitted length by 10,000. "Use a bigger base to save operations" is exactly the move that destroys the accuracy.',
    findingRefusal: 'The module refuses rather than returning a wrong answer',
    findingRefusalBody:
      'A call past the limit throws with the exact numbers: how many coefficients are allowed and how many the request needs. That was the one design argument I had here, and I settled it in favour of refusing: a silently wrong product is the worst bug a numeric library can return, because it propagates into everything built on top of it.',
    marginTitle: 'The worst margin against the length of the number',
    marginSubtitle:
      'Logarithmic y axis. The dashed line is a half — the limit above which the result is wrong. In base 10 the margin stays far below it; in base 10⁶ it closes fast.',
    axisLength: 'Coefficients',
    axisMargin: 'Worst margin',
    seriesMargin: 'Measured margin',
    seriesHalf: 'The limit (0.5)',
    closeHead: 'What to take from this',
    close1:
      'An asymptotically faster algorithm is not faster — it is faster above some size and worse below it. And approximate arithmetic can return an exact answer when the correct answer is discrete and the error is bounded below half a spacing; but then that bound is part of the interface rather than an internal detail.',
  },
}

const DIGIT_COUNTS = [10, 100, 1000, 10_000, 100_000, 1_000_000, 10_000_000]
const TABLE_COUNTS = [10, 100, 1000, 100_000, 1_000_000]
const A = '1234567890123456789'
const B = '987654321098765432'

/** Deterministic digits, so the margin chart is the same on every load. */
function randomDigits(count: number, base: number, seed = 7): number[] {
  let state = seed
  return Array.from({ length: count }, () => {
    state = (state * 1103515245 + 12345) % 2 ** 31
    return Math.floor((state / 2 ** 31) * base)
  })
}

export default function BignumLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [exponent, setExponent] = useState(4)
  const base = 10 ** exponent

  const polynomial = useMemo(() => {
    const a = [4, 3, 2, 1]
    const b = [8, 7, 6, 5]
    return { a, b, product: multiplyPolynomials(a, b) }
  }, [])

  const costSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesLong,
        slot: 0,
        points: DIGIT_COUNTS.map((n) => ({ x: n, y: multiplicationCost(n).long })),
      },
      {
        name: copy.seriesTransform,
        slot: 1,
        points: DIGIT_COUNTS.map((n) => ({ x: n, y: multiplicationCost(n).transform })),
      },
    ],
    [copy],
  )

  const products = useMemo(() => {
    const viaFft = fromDigits(multiplyByFft(toDigits(A), toDigits(B)))
    const viaLong = fromDigits(multiplyLong(toDigits(A), toDigits(B)))
    const viaBigInt = (BigInt(A) * BigInt(B)).toString()
    return { viaFft, viaLong, viaBigInt }
  }, [])

  const limit = safeDigits(base)
  const margin = useMemo(() => {
    // Half the permitted length, so the product fits: a product of two length-n inputs needs 2n.
    const length = Math.max(1, Math.min(512, Math.floor(limit / 2)))
    const a = randomDigits(length, base)
    const b = randomDigits(length, base, 13)
    return { length, ...roundingMargin(a, b) }
  }, [base, limit])

  const marginSeries: Series[] = useMemo(() => {
    const lengths = [8, 16, 32, 64, 128, 256]
    const forBase = (which: number, slot: number): Series => ({
      name: `${copy.seriesMargin}, base 10^${Math.log10(which)}`,
      slot,
      points: lengths
        .filter((length) => 2 * length <= safeDigits(which))
        .map((length) => ({
          x: length,
          // A margin of exactly zero cannot be drawn on a log axis, and clamping it to some
          // floor would invent a value. It is handed over as it is; the chart breaks the line
          // there and the table view marks the point.
          y: roundingMargin(randomDigits(length, which), randomDigits(length, which, 13)).worst,
        })),
    })
    return [
      forBase(10, 0),
      forBase(10_000, 1),
      forBase(1_000_000, 2),
      {
        name: copy.seriesHalf,
        slot: 7,
        reference: true,
        points: [
          { x: 8, y: 0.5 },
          { x: 256, y: 0.5 },
        ],
      },
    ]
  }, [copy])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.sameHead}</h2>
      <p>{copy.same1}</p>
      <p>{copy.same2}</p>
      <p>{copy.same3}</p>

      <p>
        <Mono>{`[${polynomial.a.join(', ')}] * [${polynomial.b.join(', ')}]`}</Mono>
        <br />
        <Mono>{`= [${polynomial.product.join(', ')}]`}</Mono>
        <br />
        <Mono>{`1234 × 5678 = ${1234 * 5678}`}</Mono>
      </p>

      <h2>{copy.costHead}</h2>
      <p>{copy.cost1}</p>

      <LineChart
        title={copy.costTitle}
        subtitle={copy.costSubtitle}
        series={costSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisDigits}
        yLabel={copy.axisOperations}
        locale={locale}
        labels={labels}
      />

      <DataTable
        caption={copy.costTable}
        head={[copy.digitsColumn, copy.longColumn, copy.transformColumn, copy.ratioColumn]}
        rows={TABLE_COUNTS.map((n) => {
          const cost = multiplicationCost(n)
          return {
            key: String(n),
            cells: [
              n.toLocaleString(locale),
              formatValue(cost.long, 3, locale),
              formatValue(cost.transform, 3, locale),
              formatValue(cost.long / cost.transform, 3, locale),
            ],
            numeric: [true, true, true, true],
          }
        })}
      />

      <p>{copy.cost2}</p>

      <Finding title={copy.findingCrossover}>
        <p>{copy.findingCrossoverBody}</p>
      </Finding>

      <h2>{copy.exactHead}</h2>
      <p>{copy.exact1}</p>
      <p>{copy.exact2}</p>

      <DataTable
        caption={copy.checkTable}
        head={[copy.routeColumn, copy.productColumn]}
        rows={[
          { key: 'fft', cells: ['FFT', <Mono key="v">{products.viaFft}</Mono>], numeric: [false, true] },
          {
            key: 'long',
            cells: [copy.seriesLong, <Mono key="v">{products.viaLong}</Mono>],
            numeric: [false, true],
          },
          {
            key: 'bigint',
            cells: ['BigInt', <Mono key="v">{products.viaBigInt}</Mono>],
            numeric: [false, true],
          },
        ]}
      />

      <p>{copy.exact3}</p>

      <h2>{copy.marginHead}</h2>
      <p>{copy.margin1}</p>

      <Controls>
        <Slider
          label={copy.baseLabel}
          value={exponent}
          min={1}
          max={6}
          onChange={setExponent}
          display={`10^${exponent}`}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutLimit} value={limit.toLocaleString(locale)} />
        <Readout label={copy.readoutSize} value={margin.length.toLocaleString(locale)} />
        <Readout label={copy.readoutMargin} value={formatValue(margin.worst, 3, locale)} />
        <Readout label={copy.readoutExact} value={margin.exact ? '✓' : '✗'} />
      </Readouts>

      <p>{copy.margin2}</p>

      <LineChart
        title={copy.marginTitle}
        subtitle={copy.marginSubtitle}
        series={marginSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisLength}
        yLabel={copy.axisMargin}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingBase}>
        <p>{copy.findingBaseBody}</p>
        <p>
          <Mono>{`safeDigits(10) = ${safeDigits(10).toLocaleString('en')}, safeDigits(10_000) = ${safeDigits(
            10_000,
          ).toLocaleString('en')}, safeDigits(1_000_000) = ${safeDigits(1_000_000)}`}</Mono>
        </p>
      </Finding>

      <Finding title={copy.findingRefusal}>
        <p>{copy.findingRefusalBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
