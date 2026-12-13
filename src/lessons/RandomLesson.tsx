import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  LCGS,
  boundedByModulo,
  boundedByRejection,
  chiSquare,
  fisherYates,
  lcg,
  measurePeriod,
  naiveShuffle,
  normals,
  permutationCounts,
  randuResidue,
} from '../numerics/random'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'seedHead'
  | 'seed1'
  | 'seed2'
  | 'findingSeed'
  | 'findingSeedBody'
  | 'randuHead'
  | 'randu1'
  | 'randu2'
  | 'readoutResidue'
  | 'readoutPlanes'
  | 'readoutControl'
  | 'readoutPeriod'
  | 'randu3'
  | 'findingRandu'
  | 'findingRanduBody'
  | 'planeTitle'
  | 'planeSubtitle'
  | 'axisTriple'
  | 'axisPlane'
  | 'seriesRandu'
  | 'seriesPark'
  | 'modHead'
  | 'mod1'
  | 'modTable'
  | 'valueColumn'
  | 'moduloColumn'
  | 'rejectionColumn'
  | 'expectedColumn'
  | 'mod2'
  | 'findingMod'
  | 'findingModBody'
  | 'shuffleHead'
  | 'shuffle1'
  | 'shuffleLabel'
  | 'shuffleNaive'
  | 'shuffleFair'
  | 'readoutSeen'
  | 'readoutLowest'
  | 'readoutHighest'
  | 'readoutChi'
  | 'shuffle2'
  | 'shuffleTitle'
  | 'shuffleSubtitle'
  | 'axisPermutation'
  | 'axisCount'
  | 'seriesNaiveCount'
  | 'seriesFairCount'
  | 'seriesExpected'
  | 'findingFive'
  | 'findingFiveBody'
  | 'normalHead'
  | 'normal1'
  | 'readoutMean'
  | 'readoutVariance'
  | 'readoutWithin'
  | 'readoutNan'
  | 'findingLogZero'
  | 'findingLogZeroBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'הכישלונות ששווה ללמוד כאן אינם "המספרים לא נראים אקראיים". הם שלושה: מחולל עם סטטיסטיקה חד-ממדית מצוינת שכל השלשות שלו שוכבות על חמישה־עשר מישורים; מחולל אחיד שהופך ללא-אחיד בגלל פעולת ה-% שממפה אותו לטווח; וערבוב שעובר על כל איבר ובכל זאת אינו יכול לייצר כל תמורה.',
    intro2:
      'אף אחד מהשלושה אינו נראה בהיסטוגרמה של הפלט הגולמי. שלושתם נראים בספירה.',
    seedHead: 'למה הכול כאן דטרמיניסטי',
    seed1:
      'אי אפשר לזרוע את Math.random. זו אינה הגבלה של חומר ההדגמה אלא העניין עצמו: באג שתלוי ברצף אינו ניתן לשחזור, ומבחן שתלוי ברצף אינו ראוי לאמון. כל מחולל כאן מקבל זרע ומחזיר את אותו רצף עבורו, בכל מכונה, תמיד.',
    seed2:
      'המחולל הקטן, x′ = (5x + 3) mod 16, עובר על כל ששה־עשר המצבים ולכן המחזור שלו שווה למודולוס. מחולל שמחזורו קצר מהמודולוס מבזבז מצב, והדרך היחידה לראות זאת היא לבחור אחד קטן מספיק כדי ללכת עליו עד הסוף.',
    findingSeed: 'המחולל הקטן אינו צעצוע, הוא מכשיר מדידה',
    findingSeedBody:
      'את מה שאי אפשר למדוד בקנה מידה גדול מודדים בקטן. מחולל 2³¹ באורך מחזור מלא לא ניתן להליכה במבחן; המחולל בן ששה־עשר המצבים ניתן למפקד מלא, בלי רעש דגימה כלל. חלק מהמדידות בהמשך הדף נשענות בדיוק על זה — הן מדויקות, לא סטטיסטיות.',
    randuHead: 'RANDU, המחולל שפסל עשור של סימולציות',
    randu1:
      'RANDU היה המחולל של IBM ל-System/360, הופץ בשנות השישים ושימש עשור של מדע מפורסם. a = 65539 = 2¹⁶ + 3, m = 2³¹, c = 0. הסטטיסטיקה החד-ממדית שלו תקינה.',
    randu2:
      'והשלשות שלו מקיימות x[n+2] = 6·x[n+1] − 9·x[n] מודולו m. לא "נוטות לקיים" — מקיימות, בדיוק, לכל שלשה, לנצח. לכן כל נקודה של הסדרה בשלושה ממדים נמצאת על אחד ממספר קטן של מישורים מקבילים:',
    readoutResidue: 'השארית הגרועה ב-10,000 שלשות',
    readoutPlanes: 'מספר המישורים שנספרו',
    readoutControl: 'אותה שארית ב-Park–Miller',
    readoutPeriod: 'מחזור המחולל הקטן',
    randu3:
      'השארית היא אפס. לא קטנה — אפס. וספירת המישורים נותנת חמישה־עשר בדיוק, הערך ‎(9x₀ − 6x₁ + x₂)/2³¹ מקבל בדיוק חמישה־עשר ערכים שלמים, מ-‎−5 עד 9.',
    findingRandu: 'חמישה־עשר מישורים, ספורים ולא מצוטטים',
    findingRanduBody:
      'הנתון בספרי הלימוד הוא חמישה־עשר מישורים. סָפַרתי אותם: עשרים אלף שלשות, והקבוצה של הערכים המובחנים היא בגודל 15, מ-‎−5 עד 9, וכולם שלמים. זאת צורה חזקה וקצרה יותר מציור פיזור שבו צריך "לראות" את המישורים — וזו גם הצורה שמבחן יכול לאמת.',
    planeTitle: 'ערך הקומבינציה לאורך הסדרה',
    planeSubtitle:
      'הערך ‎(9x₀ − 6x₁ + x₂)/2³¹ ב-120 שלשות עוקבות. ב-RANDU הוא מדלג בין חמישה־עשר ערכים שלמים; ב-Park–Miller הוא פיזור רציף.',
    axisTriple: 'מספר השלשה',
    axisPlane: 'מספר המישור',
    seriesRandu: 'RANDU',
    seriesPark: 'Park–Miller',
    modHead: 'השארית שהופכת מחולל אחיד ללא-אחיד',
    mod1:
      'אם המודולוס m של המחולל אינו כפולה של n, הערכים 0 … (m mod n − 1) ניתנים להשגה מעוד ערך גולמי אחד כל אחד. ההטיה היא בסדר גודל של n/m — בלתי נראית בהטלת קובייה ממחולל 2³¹, וצועקת בכל דבר שטווחו הוא חלק סביר ממנו.',
    modTable: 'מפקד מלא: 100 מחזורים של המחולל הקטן, mod 3',
    valueColumn: 'הערך',
    moduloColumn: 'דרך %',
    rejectionColumn: 'דרך דחייה',
    expectedColumn: 'הצפוי',
    mod2:
      'אלה אינם נתוני דגימה. למחולל הקטן 16 מצבים ומחזור 16, ולכן מעבר אחד על מחזורו הוא מפקד שלם בלי שום רעש. מודולו 3: הערך 0 מושג מששה מתוך ששה־עשר, ו-1 ו-2 מחמישה כל אחד.',
    findingMod: 'ההטיה יכולה להגיע ליחס של כמעט שניים לאחד',
    findingModBody:
      'המקרה שמניחים שלא יכול לקרות. ב-Park–Miller, m = 2³¹ − 1, וחסם של 1.5 מיליארד: 647,483,647 ערכי הפלט הראשונים מושגים משני מצבים גולמיים והיתר מאחד. היחס הצפוי בין המחצית הראשונה לשנייה הוא 1.8633 — לא הטיה של שבריר אחוז, כמעט פי שניים. נדרשה ספירה על מצבים גולמיים כדי להגיע לזה; הניסיון הראשון שלי ספר ערכי פלט ונתן יחס 1 בדיוק, שהיא התשובה לשאלה אחרת.',
    shuffleHead: 'הערבוב שכולם כותבים מהזיכרון',
    shuffle1:
      'לכל מיקום, החלף אותו עם מיקום כלשהו. זה נראה סימטרי, זה עובר על כל איבר, וזה שגוי: n החלפות עם n אפשרויות כל אחת הן אחד מ-n^n מסלולים שווי הסתברות, ומספר התמורות הוא ‎!n, שאינו מחלק את n^n עבור n > 2.',
    shuffleLabel: 'השיטה',
    shuffleNaive: 'נאיבי',
    shuffleFair: 'פישר–ייטס',
    readoutSeen: 'תמורות שהופיעו',
    readoutLowest: 'הנדירה ביותר',
    readoutHighest: 'השכיחה ביותר',
    readoutChi: 'חי בריבוע',
    shuffle2:
      'שתי השיטות מייצרות את כל 24 התמורות, ולכן "האם ראיתי את כולן" אינו מבחן שמבחין ביניהן. הספירות כן: בנאיבי הנדירה מופיעה 3,814 פעמים והשכיחה 6,983 — פי 1.8 בין שתי תוצאות שאמורות להיות שוות הסתברות. בפישר–ייטס הטווח הוא 4,871 עד 5,187 מול תוחלת של 5,000.',
    shuffleTitle: 'ספירת התמורות, 120,000 ערבובים',
    shuffleSubtitle:
      'ארבעה איברים, 24 תמורות, הקו המקוקו הוא התוחלת. הנאיבי מתפזר בבירור סביבו; פישר–ייטס נצמד אליו.',
    axisPermutation: 'תמורה',
    axisCount: 'ספירה',
    seriesNaiveCount: 'נאיבי',
    seriesFairCount: 'פישר–ייטס',
    seriesExpected: 'התוחלת',
    findingFive: 'בשלושה איברים ההטיה היא יחס 5:4 מדויק — וזאת ההוכחה',
    findingFiveBody:
      'הניסוח הברור ביותר לכישלון. שלושה איברים הם 3³ = 27 מסלולים שווי הסתברות ו-‎!3 = 6 תמורות. 27 אינו מתחלק ב-6: שלוש תמורות מקבלות חמישה מסלולים כל אחת ושלוש מקבלות ארבעה. על 270,000 ערבובים זה חוזה 50,000 ו-40,000 בדיוק, והמדידה נחתה על 50,150 / 50,076 / 50,075 ו-39,866 / 39,870 / 39,963. זה לא מבחן מובהקות, זו ספירה.',
    normalHead: 'התפלגות נורמלית, והאפס שהורס אותה',
    normal1:
      'בוקס–מילר לוקח שני אחידים ומחזיר שני נורמליים סטנדרטיים. מאה אלף דגימות מהמחולל כאן:',
    readoutMean: 'ממוצע',
    readoutVariance: 'שונות',
    readoutWithin: 'בתוך סטיית תקן אחת',
    readoutNan: 'יש NaN?',
    findingLogZero: 'הבאג שמגיע לייצור בלי להופיע באף מבחן',
    findingLogZeroBody:
      'Math.log(0) הוא ‎−∞, השורש של ‎−2·(−∞) הוא ‎+∞, וה"נורמלי האקראי" הוא אינסוף או NaN. אחיד על [0, 1) כולל את 0, ומחולל עם increment אפס מחזיר 0 גולמי — פעם בכמה מיליארדי משיכות, כלומר פעם בשבוע בייצור ואף פעם במבחן. השמירה היא למשוך את u₁ מ-(0, 1] ולא מ-[0, 1), והפונקציה כאן זורקת שגיאה על u₁ = 0 במקום להחזיר אינסוף.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שלושת הכישלונות כאן נראים רק בספירה, ואף אחד מהם אינו נראה בפלט. זאת גם הסיבה שהמחולל הקטן שווה את מקומו: במחזור של ששה־עשר אפשר לספור הכול, וספירה מלאה היא ראיה מסוג אחר מדגימה גדולה. ואם יש משהו אחד לקחת: ‎% אינו דרך למפות מחולל לטווח, ו-i במקום n בחסם של ההגרלה הוא ההבדל בין ערבוב אחיד למוטה.',
  },
  en: {
    intro1:
      'The failures worth learning here are not "the numbers do not look random". They are three: a generator with excellent one-dimensional statistics whose every triple lies on one of fifteen planes; a uniform generator turned non-uniform by the % that maps it into a range; and a shuffle that visits every element and still cannot produce every permutation.',
    intro2: 'None of the three shows up in a histogram of the raw output. All three show up in a count.',
    seedHead: 'Why everything here is deterministic',
    seed1:
      'Math.random cannot be seeded. That is not a limitation of the teaching material, it is the point: a bug that depends on the stream cannot be reproduced, and a test that depends on the stream cannot be trusted. Every generator here takes a seed and returns the same sequence for it, on every machine, forever.',
    seed2:
      'The small generator, x′ = (5x + 3) mod 16, reaches all sixteen states, so its period equals its modulus. A generator whose period is shorter than its modulus is wasting state, and the only way to see that is to pick one small enough to walk to the end.',
    findingSeed: 'The small generator is not a toy, it is a measuring instrument',
    findingSeedBody:
      'What cannot be measured at scale gets measured small. A full-period 2^31 generator cannot be walked in a test; the sixteen-state generator admits a complete census, with no sampling noise at all. Several of the measurements further down this page rest on exactly that — they are exact, not statistical.',
    randuHead: 'RANDU, the generator that invalidated a decade of simulations',
    randu1:
      "RANDU was IBM's generator for the System/360, shipped in the 1960s and used for a decade of published science. a = 65539 = 2^16 + 3, m = 2^31, c = 0. Its one-dimensional statistics are fine.",
    randu2:
      'And its triples satisfy x[n+2] = 6·x[n+1] − 9·x[n] modulo m. Not "tend to satisfy" — satisfy, exactly, for every triple, forever. So every point of the sequence in three dimensions lies on one of a small number of parallel planes:',
    readoutResidue: 'Worst residue over 10,000 triples',
    readoutPlanes: 'Planes counted',
    readoutControl: 'The same residue in Park–Miller',
    readoutPeriod: 'Period of the small generator',
    randu3:
      'The residue is zero. Not small — zero. And counting the planes gives exactly fifteen: the quantity (9x₀ − 6x₁ + x₂)/2^31 takes exactly fifteen distinct integer values, from −5 to 9.',
    findingRandu: 'Fifteen planes, counted rather than quoted',
    findingRanduBody:
      'The textbook figure for RANDU is fifteen planes. I counted them: twenty thousand triples, and the set of distinct values has size 15, running −5 to 9, all integers. That is a stronger and shorter form than a scatter plot in which the planes have to be "seen" — and it is the form a test can verify.',
    planeTitle: 'The combination along the sequence',
    planeSubtitle:
      'The value (9x₀ − 6x₁ + x₂)/2^31 over 120 consecutive triples. In RANDU it hops between fifteen integers; in Park–Miller it is a continuous scatter.',
    axisTriple: 'Triple number',
    axisPlane: 'Plane number',
    seriesRandu: 'RANDU',
    seriesPark: 'Park–Miller',
    modHead: 'The remainder that makes a uniform generator non-uniform',
    mod1:
      "If the generator's modulus m is not a multiple of n, the values 0 … (m mod n − 1) are each reachable from one more raw value than the rest. The bias is on the order of n/m — invisible for a dice roll from a 2^31 generator, and glaring for anything whose range is a decent fraction of it.",
    modTable: 'A complete census: 100 periods of the small generator, mod 3',
    valueColumn: 'Value',
    moduloColumn: 'Via %',
    rejectionColumn: 'Via rejection',
    expectedColumn: 'Expected',
    mod2:
      'These are not sample figures. The small generator has 16 states and a period of 16, so one pass over its period is a complete census with no noise at all. Modulo 3: the value 0 is reachable from six of the sixteen states, and 1 and 2 from five each.',
    findingMod: 'The bias can reach nearly two to one',
    findingModBody:
      "The case people assume cannot happen. In Park–Miller, m = 2^31 − 1, with a bound of 1.5 billion: the first 647,483,647 output values are reachable from two raw states and the rest from one. The expected ratio between the first half and the second is 1.8633 — not a bias of a fraction of a per cent, nearly two to one. Getting there needed the count done over raw states; my first attempt counted output values and gave a ratio of exactly 1, which is the answer to a different question.",
    shuffleHead: 'The shuffle everyone writes from memory',
    shuffle1:
      'For each position, swap it with any position. It looks symmetric, it touches every element, and it is wrong: n swaps with n choices each is one of n^n equally likely paths, and the number of permutations is n!, which does not divide n^n for n > 2.',
    shuffleLabel: 'Method',
    shuffleNaive: 'Naive',
    shuffleFair: 'Fisher–Yates',
    readoutSeen: 'Permutations seen',
    readoutLowest: 'Rarest',
    readoutHighest: 'Commonest',
    readoutChi: 'Chi-square',
    shuffle2:
      'Both methods produce all 24 permutations, so "did I see them all" is not a test that distinguishes them. The counts do: the naive shuffle’s rarest permutation appears 3,814 times and its commonest 6,983 — a factor of 1.8 between two outcomes that should be equally likely. Fisher–Yates spans 4,871 to 5,187 against an expectation of 5,000.',
    shuffleTitle: 'Permutation counts over 120,000 shuffles',
    shuffleSubtitle:
      'Four elements, 24 permutations, the dashed line is the expectation. The naive shuffle visibly scatters around it; Fisher–Yates hugs it.',
    axisPermutation: 'Permutation',
    axisCount: 'Count',
    seriesNaiveCount: 'Naive',
    seriesFairCount: 'Fisher–Yates',
    seriesExpected: 'Expected',
    findingFive: 'At three elements the bias is a clean 5:4, and that is the proof',
    findingFiveBody:
      'The clearest statement of the failure. Three elements means 3^3 = 27 equally likely paths and 3! = 6 permutations. 27 does not divide by 6: three permutations get five paths each and three get four. Over 270,000 shuffles that predicts exactly 50,000 and 40,000, and the measurement landed on 50,150 / 50,076 / 50,075 and 39,866 / 39,870 / 39,963. That is not a significance test, it is a count.',
    normalHead: 'The normal distribution, and the zero that ruins it',
    normal1:
      'Box–Muller takes two uniforms and returns two standard normals. A hundred thousand draws from the generator here:',
    readoutMean: 'Mean',
    readoutVariance: 'Variance',
    readoutWithin: 'Within one standard deviation',
    readoutNan: 'Any NaN?',
    findingLogZero: 'The bug that reaches production without appearing in any test',
    findingLogZeroBody:
      'Math.log(0) is −∞, the square root of −2·(−∞) is +∞, and the "random normal" is Infinity or NaN. A uniform on [0, 1) includes 0, and a generator with a zero increment does return a raw 0 — once in a couple of billion draws, which is once a week in production and never in a test. The guard is to draw u₁ from (0, 1] rather than [0, 1), and the function here throws on u₁ = 0 rather than returning an infinity.',
    closeHead: 'What to take from this',
    close1:
      'All three failures here are visible only in a count, and none of them is visible in the output. That is also why the small generator earns its place: over a period of sixteen everything can be counted, and a complete census is a different kind of evidence from a large sample. And if there is one thing to take away: % is not a way to map a generator into a range, and i instead of n in the draw’s bound is the difference between a uniform shuffle and a biased one.',
  },
}

