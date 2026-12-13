import { useMemo } from 'react'
import {
  ROUND_TRIP_DIGITS,
  coerce,
  convert,
  exactDecimal,
  formatForLocale,
  parseJsonNumber,
  readLocalised,
  roundToDecimals,
  roundTripsAsFixed,
  roundTripsAsString,
  roundTripsAt,
  throughJson,
  toNumber,
} from '../numerics/parsing'
import { DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'fourHead'
  | 'four1'
  | 'fourTable'
  | 'inputColumn'
  | 'parseIntColumn'
  | 'parseInt10Column'
  | 'parseFloatColumn'
  | 'numberColumn'
  | 'four2'
  | 'findingEmpty'
  | 'findingEmptyBody'
  | 'findingRadix'
  | 'findingRadixBody'
  | 'coerceHead'
  | 'coerce1'
  | 'coerceTable'
  | 'valueColumn'
  | 'resultColumn'
  | 'coerce2'
  | 'findingExponentDigit'
  | 'findingExponentDigitBody'
  | 'safeHead'
  | 'safe1'
  | 'readoutPlain'
  | 'readoutExponent'
  | 'readoutHex'
  | 'readoutEmpty'
  | 'safe2'
  | 'fixedHead'
  | 'fixed1'
  | 'fixedTable'
  | 'typedColumn'
  | 'storedColumn'
  | 'fixedColumn'
  | 'multiplyColumn'
  | 'fixed2'
  | 'findingFixed'
  | 'findingFixedBody'
  | 'tripHead'
  | 'trip1'
  | 'readoutString'
  | 'readoutFixed'
  | 'readoutSixteen'
  | 'readoutSeventeen'
  | 'trip2'
  | 'findingDigits'
  | 'findingDigitsBody'
  | 'jsonHead'
  | 'json1'
  | 'jsonTable'
  | 'writtenColumn'
  | 'readColumn'
  | 'survivedColumn'
  | 'json2'
  | 'localeHead'
  | 'locale1'
  | 'localeTable'
  | 'localeColumn'
  | 'textColumn'
  | 'locale2'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'כל מספר שמגיע לתוכנית מבחוץ — טופס, CSV, מחרוזת שאילתה, API — מגיע כטקסט ועובר המרה. השפה הזאת מציעה ארבע המרות שחולקות זו על זו על קלט רגיל לחלוטין, ואף אחת מהן אינה מדווחת על כישלון באופן שכישלון צריך להיות מדווח.',
    intro2:
      '‎parseInt‎ קורא תחילית ומתעלם מהשאר; ‎parseFloat‎ קורא תחילית ארוכה יותר; ‎Number‎ דורש את כל המחרוזת — חוץ מהמחרוזת הריקה, שהיא אפס. וה-‎+‎ האונרי הוא ‎Number‎ באיות אחר, ולכן גם הוא אינו הבטוח.',
    fourHead: 'ארבע המרות, אותו קלט',
    four1:
      'כל שורה כאן היא מחרוזת שמופיעה בנתונים אמיתיים. אין בטבלה אפילו מקרה קצה אחד שהומצא.',
    fourTable: 'אותה מחרוזת, ארבע תשובות',
    inputColumn: 'הקלט',
    parseIntColumn: 'parseInt',
    parseInt10Column: 'parseInt(·, 10)',
    parseFloatColumn: 'parseFloat',
    numberColumn: 'Number',
    four2:
      'השורה ‎"1e3"‎ היא זו ששוברת CSV: סימון מדעי הוא דבר רגיל בנתונים מיוצאים, ו-‎parseInt‎ קורא את ה-1 ועוצר.',
    findingEmpty: 'המחרוזת הריקה היא אפס',
    findingEmptyBody:
      'זו ההמרה שמגיעה לייצור. שדה טופס שלא נגעו בו הוא ‎""‎, ו-‎Number("")‎ הוא 0 — כך שכמות חסרה הפכה לכמות של אפס, שעוברת ולידציה, נשמרת ונשלחת. גם ‎"   "‎ ו-‎"\\n\\t"‎ הם אפס. ‎parseInt‎ דווקא מחזיר NaN כאן, וזו הפעם היחידה בשיעור הזה שבה הוא ההגון מבין השניים.',
    findingRadix: 'להעביר בסיס 10 משנה את התשובה, לא מבהיר אותה',
    findingRadixBody:
      '"תמיד להעביר את הבסיס" היא העצה המקובלת, והיא נכונה — אבל לא מפני שהבסיס מיותר. ‎parseInt("0x10")‎ הוא 16 ו-‎parseInt("0x10", 10)‎ הוא 0: שתי הקריאות הן פונקציות שונות של אותה מחרוזת, ואף אחת מהן אינה מדווחת שהיא התעלמה מרוב התווים.',
    coerceHead: 'וערך שאינו מחרוזת אינו עובר ניתוח כלל',
    coerce1:
      'לפני שמגיעים לפענוח, יש את ההמרה שאיש אינו בודק — מה קורה כשהערך אינו מחרוזת מלכתחילה:',
    coerceTable: 'Number של מה שאינו טקסט',
    valueColumn: 'הערך',
    resultColumn: 'Number(·)',
    coerce2:
      'שדה חסר ומערך ריק שניהם מגיעים כאפס, ו-‎null‎ ו-‎undefined‎ — שני האיותים של "אין ערך" — נותנים תשובות שונות.',
    findingExponentDigit: 'parseInt של מספר זעיר קורא את המעריך כספרה',
    findingExponentDigitBody:
      '‎parseInt‎ ממירה את הארגומנט שלה למחרוזת קודם. ‎String(5e-7)‎ הוא ‎"5e-7"‎, ולכן ‎parseInt(0.0000005)‎ מחזיר 5 — גדול פי שמונה מיליון מהקלט, מפונקציה שקיבלה *מספר* מלכתחילה. ו-‎parseInt(1e21)‎ הוא 1.',
    safeHead: 'ההמרה שכן כדאי',
    safe1:
      'ולידציה ואז המרה, או כישלון רועש. שתים־עשרה שורות, והסיבה לכתוב אותן היא שכל קיצור למעלה הופך קלט פגום למספר סביר:',
    readoutPlain: 'toNumber("42")',
    readoutExponent: 'toNumber("1e3")',
    readoutHex: 'toNumber("0x10")',
    readoutEmpty: 'toNumber("")',
    safe2:
      'כל אחד מהסירובים האלה ניתן להתרה במפורש — ‎{ allowExponent: true }‎ — וזה ההבדל כולו: הקורא בוחר מה מותר, במקום שהפונקציה תבחר בשבילו ותשתוק.',
    fixedHead: 'toFixed, שמעגל את המספר שבאמת נמצא שם',
    fixed1:
      '‎(1.005).toFixed(2)‎ הוא ‎"1.00"‎, וזו אינה תקלה ואינה בחירת מצב עיגול. 1.005 נשמר כ-‎1.0049999999999998934‎, ולכן עיגולו לשתי ספרות הוא 1.00:',
    fixedTable: 'מה שהוקלד, מה שנשמר, ומה שחוזר',
    typedColumn: 'הוקלד',
    storedColumn: 'נשמר באמת',
    fixedColumn: 'toFixed',
    multiplyColumn: 'Math.round(x·100)/100',
    fixed2:
      'והוא מעגל *כלפי מעלה* בכל מקום שבו הערך השמור באמת מעל החצי — ‎1.55‎ נשמר גבוה מעט ויוצא ‎1.6‎. אין כלל כמו "תמיד כלפי מטה" שאפשר לעקוף.',
    findingFixed: 'שתי השיטות מסכימות, והתיקון אינו אף אחת מהן',
    findingFixedBody:
      '‎Math.round(x * 100) / 100‎ הוא התיקון התוצרת־בית הנפוץ, והוא נכשל על אותו ערך בדיוק: ‎1.005 * 100‎ הוא ‎100.49999999999999‎. שתי השיטות מחזירות 1, ושתיהן "שגויות" רק מול העשרוני שהמשתמש הקליד — שמעולם לא היה בתוכנית. התיקון אינו פונקציית עיגול טובה יותר: הוא לא להמיר את העשרוני ל-double מלכתחילה.',
    tripHead: 'הלוך ושוב, נמדד',
    trip1:
      '‎String‎ מייצר את העשרוני הקצר ביותר שנקרא בחזרה כאותו double — זו הבטחה, לא מקרה. ‎toFixed(6)‎ מייצר שש ספרות, וזו המרה מאבדת עבור כל ערך שיש בו יותר מידע מזה:',
    readoutString: 'כשלונות דרך String',
    readoutFixed: 'כשלונות דרך toFixed(6)',
    readoutSixteen: 'כשלונות ב-16 ספרות',
    readoutSeventeen: 'כשלונות ב-17 ספרות',
    trip2:
      'עשרים אלף ערכים בכל בדיקה. ‎String‎ אף פעם לא מאבד, ‎toFixed(6)‎ מאבד *תמיד*.',
    findingDigits: 'שבע־עשרה ספרות, לא חמש־עשרה',
    findingDigitsBody:
      'double נושא כ-15.95 ספרות עשרוניות, ו"בערך 15" הוא המספר שמצוטט ברוב המקומות. נמדד: ב-16 ספרות כרבע מהערכים אינם חוזרים כעצמם, וב-15 רובם אינם. שבע־עשרה מדויק עבור כל double שקיים, וזה המספר שצריך להיות בקובץ הייצוא.',
    jsonHead: 'JSON, שבו חישוב שנכשל הופך לשדה חסר',
    json1:
      '‎JSON.stringify(Infinity)‎ הוא המחרוזת ‎"null"‎, וכך גם של NaN. אין שגיאה ואין אזהרה:',
    jsonTable: 'ערך דרך JSON',
    writtenColumn: 'נכתב',
    readColumn: 'נקרא בחזרה',
    survivedColumn: 'שרד?',
    json2:
      'המקבל רואה null ואינו יכול להבחין בינו לבין שדה שמעולם לא נקבע — כך שחילוק באפס במעלה הזרם מגיע כנתון חסר במורד הזרם. ומספרים שלמים גדולים מאבדים את ספרותיהם האחרונות באותה שתיקה: ‎JSON.parse("9007199254740993")‎ הוא ‎9007199254740992‎.',
    localeHead: 'לוקאל, ומפריד אלפים שהופך לנקודה עשרונית',
    locale1:
      'גרמנית כותבת ‎1.234,5‎ במקום שאנגלית כותבת ‎1,234.5‎. אף אחת מארבע ההמרות אינה מודעת ללוקאל:',
    localeTable: 'אותו מספר, שני לוקאלים, קריאה חזרה',
    localeColumn: 'הלוקאל',
    textColumn: 'הטקסט',
    locale2:
      '‎Number‎ דוחה את שתיהן, וזו התשובה ההגונה. ‎parseFloat‎ קורא את הצורה הגרמנית כ-1.234 — הספרות הנכונות, קטן פי אלף, ובלי שום סימן שמשהו קרה. מספר שעוצב לתצוגה ואז נקרא בחזרה הוא הדרך הנפוצה ביותר שבה מפריד אלפים הופך לנקודה עשרונית.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'הקריאה והכתיבה הן אותה בעיה פעמיים. בקריאה: אין המרה "בטוחה" בין הארבע, ולכן כותבים ולידציה ואז המרה, ומחליטים במפורש אם מעריך, בסיס הקסדצימלי או מחרוזת ריקה מותרים. בכתיבה: ‎String‎ שומר הכול ו-‎toFixed‎ מאבד הכול, ולתצוגה זה בסדר ולאחסון זה לא. ואם המספר הוא כסף — אל תמירו אותו ל-double בכלל; שם זה כבר לא שאלה של עיגול.',
  },
  en: {
    intro1:
      'Every number that reaches a program from outside — a form, a CSV, a query string, an API — arrives as text and is converted. This language offers four conversions that disagree with each other on entirely ordinary input, and none of them reports a failure the way a failure should be reported.',
    intro2:
      'parseInt reads a prefix and ignores the rest; parseFloat reads a longer prefix; Number demands the whole string — except for the empty string, which is zero. And unary + is Number under another spelling, so it is not the safe one either.',
    fourHead: 'Four conversions, the same input',
    four1:
      'Every row here is a string that appears in real data. There is not one invented edge case in the table.',
    fourTable: 'The same string, four answers',
    inputColumn: 'Input',
    parseIntColumn: 'parseInt',
    parseInt10Column: 'parseInt(·, 10)',
    parseFloatColumn: 'parseFloat',
    numberColumn: 'Number',
    four2:
      'The "1e3" row is the one that breaks a CSV: scientific notation is ordinary in exported data, and parseInt reads the 1 and stops.',
    findingEmpty: 'The empty string is zero',
    findingEmptyBody:
      'This is the conversion that reaches production. An untouched form field is "", and Number("") is 0 — so a missing quantity has become a quantity of zero, which validates, stores and ships. "   " and "\\n\\t" are zero too. parseInt returns NaN here, the one time in this lesson that it is the honest one of the two.',
    findingRadix: 'Passing radix 10 changes the answer rather than clarifying it',
    findingRadixBody:
      '"Always pass the radix" is the standard advice and it is right — but not because the radix is redundant. parseInt("0x10") is 16 and parseInt("0x10", 10) is 0: the two calls are different functions of the same string, and neither reports that it ignored most of the characters.',
    coerceHead: 'And a non-string is never parsed at all',
    coerce1:
      'Before any parsing there is the conversion nobody checks — what happens when the value was not a string to begin with:',
    coerceTable: 'Number of things that are not text',
    valueColumn: 'Value',
    resultColumn: 'Number(·)',
    coerce2:
      'A missing field and an empty array both arrive as zero, and null and undefined — the two spellings of "no value" — give different answers.',
    findingExponentDigit: 'parseInt of a tiny number reads its exponent as a digit',
    findingExponentDigitBody:
      'parseInt converts its argument to a string first. String(5e-7) is "5e-7", so parseInt(0.0000005) returns 5 — eight million times larger than the input, from a function that was handed a *number* to begin with. And parseInt(1e21) is 1.',
    safeHead: 'The conversion worth writing',
    safe1:
      'Validate, then convert, or fail loudly. Twelve lines, and the reason to write them is that every shortcut above turns malformed input into a plausible number:',
    readoutPlain: 'toNumber("42")',
    readoutExponent: 'toNumber("1e3")',
    readoutHex: 'toNumber("0x10")',
    readoutEmpty: 'toNumber("")',
    safe2:
      'Each of those refusals can be lifted explicitly — { allowExponent: true } — and that is the whole difference: the caller decides what is allowed, instead of the function deciding and saying nothing.',
    fixedHead: 'toFixed, which rounds the number that is actually there',
    fixed1:
      '(1.005).toFixed(2) is "1.00", and that is neither a bug nor a rounding-mode choice. 1.005 is stored as 1.0049999999999998934, so rounding it to two decimals is 1.00:',
    fixedTable: 'What was typed, what is stored, and what comes back',
    typedColumn: 'Typed',
    storedColumn: 'Actually stored',
    fixedColumn: 'toFixed',
    multiplyColumn: 'Math.round(x·100)/100',
    fixed2:
      'And it rounds *up* wherever the stored value really is above the half — 1.55 is stored slightly high and comes back as 1.6. There is no rule like "always down" to work around.',
    findingFixed: 'Both methods agree, and the fix is neither of them',
    findingFixedBody:
      'Math.round(x * 100) / 100 is the common hand-rolled version, and it fails on exactly the same value: 1.005 * 100 is 100.49999999999999. Both return 1, and both are "wrong" only against the decimal the user typed — which was never in the program. The fix is not a better rounding function: it is to not have converted the decimal to a double in the first place.',
    tripHead: 'Round trips, measured',
    trip1:
      'String produces the shortest decimal that reads back as the same double — a promise, not a coincidence. toFixed(6) produces six decimals, which for any value carrying more information than that is a lossy conversion:',
    readoutString: 'Failures via String',
    readoutFixed: 'Failures via toFixed(6)',
    readoutSixteen: 'Failures at 16 digits',
    readoutSeventeen: 'Failures at 17 digits',
    trip2:
      'Twenty thousand values per check. String never loses one; toFixed(6) loses *every* one.',
    findingDigits: 'Seventeen digits, not fifteen',
    findingDigitsBody:
      'A double carries about 15.95 decimal digits, and "about 15" is the figure quoted in most places. Measured: at 16 digits roughly a quarter of all values do not come back as themselves, and at 15 most do not. Seventeen is exact for every double there is, and seventeen is the number that belongs in the export file.',
    jsonHead: 'JSON, where a failed computation becomes a missing field',
    json1:
      'JSON.stringify(Infinity) is the string "null", and so is JSON.stringify(NaN). No error and no warning:',
    jsonTable: 'A value through JSON',
    writtenColumn: 'Written',
    readColumn: 'Read back',
    survivedColumn: 'Survived?',
    json2:
      'The receiver sees a null and cannot tell it from a field that was never set — so a division by zero upstream arrives as missing data downstream. Large integers lose their last digits by the same silence: JSON.parse("9007199254740993") is 9007199254740992.',
    localeHead: 'Locale, and a thousands separator that becomes a decimal point',
    locale1:
      'German writes 1.234,5 where English writes 1,234.5. None of the four conversions is locale-aware:',
    localeTable: 'The same number, two locales, read back',
    localeColumn: 'Locale',
    textColumn: 'Text',
    locale2:
      'Number refuses both, which is the honest answer. parseFloat reads the German form as 1.234 — the right digits, a thousand times too small, with no sign that anything happened. A number formatted for display and then read back is the commonest way a thousands separator becomes a decimal point.',
    closeHead: 'What to take from this',
    close1:
      'Reading and writing are the same problem twice. Reading: none of the four conversions is the "safe" one, so write a validation and then a conversion, and decide explicitly whether an exponent, a hex literal or an empty string is allowed. Writing: String keeps everything and toFixed loses everything, which is fine for display and not for storage. And if the number is money, do not convert it to a double at all — there it stopped being a question of rounding.',
  },
}

