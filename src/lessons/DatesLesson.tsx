import { useMemo, useState } from 'react'
import { formatValue } from '../charts/scale'
import {
  addDays,
  addMonths,
  type CivilDate,
  dayOfWeek,
  daysBetween,
  fromJulianDay,
  isLeapYear,
  toJulianDay,
  yearFraction,
} from '../numerics/dates'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'jdnHead'
  | 'jdn1'
  | 'jdn2'
  | 'readoutJdn'
  | 'readoutWeekday'
  | 'readoutRoundTrip'
  | 'readoutMismatch'
  | 'jdn3'
  | 'findingExhaustive'
  | 'findingExhaustiveBody'
  | 'leapHead'
  | 'leap1'
  | 'leapTable'
  | 'yearColumn'
  | 'leapColumn'
  | 'febColumn'
  | 'leap2'
  | 'findingExcel'
  | 'findingExcelBody'
  | 'monthHead'
  | 'month1'
  | 'monthLabel'
  | 'modeLabel'
  | 'modeClamp'
  | 'modeOverflow'
  | 'readoutStepwise'
  | 'readoutDirect'
  | 'readoutGap'
  | 'readoutDays'
  | 'month2'
  | 'findingAssociative'
  | 'findingAssociativeBody'
  | 'countHead'
  | 'count1'
  | 'countTable'
  | 'conventionColumn'
  | 'fractionColumn'
  | 'interestColumn'
  | 'leapFractionColumn'
  | 'count2'
  | 'findingConvention'
  | 'findingConventionBody'
  | 'dstHead'
  | 'dst1'
  | 'dstTable'
  | 'dateColumn'
  | 'hoursColumn'
  | 'offsetColumn'
  | 'midnightColumn'
  | 'dst2'
  | 'findingMidnight'
  | 'findingMidnightBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'כל שאר השיעורים כאן עוסקים בחשבון ממשי שמקורב בנקודה צפה. זה עוסק בחשבון שהוא *מדויק* ובכל זאת שגוי, כי הפעולות אינן מצייתות לחוקים שהסימון שלהן מרמז עליהם.',
    intro2:
      'הוספת חודש אינה אסוציאטיבית. חיסור שני תאריכים אינו חיסור, כי ימים אינם כולם בני 86,400 שניות. ושנה אינה 365 ימים, והמוסכמה שקובעת כמה היא כן משנה את הריבית על הלוואה בכסף אמיתי. התרופה לשלושתם זהה: להמיר למספר שלם של ימים, לעשות שם את החשבון, ולהמיר בחזרה.',
    jdnHead: 'מספר היום היוליאני',
    jdn1:
      'ספירת ימים רציפה. האלגוריתם כאן הוא days_from_civil של הווארד הינֶנט, זה שוועדת התקן של C++ אימצה, עם עידן של 400 שנה — התקופה שבה הלוח הגרגוריאני חוזר על עצמו בדיוק, 146,097 ימים. אין בו לולאות, אין טבלאות, ואין מקרה מיוחד לפברואר: הזזת תחילת השנה למרץ שמה את החודש בעל האורך המשתנה בסוף, היכן שאינו יכול להפריע לדבר.',
    jdn2: 'בחרו תאריך:',
    readoutJdn: 'מספר היום היוליאני',
    readoutWeekday: 'יום בשבוע (0 = ראשון)',
    readoutRoundTrip: 'כשלונות הלוך-ושוב ב-600,000 ימים',
    readoutMismatch: 'אי-התאמות מול Date ב-100,000 ימים',
    jdn3:
      'שתי נקודות העיגון: 1 בינואר 1970 הוא 2,440,588 ו-1 בינואר 2000 הוא 2,451,545. יום אפס הוא 25 בנובמבר ‎−4713 במספור שנים אסטרונומי.',
    findingExhaustive: 'פונקציה כזאת בודקים ממצה או שלא בודקים בכלל',
    findingExhaustiveBody:
      'שגיאת אחד-בחסר בחשבון העידן מתגלה בכמה כשלונות ליד גבול מאה ושום מקום אחר, ולכן בדיקה נקודתית של כמה תאריכים אינה מוכיחה דבר. בדקתי 600,000 ימים רצופים דרך שתי ההמרות, ו-100,000 מהם גם מול לוח ה-UTC של המנוע עצמו — גם התאריך וגם יום השבוע. אפס כשלונות, אפס אי-התאמות. אם שניהם מסכימים בכל מקום אז או ששניהם נכונים או ששניהם שגויים באותה צורה, והם נכתבו בידי אנשים שונים בהפרש עשורים.',
    leapHead: 'כלל השנה המעוברת, כולל זה ש-Excel עדיין טועה בו',
    leap1: 'מתחלק ב-4, חוץ ממאות, חוץ מכפולות 400:',
    leapTable: 'שש שנים',
    yearColumn: 'שנה',
    leapColumn: 'מעוברת?',
    febColumn: 'ימים בפברואר',
    leap2:
      '97 שנים מעוברות ב-400, ולכן 146,097 ימים — המספר שחשבון העידן בנוי סביבו. והמחזור הוא גם מספר שלם של שבועות: 146,097 חלקי 7 הוא 20,871.',
    findingExcel: 'יום 60 ב-Excel הוא 29 בפברואר 1900, תאריך שלא היה קיים',
    findingExcelBody:
      '1900 אינה מעוברת. Lotus 1-2-3 טעה בזה ב-1983, Excel העתיק את הבאג בכוונה לצורך תאימות ב-1987, והוא עדיין שם. לכן כל תאריך בגיליון לפני 1 במרץ 1900 שגוי בְּיום, וכל ספרייה שקוראת מספרים סדרתיים מגיליון צריכה להחליט אם לשחזר את הבאג. זאת הדוגמה הנקייה ביותר שאני מכיר להחלטת תאימות שהפכה לחלק מהגדרת הפורמט.',
    monthHead: 'הוספת חודש, שאינה חיבור',
    month1:
      'אותו תאריך התחלה, אותו סך של חודשיים, בשתי דרכים. הקיצוץ ל-28 בפברואר בדרך מאבד את ה-31 לצמיתות: אין שום דרך שהשלב השני יידע שהתאריך היה פעם סוף חודש.',
    monthLabel: 'כמה חודשים',
    modeLabel: 'מה לעשות כשאין יום כזה',
    modeClamp: 'לקצץ לסוף החודש',
    modeOverflow: 'לגלוש לחודש הבא',
    readoutStepwise: 'חודש ועוד חודש',
    readoutDirect: 'חודשיים בבת אחת',
    readoutGap: 'ההפרש בימים',
    readoutDays: 'הוספת ימים (אסוציאטיבי תמיד)',
    month2:
      'והתשובה תלויה בשנה שאליה נוחתים: 31 בינואר ועוד חודש הוא 28 בפברואר ב-2023 ו-29 בפברואר ב-2024. מבחן שנכתב באחת מהן ורץ באחרת נכשל מסיבה שאין לה דבר עם הקוד.',
    findingAssociative: 'אין מצב שהופך את הפעולה לאסוציאטיבית',
    findingAssociativeBody:
      'גם מצב הגלישה אינו טוב יותר — הוא רק מפורש: 31 בינואר ועוד חודש הוא 3 במרץ, וגם הוא אינו אסוציאטיבי. אי-האסוציאטיביות היא תכונה של הלוח, לא של המימוש, ולכן כל מה שמימוש יכול לעשות הוא להיות מפורש, וכל מה שמתקשר יכול לעשות הוא לא להוסיף חודשים פעמיים כשהתכוון להוסיף אותם פעם אחת.',
    countHead: 'כמה ארוכה שנה, וזה סעיף בחוזה',
    count1:
      '31 בינואר 2023 עד 31 בינואר 2024 הם 365 ימים בפועל. על מיליון ב-5%, ארבע המוסכמות גובות סכומים שונים:',
    countTable: 'ארבע מוסכמות ספירת ימים',
    conventionColumn: 'המוסכמה',
    fractionColumn: 'חלק מהשנה',
    interestColumn: 'ריבית על מיליון ב-5%',
    leapFractionColumn: 'על שנה מעוברת',
    count2:
      'הפרש של 705.67 על אותה הלוואה באותה תקופה, שנקבע בשורה בחוזה. ורק actual/actual מחזירה 1 בדיוק על שנה מעוברת, כלומר רק היא קוראת לשנה שנה.',
    findingConvention: 'אף אחת אינה נכונה יותר, ולכן השקטה היא הגרועה',
    findingConventionBody:
      'המוסכמה היא חלק מההסכם, לא קירוב להסכם. מערכת שמשתמשת בשקט במוסכמה אחרת מזו שבחוזה אינה "מעט לא מדויקת" — היא בהפרה. לכן yearFraction כאן דורשת את שם המוסכמה כפרמטר ואין לה ברירת מחדל: אין ערך שאפשר לבחור שלא יהיה שגוי עבור מישהו.',
    dstHead: 'חיסור שני תאריכים בחלוקת אלפיות',
    dst1:
      'דרך Date.UTC זה מדויק — ימי UTC באמת כולם בני 86,400,000 אלפיות. בשעון המקומי לא. הסריקה על 10,000 ימים רצופים מצאה כאן מקרה שלא חיפשתי:',
    dstTable: 'מרץ 1996, בשעון ישראל',
    dateColumn: 'התאריך',
    hoursColumn: 'שעת "חצות"',
    offsetColumn: 'היסט UTC (דקות)',
    midnightColumn: 'אורך היום בשעות',
    dst2:
      'בישראל בשנות התשעים שעון הקיץ התחיל בחצות. השעון עבר מ-23:59:59 ב-14 במרץ ישר ל-01:00:00 ב-15 בו — ולכן ל-15 במרץ 1996 אין חצות. new Date(1996, 2, 15) אינו יכול להחזיר שעה 0 ומחזיר 01:00 בשקט.',
    findingMidnight: 'השמירה שכולם כותבים אינה תופסת את זה',
    findingMidnightBody:
      'השמירה המקובלת היא להשוות getTimezoneOffset בשני הקצוות ולסמוך על החיסור רק כששניהם שווים. הסריקה הראתה שהיא אינה מספיקה, והדוגמה הנגדית טובה יותר מהבאג שהיא שמרה מפניו: השעה החסרה דולפת ליום *הבא*. 15 עד 16 במרץ נמדדים 23 שעות — ולשני הקצוות אותו היסט UTC בדיוק, ‎−180, ולכן השמירה עוברת והתשובה עדיין שגויה. הבדיקה הנכונה היא אם חצות המקומית בכלל קיימת. מדדתי: מתוך 10,000 ימים, 3 חסרי חצות, 3 נוספים הם ימי 23-השעות שאחריהם, ו-54 אינם בני 24 שעות בסך הכול.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שלוש הבעיות כאן אינן בעיות של דיוק אלא של חוקיות: פעולה שאינה אסוציאטיבית, יחידה שאינה קבועה, ומוסכמה שאינה יחידה. וכולן נעלמות באותו מהלך — ספירת ימים שלמים, חשבון עליה, המרה רק בקצוות. מספרים שלמים כן מצייתים לחוקים שהסימון שלהם מרמז עליהם, וזה כל מה שנדרש כאן.',
  },
  en: {
    intro1:
      'Every other lesson here is about real arithmetic approximated by floating point. This one is about arithmetic that is *exact* and still wrong, because the operations do not obey the laws their notation implies.',
    intro2:
      'Adding a month is not associative. Subtracting two dates is not a subtraction, because days are not all 86,400 seconds long. And a year is not 365 days, and the convention that says how long it is changes the interest on a loan by real money. The cure for all three is the same: convert to a count of whole days, do the arithmetic there, and convert back.',
    jdnHead: 'The Julian Day Number',
    jdn1:
      "A continuous count of days. The algorithm here is Howard Hinnant's days_from_civil, the one the C++ standard committee adopted, with an era of 400 years — the period over which the Gregorian calendar repeats exactly, 146,097 days. It has no loops, no tables, and no special case for February: shifting the year to start in March puts the variable-length month at the end, where it cannot disturb anything.",
    jdn2: 'Pick a date:',
    readoutJdn: 'Julian Day Number',
    readoutWeekday: 'Day of week (0 = Sunday)',
    readoutRoundTrip: 'Round-trip failures over 600,000 days',
    readoutMismatch: 'Mismatches against Date over 100,000 days',
    jdn3:
      'The two anchors: 1 January 1970 is 2,440,588 and 1 January 2000 is 2,451,545. Day zero is 25 November −4713 in astronomical year numbering.',
    findingExhaustive: 'A function like this is checked exhaustively or not at all',
    findingExhaustiveBody:
      "An off-by-one in the era arithmetic shows up as a handful of failures near a century boundary and nowhere else, so spot-checking a few dates proves nothing. I checked 600,000 consecutive days through both conversions, and 100,000 of them against the engine's own UTC calendar too — both the date and the day of the week. Zero failures, zero mismatches. If the two agree everywhere then either both are right or both are wrong in the same way, and they were written by different people decades apart.",
    leapHead: 'The leap rule, including the one Excel still gets wrong',
    leap1: 'Divisible by 4, except centuries, except multiples of 400:',
    leapTable: 'Six years',
    yearColumn: 'Year',
    leapColumn: 'Leap?',
    febColumn: 'Days in February',
    leap2:
      '97 leap years in 400, so 146,097 days — the number the era arithmetic is built around. And the cycle is a whole number of weeks too: 146,097 divided by 7 is 20,871.',
    findingExcel: "Excel's day 60 is 29 February 1900, a date that did not exist",
    findingExcelBody:
      "1900 is not a leap year. Lotus 1-2-3 got this wrong in 1983, Excel copied the bug deliberately for compatibility in 1987, and it is still there. So every spreadsheet date before 1 March 1900 is off by a day, and every library that reads spreadsheet serial numbers has to decide whether to reproduce the bug. It is the cleanest example I know of a compatibility decision becoming part of a format's definition.",
    monthHead: 'Adding a month, which is not an addition',
    month1:
      'The same starting date, the same total of two months, by two routes. Clamping to 28 February on the way through loses the 31st permanently: there is no way for the second step to know the date used to be the end of a month.',
    monthLabel: 'How many months',
    modeLabel: 'What to do when there is no such day',
    modeClamp: 'Clamp to the end of the month',
    modeOverflow: 'Overflow into the next month',
    readoutStepwise: 'A month, then a month',
    readoutDirect: 'Two months at once',
    readoutGap: 'The gap in days',
    readoutDays: 'Adding days (always associative)',
    month2:
      'And the answer depends on the year it lands in: 31 January plus a month is 28 February in 2023 and 29 February in 2024. A test written in one of those years and run in the other fails for a reason that has nothing to do with the code.',
    findingAssociative: 'There is no mode that makes the operation associative',
    findingAssociativeBody:
      'The overflow mode is not better either — only explicit: 31 January plus a month is 3 March, and it is not associative either. The non-associativity is a property of the calendar, not of the implementation, so all an implementation can do is be explicit, and all a caller can do is never add months twice when it meant to add them once.',
    countHead: 'How long a year is, which is a contract term',
    count1:
      '31 January 2023 to 31 January 2024 is 365 actual days. On a million at 5%, the four conventions charge different amounts:',
    countTable: 'Four day-count conventions',
    conventionColumn: 'Convention',
    fractionColumn: 'Year fraction',
    interestColumn: 'Interest on a million at 5%',
    leapFractionColumn: 'Over a leap year',
    count2:
      'A spread of 705.67 on the same loan over the same period, decided by a line in a contract. And only actual/actual returns exactly 1 over a leap year, which is to say only it calls a year a year.',
    findingConvention: 'None is more correct, which is why a silent one is the worst',
    findingConventionBody:
      'The convention is part of the agreement, not an approximation to it. A system quietly using a different one from the contract is not "slightly inaccurate" — it is in breach. So yearFraction here requires the convention by name and has no default: there is no value it could pick that would not be wrong for somebody.',
    dstHead: 'Subtracting two dates by dividing milliseconds',
    dst1:
      'Through Date.UTC this is exact — UTC days really are all 86,400,000 milliseconds long. In local time they are not. Sweeping 10,000 consecutive days found a case here that I was not looking for:',
    dstTable: 'March 1996, on Israeli local time',
    dateColumn: 'Date',
    hoursColumn: '"Midnight" hour',
    offsetColumn: 'UTC offset (minutes)',
    midnightColumn: 'Length of the day in hours',
    dst2:
      'In Israel in the 1990s daylight saving began at midnight. The clock went from 23:59:59 on 14 March straight to 01:00:00 on the 15th — so 15 March 1996 has no midnight. new Date(1996, 2, 15) cannot return hour 0 and silently returns 01:00.',
    findingMidnight: 'The guard everyone writes does not catch it',
    findingMidnightBody:
      'The usual guard is to compare getTimezoneOffset at both ends and trust the subtraction only when they match. The sweep showed that is not sufficient, and the counterexample is better than the bug it was guarding against: the missing hour leaks into the *next* day. 15 to 16 March measures 23 hours — and both ends have the identical UTC offset of −180, so the guard passes and the answer is still wrong. The correct test is whether the local midnight exists at all. Measured: of 10,000 days, 3 have no midnight, 3 more are the 23-hour days that follow them, and 54 are not 24 hours long in total.',
    closeHead: 'What to take from this',
    close1:
      'The three problems here are not problems of precision but of lawfulness: an operation that is not associative, a unit that is not constant, and a convention that is not unique. And all three vanish under the same move — count whole days, do the arithmetic there, convert only at the edges. Integers do obey the laws their notation implies, and that is all that is needed here.',
  },
}