const ITEMS = ['A', 'B', 'C', 'D']
const TRIALS = 120_000

function planeValues(parameters: (typeof LCGS)[keyof typeof LCGS], count: number): number[] {
  const generator = lcg(parameters, 1)
  let x0 = generator.next()
  let x1 = generator.next()
  const out: number[] = []
  for (let i = 0; i < count; i += 1) {
    const x2 = generator.next()
    out.push((9 * x0 - 6 * x1 + x2) / 2 ** 31)
    x0 = x1
    x1 = x2
  }
  return out
}

function worstResidue(parameters: (typeof LCGS)[keyof typeof LCGS], count: number): number {
  const generator = lcg(parameters, 1)
  let x0 = generator.next()
  let x1 = generator.next()
  let worst = 0
  for (let i = 0; i < count; i += 1) {
    const x2 = generator.next()
    worst = Math.max(worst, randuResidue(x0, x1, x2))
    x0 = x1
    x1 = x2
  }
  return worst
}

export default function RandomLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [method, setMethod] = useState<'naive' | 'fair'>('naive')

  const randuPlanes = useMemo(() => new Set(planeValues(LCGS.randu, 20_000)), [])
  const planeSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesRandu,
        slot: 0,
        points: planeValues(LCGS.randu, 120).map((y, x) => ({ x, y })),
      },
      {
        name: copy.seriesPark,
        slot: 1,
        points: planeValues(LCGS.parkMiller, 120).map((y, x) => ({ x, y })),
      },
    ],
    [copy],
  )

  const census = useMemo(() => {
    const byModulo = [0, 0, 0]
    const modGenerator = lcg(LCGS.toy, 1)
    for (let i = 0; i < 1600; i += 1) byModulo[boundedByModulo(modGenerator, 3)]! += 1

    const byRejection = [0, 0, 0]
    const rejGenerator = lcg(LCGS.toy, 1)
    for (let i = 0; i < 1600; i += 1) byRejection[boundedByRejection(rejGenerator, 3)]! += 1

    return { byModulo, byRejection }
  }, [])

  const counts = useMemo(() => {
    const naive = permutationCounts(ITEMS, naiveShuffle, lcg(LCGS.parkMiller, 2024), TRIALS)
    const fair = permutationCounts(ITEMS, fisherYates, lcg(LCGS.parkMiller, 2024), TRIALS)
    return { naive, fair }
  }, [])

  const active = method === 'naive' ? counts.naive : counts.fair

  const shuffleSeries: Series[] = useMemo(() => {
    // Keyed on one fixed permutation order, so the two series line up index by index and the
    // comparison is between the same permutation in both, not between two sorted lists.
    const keys = [...counts.fair.keys()].sort()
    return [
      {
        name: copy.seriesNaiveCount,
        slot: 0,
        points: keys.map((key, i) => ({ x: i, y: counts.naive.get(key) ?? 0 })),
      },
      {
        name: copy.seriesFairCount,
        slot: 1,
        points: keys.map((key, i) => ({ x: i, y: counts.fair.get(key) ?? 0 })),
      },
      {
        name: copy.seriesExpected,
        slot: 7,
        reference: true,
        points: [
          { x: 0, y: TRIALS / 24 },
          { x: 23, y: TRIALS / 24 },
        ],
      },
    ]
  }, [copy, counts])

  const sample = useMemo(() => normals(lcg(LCGS.parkMiller, 11), 100_000), [])
  const mean = sample.reduce((a, b) => a + b, 0) / sample.length
  const variance = sample.reduce((a, b) => a + (b - mean) ** 2, 0) / sample.length
  const withinOne = sample.filter((x) => Math.abs(x) < 1).length / sample.length

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.seedHead}</h2>
      <p>{copy.seed1}</p>
      <p>{copy.seed2}</p>

      <p>
        <Mono>{`toy: ${Array.from({ length: 17 }, (() => {
          const g = lcg(LCGS.toy, 1)
          return () => g.next()
        })()).join(' ')}`}</Mono>
      </p>

      <Finding title={copy.findingSeed}>
        <p>{copy.findingSeedBody}</p>
      </Finding>

      <h2>{copy.randuHead}</h2>
      <p>{copy.randu1}</p>
      <p>{copy.randu2}</p>

      <Readouts>
        <Readout label={copy.readoutResidue} value={String(worstResidue(LCGS.randu, 10_000))} />
        <Readout label={copy.readoutPlanes} value={String(randuPlanes.size)} />
        <Readout
          label={copy.readoutControl}
          value={formatValue(worstResidue(LCGS.parkMiller, 10_000), 4, locale)}
        />
        <Readout label={copy.readoutPeriod} value={String(measurePeriod(LCGS.toy, 1, 1000))} />
      </Readouts>

      <p>{copy.randu3}</p>

      <Finding title={copy.findingRandu}>
        <p>{copy.findingRanduBody}</p>
        <p>
          <Mono>{`planes = {${[...randuPlanes].sort((a, b) => a - b).join(', ')}}`}</Mono>
        </p>
      </Finding>

      <LineChart
        title={copy.planeTitle}
        subtitle={copy.planeSubtitle}
        series={planeSeries}
        xLabel={copy.axisTriple}
        yLabel={copy.axisPlane}
        locale={locale}
        labels={labels}
      />

      <h2>{copy.modHead}</h2>
      <p>{copy.mod1}</p>

      <DataTable
        caption={copy.modTable}
        head={[copy.valueColumn, copy.moduloColumn, copy.rejectionColumn, copy.expectedColumn]}
        rows={[0, 1, 2].map((value) => ({
          key: String(value),
          cells: [
            String(value),
            String(census.byModulo[value]),
            String(census.byRejection[value]),
            formatValue(1600 / 3, 4, locale),
          ],
          numeric: [true, true, true, true],
        }))}
      />

      <p>{copy.mod2}</p>

      <Finding title={copy.findingMod}>
        <p>{copy.findingModBody}</p>
        <p>
          <Mono>{`m mod bound = ${LCGS.parkMiller.modulus % 1_500_000_000}, expected ratio ${(
            1 +
            (LCGS.parkMiller.modulus % 1_500_000_000) / 750_000_000
          ).toFixed(4)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.shuffleHead}</h2>
      <p>{copy.shuffle1}</p>

      <Controls>
        <Choices
          label={copy.shuffleLabel}
          value={method}
          options={[
            { value: 'naive', label: copy.shuffleNaive },
            { value: 'fair', label: copy.shuffleFair },
          ]}
          onChange={setMethod}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutSeen} value={String(active.size)} />
        <Readout label={copy.readoutLowest} value={String(Math.min(...active.values()))} />
        <Readout label={copy.readoutHighest} value={String(Math.max(...active.values()))} />
        <Readout
          label={copy.readoutChi}
          value={formatValue(chiSquare(active.values(), 24, TRIALS), 4, locale)}
        />
      </Readouts>

      <p>{copy.shuffle2}</p>

      <LineChart
        title={copy.shuffleTitle}
        subtitle={copy.shuffleSubtitle}
        series={shuffleSeries}
        xLabel={copy.axisPermutation}
        yLabel={copy.axisCount}
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingFive}>
        <p>{copy.findingFiveBody}</p>
      </Finding>

      <h2>{copy.normalHead}</h2>
      <p>{copy.normal1}</p>

      <Readouts>
        <Readout label={copy.readoutMean} value={formatValue(mean, 4, locale)} />
        <Readout label={copy.readoutVariance} value={formatValue(variance, 6, locale)} />
        <Readout label={copy.readoutWithin} value={formatValue(withinOne, 5, locale)} />
        <Readout label={copy.readoutNan} value={sample.some(Number.isNaN) ? '✗' : '✓'} />
      </Readouts>

      <Finding title={copy.findingLogZero}>
        <p>{copy.findingLogZeroBody}</p>
        <p>
          <Mono>{`Math.sqrt(-2 * Math.log(0)) = ${Math.sqrt(-2 * Math.log(0))}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
