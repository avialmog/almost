import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  allocate,
  amortise,
  compound,
  compoundContinuous,
  effectiveAnnualRate,
  irr,
  netPresentValue,
  roundUnits,
  sumAsDoubles,
  sumAsUnits,
} from '../numerics/money'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'repHead'
  | 'rep1'
  | 'repTable'
  | 'caseColumn'
  | 'doubleColumn'
  | 'unitColumn'
  | 'agreeColumn'
  | 'rep2'
  | 'findingIntermittent'
  | 'findingIntermittentBody'
  | 'roundHead'
  | 'round1'
  | 'roundTable'
  | 'valueColumn'
  | 'mathRoundColumn'
  | 'halfUpColumn'
  | 'halfEvenColumn'
  | 'round2'
  | 'findingBias'
  | 'findingBiasBody'
  | 'splitHead'
  | 'split1'
  | 'splitLabel'
  | 'readoutShares'
  | 'readoutSum'
  | 'readoutNaive'
  | 'readoutSpread'
  | 'split2'
  | 'findingSplit'
  | 'findingSplitBody'
  | 'rateHead'
  | 'rate1'
  | 'rateTitle'
  | 'rateSubtitle'
  | 'axisPeriods'
  | 'axisEffective'
  | 'seriesEffective'
  | 'seriesContinuous'
  | 'rate2'
  | 'loanHead'
  | 'loan1'
  | 'readoutPayment'
  | 'readoutFinal'
  | 'readoutInterest'
  | 'readoutBalance'
  | 'loan2'
  | 'findingFinal'
  | 'findingFinalBody'
  | 'loanTitle'
  | 'loanSubtitle'
  | 'axisMonth'
  | 'axisAgorot'
  | 'seriesInterest'
  | 'seriesPrincipal'
  | 'irrHead'
  | 'irr1'
  | 'npvTitle'
  | 'npvSubtitle'
  | 'axisRate'
  | 'axisNpv'
  | 'seriesSimple'
  | 'seriesTwice'
  | 'seriesZero'
  | 'irr2'
  | 'findingIrr'
  | 'findingIrrBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'בכל שאר השיעורים כאן השגיאות קטנות ומתעצמות. בכסף הן קטנות ונשארות קטנות — וזה בדיוק מה שהופך אותן לבלתי נסבלות. אף אחד לא מתרגש ממסלול שסטה בחצי מטר אחרי מיליון צעדים. כולם מתרגשים מחצי אגורה, כי חצי אגורה פירושה שספר החשבונות אינו מאוזן, וספר חשבונות שאינו מאוזן אינו ספר חשבונות קצת שגוי — הוא לא ספר חשבונות.',
    intro2:
      'שני דברים נפרדים חיים כאן ומתבלבלים תדיר. ייצוג: 0.1 אינו ניתן לייצוג בבינארי, ולכן כסף עשרוני ב-double משוער כבר מההשמה הראשונה. ומדיניות עיגול: גם בחשבון מדויק, לשליש שקל אין תשובה מדויקת באגורות. את הראשון אפשר לסלק — מחזיקים כסף כמספר שלם של היחידה הקטנה ביותר. את השני אי אפשר, רק לבחור במפורש ואז לדאוג שהחלקים יסתכמו בחזרה לשלם.',
    repHead: 'הייצוג, ולמה הוא לא נתפס',
    rep1:
      'עגלת קניות של שישה פריטים, ואלף אגורות. בשני המקרים הסכום הנכון ידוע. הטבלה מראה את שתי הדרכים:',
    repTable: 'אותו סכום בשתי דרכים',
    caseColumn: 'המקרה',
    doubleColumn: 'ב-double',
    unitColumn: 'באגורות',
    agreeColumn: 'זהים?',
    rep2:
      'הממצא נמצא בשורה הראשונה, לא בשנייה. בעגלת השישה הסכום ב-double והסכום באגורות הם אותו double בדיוק, כי 25.61 עצמו נשמר כ-25.60999999999999943157 והשגיאה המצטברת נחתה במקרה על אותו ערך. באלף האגורות התוצאה היא 9.99999999999983 — שאינה 10, והשוואה ל-10 תדחה אותה.',
    findingIntermittent: 'באג שנורה תמיד נתפס במבחן הראשון',
    findingIntermittentBody:
      'ציפיתי שהעגלה תראה את השגיאה. היא לא. זה הממצא ששווה לשמור: באג שנורה בכל קריאה נתפס במבחן הראשון שנכתב, ובאג שנורה בחלק מהעגלות ולא באחרות מגיע לייצור ואז מתווכחים עליו. אין כאן שום דבר בעגלה הזאת שמסמן אותה כבטוחה — היא בטוחה במקרה.',
    roundHead: 'מדיניות העיגול',
    round1:
      'Math.round אינו אף אחת מהמדיניות שמופיעות בכללים אמיתיים. הוא מעגל חצי לכיוון אינסוף חיובי, ולכן 0.5 עולה ל-1 ו-‎−0.5 עולה ל-‎−0. בעמודה שיש בה גם זיכויים זו הטיה שיטתית לטובת הלקוח בחיובים ולטובת הבית בזיכויים — בדיוק הסוג של אי-סימטריה שמבקר מוצא ושמפתח לא יודע להסביר.',
    roundTable: 'שלוש מדיניות על אותם ערכים',
    valueColumn: 'הערך',
    mathRoundColumn: 'Math.round',
    halfUpColumn: 'חצי למעלה',
    halfEvenColumn: 'חצי לזוגי',
    round2:
      'השורה של ‎−0.5 היא הבעייתית: Math.round מחזיר ‎−0, ש"חצי למעלה" היה מחזיר עליה ‎−1. ההפרש הוא יחידה שלמה, ובכיוון שתלוי בסימן.',
    findingBias: 'ההטיה היא סכום שנספר, לא דאגה',
    findingBiasBody:
      'הטענה הרגילה היא שעיגול בנקאי "מונע הטיה". הנה ההטיה, ספורה: על אלף הערכים 0.5, 1.5, … 999.5, "חצי למעלה" מרוויח 500 יחידות בדיוק — חצי יחידה בכל פעם, אלף פעמים — ו"חצי לזוגי" מרוויח אפס בדיוק, כי התיקו מתחלק שווה בשווה בין רצפה זוגית לאי-זוגית. 500 ו-0, לא "פחות הטיה" ו"יותר".',
    splitHead: 'לחלק סכום כך שהחלקים יסתכמו בו',
    split1:
      'זאת הפונקציה שחסרה ברוב מערכות החיוב. עיגול כל חלק בנפרד משאיר שארית של יחידה או שתיים, והתיקון המקובל — לתת את ההפרש לשורה האחרונה — מטיל את כל השגיאה על צד אחד בכל פעם. שיטת השארית הגדולה מחלקת את היחידות העודפות למי שנחתך הכי הרבה, יחידה לכל אחד.',
    splitLabel: 'הסכום לחלוקה (אגורות)',
    readoutShares: 'החלוקה לשלושה',
    readoutSum: 'סכום החלקים',
    readoutNaive: 'עיגול כל אחד בנפרד',
    readoutSpread: 'ההפרש בין הגדול לקטן',
    split2:
      'הסכום תמיד מסתכם בדיוק, וההפרש בין החלק הגדול לקטן הוא לכל היותר יחידה אחת. שתי התכונות האלה הן מה שאפשר להבטיח; חלוקה "הוגנת" במובן חזק יותר אינה קיימת כשהסכום אינו מתחלק.',
    findingSplit: 'תיקו נשבר לפי אינדקס, וזה לא שרירותי בכוונה',
    findingSplitBody:
      'כשכל השברים שווים, היחידות העודפות הולכות לאינדקסים הראשונים. זאת החלטה שרירותית — ודטרמיניסטית, וזה העיקר: אותו חשבון שמחולק פעמיים חייב לתת את אותה חלוקה, אחרת ההתאמה בין שתי המערכות נכשלת בלי שאיש יבין למה. 10,000 בין שבעה הוא ארבע מנות של 1429 ושלוש של 1428, באותו סדר, תמיד.',
    rateHead: 'מה ריבית נקובה באמת אומרת',
    rate1:
      'ריבית נקובה היא ציטוט, לא כמות. 12% בהצמדה חודשית ו-12% בהצמדה יומית הם סכומי כסף שונים תחת אותה כותרת. הריבית האפקטיבית היא המספר שאפשר באמת להשוות.',
    rateTitle: 'הריבית האפקטיבית מול תדירות ההצמדה',
    rateSubtitle:
      'ציר x לוגריתמי. הקו המקוקו הוא הגבול הרציף. כל המרחק מהצמדה שנתית לרציפה הוא 0.75 נקודת אחוז, ו-93% ממנו מכוסה כבר בהצמדה חודשית.',
    axisPeriods: 'תקופות בשנה',
    axisEffective: 'ריבית אפקטיבית',
    seriesEffective: 'ריבית אפקטיבית',
    seriesContinuous: 'הגבול הרציף',
    rate2:
      'הערך הנמדד: הצמדה שעתית מגיעה ל-12.749592% מול גבול של 12.749685%. "הצמדה רציפה" היא נוחות מתמטית, לא תשואה.',
    loanHead: 'לוח סילוקין שמסתיים באפס',
    loan1:
      'התשלום מהנוסחה הסגורה כמעט לעולם אינו מספר שלם של אגורות, ולכן לוח שבנוי מחזרה עליו אינו מסתיים באפס אלא כמה יחידות משני צדדיו — ואיזה צד תלוי בעיגול הריבית בכל שורה שלפניו. מלווים אמיתיים מתקנים את התשלום האחרון, וכך גם הפונקציה הזאת.',
    readoutPayment: 'התשלום הקבוע',
    readoutFinal: 'התשלום האחרון',
    readoutInterest: 'סך הריבית',
    readoutBalance: 'היתרה בסוף',
    loan2:
      'מיליון שקל ל-30 שנה ב-5%: התשלום הוא 5,368.22 ש״ח והאחרון 5,364.90 — פחות ב-3.32 ש״ח. סך הריבית הוא 932,555.88, כמעט ההלוואה עצמה בשנית.',
    findingFinal: 'ההפרש הוא 332 אגורות, והוא הצטבר שורה-שורה',
    findingFinalBody:
      'השלוש שקלים ושלושים ושתיים אגורות האלה הם העיגול המצטבר של 360 חישובי ריבית חודשיים. לוח שמדווח תשלום אחד ו-360 שורות זהות שגוי בדיוק בסכום הזה — וזה סכום שאפשר לספור, ולכן אפשר גם לבדוק אותו: סך התשלומים חייב להיות שווה לקרן ועוד הריבית, לאגורה.',
    loanTitle: 'ריבית מול קרן, חודש אחר חודש',
    loanSubtitle:
      'אותו תשלום קבוע, מחולק אחרת בכל חודש. בתשלום הראשון הריבית היא מעל שלושה רבעים מהתשלום; באחרון היא מתחת לאחוז.',
    axisMonth: 'חודש',
    axisAgorot: 'אגורות',
    seriesInterest: 'ריבית',
    seriesPrincipal: 'קרן',
    irrHead: 'שיעור התשואה הפנימי, שהוא בעיית שורש',
    irr1:
      'IRR הוא חיפוש שורש עם כובע פיננסי: השיעור שבו הערך הנוכחי הנקי הוא אפס. הוא גם הדוגמה הברורה ביותר כאן לשאלה שיכולה להיות לה יותר מתשובה נכונה אחת.',
    npvTitle: 'ערך נוכחי נקי מול שיעור ההיוון',
    npvSubtitle:
      'הקו הראשון חוצה את האפס פעם אחת. השני חוצה פעמיים — ב-20% וב-40% בדיוק — ולכן לשני אין IRR אחד.',
    axisRate: 'שיעור היוון',
    axisNpv: 'ערך נוכחי נקי',
    seriesSimple: 'פרויקט רגיל',
    seriesTwice: 'שני שינויי סימן',
    seriesZero: 'אפס',
    irr2:
      'לתזרים הראשון יש שינוי סימן אחד ו-IRR של 16.34%. לשני יש שני שינויי סימן ושני שורשים, ב-20% וב-40%, ושום דבר בתזרים אינו מעדיף אחד מהם.',
    findingIrr: 'הפונקציה מסרבת, וזה התנהגות נכונה',
    findingIrrBody:
      'מדדתי: בתזרים עם שני השורשים הערך הנוכחי שלילי בשני קצות טווח החיפוש — ‎−143,000 ב-‎−90% ו-‎−778 ב-1000% — וחיובי רק בבועה שבין שני השורשים. לכן שיטה חוצה-סימן מסרבת, ובצדק. להחזיר כאן 20% היה הבאג: זה היה מסתיר שאלה שיש לה שתי תשובות מאחורי פונקציה שיכולה לתת רק אחת. מספר שינויי הסימן מוחזר יחד עם התוצאה בדיוק כדי שהמתקשר יוכל לדעת זאת.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שתי מסקנות מעשיות. הראשונה: המירו לשלמים בקצה המערכת, פעם אחת, ואל תעשו חשבון עשרוני בפנים — כל השאר נובע מזה. השנייה: כשפעולה אינה יכולה להחזיר תשובה נכונה יחידה, אל תחזירו אחת. סכום שמתחלק ללא שארית, לוח שמסתיים באפס, ו-IRR שמסרב — שלושתם אותו עיקרון: התשובה כוללת את מה שהיא לא יודעת.',
  },
  en: {
    intro1:
      'In every other lesson here the errors are small and get amplified. In money they are small and stay small — and that is exactly what makes them intolerable. Nobody minds a trajectory half a metre off after a million steps. Everybody minds half a cent, because half a cent means the ledger does not balance, and a ledger that does not balance is not a slightly wrong ledger — it is not a ledger.',
    intro2:
      'Two separate ideas live here and are constantly confused. Representation: 0.1 is not representable in binary, so decimal money in a double is approximate from the first assignment. And rounding policy: even in exact arithmetic, a third of a shekel has no exact answer in agorot. The first can be removed — hold money as an integer count of the smallest unit. The second cannot, only chosen deliberately and then made to sum back to the total.',
    repHead: 'Representation, and why it goes unnoticed',
    rep1:
      'A six-item shopping cart, and a thousand pennies. In both cases the correct total is known. The table shows both routes:',
    repTable: 'The same total two ways',
    caseColumn: 'Case',
    doubleColumn: 'As doubles',
    unitColumn: 'As units',
    agreeColumn: 'Identical?',
    rep2:
      'The finding is in the first row, not the second. For the six-item cart the double sum and the integer-agorot sum are the same double, because 25.61 is itself stored as 25.60999999999999943157 and the accumulated error happened to land on that value. For the thousand pennies the result is 9.99999999999983 — which is not 10, and a comparison against 10 rejects it.',
    findingIntermittent: 'A bug that always fires is caught by the first test',
    findingIntermittentBody:
      'I expected the cart to show the error. It does not. That is the finding worth keeping: a bug that fires on every call is caught by the first test anybody writes, and a bug that fires on some carts and not others reaches production and then gets argued about. Nothing about this cart marks it as safe — it is safe by accident.',
    roundHead: 'Rounding policy',
    round1:
      'Math.round is not any of the policies that appear in real rules. It rounds half towards positive infinity, so 0.5 goes up to 1 and −0.5 goes up to −0. On a column that contains refunds, that is a systematic drift in the customer’s favour on debits and the house’s favour on credits — exactly the kind of asymmetry an auditor finds and a developer cannot explain.',
    roundTable: 'Three policies on the same values',
    valueColumn: 'Value',
    mathRoundColumn: 'Math.round',
    halfUpColumn: 'Half up',
    halfEvenColumn: 'Half even',
    round2:
      'The −0.5 row is the troublesome one: Math.round returns −0 where half-up returns −1. The difference is a whole unit, in a direction that depends on the sign.',
    findingBias: 'The bias is a counted sum, not a worry',
    findingBiasBody:
      'The usual claim is that banker’s rounding "avoids bias". Here is the bias, counted: over the thousand values 0.5, 1.5, … 999.5, half-up gains exactly 500 units — half a unit every time, a thousand times — and half-even gains exactly nothing, because the ties split evenly between even and odd floors. 500 and 0, not "less biased" and "more".',
    splitHead: 'Splitting a total so the parts sum to it',
    split1:
      'This is the function most billing systems are missing. Rounding each share independently leaves a remainder of a unit or two, and the usual repair — giving the difference to the last row — puts the entire error on one party every time. The largest-remainder method hands the leftover units to the shares that were cut by the most, one unit each.',
    splitLabel: 'The total to split (agorot)',
    readoutShares: 'Split three ways',
    readoutSum: 'Sum of the parts',
    readoutNaive: 'Each rounded alone',
    readoutSpread: 'Largest minus smallest',
    split2:
      'The sum is always exact, and the difference between the largest and smallest share is at most one unit. Those two properties are what can be promised; a "fair" split in any stronger sense does not exist when the total does not divide.',
    findingSplit: 'Ties break by index, and the arbitrariness is the point',
    findingSplitBody:
      'When all the fractional parts are equal, the leftover units go to the earliest indices. That is an arbitrary decision — and a deterministic one, which is what matters: the same bill split twice must produce the same split, or reconciliation between two systems fails and nobody can see why. 10,000 among seven is four shares of 1429 and three of 1428, in that order, every time.',
    rateHead: 'What a quoted interest rate actually means',
    rate1:
      'A nominal rate is a quote, not a quantity. 12% compounded monthly and 12% compounded daily are different amounts of money under the same headline. The effective annual rate is the number that can actually be compared.',
    rateTitle: 'The effective rate against compounding frequency',
    rateSubtitle:
      'Logarithmic x axis. The dashed line is the continuous limit. The whole distance from annual to continuous is 0.75 of a percentage point, and 93% of it is already covered by compounding monthly.',
    axisPeriods: 'Periods a year',
    axisEffective: 'Effective rate',
    seriesEffective: 'Effective rate',
    seriesContinuous: 'The continuous limit',
    rate2:
      'The measured value: hourly compounding reaches 12.749592% against a limit of 12.749685%. "Continuously compounded" is a mathematical convenience, not a yield.',
    loanHead: 'A loan schedule that ends at zero',
    loan1:
      'The payment from the closed form is almost never a whole number of agorot, so a schedule built by repeating it does not end at zero — it ends a few units either side, and which side depends on the rounding of the interest in every row before it. Real lenders adjust the final payment, and so does this function.',
    readoutPayment: 'The level payment',
    readoutFinal: 'The final payment',
    readoutInterest: 'Total interest',
    readoutBalance: 'Closing balance',
    loan2:
      'A million over 30 years at 5%: the payment is 5,368.22 and the last one 5,364.90 — 3.32 less. The total interest is 932,555.88, which is very nearly the loan again.',
    findingFinal: 'The gap is 332 agorot, accumulated one row at a time',
    findingFinalBody:
      'Those three shekels and thirty-two agorot are the accumulated rounding of 360 monthly interest figures. A schedule reporting one payment and 360 identical rows is wrong by exactly that much — and it is an amount that can be counted, so it can also be checked: the sum of the payments must equal the principal plus the interest, to the agora.',
    loanTitle: 'Interest against principal, month by month',
    loanSubtitle:
      'The same level payment, divided differently every month. In the first payment the interest is over three quarters of it; in the last, under one per cent.',
    axisMonth: 'Month',
    axisAgorot: 'Agorot',
    seriesInterest: 'Interest',
    seriesPrincipal: 'Principal',
    irrHead: 'Internal rate of return, which is root-finding',
    irr1:
      'IRR is a root search wearing a finance hat: the rate at which the net present value is zero. It is also the clearest example here of a question that can have more than one right answer.',
    npvTitle: 'Net present value against the discount rate',
    npvSubtitle:
      'The first line crosses zero once. The second crosses twice — at exactly 20% and exactly 40% — so the second has no single IRR.',
    axisRate: 'Discount rate',
    axisNpv: 'Net present value',
    seriesSimple: 'An ordinary project',
    seriesTwice: 'Two sign changes',
    seriesZero: 'Zero',
    irr2:
      'The first set of flows has one sign change and an IRR of 16.34%. The second has two sign changes and two roots, at 20% and 40%, and nothing in the cash flows prefers either.',
    findingIrr: 'The function refuses, and that is the correct behaviour',
    findingIrrBody:
      'Measured: on the two-root flows the net present value is negative at both ends of the search range — −143,000 at −90% and −778 at 1000% — and positive only in the bubble between the two roots. So a sign-bracketing method correctly refuses. Returning 20% here would be the bug: it would hide a question with two answers behind a function that can give only one. The count of sign changes is returned alongside the result precisely so the caller can know this.',
    closeHead: 'What to take from this',
    close1:
      'Two practical conclusions. First: convert to integers at the edge of the system, once, and do no decimal arithmetic inside — everything else follows from that. Second: when an operation cannot return a single correct answer, do not return one. A total that splits without remainder, a schedule that ends at zero, and an IRR that refuses are the same principle three times: the answer includes what it does not know.',
  },
}