const LEAP_YEARS = [1900, 2000, 2023, 2024, 2100, 1600]
const CONVENTIONS = ['actual/365', 'actual/360', '30/360', 'actual/actual'] as const
const LOAN_START: CivilDate = { year: 2023, month: 1, day: 31 }
const LOAN_END: CivilDate = { year: 2024, month: 1, day: 31 }
const LEAP_START: CivilDate = { year: 2024, month: 1, day: 1 }
const LEAP_END: CivilDate = { year: 2025, month: 1, day: 1 }
const DST_DAYS: CivilDate[] = [
  { year: 1996, month: 3, day: 13 },
  { year: 1996, month: 3, day: 14 },
  { year: 1996, month: 3, day: 15 },
  { year: 1996, month: 3, day: 16 },
  { year: 1996, month: 3, day: 17 },
]

/** Counted once, at module load: 600,000 days is cheap and the number has to be real. */
const ROUND_TRIP_FAILURES = (() => {
  let failures = 0
  for (let julianDay = 2_000_000; julianDay < 2_600_000; julianDay += 1) {
    if (toJulianDay(fromJulianDay(julianDay)) !== julianDay) failures += 1
  }
  return failures
})()

const DATE_MISMATCHES = (() => {
  let mismatches = 0
  for (let julianDay = 2_400_000; julianDay < 2_500_000; julianDay += 1) {
    const civil = fromJulianDay(julianDay)
    const reference = new Date(Date.UTC(civil.year, civil.month - 1, civil.day))
    if (
      reference.getUTCFullYear() !== civil.year ||
      reference.getUTCMonth() + 1 !== civil.month ||
      reference.getUTCDate() !== civil.day ||
      reference.getUTCDay() !== dayOfWeek(civil)
    ) {
      mismatches += 1
    }
  }
  return mismatches
})()

