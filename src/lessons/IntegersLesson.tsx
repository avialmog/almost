import { useState } from 'react'
import {
  SAFE_LIMIT,
  binarySearch,
  countUntilStuck,
  divide,
  exactSum,
  findIntegerCeiling,
  integerSpacing,
  isSafe,
  midpointNaive,
  midpointSafe,
  remainders,
  shiftLeft,
  survivesNumber,
  toInt32,
  toUint32,
  truncations,
} from '../numerics/integers'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'ceilingHead'
  | 'ceiling1'
  | 'magnitudeLabel'
  | 'readoutMagnitude'
  | 'readoutSpacing'
  | 'readoutSafe'
  | 'readoutCeiling'
  | 'ceiling2'
  | 'findingLiteral'
  | 'findingLiteralBody'
  | 'ceiling3'
  | 'findingCounter'
  | 'findingCounterBody'
  | 'bitsHead'
  | 'bits1'
  | 'bitsTable'
  | 'expressionColumn'
  | 'resultColumn'
  | 'expectedColumn'
  | 'bits2'
  | 'findingTilde'
  | 'findingTildeBody'
  | 'divisionHead'
  | 'division1'
  | 'divisionTable'
  | 'pairColumn'
  | 'truncatedColumn'
  | 'flooredColumn'
  | 'remainderColumn'
  | 'moduloColumn'
  | 'division2'
  | 'midpointHead'
  | 'midpoint1'
  | 'readoutNaive'
  | 'readoutSafeMid'
  | 'readoutGap'
  | 'readoutSteps'
  | 'midpoint2'
  | 'findingProof'
  | 'findingProofBody'
  | 'bigintHead'
  | 'bigint1'
  | 'bigintTable'
  | 'valueColumn'
  | 'throughColumn'
  | 'survivesColumn'
  | 'bigint2'
  | 'findingConvert'
  | 'findingConvertBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'בשפה הזאת אין מספרים שלמים. כל "שלם" הוא double בתחפושת, וזה עובד בשלמות עד ‎2⁵³‎ ואז מפסיק לעבוד — בלי גבול שתופס. הליטרל ‎9007199254740993‎ תקין לחלוטין, הוא נקרא בלי תלונה, והוא המספר 9007199254740992.',
    intro2:
      'מתחת לזה יש טיפוס שלם שני שאיש לא ביקש: האופרטורים הביטיים ממירים את האופרנדים שלהם ל*שלם מסומן של 32 סיביות*. ולכן ‎1 << 31‎ שלילי, ו-‎x | 0‎ — שנכתב מיליון פעם כ"הפוך את זה לשלם" — עוטף בשקט כל דבר מעבר לשני מיליארד. ויש שלישי: BigInt, שהוא מדויק, ושמסרב בכוונה להתערבב עם Number.',
    ceilingHead: 'התקרה ש-2⁵³ שם על ספירה',
    ceiling1:
      'התקרה נמצאת כאן בחיפוש ולא בציטוט: מטפסים בחזקות שתיים עד ש-‎n + 1 === n‎. התשובה היא ‎2⁵³‎, והנקודה בחישובה היא שאותו חיפוש, על כל טיפוס מספרי אחר, מוצא את התקרה *שלו* — תמיד יש אחת.',
    magnitudeLabel: 'סדר הגודל (חזקת עשר)',
    readoutMagnitude: 'סדר הגודל',
    readoutSpacing: 'המרווח בין שלמים',
    readoutSafe: 'עדיין בטוח?',
    readoutCeiling: 'התקרה שנמצאה',
    ceiling2:
      'המרווח מוכפל בכל binade: עד ‎2⁵³‎ הוא 1, מעליו 2, ואז 4. ב-‎10¹⁸‎ — מספר שניות באלף שנה, או מזהה של ‎Twitter‎ — השלמים הניתנים לייצוג רחוקים זה מזה 128.',
    findingLiteral: 'הליטרל מתקבל ומשונה',
    findingLiteralBody:
      'אין שגיאה בזמן ריצה, ואין איבוד של ספרה אחרונה שקורא היה שם לב אליו: המקור אומר ‎...993‎ והתוכנית מחזיקה ‎...992‎. תיקון הוגן לניסוח שלי: ה-linter כן תופס את זה. הכלל ‎no-loss-of-precision‎ הזהיר על השורה הזאת בדיוק, ונאלצתי להשתיק אותו כדי להציג אותה. אבל הוא מסתכל על *ליטרלים בקוד* — והמקור האמיתי לבעיה הוא ‎JSON.parse‎, שבו מזהה בן תשע־עשרה ספרות מגיע מ-API ונשבר לפני שנגעת בו, בלי ליטרל שאפשר להזהיר עליו.',
    ceiling3:
      'והמונה אינו זורק חריגה כשהוא מגיע לתקרה — הוא מפסיק בשקט לספור וממשיך לרוץ. הוספת 1 ל-‎2⁵³ − 2‎ עובדת פעם, עובדת שוב, ואז לא עושה דבר. לעולם.',
    findingCounter: 'לולאה שרצה לנצח בלי להתקדם',
    findingCounterBody:
      'זו התבנית הגרועה ביותר בקובץ: ‎while (i < limit) i += 1‎ עם ‎limit‎ מעל ‎2⁵³‎ היא לולאה אינסופית שאינה נראית כמו לולאה אינסופית. התנאי נכון, הגוף מתבצע, השורה ‎i += 1‎ מוכחת נכונה בכל ספר — והערך אינו משתנה.',
    bitsHead: 'השלם המסומן של 32 סיביות שאיש לא הצהיר עליו',
    bits1:
      'האופרטורים הביטיים ממירים ל-int32, וספירת ההזזה נלקחת מודולו 32. לכן ‎1 << 32‎ אינו 4,294,967,296 ואינו 0 — הוא 1.',
    bitsTable: 'הביטוי, ומה שהוא באמת מחזיר',
    expressionColumn: 'הביטוי',
    resultColumn: 'התוצאה',
    expectedColumn: 'מה שנכתב בשבילו',
    bits2:
      'שלוש מיליארד — ספירה רגילה של אלפיות שנייה, בתים או שורות — חוזרת שלילית מ-‎x | 0‎. ‎x >>> 0‎ מחזיר אותה נכון, ומחזיר ‎−1‎ כ-4,294,967,295, כך שגם ה"תיקון" הוא טיפוס אחר ולא טיפוס רחב יותר.',
    findingTilde: '‎~~x‎ היא קיצוץ מהיר ל-32 סיביות, לא קיצוץ מהיר',
    findingTildeBody:
      'הניב ‎~~x‎ עדיין מומלץ במקומות כ"‎Math.trunc‎ מהיר". הוא קיצוץ ל-32 סיביות, שזו פעולה אחרת עם אותו שם: עד ‎2³¹‎ שתיהן מסכימות לחלוטין, ומיד מעל הן נפרדות. בדיקה על קלט קטן — כלומר כל בדיקת יחידה סבירה — עוברת.',
    divisionHead: 'חילוק, שמעגל לשני כיוונים',
    division1:
      'חילוק שלמים בקיצוץ (לכיוון אפס) ובריצפה (לכיוון ‎−∞‎) מסכימים לאופרנדים חיוביים ונבדלים באחד לשליליים. כמעט כל שפה בוחרת אחד בלי לומר זאת: C, Java, C# ו-‎Math.trunc‎ מקצצים; ‎//‎ של Python ו-‎Math.floor‎ מרצפים.',
    divisionTable: 'אותה חלוקה, ארבע תשובות',
    pairColumn: 'הביטוי',
    truncatedColumn: 'מקוצץ',
    flooredColumn: 'מרוצף',
    remainderColumn: '% ‏(שארית)',
    moduloColumn: 'מודולו',
    division2:
      '‎%‎ לוקח את הסימן של המחולק, ומודולו את הסימן של המחלק — ורק אחד מהם הוא מה שאינדקס לתוך מערך של n תאים צריך. דלי גיבוב שנכתב עם אחד ונקרא עם השני הוא באג שמופיע רק עבור מפתחות שליליים.',
    midpointHead: 'החיפוש הבינארי שהיה שגוי עשרים שנה',
    midpoint1:
      'ההערה של Joshua Bloch מ-2006 על ‎java.util.Arrays.binarySearch‎: הביטוי ‎(low + high) / 2‎ גולש ב-int של 32 סיביות עבור מערכים מעל מיליארד איברים, והבאג עמד תשע שנים עם הוכחת נכונות מפורסמת לצדו. ההוכחה הייתה נכונה — היא עסקה במספרים השלמים, והקוד עסק ב-int.',
    readoutNaive: 'אמצע נאיבי',
    readoutSafeMid: 'אמצע בטוח',
    readoutGap: 'ההפרש',
    readoutSteps: 'צעדים על אלף איברים',
    midpoint2:
      'בשפה הזאת אין גלישה למצוא — ומדידה הראתה את אותו באג מגיע בדרך אחרת. ב-‎low = 2⁵²‎ ו-‎high = 2⁵³ − 1‎ הסכום הוא 13,510,798,882,111,487, שהוא מחוץ לטווח הבטוח, ולכן הוא מעוגל: האמצע הנאיבי חוזר גבוה באחד מהאמצע האמיתי. לא חריגה ולא אינדקס מחוץ לתחום — אמצע שאינו האמצע.',
    findingProof: 'ההוכחה הייתה על המספרים השלמים; הקוד היה על הטיפוס',
    findingProofBody:
      'זה הלקח, והוא אינו על חיפוש בינארי. הוכחת נכונות היא על האובייקטים המתמטיים שבהם היא כתובה, והיא אינה מתרחבת לטיפוס שמממש אותם בקירוב. החלופה ‎low + (high − low) / 2‎ עולה חיסור אחד ומסירה שאלה שלמה — ולכל מערך שמישהו באמת יאנדקס, שני הכללים נותנים אותו מספר.',
    bigintHead: 'BigInt, שהוא מדויק עד שמשהו ממיר אותו',
    bigint1:
      'אין תקרה ואין צל של 32 סיביות, וזה הטיפוס הנכון למזהים ולסכומי כסף. הסיכון כולו יושב בהמרה, ושום דבר אינו מתריע עליה: ‎JSON.stringify‎ מסרב ל-BigInt מפורשות, וזה הגון; ‎Number(id)‎ אינו מסרב, וגם לא מחרוזת תבנית ואחריה ‎parseInt‎.',
    bigintTable: 'הלוך ושוב דרך double',
    valueColumn: 'הערך',
    throughColumn: 'אחרי Number()',
    survivesColumn: 'שרד?',
    bigint2:
      'מזהה בן תשע־עשרה ספרות מהסוג ש-API מחזיר חוזר משונה בשלוש ספרותיו האחרונות — ונראה בדיוק כמו מזהה תקין.',
    findingConvert: 'הסירוב להתערבב הוא החלק היחיד שכן מדווח',
    findingConvertBody:
      '‎1n + 1‎ זורק ‎TypeError‎, וגם מערכת הטיפוסים מסרבת. זו ההחלטה שהופכת את BigInt לשינוי בכל ביטוי שהוא נוגע בו ולא ל-drop-in — וזה גם המקום היחיד בכל השיעור הזה שבו טעות מדווחת ברגע שהיא נעשית.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שלושה טיפוסי שלמים חיים כאן זה לצד זה: ה-double עד ‎2⁵³‎, ה-int32 החבוי שבאופרטורים הביטיים, ו-BigInt המדויק. אף אחד מהם אינו מתריע כשהוא נגמר — ‎2⁵³ + 1‎ מתעגל, ‎| 0‎ עוטף, ו-‎Number(bigint)‎ מקצץ. השאלה המעשית אינה "כמה גדול המספר שלי" אלא "מה קורה בגבול", והתשובה בכל שלושת המקרים היא: שקט.',
  },
  en: {
    intro1:
      'This language has no integers. Every "integer" is a double wearing an integer’s clothes, which works perfectly up to 2⁵³ and then stops working, with no boundary to catch. The literal 9007199254740993 is perfectly valid, it parses without complaint, and it is the number 9007199254740992.',
    intro2:
      'Underneath there is a second integer type nobody asked for: the bitwise operators convert their operands to *signed 32-bit* integers. So 1 << 31 is negative, and x | 0 — written a million times as "make this an integer" — silently wraps anything past two billion. And a third: BigInt, which is exact and deliberately refuses to mix with Number.',
    ceilingHead: 'The ceiling 2⁵³ puts on counting',
    ceiling1:
      'The ceiling is found here by search rather than quoted: climb powers of two until n + 1 === n. The answer is 2⁵³, and the point of computing it is that the same search, on any other numeric type, finds *its* ceiling — there is always one.',
    magnitudeLabel: 'Magnitude (power of ten)',
    readoutMagnitude: 'Magnitude',
    readoutSpacing: 'Spacing between integers',
    readoutSafe: 'Still safe?',
    readoutCeiling: 'The ceiling found',
    ceiling2:
      'The spacing doubles each binade: 1 below 2⁵³, then 2, then 4. At 1e18 — the number of seconds in a thousand years, or a Twitter id — the representable integers are 128 apart.',
    findingLiteral: 'The literal is accepted and changed',
    findingLiteralBody:
      'No run-time error, and no loss of a trailing digit a reader would notice: the source says ...993 and the program holds ...992. A fair correction to my own phrasing: the linter does catch this. The no-loss-of-precision rule warned on exactly this line, and I had to silence it to show you the line at all. But it looks at *literals in the source* — and the real source of the problem is JSON.parse, where a nineteen-digit id arrives from an API and breaks before you have touched it, with no literal to warn about.',
    ceiling3:
      'And a counter does not throw when it reaches the ceiling — it silently stops counting while continuing to run. Adding 1 to 2⁵³ − 2 works once, works again, and then does nothing. For ever.',
    findingCounter: 'A loop that runs forever without advancing',
    findingCounterBody:
      'This is the worst pattern in the file: while (i < limit) i += 1 with a limit above 2⁵³ is an infinite loop that does not look like one. The condition is true, the body executes, the line i += 1 is correct in every textbook — and the value does not change.',
    bitsHead: 'The signed 32-bit integer nobody declared',
    bits1:
      'The bitwise operators convert to int32, and the shift count is taken modulo 32. So 1 << 32 is not 4,294,967,296 and is not 0 — it is 1.',
    bitsTable: 'The expression, and what it actually returns',
    expressionColumn: 'Expression',
    resultColumn: 'Result',
    expectedColumn: 'What it was written for',
    bits2:
      'Three billion — an ordinary count of milliseconds, bytes or rows — comes back negative from x | 0. x >>> 0 returns it correctly, and returns −1 as 4,294,967,295, so even the "fix" is a different type rather than a wider one.',
    findingTilde: '~~x is a fast truncation to 32 bits, not a fast truncation',
    findingTildeBody:
      'The ~~x idiom is still recommended in places as a fast Math.trunc. It is a truncation to 32 bits, which is a different operation with the same name: below 2³¹ the two agree exactly, and immediately above it they part company. A test on small input — that is, every reasonable unit test — passes.',
    divisionHead: 'Division, which rounds in two directions',
    division1:
      'Integer division by truncation (towards zero) and by flooring (towards −∞) agree for positive operands and differ by one for negative ones. Almost every language picks one without saying so: C, Java, C# and Math.trunc truncate; Python’s // and Math.floor floor.',
    divisionTable: 'The same division, four answers',
    pairColumn: 'Expression',
    truncatedColumn: 'Truncated',
    flooredColumn: 'Floored',
    remainderColumn: '% (remainder)',
    moduloColumn: 'Modulo',
    division2:
      '% takes the sign of the dividend and a modulo takes the sign of the divisor — and only one of them is what an index into an array of n buckets needs. A hash bucket written with one and read with the other is a bug that appears only for negative keys.',
    midpointHead: 'The binary search that was wrong for twenty years',
    midpoint1:
      'Joshua Bloch’s 2006 note on java.util.Arrays.binarySearch: (low + high) / 2 overflows a 32-bit int for arrays past a billion entries, and the bug stood for nine years with a published correctness proof beside it. The proof was right — it was about the integers, and the code was about int.',
    readoutNaive: 'Naive midpoint',
    readoutSafeMid: 'Safe midpoint',
    readoutGap: 'Difference',
    readoutSteps: 'Steps over a thousand entries',
    midpoint2:
      'This language has no overflow to find — and measuring it showed the same bug arriving by another road. At low = 2⁵² and high = 2⁵³ − 1 the sum is 13,510,798,882,111,487, which is outside the safe range, so it rounds: the naive midpoint comes back one higher than the real one. Not an exception and not an out-of-range index — a midpoint that is not the midpoint.',
    findingProof: 'The proof was about the integers; the code was about the type',
    findingProofBody:
      'That is the lesson, and it is not about binary search. A correctness proof is about the mathematical objects it is written in, and it does not extend to a type that approximates them. The alternative, low + (high − low) / 2, costs one subtraction and removes a whole question — and for every array anyone will actually index, the two rules give the same number.',
    bigintHead: 'BigInt, which is exact until something converts it',
    bigint1:
      'No ceiling and no 32-bit shadow, which makes it the right type for identifiers and for money. All the risk sits in the conversion, and nothing warns about it: JSON.stringify refuses a BigInt outright, which is honest; Number(id) does not, and neither does a template string followed by parseInt.',
    bigintTable: 'A round trip through a double',
    valueColumn: 'Value',
    throughColumn: 'After Number()',
    survivesColumn: 'Survives?',
    bigint2:
      'A nineteen-digit identifier of the kind an API returns comes back changed in its last three digits — and looks exactly like a valid identifier.',
    findingConvert: 'The refusal to mix is the one part that does report',
    findingConvertBody:
      '1n + 1 throws a TypeError, and the type system refuses as well. That is the decision which makes BigInt a change to every expression it touches rather than a drop-in — and it is also the only place in this whole lesson where a mistake is reported at the moment it is made.',
    closeHead: 'What to take from this',
    close1:
      'Three integer types live here side by side: the double up to 2⁵³, the hidden int32 in the bitwise operators, and the exact BigInt. None of them warns when it runs out — 2⁵³ + 1 rounds, | 0 wraps, and Number(bigint) truncates. The practical question is not "how big is my number" but "what happens at the boundary", and in all three cases the answer is: silence.',
  },
}