const CART = [0.1, 0.2, 0.3, 0.07, 19.99, 4.95]
const PENNIES = Array.from({ length: 1000 }, () => 0.01)
const ROUND_VALUES = [0.5, -0.5, 2.5, 3.5, -2.5, 1.4999]
const FREQUENCIES = [1, 2, 4, 12, 52, 365, 8760]
const SIMPLE_FLOWS = [-1000, 300, 420, 680]
const TWICE_FLOWS = [-1000, 2600, -1680]
const NPV_RATES = Array.from({ length: 41 }, (_, i) => i * 0.025)

export default function MoneyLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [total, setTotal] = useState(100)

  const shares = useMemo(() => allocate(total, [1, 1, 1]), [total])
  const naiveShares = useMemo(() => [1, 1, 1].map(() => Math.round(total / 3)), [total])

  const mortgage = useMemo(() => amortise(100_000_000, 0.05, 360), [])

  const rateSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesEffective,
        slot: 0,
        points: FREQUENCIES.map((n) => ({ x: n, y: effectiveAnnualRate(0.12, n) })),
      },
      {
        name: copy.seriesContinuous,
        slot: 7,
        reference: true,
        points: [
          { x: 1, y: Math.expm1(0.12) },
          { x: 8760, y: Math.expm1(0.12) },
        ],
      },
    ],
    [copy],
  )

  const loanSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesInterest,
        slot: 0,
        points: mortgage.rows.map((row) => ({ x: row.period, y: row.interest })),
      },
      {
        name: copy.seriesPrincipal,
        slot: 1,
        points: mortgage.rows.map((row) => ({ x: row.period, y: row.principal })),
      },
    ],
    [copy, mortgage],
  )

  const npvSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesSimple,
        slot: 0,
        points: NPV_RATES.map((rate) => ({ x: rate, y: netPresentValue(rate, SIMPLE_FLOWS) })),
      },
      {
        name: copy.seriesTwice,
        slot: 1,
        points: NPV_RATES.map((rate) => ({ x: rate, y: netPresentValue(rate, TWICE_FLOWS) })),
      },
      {
        name: copy.seriesZero,
        slot: 7,
        reference: true,
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
        ],
      },
    ],
    [copy],
  )

  const simpleIrr = irr(SIMPLE_FLOWS)
  const twiceIrr = irr(TWICE_FLOWS)

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.repHead}</h2>
      <p>{copy.rep1}</p>

      <DataTable
        caption={copy.repTable}
        head={[copy.caseColumn, copy.doubleColumn, copy.unitColumn, copy.agreeColumn]}
        rows={[
          {
            key: 'cart',
            cells: [
              '6 × cart',
              <Mono key="d">{sumAsDoubles(CART).toFixed(20)}</Mono>,
              <Mono key="u">{sumAsUnits(CART).toFixed(2)}</Mono>,
              sumAsDoubles(CART) === sumAsUnits(CART) ? '✓' : '✗',
            ],
            numeric: [false, true, true, false],
          },
          {
            key: 'pennies',
            cells: [
              '1000 × 0.01',
              <Mono key="d">{sumAsDoubles(PENNIES).toFixed(20)}</Mono>,
              <Mono key="u">{sumAsUnits(PENNIES).toFixed(2)}</Mono>,
              sumAsDoubles(PENNIES) === sumAsUnits(PENNIES) ? '✓' : '✗',
            ],
            numeric: [false, true, true, false],
          },
        ]}
      />

      <p>{copy.rep2}</p>

      <Finding title={copy.findingIntermittent}>
        <p>{copy.findingIntermittentBody}</p>
        <p>
          <Mono>{`(1.005).toFixed(2) = "${(1.005).toFixed(2)}", 1.005 * 100 = ${1.005 * 100}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.roundHead}</h2>
      <p>{copy.round1}</p>

      <DataTable
        caption={copy.roundTable}
        head={[copy.valueColumn, copy.mathRoundColumn, copy.halfUpColumn, copy.halfEvenColumn]}
        rows={ROUND_VALUES.map((value) => ({
          key: String(value),
          cells: [
            formatValue(value, 5, locale),
            Object.is(Math.round(value), -0) ? '−0' : formatValue(Math.round(value), 4, locale),
            formatValue(roundUnits(value, 'half-up'), 4, locale),
            formatValue(roundUnits(value, 'half-even'), 4, locale),
          ],
          numeric: [true, true, true, true],
        }))}
      />

      <p>{copy.round2}</p>

      <Finding title={copy.findingBias}>
        <p>{copy.findingBiasBody}</p>
      </Finding>

      <h2>{copy.splitHead}</h2>
      <p>{copy.split1}</p>

      <Controls>
        <Slider label={copy.splitLabel} value={total} min={1} max={200} onChange={setTotal} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutShares} value={shares.join(' / ')} />
        <Readout label={copy.readoutSum} value={String(shares.reduce((a, b) => a + b, 0))} />
        <Readout label={copy.readoutNaive} value={String(naiveShares.reduce((a, b) => a + b, 0))} />
        <Readout label={copy.readoutSpread} value={String(Math.max(...shares) - Math.min(...shares))} />
      </Readouts>

      <p>{copy.split2}</p>

      <Finding title={copy.findingSplit}>
        <p>{copy.findingSplitBody}</p>
        <p>
          <Mono>{`allocate(10000, [1,1,1,1,1,1,1]) = [${allocate(
            10_000,
            Array.from({ length: 7 }, () => 1),
          ).join(', ')}]`}</Mono>
        </p>
      </Finding>

      <h2>{copy.rateHead}</h2>
      <p>{copy.rate1}</p>

      <LineChart
        title={copy.rateTitle}
        subtitle={copy.rateSubtitle}
        series={rateSeries}
        xScale="log"
        xLabel={copy.axisPeriods}
        yLabel={copy.axisEffective}
        locale={locale}
        labels={labels}
      />

      <p>{copy.rate2}</p>
      <p>
        <Mono>{`compound(1000, 0.12, 12, 1)   = ${compound(1000, 0.12, 12, 1).toFixed(6)}`}</Mono>
        <br />
        <Mono>{`compound(1000, 0.12, 365, 1)  = ${compound(1000, 0.12, 365, 1).toFixed(6)}`}</Mono>
        <br />
        <Mono>{`compoundContinuous(1000, 0.12, 1) = ${compoundContinuous(1000, 0.12, 1).toFixed(
          6,
        )}`}</Mono>
      </p>

      <h2>{copy.loanHead}</h2>
      <p>{copy.loan1}</p>

      <Readouts>
        <Readout label={copy.readoutPayment} value={(mortgage.payment / 100).toFixed(2)} />
        <Readout label={copy.readoutFinal} value={(mortgage.finalPayment / 100).toFixed(2)} />
        <Readout label={copy.readoutInterest} value={(mortgage.totalInterest / 100).toFixed(2)} />
        <Readout label={copy.readoutBalance} value={String(mortgage.rows.at(-1)!.balance)} />
      </Readouts>

      <p>{copy.loan2}</p>

      <Finding title={copy.findingFinal}>
        <p>{copy.findingFinalBody}</p>
        <p>
          <Mono>{`payment × 360 − Σ payments = ${
            mortgage.payment * 360 - mortgage.rows.reduce((sum, row) => sum + row.payment, 0)
          }`}</Mono>
        </p>
      </Finding>

      <LineChart
        title={copy.loanTitle}
        subtitle={copy.loanSubtitle}
        series={loanSeries}
        xLabel={copy.axisMonth}
        yLabel={copy.axisAgorot}
        locale={locale}
        labels={labels}
      />

      <h2>{copy.irrHead}</h2>
      <p>{copy.irr1}</p>

      <LineChart
        title={copy.npvTitle}
        subtitle={copy.npvSubtitle}
        series={npvSeries}
        xLabel={copy.axisRate}
        yLabel={copy.axisNpv}
        locale={locale}
        labels={labels}
      />

      <p>{copy.irr2}</p>
      <p>
        <Mono>{`irr([-1000, 300, 420, 680])  → rate ${formatValue(
          simpleIrr.rate,
          6,
          'en',
        )}, signChanges ${simpleIrr.signChanges}, found ${String(simpleIrr.found)}`}</Mono>
        <br />
        <Mono>{`irr([-1000, 2600, -1680])    → rate ${
          Number.isNaN(twiceIrr.rate) ? 'NaN' : formatValue(twiceIrr.rate, 6, 'en')
        }, signChanges ${twiceIrr.signChanges}, found ${String(twiceIrr.found)}`}</Mono>
      </p>

      <Finding title={copy.findingIrr}>
        <p>{copy.findingIrrBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