function show(date: CivilDate): string {
  return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`
}

export default function DatesLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const [offset, setOffset] = useState(0)
  const [months, setMonths] = useState(1)
  const [mode, setMode] = useState<'clamp' | 'overflow'>('clamp')

  // A date chosen by a slider around 31 January 2023, so the interesting month boundaries are
  // within reach without a date picker.
  const chosen = useMemo(() => addDays({ year: 2023, month: 1, day: 31 }, offset), [offset])

  const stepwise = useMemo(() => {
    let date = chosen
    for (let i = 0; i < months; i += 1) date = addMonths(date, 1, mode)
    return date
  }, [chosen, months, mode])
  const direct = useMemo(() => addMonths(chosen, months, mode), [chosen, months, mode])

  const dstRows = useMemo(
    () =>
      DST_DAYS.map((date) => {
        const local = new Date(date.year, date.month - 1, date.day)
        const next = new Date(date.year, date.month - 1, date.day + 1)
        return {
          date,
          hour: local.getHours(),
          offsetMinutes: local.getTimezoneOffset(),
          hours: (next.getTime() - local.getTime()) / 3_600_000,
        }
      }),
    [],
  )

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.jdnHead}</h2>
      <p>{copy.jdn1}</p>
      <p>{copy.jdn2}</p>

      <Controls>
        <Slider
          label={copy.monthLabel}
          value={offset}
          min={-400}
          max={400}
          onChange={setOffset}
          display={show(chosen)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutJdn} value={toJulianDay(chosen).toLocaleString(locale)} />
        <Readout label={copy.readoutWeekday} value={String(dayOfWeek(chosen))} />
        <Readout label={copy.readoutRoundTrip} value={String(ROUND_TRIP_FAILURES)} />
        <Readout label={copy.readoutMismatch} value={String(DATE_MISMATCHES)} />
      </Readouts>

      <p>{copy.jdn3}</p>

      <Finding title={copy.findingExhaustive}>
        <p>{copy.findingExhaustiveBody}</p>
        <p>
          <Mono>{`toJulianDay(1970-01-01) = ${toJulianDay({ year: 1970, month: 1, day: 1 })}`}</Mono>
          <br />
          <Mono>{`toJulianDay(2000-01-01) = ${toJulianDay({ year: 2000, month: 1, day: 1 })}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.leapHead}</h2>
      <p>{copy.leap1}</p>

      <DataTable
        caption={copy.leapTable}
        head={[copy.yearColumn, copy.leapColumn, copy.febColumn]}
        rows={LEAP_YEARS.map((year) => ({
          key: String(year),
          cells: [
            String(year),
            isLeapYear(year) ? '✓' : '✗',
            String(isLeapYear(year) ? 29 : 28),
          ],
          numeric: [true, false, true],
        }))}
      />

      <p>{copy.leap2}</p>
      <p>
        <Mono>{`daysBetween(2000-01-01, 2400-01-01) = ${daysBetween(
          { year: 2000, month: 1, day: 1 },
          { year: 2400, month: 1, day: 1 },
        ).toLocaleString('en')}`}</Mono>
      </p>

      <Finding title={copy.findingExcel}>
        <p>{copy.findingExcelBody}</p>
      </Finding>

      <h2>{copy.monthHead}</h2>
      <p>{copy.month1}</p>

      <Controls>
        <Slider label={copy.monthLabel} value={months} min={1} max={12} onChange={setMonths} />
        <Choices
          label={copy.modeLabel}
          value={mode}
          options={[
            { value: 'clamp', label: copy.modeClamp },
            { value: 'overflow', label: copy.modeOverflow },
          ]}
          onChange={setMode}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutStepwise} value={show(stepwise)} />
        <Readout label={copy.readoutDirect} value={show(direct)} />
        <Readout label={copy.readoutGap} value={String(daysBetween(stepwise, direct))} />
        <Readout label={copy.readoutDays} value={show(addDays(chosen, months * 30))} />
      </Readouts>

      <p>{copy.month2}</p>

      <Finding title={copy.findingAssociative}>
        <p>{copy.findingAssociativeBody}</p>
        <p>
          <Mono>{`addMonths(addMonths(2023-01-31, 1), 1) = ${show(
            addMonths(addMonths(LOAN_START, 1), 1),
          )}`}</Mono>
          <br />
          <Mono>{`addMonths(2023-01-31, 2)               = ${show(
            addMonths(LOAN_START, 2),
          )}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.countHead}</h2>
      <p>{copy.count1}</p>

      <DataTable
        caption={copy.countTable}
        head={[
          copy.conventionColumn,
          copy.fractionColumn,
          copy.interestColumn,
          copy.leapFractionColumn,
        ]}
        rows={CONVENTIONS.map((convention) => ({
          key: convention,
          cells: [
            convention,
            formatValue(yearFraction(LOAN_START, LOAN_END, convention), 10, locale),
            formatValue(1_000_000 * 0.05 * yearFraction(LOAN_START, LOAN_END, convention), 7, locale),
            formatValue(yearFraction(LEAP_START, LEAP_END, convention), 10, locale),
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <p>{copy.count2}</p>

      <Finding title={copy.findingConvention}>
        <p>{copy.findingConventionBody}</p>
      </Finding>

      <h2>{copy.dstHead}</h2>
      <p>{copy.dst1}</p>

      <DataTable
        caption={copy.dstTable}
        head={[copy.dateColumn, copy.hoursColumn, copy.offsetColumn, copy.midnightColumn]}
        rows={dstRows.map((row) => ({
          key: show(row.date),
          cells: [
            show(row.date),
            `${String(row.hour).padStart(2, '0')}:00`,
            String(row.offsetMinutes),
            formatValue(row.hours, 5, locale),
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <p>{copy.dst2}</p>

      <Finding title={copy.findingMidnight}>
        <p>{copy.findingMidnightBody}</p>
        <p>
          <Mono>{`Intl timezone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
