import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  atLeastOnce,
  atLeastOnceNaive,
  diagnose,
  logProductViaLogs,
  logSumExp,
  logSumExpNaive,
  productDirect,
  repeatedEvent,
  sharedBirthday,
  sharedBirthdayApprox,
  sharedBirthdayNaive,
  softmax,
  softmaxNaive,
} from '../numerics/probability'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'productHead'
  | 'product1'
  | 'productTable'
  | 'termsColumn'
  | 'directColumn'
  | 'logColumn'
  | 'product2'
  | 'lseHead'
  | 'lse1'
  | 'lseTable'
  | 'inputColumn'
  | 'safeColumn'
  | 'naiveColumn'
  | 'lse2'
  | 'findingLse'
  | 'findingLseBody'
  | 'softmaxHead'
  | 'softmax1'
  | 'softmaxTable'
  | 'logitsColumn'
  | 'softmaxSafeColumn'
  | 'softmaxNaiveColumn'
  | 'softmax2'
  | 'onceHead'
  | 'once1'
  | 'onceTable'
  | 'pColumn'
  | 'goodColumn'
  | 'onceNaiveColumn'
  | 'once2'
  | 'findingDeleted'
  | 'findingDeletedBody'
  | 'bayesHead'
  | 'bayes1'
  | 'prevalenceLabel'
  | 'readoutPpv'
  | 'readoutFalse'
  | 'readoutNpv'
  | 'readoutRate'
  | 'bayes2'
  | 'bayesTitle'
  | 'bayesSubtitle'
  | 'axisPrevalence'
  | 'axisPpv'
  | 'seriesSpecific95'
  | 'seriesSpecific999'
  | 'findingSpecificity'
  | 'findingSpecificityBody'
  | 'courtHead'
  | 'court1'
  | 'courtTable'
  | 'correlationColumn'
  | 'oddsColumn'
  | 'court2'
  | 'findingCourt'
  | 'findingCourtBody'
  | 'birthdayHead'
  | 'birthday1'
  | 'birthdayTitle'
  | 'birthdaySubtitle'
  | 'axisPeople'
  | 'axisProbability'
  | 'seriesExact'
  | 'seriesApprox'
  | 'birthday2'
  | 'findingBirthday'
  | 'findingBirthdayBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'הסתברויות מתאימות רע ל-double. הן חיות ב-[0, 1], שם המספרים הניתנים לייצוג צפופים ליד 0 ודלילים ליד 1 — ולכן 1 − p זורק את כל מה שמעניין ב-p שקרוב ל-1, ומכפלה של אלף מהן שוקעת לאפס מדויק, ואז הלוגריתם הוא ‎−∞ והמודל חדל להחזיק דעה על משהו.',
    intro2:
      'עבודה בלוגריתמים מתקנת את הטווח ומייצרת בעיה משלה: חיבור הסתברויות, שהוא מה שכלל הסכום צריך, אינו פעולה על לוגריתמים. וחציו השני של הדף אינו עוסק בנקודה צפה כלל — שגיאת שיעור הבסיס ושגיאת האי-תלות נעשות בחשבון מדויק, בידי מומחים, בבית משפט, והן גדולות משגיאות העיגול.',
    productHead: 'מכפלה של הסתברויות',
    product1: '0.1 מוכפל בעצמו. ב-300 איברים הכול תקין; ב-1000 הוא אפס מדויק:',
    productTable: 'מכפלה ישירה מול סכום לוגריתמים',
    termsColumn: 'איברים',
    directColumn: 'מכפלה ישירה',
    logColumn: 'סכום לוגריתמים',
    product2:
      'הלוגריתם של אפס הוא ‎−∞ — לא מספר קטן, לא מספר. מודל מרקוב חבוי על אלף תצפיות הוא גודל שגרתי לחלוטין.',
    lseHead: 'log-sum-exp, שהוא חיסור אחד',
    lse1:
      'מוציאים את האיבר הגדול: log Σ eˣⁱ = m + log Σ e^(xᵢ − m). כל מעריך הוא אז לכל היותר אפס, ולכן שום דבר אינו עולה על גדותיו; ולפחות איבר אחד הוא 1 בדיוק, ולכן הסכום אינו שוקע לאפס.',
    lseTable: 'אותו גודל בשתי דרכים',
    inputColumn: 'הקלט',
    safeColumn: 'עם ההזזה',
    naiveColumn: 'בלי ההזזה',
    lse2:
      'שלושה משקלים של 1000 נותנים 1000 + log 3. הצורה המילולית מחשבת exp(1000) שלוש פעמים, מקבלת אינסוף שלוש פעמים, ומדווחת אינסוף. שלושה משקלים של ‎−1000 נותנים את תמונת הראי: שלושה אפסים, סכום אפס, ו-‎−∞ לתשובה שהיא ‎−998.9.',
    findingLse: 'שלוש שורות, ושתי צורות כישלון הפוכות',
    findingLseBody:
      'המימוש הבטוח והמילולי שונים זה מזה בשורה אחת — חיסור המקסימום — ובשום דבר אחר. הצורה המילולית נכשלת פעמיים בכיוונים מנוגדים: באינסוף כלפי מעלה ובאפס כלפי מטה. וכששני איברים רחוקים מאוד זה מזה, כמו 800 ו-‎−800, התשובה הנכונה היא 800 בדיוק, והצורה הבטוחה מחזירה בדיוק את זה.',
    softmaxHead: 'ה-softmax שאינו מייצר התפלגות כלל',
    softmax1:
      'softmax הוא חסר-שינוי תחת הוספת קבוע לכל הלוגיטים — זו העובדה המתמטית שההזזה מנצלת. ולכן שלוש הקבוצות האלה חייבות לתת את אותה התפלגות:',
    softmaxTable: 'אותה התפלגות, שלושה הסטים',
    logitsColumn: 'הלוגיטים',
    softmaxSafeColumn: 'עם ההזזה',
    softmaxNaiveColumn: 'בלי ההזזה',
    softmax2:
      'אינסוף חלקי אינסוף כלפי מעלה, ואפס חלקי אפס כלפי מטה. לא התפלגות מוטה ולא התפלגות רוויה — שלושה NaN, שמתפשטים לכל מה שבמורד הזרם ואינם מצביעים על מקורם. ולוגיטים של 1000 אינם חריגים במודל שראה הרבה ראיות.',
    onceHead: 'ההסתברות ל"לפחות אחד", ב-p קטן',
    once1:
      '1 − (1 − p)^n היא הצורה שיש להימנע ממנה ב-p קטן, כי 1 − p מעגל את p והופך אותו לאין. הגבול המוכר: כש-p·n מוחזק על 1, התשובה שואפת ל-1 − 1/e ≈ 0.6321.',
    onceTable: 'אותו גבול, שתי צורות',
    pColumn: 'p (ו-n = 1/p)',
    goodColumn: 'דרך expm1/log1p',
    onceNaiveColumn: 'הצורה המילולית',
    once2:
      'ב-p = 1e-17 הצורה המילולית מחזירה אפס מדויק בעוד שהתשובה היא 63%. מיליארד פעמים יותר ניסיונות אינו עוזר, כי ההסתברות נמחקה לפני שלקחו את החזקה.',
    findingDeleted: 'ניסיון בודד ב-p = 1e-18 אינו הסתברות אפס',
    findingDeletedBody:
      'הצורה המילולית מחזירה 0 גם על n = 1, כלומר על "מה ההסתברות שהאירוע הזה יקרה פעם אחת" — והתשובה היא 1e-18, לא 0. זה הופך את הבעיה מבעיית דיוק לבעיית נכונות: אירוע נדיר מאוד אינו אירוע בלתי אפשרי, והפונקציה אומרת שהוא כן.',
    bayesHead: 'שגיאת שיעור הבסיס, בחשבון מדויק',
    bayes1:
      'רגישות היא P(חיובי | המחלה) וסגוליות היא P(שלילי | אין מחלה). אלה תכונות של המבחן. החולה שואל על P(המחלה | חיובי), שהיא תכונה של המבחן *ושל האוכלוסייה*:',
    prevalenceLabel: 'שכיחות המחלה (לכל 10,000)',
    readoutPpv: 'P(מחלה | חיובי)',
    readoutFalse: 'חיוביים שגויים לכל אמיתי',
    readoutNpv: 'P(אין מחלה | שלילי)',
    readoutRate: 'שיעור החיוביים',
    bayes2:
      'רגישות 99%, סגוליות 95%, שכיחות 1%: החולה שומע "99% מדויק" וההסתברות שתוצאה חיובית אומרת משהו היא 16.7% — כי 5% מתוך 99% הבריאים גדולים פי חמישה מ-99% מתוך 1% החולים. היחס הוא 5 בדיוק.',
    bayesTitle: 'הערך המנבא החיובי מול השכיחות',
    bayesSubtitle:
      'שני הצירים: x לוגריתמי. שני הקווים הם אותו מבחן בשתי רמות סגוליות. שום דבר במבחן לא השתנה לאורך הקו — רק האוכלוסייה.',
    axisPrevalence: 'שכיחות',
    axisPpv: 'P(מחלה | חיובי)',
    seriesSpecific95: 'סגוליות 95%',
    seriesSpecific999: 'סגוליות 99.9%',
    findingSpecificity: 'פי עשרים סגוליות מגיעה בקושי להטלת מטבע',
    findingSpecificityBody:
      'מדדתי את זה כי לא ציפיתי לגודל. העלאת הסגוליות מ-95% ל-99.9% — הפחתה פי עשרים בחיוביים השגויים — מביאה את המקרה של אחד לאלף מ-1.9% ל-49.8%. עדיין הטלת מטבע. שיעור הבסיס אינו משהו שמבחן טוב יותר מתגבר עליו; הוא משהו שמבחן *שני* מתגבר עליו.',
    courtHead: 'הנחת האי-תלות שהגיעה לאולם בית משפט',
    court1:
      'ב-1999 עד מומחה אמר לבית משפט אנגלי ששני מקרי מוות בעריסה במשפחה אחת הם בהסתברות של 1 ל-73 מיליון, שהתקבלה מהעלאת שיעור של כ-1 ל-8,543 בריבוע. העלאה בריבוע מניחה שהאירועים בלתי תלויים.',
    courtTable: 'אותו שיעור בסיס, חמש הנחות',
    correlationColumn: 'מידת התלות',
    oddsColumn: 'אחד מתוך',
    court2:
      'החשבון נכון. ההנחה שמאחורי ההעלאה בריבוע היא החלק שמעולם לא נבדק — ושני דברים ודאיים לגבי שני מקרי מוות באותה משפחה, באותו בית, עם אותה גנטיקה: הם אינם בלתי תלויים.',
    findingCourt: 'אי-הוודאות במודל בולעת כל אי-ודאות אחרת בבעיה',
    findingCourtBody:
      'מ-1 ל-73 מיליון באי-תלות מושלמת ועד 1 ל-8,543 בתלות מושלמת, דרך 1 ל-790,000 באמצע. ארבעה סדרי גודל שנקבעים לא בנתונים אלא בהנחה, ולכן המספר היחיד שהוצג מעולם לא היה הראיה שהוצג כמותה. הפרמטר correlation כאן הוא המודל הפשוט ביותר האפשרי לתלות, והעיקר אינו שערך מסוים שלו נכון — העיקר הוא שהתשובה זזה בסדרי גודל לאורך הטווח.',
    birthdayHead: 'בעיית ימי ההולדת, שבה הגרסה הזהירה שווה הכי פחות',
    birthday1:
      '1 פחות ההסתברות שכולם שונים, עם המכפלה בלוגריתמים. 23 אנשים חוצים את החצי:',
    birthdayTitle: 'ההסתברות לשיתוף יום הולדת',
    birthdaySubtitle:
      'הקו המקוקו הוא הקירוב הסגור 1 − exp(−n(n−1)/2d). ב-23 אנשים הוא אומר 0.5000 מול 0.5073 המדויק.',
    axisPeople: 'אנשים',
    axisProbability: 'הסתברות',
    seriesExact: 'מדויק',
    seriesApprox: 'קירוב סגור',
    birthday2:
      'ואותה נוסחה עם 2⁵³ ימים: הסיכוי ששניים ממאה מיליון גיבובים מתנגשים הוא 42.6%, וזאת הסיבה שמזהה בן 53 ביטים אינו מזהה ייחודי.',
    findingBirthday: 'המדידה תיקנה את השיעור: המכפלה הישירה אינה שוקעת',
    findingBirthdayBody:
      'כתבתי שהמכפלה הישירה שוקעת מתחת לתחום בקבוצות גדולות. היא לא. הערך הקטן ביותר שהיא מגיעה אליו, ב-365 אנשים, הוא 1.455·10⁻¹⁵⁷ — 150 סדרי גודל של מרווח. מה שהצורה הלוגריתמית כן קונה הוא החיסור האחרון: בשני אנשים התשובה המדויקת היא 1/365, והצורה הלוגריתמית מחזירה אותה עד הביט האחרון בעוד שה-1 − distinct הנאיבי נופל ב-1.1·10⁻¹⁷. ביט אחד. זה הגודל הכן, ולטעון לגלישה היה סיפור טוב יותר ושקרי.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שתי משפחות של שגיאות חולקות את הדף הזה, ורק אחת מהן היא בעיה של מחשבים. הגלישה, ה-NaN וההסתברות שנמחקה נפתרות בלוגריתמים ובחיסור מקסימום — טכניקה, שנלמדת פעם אחת ומיושמת לנצח. שגיאת שיעור הבסיס והנחת האי-תלות נעשות בחשבון מדויק, הן עוברות כל מבחן נומרי שאפשר לכתוב, והן השגיאות היקרות מבין השתיים. לשנייה אין ספרייה.',
  },
  en: {
    intro1:
      'Probabilities are badly suited to doubles. They live in [0, 1], where the representable numbers are dense near 0 and sparse near 1 — so 1 − p throws away everything interesting about a p near 1, and a product of a thousand of them sinks to exactly 0, at which point the logarithm is −∞ and the model has no opinion about anything.',
    intro2:
      'Working in logs fixes the range and introduces its own problem: adding probabilities, which is what the sum rule needs, is not an operation on logs. And the second half of this page is not about floating point at all — the base-rate error and the independence error are made in exact arithmetic, by experts, in court, and they are larger than the rounding errors.',
    productHead: 'A product of probabilities',
    product1: '0.1 multiplied by itself. At 300 terms everything is fine; at 1000 it is exactly zero:',
    productTable: 'Direct product against a sum of logarithms',
    termsColumn: 'Terms',
    directColumn: 'Direct product',
    logColumn: 'Sum of logs',
    product2:
      'The logarithm of zero is −∞ — not a small number, no number. A hidden Markov model over a thousand observations is an entirely ordinary size.',
    lseHead: 'log-sum-exp, which is one subtraction',
    lse1:
      'Factor out the largest term: log Σ e^xi = m + log Σ e^(xi − m). Every exponent is then at most zero, so nothing overflows; and at least one term is exactly 1, so the sum does not sink to zero.',
    lseTable: 'The same quantity two ways',
    inputColumn: 'Input',
    safeColumn: 'With the shift',
    naiveColumn: 'Without the shift',
    lse2:
      'Three weights of 1000 give 1000 + log 3. The literal form computes exp(1000) three times, gets Infinity three times, and reports Infinity. Three weights of −1000 give the mirror image: three zeros, a zero sum, and −∞ for an answer that is −998.9.',
    findingLse: 'Three lines, and two opposite failure modes',
    findingLseBody:
      'The safe and the literal implementations differ by one line — subtracting the maximum — and by nothing else. The literal form fails twice in opposite directions: at an infinity upward and at a zero downward. And when two terms are very far apart, like 800 and −800, the correct answer is exactly 800, and the safe form returns exactly that.',
    softmaxHead: 'The softmax that produces no distribution at all',
    softmax1:
      'Softmax is invariant under adding a constant to every logit — that is the mathematical fact the shift exploits. So these three sets must give the same distribution:',
    softmaxTable: 'The same distribution, three offsets',
    logitsColumn: 'Logits',
    softmaxSafeColumn: 'With the shift',
    softmaxNaiveColumn: 'Without the shift',
    softmax2:
      'Infinity over Infinity upward, and zero over zero downward. Not a skewed distribution and not a saturated one — three NaNs, which propagate into everything downstream and name nothing as their source. And logits of 1000 are not unusual in a model that has seen a lot of evidence.',
    onceHead: 'The probability of at least one, at small p',
    once1:
      '1 − (1 − p)^n is the form to avoid at small p, because 1 − p rounds p away into nothing. The familiar limit: with p·n held at 1, the answer tends to 1 − 1/e ≈ 0.6321.',
    onceTable: 'The same limit, two forms',
    pColumn: 'p (with n = 1/p)',
    goodColumn: 'Via expm1/log1p',
    onceNaiveColumn: 'The literal form',
    once2:
      'At p = 1e-17 the literal form returns exactly zero while the answer is 63%. A billion-fold more trials does not help, because the probability was deleted before the power was taken.',
    findingDeleted: 'A single trial at p = 1e-18 is not probability zero',
    findingDeletedBody:
      'The literal form returns 0 for n = 1 too — that is, for "what is the probability this event happens once" — and the answer is 1e-18, not 0. That turns it from a precision problem into a correctness problem: a very rare event is not an impossible event, and the function says it is.',
    bayesHead: 'The base-rate error, in exact arithmetic',
    bayes1:
      'Sensitivity is P(positive | condition) and specificity is P(negative | no condition). Those are properties of the test. The patient is asking about P(condition | positive), which is a property of the test *and the population*:',
    prevalenceLabel: 'Prevalence (per 10,000)',
    readoutPpv: 'P(condition | positive)',
    readoutFalse: 'False positives per true one',
    readoutNpv: 'P(no condition | negative)',
    readoutRate: 'Share of tests that are positive',
    bayes2:
      'Sensitivity 99%, specificity 95%, prevalence 1%: the patient hears "99% accurate" and the probability that a positive result means anything is 16.7% — because 5% of the healthy 99% outnumber 99% of the sick 1% by five to one. The ratio is exactly 5.',
    bayesTitle: 'Positive predictive value against prevalence',
    bayesSubtitle:
      'Logarithmic x axis. The two lines are the same test at two levels of specificity. Nothing about the test changes along either line — only the population.',
    axisPrevalence: 'Prevalence',
    axisPpv: 'P(condition | positive)',
    seriesSpecific95: '95% specific',
    seriesSpecific999: '99.9% specific',
    findingSpecificity: 'Twenty times the specificity barely reaches a coin flip',
    findingSpecificityBody:
      'I measured this because I did not expect the size of it. Taking specificity from 95% to 99.9% — a twenty-fold reduction in false positives — brings the one-in-a-thousand case from 1.9% to 49.8%. Still a coin flip. The base rate is not something a better test overcomes; it is something a *second* test overcomes.',
    courtHead: 'The independence assumption that reached a courtroom',
    court1:
      'In 1999 an expert witness told an English court that two cot deaths in one family had a probability of 1 in 73 million, obtained by squaring a single-death rate of about 1 in 8,543. Squaring assumes the events are independent.',
    courtTable: 'The same base rate, five assumptions',
    correlationColumn: 'Degree of dependence',
    oddsColumn: 'One in',
    court2:
      'The arithmetic is right. The assumption behind the squaring is the part that was never tested — and two things are certain about two deaths in the same family, in the same house, with the same genetics: they are not independent.',
    findingCourt: 'The uncertainty in the model swallows every other uncertainty in the problem',
    findingCourtBody:
      'From 1 in 73 million at perfect independence to 1 in 8,543 at perfect dependence, through 1 in 790,000 at the halfway point. Four orders of magnitude decided not by the data but by the assumption, which means the single number presented was never the evidence it was presented as. The correlation parameter here is the simplest possible model of dependence, and the point is not that any particular value of it is right — the point is that the answer moves by orders of magnitude across the range.',
    birthdayHead: 'The birthday problem, where the careful version is worth least',
    birthday1:
      '1 minus the probability that everyone is distinct, with the product taken in logs. 23 people cross a half:',
    birthdayTitle: 'The probability of a shared birthday',
    birthdaySubtitle:
      'The dashed line is the closed form 1 − exp(−n(n−1)/2d). At 23 people it says 0.5000 against the exact 0.5073.',
    axisPeople: 'People',
    axisProbability: 'Probability',
    seriesExact: 'Exact',
    seriesApprox: 'Closed form',
    birthday2:
      'And the same formula with 2^53 days: the chance that two of a hundred million hashes collide is 42.6%, which is why a 53-bit identifier is not a unique identifier.',
    findingBirthday: 'The measurement corrected the lesson: the direct product does not underflow',
    findingBirthdayBody:
      'I wrote that the direct product underflows for large groups. It does not. The smallest value it reaches, at 365 people, is 1.455e-157 — 150 orders of magnitude of headroom. What the log form does buy is the final subtraction: at two people the exact answer is 1/365, and the log form returns it to the last bit while the naive 1 − distinct falls 1.1e-17 short. One bit. That is the honest size of it, and claiming an underflow would have been a better story and a false one.',
    closeHead: 'What to take from this',
    close1:
      'Two families of error share this page, and only one of them is a problem about computers. The overflow, the NaN and the deleted probability are solved by logarithms and by subtracting a maximum — a technique, learned once and applied forever. The base-rate error and the independence assumption are made in exact arithmetic, they pass every numerical test anyone could write, and they are the more expensive of the two. For the second kind there is no library.',
  },
}