const SAMPLES = ['42', '08', '0x10', '1e3', '12px', '', '1,000', '1.2.3', '1e', '0b101', 'Infinity']
const COERCIONS: [string, unknown][] = [
  ['null', null],
  ['undefined', undefined],
  ['[]', []],
  ['[5]', [5]],
  ['[1, 2]', [1, 2]],
  ['true', true],
]
const FIXED_SAMPLES = [1.005, 1.015, 8.575, 2.675, 1.45, 1.55, 1234.5678]
const JSON_SAMPLES = [1.5, Number.POSITIVE_INFINITY, Number.NaN, 0.1]
const LOCALES = ['en-US', 'de-DE', 'fr-FR']

function attempt(run: () => number): string {
  try {
    return String(run())
  } catch (error) {
    return `throws: ${(error as Error).name}`
  }
}

export default function ParsingLesson() {
  const { copy, locale } = useLessonText(TEXT)

  const trips = useMemo(() => {
    let state = 123_456_789
    const next = () => {
      state = (state * 1_103_515_245 + 12_345) % 2 ** 31
      return state / 2 ** 31
    }
    let stringFailures = 0
    let fixedFailures = 0
    let at16 = 0
    let at17 = 0
    for (let i = 0; i < 20_000; i += 1) {
      const value = next() * 1_000_000
      if (!roundTripsAsString(value)) stringFailures += 1
      if (!roundTripsAsFixed(value, 6)) fixedFailures += 1
      if (!roundTripsAt(value, 16)) at16 += 1
      if (!roundTripsAt(value, 17)) at17 += 1
    }
    return { stringFailures, fixedFailures, at16, at17 }
  }, [])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.fourHead}</h2>
      <p>{copy.four1}</p>

      <DataTable
        caption={copy.fourTable}
        head={[
          copy.inputColumn,
          copy.parseIntColumn,
          copy.parseInt10Column,
          copy.parseFloatColumn,
          copy.numberColumn,
        ]}
        rows={SAMPLES.map((text) => {
          const result = convert(text)
          return {
            key: text || 'empty',
            cells: [
              <Mono key="i">{JSON.stringify(text)}</Mono>,
              String(result.parseIntNoRadix),
              String(result.parseIntBase10),
              String(result.parseFloat),
              String(result.number),
            ],
            numeric: [false, true, true, true, true],
          }
        })}
      />

      <p>{copy.four2}</p>

      <Finding title={copy.findingEmpty}>
        <p>{copy.findingEmptyBody}</p>
        <p>
          <Mono>{`Number("")    = ${Number('')}`}</Mono>
          <br />
          <Mono>{`Number("   ") = ${Number('   ')}`}</Mono>
        </p>
      </Finding>

      <Finding title={copy.findingRadix}>
        <p>{copy.findingRadixBody}</p>
      </Finding>

      <h2>{copy.coerceHead}</h2>
      <p>{copy.coerce1}</p>

      <DataTable
        caption={copy.coerceTable}
        head={[copy.valueColumn, copy.resultColumn]}
        rows={COERCIONS.map(([label, value]) => ({
          key: label,
          cells: [<Mono key="v">{label}</Mono>, String(coerce(value))],
          numeric: [false, true],
        }))}
      />

      <p>{copy.coerce2}</p>

      <Finding title={copy.findingExponentDigit}>
        <p>{copy.findingExponentDigitBody}</p>
        <p>
          <Mono>{`String(5e-7)        = ${String(0.000_000_5)}`}</Mono>
          <br />
          <Mono>{`parseInt(0.0000005) = ${Number.parseInt(String(0.000_000_5), 10)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.safeHead}</h2>
      <p>{copy.safe1}</p>

      <Readouts>
        <Readout label={copy.readoutPlain} value={attempt(() => toNumber('42'))} />
        <Readout label={copy.readoutExponent} value={attempt(() => toNumber('1e3'))} />
        <Readout label={copy.readoutHex} value={attempt(() => toNumber('0x10'))} />
        <Readout label={copy.readoutEmpty} value={attempt(() => toNumber(''))} />
      </Readouts>

      <p>{copy.safe2}</p>

      <h2>{copy.fixedHead}</h2>
      <p>{copy.fixed1}</p>

      <DataTable
        caption={copy.fixedTable}
        head={[copy.typedColumn, copy.storedColumn, copy.fixedColumn, copy.multiplyColumn]}
        rows={FIXED_SAMPLES.map((value) => {
          const rounded = roundToDecimals(value, 2)
          return {
            key: String(value),
            cells: [
              <Mono key="t">{String(value)}</Mono>,
              <Mono key="s">{exactDecimal(value)}</Mono>,
              <Mono key="f">{value.toFixed(2)}</Mono>,
              <Mono key="m">{String(rounded.viaMultiply)}</Mono>,
            ],
            numeric: [false, false, false, false],
          }
        })}
      />

      <p>{copy.fixed2}</p>

      <Finding title={copy.findingFixed}>
        <p>{copy.findingFixedBody}</p>
        <p>
          <Mono>{`1.005 * 100 = ${1.005 * 100}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.tripHead}</h2>
      <p>{copy.trip1}</p>

      <Readouts>
        <Readout label={copy.readoutString} value={trips.stringFailures.toLocaleString(locale)} />
        <Readout label={copy.readoutFixed} value={trips.fixedFailures.toLocaleString(locale)} />
        <Readout label={copy.readoutSixteen} value={trips.at16.toLocaleString(locale)} />
        <Readout label={copy.readoutSeventeen} value={trips.at17.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.trip2}</p>

      <Finding title={copy.findingDigits}>
        <p>{copy.findingDigitsBody}</p>
        <p>
          <Mono>{`digits that always round-trip: ${ROUND_TRIP_DIGITS}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.jsonHead}</h2>
      <p>{copy.json1}</p>

      <DataTable
        caption={copy.jsonTable}
        head={[copy.valueColumn, copy.writtenColumn, copy.readColumn, copy.survivedColumn]}
        rows={JSON_SAMPLES.map((value) => {
          const trip = throughJson(value)
          return {
            key: String(value),
            cells: [
              <Mono key="v">{String(value)}</Mono>,
              <Mono key="w">{trip.written}</Mono>,
              <Mono key="r">{String(trip.read)}</Mono>,
              String(trip.survived),
            ],
            numeric: [false, false, false, false],
          }
        })}
      />

      <p>{copy.json2}</p>

      <p>
        <Mono>{`JSON.parse("9007199254740993") = ${parseJsonNumber('9007199254740993')}`}</Mono>
      </p>

      <h2>{copy.localeHead}</h2>
      <p>{copy.locale1}</p>

      <DataTable
        caption={copy.localeTable}
        head={[copy.localeColumn, copy.textColumn, copy.parseFloatColumn, copy.numberColumn]}
        rows={LOCALES.map((name) => {
          const read = readLocalised(1234.5, name)
          return {
            key: name,
            cells: [
              <Mono key="l">{name}</Mono>,
              <Mono key="t">{formatForLocale(1234.5, name)}</Mono>,
              String(read.parseFloat),
              String(read.number),
            ],
            numeric: [false, false, true, true],
          }
        })}
      />

      <p>{copy.locale2}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
