import { useMemo, useState } from 'react'
import {
  convexHull,
  isConvex,
  orientation,
  orientationExact,
  orientationValue,
  permutationDisagreements,
  pointInPolygon,
  pointInPolygonSymmetric,
  shoelaceArea,
  shoelaceAreaShifted,
  toExactInteger,
  translate,
  vertex,
  type Vertex,
} from '../numerics/geometry'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'predicateHead'
  | 'predicate1'
  | 'predicate2'
  | 'radiusLabel'
  | 'readoutTested'
  | 'readoutWrong'
  | 'readoutShare'
  | 'readoutSplit'
  | 'predicate3'
  | 'findingSign'
  | 'findingSignBody'
  | 'permHead'
  | 'perm1'
  | 'permTable'
  | 'orderColumn'
  | 'floatColumn'
  | 'exactColumn'
  | 'perm2'
  | 'findingContradiction'
  | 'findingContradictionBody'
  | 'exactHead'
  | 'exact1'
  | 'readoutDouble'
  | 'readoutScaled'
  | 'readoutSubnormal'
  | 'readoutTenth'
  | 'exact2'
  | 'hullHead'
  | 'hull1'
  | 'readoutPoints'
  | 'readoutFloatHull'
  | 'readoutExactHull'
  | 'readoutConvex'
  | 'hull2'
  | 'findingHull'
  | 'findingHullBody'
  | 'areaHead'
  | 'area1'
  | 'areaTable'
  | 'offsetColumn'
  | 'plainColumn'
  | 'shiftedColumn'
  | 'area2'
  | 'findingArea'
  | 'findingAreaBody'
  | 'insideHead'
  | 'inside1'
  | 'insideTable'
  | 'pointColumn'
  | 'halfOpenColumn'
  | 'symmetricColumn'
  | 'inside2'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'בכל שאר השיעורים כאן שגיאה היא מספר קצת שגוי. בגיאומטריה חישובית השגיאה היא *תשובה שגויה לשאלת כן־או־לא*: בהינתן שלוש נקודות, האם המסלול a → b → c פונה שמאלה, ימינה, או הולך ישר. זה הסימן של דטרמיננטה 2×2, וכמעט כל אלגוריתם גיאומטרי — קמור, שילוש, מיקום נקודה, חיתוך קטעים — בנוי עליה.',
    intro2:
      'הדטרמיננטה היא הפרש של שני מכפלות, ולכן היא מצטמצמת. אלגוריתם ששמע "שמאלה" כשהאמת היא "ימינה" אינו מחזיר קמור קצת שגוי: הוא מחזיר מצולע לא קמור, או מאבד נקודות, או נתקע — כי כל האינוריאנטים שלו הוכחו בהנחה שהפרדיקט עקבי, ופרדיקט לא עקבי אינו שגיאה קטנה בנתונים אלא סתירה בהנחות.',
    predicateHead: 'הפרדיקט שטועה בסימן',
    predicate1:
      'הניסיון הראשון שלי לשבור אותו נכשל, והסיבה שווה שימור: שלוש נקודות על ‎y = x‎ עם קואורדינטות כמו 0.5, 12 ו-6.25 נותנות דטרמיננטה אפס מדויקת גם בנקודה צפה, כי כל ההפרשים והמכפלות ניתנים לייצוג מדויק. פרדיקט אינו לא־אמין בכל מקום; הוא לא־אמין במקום שבו העיגול נמצא, ולמצוא אותו דורש חיפוש ולא דוגמה.',
    predicate2:
      'החיפוש: מזיזים את הנקודה השלישית על סריג בצעד ‎2⁻⁵³‎ סביב אמצע הקטע ‎(0.5, 0.5) → (12, 12)‎, וסופרים כמה פעמים הסימן הצף אינו הסימן האמיתי.',
    radiusLabel: 'רדיוס הסריג',
    readoutTested: 'נקודות שנבדקו',
    readoutWrong: 'תשובות שגויות',
    readoutShare: 'השיעור',
    readoutSplit: 'שמאל / ימין',
    predicate3:
      'בסריג 81×81: 252 מתוך 6,561 נקודות מקבלות את התשובה השגויה — 3.8 אחוז — והחלוקה מדויקת: 126 שבהן האמת היא "שמאלה" ו-126 שבהן האמת היא "ימינה". בכל 252 המקרים הגרסה הצפה מדווחת *קו־ישרי*.',
    findingSign: 'זו אינה זווית לא מדויקת, זו הצד הלא נכון של הקו',
    findingSignBody:
      'ההבדל אינו סמנטי. "הזווית היא 0.3 מעלות במקום 0.31" הוא קלט רועש שאפשר לחיות איתו. "הנקודה נמצאת על הקו" כשהיא נמצאת משמאלו הוא קלט *בלתי אפשרי* עבור הקוד שמקבל אותו, ואין לו ענף לטפל בו. וגם תוספת סבילות אינה התשובה: סבילות הופכת תשובה שגויה ל"אינני יודע", ולרוב האלגוריתמים אין ענף גם לזה.',
    permHead: 'ארבע מתוך שש, וזה גרוע משש',
    perm1:
      'לאוריינטציה יש סימטריה שהגרסה במספרים ממשיים תמיד מקיימת: החלפת שתי נקודות הופכת את הסימן, ולכן שש התמורות של שלשה חייבות להתחלק שלוש־שלוש. זו בדיקה שאינה דורשת ידיעת התשובה האמיתית, ולכן אפשר להריץ אותה על נתונים אמיתיים. ציפיתי ששלשה שוברת תיכשל בכל השש, ומדדתי ארבע — באופן אחיד, בכל 252 השלשות.',
    permTable: 'שש התמורות של שלשה שוברת אחת',
    orderColumn: 'הסדר',
    floatColumn: 'נקודה צפה',
    exactColumn: 'מדויק',
    perm2:
      'ארבע היא התשובה הגרועה יותר. שש שגיאות היו לפחות פרדיקט עקבי שעונה על שאלה אחרת; ארבע פירושן שאותן שלוש נקודות הן קו־ישריות כשמסתכלים כך, ולא קו־ישריות כשמסתכלים אחרת.',
    findingContradiction: 'שתי התמורות שמצליחות הן אלה שסדר הכפל בהן מעגל לכיוון הנכון',
    findingContradictionBody:
      'אין כאן תיקון חלקי. שתי התמורות שמחזירות את הסימן הנכון עושות זאת במקרה — הן מכפילות את אותן קואורדינטות בסדר שונה, והעיגול נופל לצד השני. כל אלגוריתם במורד הזרם הוכח נכון בהנחה שמצב כזה אינו יכול להתקיים, ולכן אין הבדל מעשי בין "הפרדיקט טועה" ל"ההוכחה אינה חלה".',
    exactHead: 'התיקון: לא יותר זהירות, אלא אריתמטיקה מדויקת',
    exact1:
      'כל double סופי הוא כפולה שלמה של ‎2⁻¹⁰⁷⁴‎, התת־נורמלי הקטן ביותר. לכן הכפלה ב-‎2¹⁰⁷⁴‎ הופכת כל אחד מהם למספר שלם — גדול מאוד, וזה בדיוק מה ש-BigInt קיים בשבילו. זו אינה קירוב של ה-double ואינה המרה עשרונית: זה אותו מספר בדיוק, כתוב במקום שבו החשבון יכול להיות מדויק.',
    readoutDouble: 'הקואורדינטה',
    readoutScaled: 'כשלם מדויק',
    readoutSubnormal: 'התת־נורמלי הקטן ביותר',
    readoutTenth: '0.1 כפול עשר',
    exact2:
      'השורה האחרונה היא המבחן: ‎0.1 × 10‎ במספרים השלמים המדויקים *אינו* 1, כי ה-double שנקרא 0.1 אינו עשירית. ההמרה אינה מתקנת את הקלט — היא מפסיקה להוסיף שגיאה משלה, וזה כל מה שפרדיקט צריך.',
    hullHead: 'מה סימן אחד שגוי עושה לקמור',
    hull1:
      'הקמור של ארבעים ושתיים נקודות: שתיים שמגדירות את הקו, וארבעים שהפרדיקט הצף קורא להן קו־ישריות בעוד האמת אומרת אחרת. אלגוריתם השרשרת המונוטונית של Andrew הוא ארבע שורות של לוגיקה, והוא נתון כולו לחסדי הפרדיקט.',
    readoutPoints: 'נקודות קלט',
    readoutFloatHull: 'קודקודים, פרדיקט צף',
    readoutExactHull: 'קודקודים, פרדיקט מדויק',
    readoutConvex: 'הפלט הצף קמור?',
    hull2:
      'הפרדיקט המדויק מחזיר משולש. הפרדיקט הצף מחזיר קמור של *שני* קודקודים — ארבעים ושתיים נקודות שהמעטפת שלהן אינה מצולע כלל.',
    findingHull: 'שום דבר באלגוריתם לא שם לב',
    findingHullBody:
      'וזו הנקודה. אין חריגה, אין אזהרה, אין אינוריאנט שנשבר בזמן ריצה — כי הדבר שהיה אמור לשים לב הוא הפרדיקט עצמו. בדיקת הקמירות שחושפת את זה משתמשת באריתמטיקה המדויקת; אם היא הייתה משתמשת באותה נקודה צפה, היא הייתה מאשרת את הפלט.',
    areaHead: 'השטח, ואיפה המצולע עומד',
    area1:
      'נוסחת השרוכים מדויקת במספרים ממשיים, ורגישה להזזה בנקודה צפה בדיוק כמו שונות במעבר אחד: כל איבר בסכום הוא מכפלה של שתי קואורדינטות גדולות, וההפרש ביניהן קטן. ריבוע יחידה שמוזז לאורך האלכסון:',
    areaTable: 'שטח ריבוע היחידה, לפי ההזזה',
    offsetColumn: 'ההזזה',
    plainColumn: 'שרוכים ישירות',
    shiftedColumn: 'אחרי חיסור הקודקוד הראשון',
    area2:
      'ב-‎10⁸‎ השטח המחושב הוא אפס בדיוק, וב-‎10¹⁰‎ הוא ‎−16,384‎ — שטח שלילי לריבוע. קואורדינטות UTM הן שבע ספרות ומטרים ב-Web Mercator הם שמונה, כך שההזזה הזאת אינה מומצאת.',
    findingArea: 'והסימן אינו תקלה — הוא התשובה',
    findingAreaBody:
      'סכום השרוכים הוא פעמיים השטח *המסומן*, והסימן הוא כיוון הסיבוב — מידע שכל שילוש וכל כלל מילוי זקוקים לו. לכן מעוין בכיוון השעון מחזיר ‎−8‎ ולא 8, והתיקון הנפוץ, לעטוף את הכל ב-‎Math.abs‎, זורק בדיוק את החלק היחיד בתשובה שהקורא לא היה יכול לחשב בעצמו. התיקון האמיתי הוא שורה אחרת: לחסר את הקודקוד הראשון לפני הסכימה.',
    insideHead: 'נקודה בתוך מצולע, שבה ההשוואה היא האלגוריתם',
    inside1:
      'יריית קרן סופרת כמה צלעות חוצה קרן ימינה. ההשוואה החצי־פתוחה ‎(yi > y) !== (yj > y)‎ אינה בחירת סגנון: היא סופרת קודקוד בדיוק פעם אחת כשהקרן עוברת דרכו. הגרסה הסימטרית עם ‎>=‎ סופרת אותו פעמיים, שתי החציות מתבטלות, והשגרה מדווחת שמרכז המצולע נמצא מחוצה לו.',
    insideTable: 'אותו מעוין, שתי השוואות',
    pointColumn: 'הנקודה',
    halfOpenColumn: 'חצי־פתוח',
    symmetricColumn: 'סימטרי',
    inside2:
      'הנקודה ב-‎y = 1.9999‎, שאינה בגובה אף קודקוד, מדווחת נכון בשתי הגרסאות. הבאג יורה רק על ערכי ה-y שקודקוד במקרה חולק — ועל רשת, זה רובם.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'פרדיקט גיאומטרי הוא שאלת כן־או־לא, ותשובה שגויה עליו אינה אי־דיוק אלא סתירה. סבילות אינה פותרת אותה; אריתמטיקה מדויקת על הפרדיקט בלבד כן, והיא זולה כי ה-double הוא ממילא שלם כפול חזקת שתיים. ושתי המסקנות הנוספות הן אותה מסקנה בשני לבושים: בשטח, לחסר את המוצא לפני הסכימה; ובמיקום נקודה, להשוות חצי־פתוח — בשני המקרים התיקון הוא שורה אחת, והבעיה בלעדיה שקטה לגמרי.',
  },
  en: {
    intro1:
      'In every other lesson here an error is a slightly wrong number. In computational geometry the error is a *wrong answer to a yes-or-no question*: given three points, does the path a → b → c turn left, turn right, or go straight. That is the sign of a 2×2 determinant, and almost every geometric algorithm — convex hull, triangulation, point location, segment intersection — is built on it.',
    intro2:
      'The determinant is a difference of two products, so it cancels. An algorithm told "left" where the truth is "right" does not return a slightly wrong hull: it returns a non-convex polygon, or loses points, or loops forever — because every invariant it has was proved assuming the predicate is consistent, and an inconsistent predicate is not a small error in the data, it is a contradiction in the premises.',
    predicateHead: 'The predicate that gets the sign wrong',
    predicate1:
      'My first attempt to break it failed, and the reason is worth keeping: three points on y = x with coordinates like 0.5, 12 and 6.25 give a determinant of exactly zero in floating point too, because all the differences and products are exactly representable. A predicate is not unreliable everywhere; it is unreliable where the rounding is, and finding that place takes a search rather than an example.',
    predicate2:
      'The search: step the third point over a lattice of spacing 2⁻⁵³ around the midpoint of the segment (0.5, 0.5) → (12, 12), and count how often the floating-point sign is not the true sign.',
    radiusLabel: 'Lattice radius',
    readoutTested: 'Points tested',
    readoutWrong: 'Wrong answers',
    readoutShare: 'Share',
    readoutSplit: 'Left / right',
    predicate3:
      'On the 81 × 81 lattice: 252 of 6,561 positions get the wrong answer — 3.8 per cent — split exactly evenly, 126 where the truth is left and 126 where it is right. In every one of the 252 the floating-point version reports *collinear*.',
    findingSign: 'This is not an imprecise angle, it is the wrong side of the line',
    findingSignBody:
      'The difference is not semantic. "The angle is 0.3 degrees instead of 0.31" is noisy input you can live with. "The point is on the line" when it is to the left of it is an *impossible* input for the code that receives it, and that code has no branch for it. Adding a tolerance is not the answer either: a tolerance turns a wrong answer into an "I don’t know", which most algorithms have no branch for either.',
    permHead: 'Four of six, which is worse than six',
    perm1:
      'Orientation has a symmetry the real-arithmetic version always obeys: swapping two points flips the sign, so the six permutations of a triple must split three and three. That is a check needing no knowledge of the true answer, which makes it runnable on real data. I expected a broken triple to fail all six, and measured four — uniformly, for all 252 of them.',
    permTable: 'The six orderings of one broken triple',
    orderColumn: 'Ordering',
    floatColumn: 'Floating point',
    exactColumn: 'Exact',
    perm2:
      'Four is the worse answer. Six would at least be a consistent predicate answering a different question; four means the same three points are collinear seen one way and not collinear seen another.',
    findingContradiction: 'The two orderings that come out right are the ones whose products happen to round the right way',
    findingContradictionBody:
      'There is no partial correctness here. The two orderings that return the right sign do so by accident — they multiply the same coordinates in a different sequence and the rounding falls the other way. Every algorithm downstream was proved correct on the assumption that this cannot arise, so there is no practical difference between "the predicate is wrong" and "the proof does not apply".',
    exactHead: 'The fix: not more care, but exact arithmetic',
    exact1:
      'Every finite double is an integer multiple of 2⁻¹⁰⁷⁴, the smallest subnormal. Scaling by 2¹⁰⁷⁴ therefore makes every one of them a whole number — a very large one, which is exactly what BigInt is for. This is not an approximation of the double and not a decimal conversion: it is the same number, written where the arithmetic can be exact.',
    readoutDouble: 'The coordinate',
    readoutScaled: 'As an exact integer',
    readoutSubnormal: 'The smallest subnormal',
    readoutTenth: '0.1 times ten',
    exact2:
      'The last row is the test: 0.1 × 10 in the exact integers is *not* 1, because the double called 0.1 is not one tenth. The conversion does not repair the input — it stops adding an error of its own, and that is all a predicate needs.',
    hullHead: 'What one wrong sign does to a convex hull',
    hull1:
      'The hull of forty-two points: two that define the line, and forty that the floating-point predicate calls collinear while the truth says otherwise. Andrew’s monotone chain is four lines of logic, and it is entirely at the mercy of the predicate.',
    readoutPoints: 'Input points',
    readoutFloatHull: 'Vertices, float predicate',
    readoutExactHull: 'Vertices, exact predicate',
    readoutConvex: 'Is the float output convex?',
    hull2:
      'The exact predicate builds a triangle. The floating-point predicate returns a hull of *two* vertices — forty-two points whose hull is not a polygon at all.',
    findingHull: 'Nothing in the algorithm notices',
    findingHullBody:
      'And that is the point. There is no exception, no warning, no invariant broken at run time — because the thing that would have noticed is the predicate itself. The convexity check that exposes it uses the exact arithmetic; had it used the same floating point, it would have certified the output.',
    areaHead: 'The area, and where the polygon is standing',
    area1:
      'The shoelace formula is exact in real arithmetic, and sensitive to translation in floating point in exactly the way a one-pass variance is: every term of the sum is a product of two large coordinates, and their difference is small. A unit square moved along the diagonal:',
    areaTable: 'The area of the unit square, by offset',
    offsetColumn: 'Offset',
    plainColumn: 'Shoelace directly',
    shiftedColumn: 'After subtracting the first vertex',
    area2:
      'At 1e8 the computed area is exactly zero, and at 1e10 it is −16,384 — a negative area for a square. UTM eastings are seven digits and Web Mercator metres are eight, so this offset is not contrived.',
    findingArea: 'And the sign is not a defect — it is the answer',
    findingAreaBody:
      'The shoelace sum is twice the *signed* area, and the sign is the winding direction, which every triangulation and every fill rule needs. That is why a clockwise diamond returns −8 rather than 8, and why the usual fix, wrapping the whole thing in Math.abs, throws away precisely the one part of the answer the caller could not have computed itself. The real fix is a different line: subtract the first vertex before summing.',
    insideHead: 'Point in polygon, where the comparison is the algorithm',
    inside1:
      'Ray casting counts how many edges a ray to the right crosses. The half-open comparison (yi > y) !== (yj > y) is not a style choice: it counts a vertex exactly once when the ray passes through it. The symmetric >= version counts it twice, the two crossings cancel, and the routine reports that the centre of the polygon is outside it.',
    insideTable: 'The same diamond, two comparisons',
    pointColumn: 'Point',
    halfOpenColumn: 'Half-open',
    symmetricColumn: 'Symmetric',
    inside2:
      'The point at y = 1.9999, which is level with no vertex, is reported correctly by both. The bug fires only on the y values a vertex happens to share — and on a grid, that is most of them.',
    closeHead: 'What to take from this',
    close1:
      'A geometric predicate is a yes-or-no question, and a wrong answer to it is not an inaccuracy but a contradiction. A tolerance does not resolve it; exact arithmetic for the predicate alone does, and it is cheap because a double is already an integer times a power of two. The other two conclusions are the same conclusion twice over: for area, subtract the origin before summing; for point location, compare half-open — in both cases the fix is one line, and without it the problem is completely silent.',
  },
}