const PRODUCT_LENGTHS = [100, 300, 500, 1000]
const LSE_INPUTS: readonly (readonly number[])[] = [
  [0, 0, 0],
  [1000, 1000, 1000],
  [-1000, -1000, -1000],
  [800, -800],
]
const SOFTMAX_INPUTS: readonly (readonly number[])[] = [
  [1, 2, 3],
  [1001, 1002, 1003],
  [-1001, -1002, -1003],
]
const ONCE_EXPONENTS = [3, 9, 15, 17, 18]
const PREVALENCES = [0.0001, 0.001, 0.01, 0.05, 0.1, 0.3, 0.5]
const CORRELATIONS = [0, 0.25, 0.5, 0.75, 1]
const BIRTHDAY_SIZES = Array.from({ length: 36 }, (_, i) => i * 2 + 1)
const COT_DEATH_RATE = 1 / 8543

export default function ProbabilityLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [perTenThousand, setPerTenThousand] = useState(100)

  const prevalence = perTenThousand / 10_000
  const outcome = diagnose(prevalence, 0.99, 0.95)

  const bayesSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesSpecific95,
        slot: 0,
        points: PREVALENCES.map((p) => ({ x: p, y: diagnose(p, 0.99, 0.95).positivePredictiveValue })),
      },
      {
        name: copy.seriesSpecific999,
        slot: 1,
        points: PREVALENCES.map((p) => ({ x: p, y: diagnose(p, 0.99, 0.999).positivePredictiveValue })),
      },
    ],
    [copy],
  )

  const birthdaySeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesExact,
        slot: 0,
        points: BIRTHDAY_SIZES.map((people) => ({ x: people, y: sharedBirthday(people) })),
      },
      {
        name: copy.seriesApprox,
        slot: 7,
        reference: true,
        points: BIRTHDAY_SIZES.map((people) => ({ x: people, y: sharedBirthdayApprox(people) })),
      },
    ],
    [copy],
  )

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.productHead}</h2>
      <p>{copy.product1}</p>

      <DataTable
        caption={copy.productTable}
        head={[copy.termsColumn, copy.directColumn, copy.logColumn]}
        rows={PRODUCT_LENGTHS.map((length) => {
          const values = Array.from({ length }, () => 0.1)
          return {
            key: String(length),
            cells: [
              String(length),
              <Mono key="d">{productDirect(values).toExponential(4)}</Mono>,
              <Mono key="l">{logProductViaLogs(values).toFixed(4)}</Mono>,
            ],
            numeric: [true, true, true],
          }
        })}
      />

      <p>{copy.product2}</p>
      <p>
        <Mono>{`Math.log(productDirect(1000 × 0.1)) = ${Math.log(
          productDirect(Array.from({ length: 1000 }, () => 0.1)),
        )}`}</Mono>
      </p>

      <h2>{copy.lseHead}</h2>
      <p>{copy.lse1}</p>

      <DataTable
        caption={copy.lseTable}
        head={[copy.inputColumn, copy.safeColumn, copy.naiveColumn]}
        rows={LSE_INPUTS.map((values) => ({
          key: values.join(','),
          cells: [
            `[${values.join(', ')}]`,
            <Mono key="s">{logSumExp(values).toFixed(6)}</Mono>,
            <Mono key="n">{String(logSumExpNaive(values))}</Mono>,
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.lse2}</p>

      <Finding title={copy.findingLse}>
        <p>{copy.findingLseBody}</p>
        <p>
          <Mono>{`logSumExp([800, -800]) = ${logSumExp([800, -800])}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.softmaxHead}</h2>
      <p>{copy.softmax1}</p>

      <DataTable
        caption={copy.softmaxTable}
        head={[copy.logitsColumn, copy.softmaxSafeColumn, copy.softmaxNaiveColumn]}
        rows={SOFTMAX_INPUTS.map((logits) => ({
          key: logits.join(','),
          cells: [
            `[${logits.join(', ')}]`,
            <Mono key="s">{softmax(logits).map((v) => v.toFixed(4)).join(', ')}</Mono>,
            <Mono key="n">{softmaxNaive(logits).map((v) => String(v)).join(', ')}</Mono>,
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.softmax2}</p>

      <h2>{copy.onceHead}</h2>
      <p>{copy.once1}</p>

      <DataTable
        caption={copy.onceTable}
        head={[copy.pColumn, copy.goodColumn, copy.onceNaiveColumn]}
        rows={ONCE_EXPONENTS.map((exponent) => {
          const p = 10 ** -exponent
          const n = 10 ** exponent
          return {
            key: String(exponent),
            cells: [
              `1e-${exponent}`,
              atLeastOnce(p, n).toPrecision(12),
              atLeastOnceNaive(p, n).toPrecision(12),
            ],
            numeric: [false, true, true],
          }
        })}
      />

      <p>{copy.once2}</p>

      <Finding title={copy.findingDeleted}>
        <p>{copy.findingDeletedBody}</p>
        <p>
          <Mono>{`atLeastOnce(1e-18, 1)      = ${atLeastOnce(1e-18, 1)}`}</Mono>
          <br />
          <Mono>{`atLeastOnceNaive(1e-18, 1) = ${atLeastOnceNaive(1e-18, 1)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.bayesHead}</h2>
      <p>{copy.bayes1}</p>

      <Controls>
        <Slider
          label={copy.prevalenceLabel}
          value={perTenThousand}
          min={1}
          max={5000}
          onChange={setPerTenThousand}
          display={`${(prevalence * 100).toFixed(2)}%`}
        />
      </Controls>

      <Readouts>
        <Readout
          label={copy.readoutPpv}
          value={`${(outcome.positivePredictiveValue * 100).toFixed(3)}%`}
        />
        <Readout
          label={copy.readoutFalse}
          value={formatValue(outcome.falsePositivesPerTruePositive, 5, locale)}
        />
        <Readout
          label={copy.readoutNpv}
          value={`${(outcome.negativePredictiveValue * 100).toFixed(4)}%`}
        />
        <Readout label={copy.readoutRate} value={`${(outcome.positiveRate * 100).toFixed(3)}%`} />
      </Readouts>

      <p>{copy.bayes2}</p>

      <LineChart
        title={copy.bayesTitle}
        subtitle={copy.bayesSubtitle}
        series={bayesSeries}
        xScale="log"
        xLabel={copy.axisPrevalence}
        yLabel={copy.axisPpv}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingSpecificity}>
        <p>{copy.findingSpecificityBody}</p>
        <p>
          <Mono>{`diagnose(0.001, 0.99, 0.95).ppv   = ${(
            diagnose(0.001, 0.99, 0.95).positivePredictiveValue * 100
          ).toFixed(3)}%`}</Mono>
          <br />
          <Mono>{`diagnose(0.001, 0.99, 0.999).ppv  = ${(
            diagnose(0.001, 0.99, 0.999).positivePredictiveValue * 100
          ).toFixed(3)}%`}</Mono>
        </p>
      </Finding>

      <h2>{copy.courtHead}</h2>
      <p>{copy.court1}</p>

      <DataTable
        caption={copy.courtTable}
        head={[copy.correlationColumn, copy.oddsColumn]}
        rows={CORRELATIONS.map((correlation) => ({
          key: String(correlation),
          cells: [
            correlation.toFixed(2),
            (1 / repeatedEvent(COT_DEATH_RATE, correlation)).toExponential(4),
          ],
          numeric: [true, true],
        }))}
      />

      <p>{copy.court2}</p>

      <Finding title={copy.findingCourt}>
        <p>{copy.findingCourtBody}</p>
      </Finding>

      <h2>{copy.birthdayHead}</h2>
      <p>{copy.birthday1}</p>

      <LineChart
        title={copy.birthdayTitle}
        subtitle={copy.birthdaySubtitle}
        series={birthdaySeries}
        xLabel={copy.axisPeople}
        yLabel={copy.axisProbability}
        locale={locale}
        labels={labels}
      />

      <p>{copy.birthday2}</p>
      <p>
        <Mono>{`sharedBirthday(23) = ${sharedBirthday(23).toPrecision(
          10,
        )}, sharedBirthdayApprox(23) = ${sharedBirthdayApprox(23).toPrecision(10)}`}</Mono>
        <br />
        <Mono>{`sharedBirthdayApprox(1e8, 2^53) = ${sharedBirthdayApprox(1e8, 2 ** 53).toPrecision(
          7,
        )}`}</Mono>
      </p>

      <Finding title={copy.findingBirthday}>
        <p>{copy.findingBirthdayBody}</p>
        <p>
          <Mono>{`sharedBirthday(2)      = ${sharedBirthday(2).toPrecision(18)}`}</Mono>
          <br />
          <Mono>{`sharedBirthdayNaive(2) = ${sharedBirthdayNaive(2).toPrecision(18)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