const DIVISIONS: [number, number][] = [
  [7, 2],
  [-7, 2],
  [7, -3],
  [-7, -3],
]

// The linter's no-loss-of-precision rule warns on this literal, and silencing it is part of the
// finding below rather than a workaround: the rule is right, the warning is the point, and the line
// cannot be shown without it.
// oxlint-disable-next-line no-loss-of-precision
const literalsAreEqual = 9_007_199_254_740_993 === 9_007_199_254_740_992

export default function IntegersLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const [power, setPower] = useState(15)

  const magnitude = 10 ** power
  const low = 2 ** 52
  const high = 2 ** 53 - 1
  const sorted = Array.from({ length: 1000 }, (_, i) => i * 3)

  const bitRows: [string, string, string][] = [
    ['1 << 30', String(shiftLeft(30)), '1073741824'],
    ['1 << 31', String(shiftLeft(31)), '2147483648'],
    ['1 << 32', String(shiftLeft(32)), '4294967296'],
    ['3e9 | 0', String(toInt32(3e9)), '3000000000'],
    ['3e9 >>> 0', String(toUint32(3e9)), '3000000000'],
    ['~~3e9', String(truncations(3e9).doubleTilde), '3000000000'],
    ['Math.trunc(3e9)', String(truncations(3e9).trunc), '3000000000'],
  ]

  const bigRows: bigint[] = [
    2n ** 53n,
    2n ** 53n + 1n,
    1_234_567_890_123_456_789n,
    exactSum([10n ** 30n, 1n]),
  ]

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.ceilingHead}</h2>
      <p>{copy.ceiling1}</p>

      <Controls>
        <Slider label={copy.magnitudeLabel} value={power} min={6} max={20} onChange={setPower} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutMagnitude} value={`1e${power}`} />
        <Readout label={copy.readoutSpacing} value={integerSpacing(magnitude).toLocaleString(locale)} />
        <Readout label={copy.readoutSafe} value={String(isSafe(magnitude))} />
        <Readout label={copy.readoutCeiling} value={findIntegerCeiling().toLocaleString(locale)} />
      </Readouts>

      <p>{copy.ceiling2}</p>

      <Finding title={copy.findingLiteral}>
        <p>{copy.findingLiteralBody}</p>
        <p>
          <Mono>{`9007199254740993 === 9007199254740992  →  ${literalsAreEqual}`}</Mono>
          <br />
          <Mono>{`MAX_SAFE_INTEGER = ${SAFE_LIMIT}`}</Mono>
        </p>
      </Finding>

      <p>{copy.ceiling3}</p>

      <Finding title={copy.findingCounter}>
        <p>{copy.findingCounterBody}</p>
        <p>
          <Mono>{`from 2^53 − 2, ten attempts: advanced ${countUntilStuck(2 ** 53 - 2, 10).stuckAfter} times`}</Mono>
          <br />
          <Mono>{`from 2^53,     ten attempts: advanced ${countUntilStuck(2 ** 53, 10).stuckAfter} times`}</Mono>
        </p>
      </Finding>

      <h2>{copy.bitsHead}</h2>
      <p>{copy.bits1}</p>

      <DataTable
        caption={copy.bitsTable}
        head={[copy.expressionColumn, copy.resultColumn, copy.expectedColumn]}
        rows={bitRows.map(([expression, result, expected]) => ({
          key: expression,
          cells: [<Mono key="e">{expression}</Mono>, result, expected],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.bits2}</p>

      <Finding title={copy.findingTilde}>
        <p>{copy.findingTildeBody}</p>
        <p>
          <Mono>{`~~(-7.5) = ${truncations(-7.5).doubleTilde}, Math.trunc(-7.5) = ${
            truncations(-7.5).trunc
          }, Math.floor(-7.5) = ${truncations(-7.5).floor}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.divisionHead}</h2>
      <p>{copy.division1}</p>

      <DataTable
        caption={copy.divisionTable}
        head={[
          copy.pairColumn,
          copy.truncatedColumn,
          copy.flooredColumn,
          copy.remainderColumn,
          copy.moduloColumn,
        ]}
        rows={DIVISIONS.map(([numerator, denominator]) => {
          const quotient = divide(numerator, denominator)
          const rest = remainders(numerator, denominator)
          return {
            key: `${numerator}/${denominator}`,
            cells: [
              <Mono key="p">{`${numerator} / ${denominator}`}</Mono>,
              String(quotient.truncated),
              String(quotient.floored),
              String(rest.remainder),
              String(rest.modulo),
            ],
            numeric: [false, true, true, true, true],
          }
        })}
      />

      <p>{copy.division2}</p>

      <h2>{copy.midpointHead}</h2>
      <p>{copy.midpoint1}</p>

      <Readouts>
        <Readout label={copy.readoutNaive} value={midpointNaive(low, high).toLocaleString(locale)} />
        <Readout label={copy.readoutSafeMid} value={midpointSafe(low, high).toLocaleString(locale)} />
        <Readout label={copy.readoutGap} value={String(midpointNaive(low, high) - midpointSafe(low, high))} />
        <Readout label={copy.readoutSteps} value={String(binarySearch(sorted, 999).steps)} />
      </Readouts>

      <p>{copy.midpoint2}</p>

      <Finding title={copy.findingProof}>
        <p>{copy.findingProofBody}</p>
        <p>
          <Mono>{`low + high      = ${low + high}`}</Mono>
          <br />
          <Mono>{`MAX_SAFE_INTEGER = ${SAFE_LIMIT}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.bigintHead}</h2>
      <p>{copy.bigint1}</p>

      <DataTable
        caption={copy.bigintTable}
        head={[copy.valueColumn, copy.throughColumn, copy.survivesColumn]}
        rows={bigRows.map((value) => ({
          key: String(value),
          cells: [
            <Mono key="v">{String(value)}</Mono>,
            <Mono key="t">{Number(value).toLocaleString('en-US', { useGrouping: false })}</Mono>,
            String(survivesNumber(value)),
          ],
          numeric: [false, false, false],
        }))}
      />

      <p>{copy.bigint2}</p>

      <Finding title={copy.findingConvert}>
        <p>{copy.findingConvertBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