const SQUARE = [vertex(0, 0), vertex(1, 0), vertex(1, 1), vertex(0, 1)]
const DIAMOND = [vertex(0, 0), vertex(2, 2), vertex(4, 0), vertex(2, -2)]
const STEP = 2 ** -53
const LINE_A = vertex(0.5, 0.5)
const LINE_B = vertex(12, 12)
const BROKEN = vertex(6.249999999999998, 6.249999999999999)
const OFFSETS = [1, 1e4, 1e6, 1e8, 1e10, 1e12]
const RADII = [5, 10, 20, 30, 40]

function lattice(radius: number): Vertex[] {
  const points: Vertex[] = []
  for (let i = -radius; i <= radius; i += 1) {
    for (let j = -radius; j <= radius; j += 1) {
      points.push(vertex(6.25 + i * STEP, 6.25 + j * STEP))
    }
  }
  return points
}

const sign = (value: number) => (value > 0 ? '+1' : value < 0 ? '−1' : '0')

export default function GeometryLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const [radiusIndex, setRadiusIndex] = useState(5)

  const radius = RADII[radiusIndex - 1] ?? 40

  const sweep = useMemo(() => {
    let wrong = 0
    let left = 0
    let right = 0
    const points = lattice(radius)
    for (const c of points) {
      const exact = orientationExact(LINE_A, LINE_B, c)
      if (orientation(LINE_A, LINE_B, c) === exact) continue
      wrong += 1
      if (exact === 1) left += 1
      else right += 1
    }
    return { tested: points.length, wrong, left, right }
  }, [radius])

  const hull = useMemo(() => {
    const disagreeing = lattice(40)
      .filter((c) => orientation(LINE_A, LINE_B, c) !== orientationExact(LINE_A, LINE_B, c))
      .slice(0, 40)
    const all = [LINE_A, LINE_B, ...disagreeing]
    return {
      points: all.length,
      float: convexHull(all, orientation),
      exact: convexHull(all, orientationExact),
    }
  }, [])

  const orderings: [string, Vertex, Vertex, Vertex][] = [
    ['a, b, c', LINE_A, LINE_B, BROKEN],
    ['b, c, a', LINE_B, BROKEN, LINE_A],
    ['c, a, b', BROKEN, LINE_A, LINE_B],
    ['c, b, a', BROKEN, LINE_B, LINE_A],
    ['a, c, b', LINE_A, BROKEN, LINE_B],
    ['b, a, c', LINE_B, LINE_A, BROKEN],
  ]

  const insidePoints = [vertex(2, 0), vertex(1, 0), vertex(2, 1.9999), vertex(5, 0)]

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.predicateHead}</h2>
      <p>{copy.predicate1}</p>
      <p>{copy.predicate2}</p>

      <Controls>
        <Slider label={copy.radiusLabel} value={radiusIndex} min={1} max={5} onChange={setRadiusIndex} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutTested} value={sweep.tested.toLocaleString(locale)} />
        <Readout label={copy.readoutWrong} value={sweep.wrong.toLocaleString(locale)} />
        <Readout
          label={copy.readoutShare}
          value={`${((100 * sweep.wrong) / sweep.tested).toFixed(2)}%`}
        />
        <Readout label={copy.readoutSplit} value={`${sweep.left} / ${sweep.right}`} />
      </Readouts>

      <p>{copy.predicate3}</p>

      <Finding title={copy.findingSign}>
        <p>{copy.findingSignBody}</p>
        <p>
          <Mono>{`orientationValue = ${orientationValue(LINE_A, LINE_B, BROKEN)}`}</Mono>
          <br />
          <Mono>{`orientation      = ${orientation(LINE_A, LINE_B, BROKEN)}`}</Mono>
          <br />
          <Mono>{`orientationExact = ${orientationExact(LINE_A, LINE_B, BROKEN)}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.permHead}</h2>
      <p>{copy.perm1}</p>

      <DataTable
        caption={copy.permTable}
        head={[copy.orderColumn, copy.floatColumn, copy.exactColumn]}
        rows={orderings.map(([label, p, q, r]) => ({
          key: label,
          cells: [
            <Mono key="o">{label}</Mono>,
            sign(orientation(p, q, r)),
            sign(orientationExact(p, q, r)),
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.perm2}</p>

      <Finding title={copy.findingContradiction}>
        <p>{copy.findingContradictionBody}</p>
        <p>
          <Mono>{`permutationDisagreements = ${permutationDisagreements(LINE_A, LINE_B, BROKEN)} / 6`}</Mono>
        </p>
      </Finding>

      <h2>{copy.exactHead}</h2>
      <p>{copy.exact1}</p>

      <Readouts>
        <Readout label={copy.readoutDouble} value="6.25" />
        <Readout label={copy.readoutScaled} value={`${toExactInteger(6.25)}`} />
        <Readout label={copy.readoutSubnormal} value={`${toExactInteger(5e-324)}`} />
        <Readout
          label={copy.readoutTenth}
          value={toExactInteger(0.1) * 10n === toExactInteger(1) ? '= 1' : '≠ 1'}
        />
      </Readouts>

      <p>{copy.exact2}</p>

      <h2>{copy.hullHead}</h2>
      <p>{copy.hull1}</p>

      <Readouts>
        <Readout label={copy.readoutPoints} value={String(hull.points)} />
        <Readout label={copy.readoutFloatHull} value={String(hull.float.length)} />
        <Readout label={copy.readoutExactHull} value={String(hull.exact.length)} />
        <Readout label={copy.readoutConvex} value={String(isConvex(hull.float))} />
      </Readouts>

      <p>{copy.hull2}</p>

      <Finding title={copy.findingHull}>
        <p>{copy.findingHullBody}</p>
      </Finding>

      <h2>{copy.areaHead}</h2>
      <p>{copy.area1}</p>

      <DataTable
        caption={copy.areaTable}
        head={[copy.offsetColumn, copy.plainColumn, copy.shiftedColumn]}
        rows={OFFSETS.map((offset) => {
          const moved = translate(SQUARE, offset, offset)
          return {
            key: String(offset),
            cells: [
              <Mono key="o">{offset.toExponential(0)}</Mono>,
              shoelaceArea(moved).toLocaleString(locale),
              shoelaceAreaShifted(moved).toLocaleString(locale),
            ],
            numeric: [false, true, true],
          }
        })}
      />

      <p>{copy.area2}</p>

      <Finding title={copy.findingArea}>
        <p>{copy.findingAreaBody}</p>
        <p>
          <Mono>{`shoelaceArea(diamond)          = ${shoelaceArea(DIAMOND)}`}</Mono>
          <br />
          <Mono>{`shoelaceArea(diamond reversed) = ${shoelaceArea([...DIAMOND].reverse())}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.insideHead}</h2>
      <p>{copy.inside1}</p>

      <DataTable
        caption={copy.insideTable}
        head={[copy.pointColumn, copy.halfOpenColumn, copy.symmetricColumn]}
        rows={insidePoints.map((point) => ({
          key: `${point.x},${point.y}`,
          cells: [
            <Mono key="p">{`(${point.x}, ${point.y})`}</Mono>,
            String(pointInPolygon(point, DIAMOND)),
            String(pointInPolygonSymmetric(point, DIAMOND)),
          ],
          numeric: [false, false, false],
        }))}
      />

      <p>{copy.inside2}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
