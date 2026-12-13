import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  PLACES,
  type Point,
  averagedMidpoint,
  destination,
  equirectangular,
  finalBearing,
  haversine,
  initialBearing,
  lawOfCosines,
  midpoint,
  vincenty,
  wrapLongitude,
} from '../numerics/geo'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'wrapHead'
  | 'wrap1'
  | 'wrapTable'
  | 'inputColumn'
  | 'rawColumn'
  | 'wrappedColumn'
  | 'wrap2'
  | 'cosHead'
  | 'cos1'
  | 'cosTable'
  | 'distanceColumn'
  | 'haversineColumn'
  | 'cosineColumn'
  | 'errorColumn'
  | 'cos2'
  | 'findingZero'
  | 'findingZeroBody'
  | 'cosTitle'
  | 'cosSubtitle'
  | 'axisDistance'
  | 'axisError'
  | 'seriesCosine'
  | 'shapeHead'
  | 'shape1'
  | 'legLabel'
  | 'legShort'
  | 'legOcean'
  | 'legPacific'
  | 'readoutHaversine'
  | 'readoutVincenty'
  | 'readoutGap'
  | 'readoutFlat'
  | 'shape2'
  | 'findingRange'
  | 'findingRangeBody'
  | 'vincentyHead'
  | 'vincenty1'
  | 'readoutConverged'
  | 'readoutIterations'
  | 'readoutAntipodal'
  | 'readoutHaversineSays'
  | 'vincenty2'
  | 'findingNaN'
  | 'findingNaNBody'
  | 'bearingHead'
  | 'bearing1'
  | 'bearingTable'
  | 'quantityColumn'
  | 'degreesColumn'
  | 'bearing2'
  | 'findingBearing'
  | 'findingBearingBody'
  | 'midHead'
  | 'mid1'
  | 'midTable'
  | 'routeColumn'
  | 'positionColumn'
  | 'apartColumn'
  | 'mid2'
  | 'findingMid'
  | 'findingMidBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'שלוש שגיאות שונות מתכווצות בדרך כלל לתלונה אחת שֶ"המרחק שגוי". שגיאת נוסחה: נוסחת הקוסינוסים הכדורית מדויקת אלגברית וחסרת תועלת בטווח קצר. שגיאת מודל: כדור הארץ אינו כדור, ולכן כל נוסחה כדורית, מחושבת בשלמות, שגויה בעד כחצי אחוז. ושגיאת התכנסות: השיטה האליפסואידית התקנית היא איטרטיבית, ולנקודות כמעט אנטיפודליות היא אינה מתכנסת כלל.',
    intro2:
      'כל הזוויות כאן הן מעלות בכניסה וביציאה, רדיאנים בפנים. ערבוב השניים הוא הבאג הנפוץ ביותר בקוד גאוגרפי, והמוסכמה כאן היא לעשות אותו רועש: כל פרמטר מיוצא הוא מעלות וכל משתנה פנימי הוא רדיאנים.',
    wrapHead: 'קו התאריך, שהוא חיסור אחד',
    wrap1:
      'טוקיו ב-139.65° מזרח והונולולו ב-157.86° מערב. החיסור הגולמי נותן ‎−297.51, וכל נוסחה שקוראת את זה כהפרדה זוויתית מייצרת מסלול בדרך הארוכה סביב הפלנטה:',
    wrapTable: 'עטיפת הפרש קווי אורך',
    inputColumn: 'הקלט',
    rawColumn: 'גולמי',
    wrappedColumn: 'עטוף',
    wrap2:
      '‎±180 הם אותו קו אורך, והמודול הזה קורא לו ‎+180 כדי שהתוצאה לעולם לא תהיה ‎−0. זאת בחירה, והיא מתועדת, כי אין כאן תשובה נכונה אחת.',
    cosHead: 'נוסחת הקוסינוסים הכדורית, נמדדת עד שהיא נשברת',
    cos1:
      'cos d = sin φ₁ sin φ₂ + cos φ₁ cos φ₂ cos Δλ. עבור שתי נקודות במרחק מטר, הקוסינוס הזה הוא 1 − 1.2·10⁻¹⁴, ש-double שומר עם כשתי ספרות משמעותיות של החלק המעניין; acos הופך אז את שתי הספרות האלה לכל התשובה.',
    cosTable: 'אותן שתי נקודות, בשתי נוסחאות',
    distanceColumn: 'המרחק האמיתי',
    haversineColumn: 'הברסין',
    cosineColumn: 'קוסינוסים',
    errorColumn: 'שגיאה יחסית',
    cos2:
      'ההתקדמות היא השיעור: כל שורה היא סדר גודל קרוב יותר וכשני סדרי גודל גרוע יותר, כי acos ליד 1 חוצה את הספרות והביטול ב-1 − cos אוכל את השאר.',
    findingZero: 'בסנטימטר הנוסחה מדווחת מרחק אפס בדיוק',
    findingZeroBody:
      'סוף ההתקדמות, והסיבה שזה באג נכונות ולא באג דיוק: שתי מיקומים מובחנים, במרחק סנטימטר, במרחק 0. הברסין, על אותם קלטים בדיוק, מדייק עד חלק ב-10¹². שתי הנקודות עדיין שני doubles שונים; מה שאינו שונה הוא הקוסינוס של הזווית ביניהן.',
    cosTitle: 'השגיאה היחסית של נוסחת הקוסינוסים מול המרחק',
    cosSubtitle:
      'שני הצירים לוגריתמיים, הברסין כייחוס. ככל שהמרחק קטן כך השגיאה גדלה — הכיוון ההפוך מכל שיעור אחר באוסף הזה.',
    axisDistance: 'מרחק (מטרים)',
    axisError: 'שגיאה יחסית',
    seriesCosine: 'נוסחת הקוסינוסים',
    shapeHead: 'כדור הארץ אינו כדור',
    shape1: 'שלוש רגליים, מהעיר ועד האוקיינוס:',
    legLabel: 'הרגל',
    legShort: 'תל אביב–ירושלים',
    legOcean: 'תל אביב–ניו יורק',
    legPacific: 'טוקיו–הונולולו',
    readoutHaversine: 'כדור (הברסין)',
    readoutVincenty: 'אליפסואיד (WGS-84)',
    readoutGap: 'ההפרש',
    readoutFlat: 'שגיאת הקירוב השטוח',
    shape2:
      'מתל אביב לניו יורק: הברסין 9,115.0 ק"מ, WGS-84 9,134.9. התשובה הכדורית קצרה ב-19.9 ק"מ — יותר משעתיים של יום רכיבה, על מספר שמצוטט עד המטר.',
    findingRange: 'הקירוב השטוח אינו נוסחה גרועה, הוא נוסחה עם טווח',
    findingRangeBody:
      'מדדתי את הקירוב השטוח על שתי הרגליים. מתל אביב לירושלים הוא בתוך 0.0002% מהברסין — טוב בהרבה משגיאת המודל של הכדור עצמו, ולכן שימוש בכל דבר כבד יותר הוא עבודה מבוזבזת. מעל האוקיינוס הוא שוגה ב-7.3%, שהם 670 ק"מ. אותה נוסחה, אותו קוד, והיא הבחירה ההנדסית הנכונה באחד המקרים והשגויה בשני.',
    vincentyHead: 'וינסנטי, שלא תמיד מתכנס',
    vincenty1:
      'שיטת וינסנטי ההפוכה היא הייחוס שהנוסחאות הכדוריות שגויות מולו, מדויקת עד שבריר מילימטר — כשהיא מתכנסת. היא איטרציית נקודת-שבת על הפרש קווי האורך, ולנקודות במרחק של כ-0.01° מאנטיפודליות האיטרציה מתנדנדת ואינה מתייצבת.',
    readoutConverged: 'התכנס?',
    readoutIterations: 'איטרציות',
    readoutAntipodal: 'וינסנטי על נקודות אנטיפודליות',
    readoutHaversineSays: 'הברסין על אותן נקודות',
    vincenty2:
      'וינסנטי תיעד את זה ב-1975. זאת הסיבה שהאלגוריתם של קרני מ-2013 קיים, וזאת הסיבה שהפונקציה כאן מחזירה converged במקום להחזיר את האיטרציה האחרונה שבמקרה הייתה.',
    findingNaN: 'תשובה בטוחה ושגויה לצד NaN כן',
    findingNaNBody:
      'מדדתי את שניהם על אותו זוג נקודות: וינסנטי רץ 200 איטרציות ומחזיר NaN, והברסין עונה מיד 20,015.1 ק"מ — נכון עבור כדור, ובאנטיפודים הכדור הוא הכי פחות דומה לכדור הארץ. המימוש המסוכן אינו אף אחד משניהם; הוא זה שמחזיר את האיטרציה ה-200 כאילו הייתה תשובה.',
    bearingHead: 'אזימוט, שאינו מתהפך כמו שנדמה',
    bearing1:
      'מסלול מעגל גדול אינו שומר על אזימוט קבוע. טסים מתל אביב לניו יורק בכיוון ההתחלתי 313.6° ונוחתים בכיוון 234.1°: המסלול הסתובב 79° תחתיך.',
    bearingTable: 'תל אביב–ניו יורק, ארבעה מספרים',
    quantityColumn: 'הגודל',
    degreesColumn: 'מעלות',
    bearing2:
      'והאזימוט חזרה הוא 54.1°, בעוד ש"313.6 ועוד 180" היה אומר 133.6 — שגיאה של 79.5 מעלות. זאת אינה אי-הסכמה של עיגול, זאת יבשת אחרת.',
    findingBearing: 'הלוך-ושוב שתופס שגיאת סימן בשתי פונקציות בבת אחת',
    findingBearingBody:
      'לוקחים את המרחק מהברסין ואת האזימוט ההתחלתי, מריצים את destination, ובודקים איפה נחתו. אם יש שגיאת סימן באחת משתי הפונקציות, הנקודה שמתקבלת אינה הנקודה שיצאנו אליה. מדדתי: המרחק בין הנקודה שהושגה ליעד הוא מתחת ל-10⁻⁶ מטר, וקו הרוחב וקו האורך תואמים עד תשע ספרות. זה מבחן שבודק שתי פונקציות בבת אחת ואינו יכול לעבור במקרה.',
    midHead: 'נקודת האמצע שאינה הממוצע',
    mid1:
      'ממוצע של קו רוחב וקו אורך נותן נקודה שאינה על המעגל הגדול ובדרך כלל גם לא בשום מקום שימושי:',
    midTable: 'שתי רגליים, שתי נקודות אמצע',
    routeColumn: 'הרגל',
    positionColumn: 'מעגל גדול / ממוצע',
    apartColumn: 'המרחק ביניהן',
    mid2:
      'מתל אביב לניו יורק: 1,728 ק"מ. מטוקיו להונולולו: 13,241 ק"מ — נקודת האמצע הממוצעת נוחתת מול חופי מרוקו במקום במרכז האוקיינוס השקט.',
    findingMid: 'באג קו התאריך מגיע בדרך שנייה, בפונקציה שאינה מחסרת קווי אורך',
    findingMidBody:
      'הממוצע של 139.65 ושל ‎−157.86 הוא ‎−9.10, כלומר האוקיינוס האטלנטי. הממוצע ניתב את המעגל הגדול דרך אפריקה. מה שמעניין כאן הוא ש-averagedMidpoint אינה מחסרת שני קווי אורך בשום מקום — ובכל זאת נפלה בדיוק לאותה מלכודת. ההנחה שקו אורך הוא מספר שאפשר לעשות עליו חשבון רגיל אינה נמצאת בפעולה אחת; היא בכל מקום.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'ארבעת הכישלונות כאן נופלים לשני סוגים, והם דורשים שני תיקונים שונים. הנוסחה, האזימוט ההפוך ונקודת האמצע הם שגיאות שאפשר לתקן בקוד — ניסוח אחר של אותה גאומטריה. צורת כדור הארץ היא שגיאת מודל: היא אינה מתוקנת בזהירות נומרית אלא בהחלפת המודל, ו-19.9 הקילומטרים האלה נשארים שם בכל רמת דיוק שתבחרו לנוסחה הכדורית. חשוב לדעת באיזה משני הסוגים אתם נמצאים לפני שאתם מחפשים תיקון.',
  },
  en: {
    intro1:
      'Three distinct errors are usually collapsed into one complaint that "the distance is wrong". Formula error: the spherical law of cosines is algebraically exact and numerically useless at short range. Model error: the Earth is not a sphere, so any spherical formula, computed perfectly, is wrong by up to about half a per cent. And convergence error: the standard ellipsoidal method is iterative, and for nearly antipodal points it does not converge at all.',
    intro2:
      'All angles here are degrees on the way in and out, radians inside. Mixing the two is the most common bug in geographic code, and the convention here is to make it loud: every exported parameter is degrees and every local is radians.',
    wrapHead: 'The antimeridian, which is one subtraction',
    wrap1:
      'Tokyo at 139.65°E and Honolulu at 157.86°W. The raw subtraction gives −297.51, and any formula reading that as an angular separation produces a route the long way round the planet:',
    wrapTable: 'Wrapping a longitude difference',
    inputColumn: 'Input',
    rawColumn: 'Raw',
    wrappedColumn: 'Wrapped',
    wrap2:
      '±180 are the same meridian, and this module names it +180 so the result is never −0. That is a choice, and it is documented, because there is no single right answer to it.',
    cosHead: 'The spherical law of cosines, measured until it breaks',
    cos1:
      'cos d = sin φ₁ sin φ₂ + cos φ₁ cos φ₂ cos Δλ. For two points a metre apart, that cosine is 1 − 1.2e-14, which a double stores with about two significant digits of the interesting part; acos then turns those two digits into the whole answer.',
    cosTable: 'The same two points, two formulas',
    distanceColumn: 'True distance',
    haversineColumn: 'Haversine',
    cosineColumn: 'Law of cosines',
    errorColumn: 'Relative error',
    cos2:
      'The progression is the lesson: each row is one order of magnitude closer and roughly two orders of magnitude worse, because acos near 1 halves the digits and the cancellation in 1 − cos eats the rest.',
    findingZero: 'At a centimetre the formula reports a distance of exactly zero',
    findingZeroBody:
      'The end of the progression, and the reason this is a correctness bug and not a precision one: two distinct positions, a centimetre apart, at a distance of 0. Haversine, given the identical inputs, gets it right to a part in 1e12. The two points are still two different doubles; what is not different is the cosine of the angle between them.',
    cosTitle: 'Relative error of the law of cosines against distance',
    cosSubtitle:
      'Both axes logarithmic, haversine as the reference. The shorter the distance the larger the error — the opposite direction from every other lesson in this collection.',
    axisDistance: 'Distance (metres)',
    axisError: 'Relative error',
    seriesCosine: 'Law of cosines',
    shapeHead: 'The Earth is not a sphere',
    shape1: 'Three legs, from the city to the ocean:',
    legLabel: 'Leg',
    legShort: 'Tel Aviv–Jerusalem',
    legOcean: 'Tel Aviv–New York',
    legPacific: 'Tokyo–Honolulu',
    readoutHaversine: 'Sphere (haversine)',
    readoutVincenty: 'Ellipsoid (WGS-84)',
    readoutGap: 'The gap',
    readoutFlat: 'Error of the flat approximation',
    shape2:
      'Tel Aviv to New York: haversine 9,115.0 km, WGS-84 9,134.9. The spherical answer is short by 19.9 km — more than two hours of a cyclist’s day, on a figure quoted to the metre.',
    findingRange: 'The flat approximation is not a worse formula, it is a formula with a range',
    findingRangeBody:
      'I measured the flat approximation on both legs. Over Tel Aviv to Jerusalem it is within 0.0002% of haversine — far better than the model error of the sphere itself, so using anything heavier is wasted work. Over the ocean it is 7.3% out, which is 670 km. The same formula, the same code, and it is the correct engineering choice in one case and the wrong one in the other.',
    vincentyHead: 'Vincenty, which does not always converge',
    vincenty1:
      "Vincenty's inverse method is the reference the spherical formulas are wrong against, accurate to a fraction of a millimetre — when it converges. It is a fixed-point iteration on the longitude difference, and for points within about 0.01° of antipodal the iteration oscillates and never settles.",
    readoutConverged: 'Converged?',
    readoutIterations: 'Iterations',
    readoutAntipodal: 'Vincenty on antipodal points',
    readoutHaversineSays: 'Haversine on the same points',
    vincenty2:
      "Vincenty documented this in 1975. It is why Karney's 2013 algorithm exists, and why the function here returns `converged` rather than handing back whatever the last iterate happened to be.",
    findingNaN: 'A confident wrong answer and an honest NaN, side by side',
    findingNaNBody:
      'I measured both on the same pair of points: Vincenty runs 200 iterations and returns NaN, and haversine answers immediately with 20,015.1 km — correct for a sphere, and at the antipodes the sphere is least like the Earth. The dangerous implementation is neither of these; it is the one that returns the 200th iterate as though it were an answer.',
    bearingHead: 'Bearings, which do not reverse the way anyone expects',
    bearing1:
      'A great-circle route does not hold a constant bearing. Fly from Tel Aviv to New York on an initial heading of 313.6° and arrive on a heading of 234.1°: the route has turned 79° under you.',
    bearingTable: 'Tel Aviv–New York, four numbers',
    quantityColumn: 'Quantity',
    degreesColumn: 'Degrees',
    bearing2:
      'And the bearing back is 54.1°, while "313.6 plus 180" would say 133.6 — an error of 79.5 degrees. That is not a rounding disagreement, it is a different continent.',
    findingBearing: 'A round trip that catches a sign error in two functions at once',
    findingBearingBody:
      'Take the haversine distance and the initial bearing, run destination, and see where it lands. If either function has a sign error, the point that comes back is not the point we set out for. Measured: the distance between the point reached and the target is below 1e-6 metres, and the latitude and longitude agree to nine digits. It is a test that checks two functions at once and cannot pass by accident.',
    midHead: 'The midpoint that is not the average',
    mid1:
      'Averaging latitude and longitude gives a point that is not on the great circle and, in general, nowhere useful either:',
    midTable: 'Two legs, two midpoints',
    routeColumn: 'Leg',
    positionColumn: 'Great circle / averaged',
    apartColumn: 'Distance between them',
    mid2:
      'Tel Aviv to New York: 1,728 km. Tokyo to Honolulu: 13,241 km — the averaged midpoint lands off the coast of Morocco instead of in the mid-Pacific.',
    findingMid: 'The antimeridian bug arrives by a second route, in a function that subtracts no longitudes',
    findingMidBody:
      'The average of 139.65 and −157.86 is −9.10, which is the Atlantic. The averaging has routed the great circle through Africa. What is interesting here is that averagedMidpoint subtracts two longitudes nowhere — and still fell into exactly the same trap. The assumption that a longitude is a number you can do ordinary arithmetic on is not located in one operation; it is everywhere.',
    closeHead: 'What to take from this',
    close1:
      'The four failures here fall into two kinds, and they need two different fixes. The formula, the reverse bearing and the midpoint are errors that can be fixed in code — a different arrangement of the same geometry. The shape of the Earth is a model error: it is not fixed by numerical care but by replacing the model, and those 19.9 kilometres stay there at any precision you choose for the spherical formula. Knowing which of the two kinds you are in matters before you go looking for a fix.',
  },
}

const SHORT_DISTANCES = [100_000, 10_000, 1000, 100, 10, 1, 0.1, 0.01]
const WRAP_INPUTS = [0, 181, -181, 360, -359.5, -297.5086]

const LEGS: Record<string, { from: Point; to: Point }> = {
  short: { from: PLACES.telAviv, to: PLACES.jerusalem },
  ocean: { from: PLACES.telAviv, to: PLACES.newYork },
  pacific: { from: PLACES.tokyo, to: PLACES.honolulu },
}

function fmt(point: Point): string {
  return `${point.lat.toFixed(3)}, ${point.lon.toFixed(3)}`
}

export default function GeoLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [leg, setLeg] = useState<'short' | 'ocean' | 'pacific'>('ocean')

  const { from, to } = LEGS[leg]!
  const sphere = haversine(from, to)
  const ellipsoid = vincenty(from, to)
  const flat = equirectangular(from, to)

  const base = PLACES.telAviv
  const at = useMemo(() => (metres: number) => destination(base, metres, 45), [base])

  const cosSeries: Series[] = useMemo(
    () => [
      {
        name: copy.seriesCosine,
        slot: 0,
        points: SHORT_DISTANCES.map((metres) => {
          const error = Math.abs(lawOfCosines(base, at(metres)) - metres) / metres
          return { x: metres, y: error === 0 ? Number.NaN : error }
        }),
      },
    ],
    [copy, base, at],
  )

  const antipodal = useMemo(() => vincenty(PLACES.quito, PLACES.nearQuitoAntipode), [])

  const roundTrip = useMemo(() => {
    const distance = haversine(PLACES.telAviv, PLACES.newYork)
    const arrived = destination(PLACES.telAviv, distance, initialBearing(PLACES.telAviv, PLACES.newYork))
    return { arrived, error: haversine(arrived, PLACES.newYork) }
  }, [])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.wrapHead}</h2>
      <p>{copy.wrap1}</p>

      <DataTable
        caption={copy.wrapTable}
        head={[copy.inputColumn, copy.rawColumn, copy.wrappedColumn]}
        rows={WRAP_INPUTS.map((value) => ({
          key: String(value),
          cells: [
            String(value),
            formatValue(value, 7, locale),
            formatValue(wrapLongitude(value), 7, locale),
          ],
          numeric: [true, true, true],
        }))}
      />

      <p>{copy.wrap2}</p>

      <h2>{copy.cosHead}</h2>
      <p>{copy.cos1}</p>

      <DataTable
        caption={copy.cosTable}
        head={[copy.distanceColumn, copy.haversineColumn, copy.cosineColumn, copy.errorColumn]}
        rows={SHORT_DISTANCES.map((metres) => {
          const far = at(metres)
          return {
            key: String(metres),
            cells: [
              formatValue(metres, 6, locale),
              haversine(base, far).toFixed(6),
              lawOfCosines(base, far).toFixed(6),
              (Math.abs(lawOfCosines(base, far) - metres) / metres).toExponential(2),
            ],
            numeric: [true, true, true, true],
          }
        })}
      />

      <p>{copy.cos2}</p>

      <Finding title={copy.findingZero}>
        <p>{copy.findingZeroBody}</p>
        <p>
          <Mono>{`lawOfCosines at 0.01 m = ${lawOfCosines(base, at(0.01))}`}</Mono>
          <br />
          <Mono>{`haversine     at 0.01 m = ${haversine(base, at(0.01))}`}</Mono>
        </p>
      </Finding>

      <LineChart
        title={copy.cosTitle}
        subtitle={copy.cosSubtitle}
        series={cosSeries}
        xScale="log"
        yScale="log"
        xLabel={copy.axisDistance}
        yLabel={copy.axisError}
        locale={locale}
        labels={labels}
      />

      <h2>{copy.shapeHead}</h2>
      <p>{copy.shape1}</p>

      <Controls>
        <Choices
          label={copy.legLabel}
          value={leg}
          options={[
            { value: 'short', label: copy.legShort },
            { value: 'ocean', label: copy.legOcean },
            { value: 'pacific', label: copy.legPacific },
          ]}
          onChange={setLeg}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutHaversine} value={`${(sphere / 1000).toFixed(3)} km`} />
        <Readout
          label={copy.readoutVincenty}
          value={ellipsoid.converged ? `${(ellipsoid.distance / 1000).toFixed(3)} km` : 'NaN'}
        />
        <Readout
          label={copy.readoutGap}
          value={ellipsoid.converged ? `${(ellipsoid.distance - sphere).toFixed(1)} m` : '—'}
        />
        <Readout
          label={copy.readoutFlat}
          value={`${(((flat - sphere) / sphere) * 100).toFixed(4)}%`}
        />
      </Readouts>

      <p>{copy.shape2}</p>

      <Finding title={copy.findingRange}>
        <p>{copy.findingRangeBody}</p>
      </Finding>

      <h2>{copy.vincentyHead}</h2>
      <p>{copy.vincenty1}</p>

      <Readouts>
        <Readout label={copy.readoutConverged} value={antipodal.converged ? '✓' : '✗'} />
        <Readout label={copy.readoutIterations} value={String(antipodal.iterations)} />
        <Readout
          label={copy.readoutAntipodal}
          value={Number.isNaN(antipodal.distance) ? 'NaN' : String(antipodal.distance)}
        />
        <Readout
          label={copy.readoutHaversineSays}
          value={`${(haversine(PLACES.quito, PLACES.nearQuitoAntipode) / 1000).toFixed(1)} km`}
        />
      </Readouts>

      <p>{copy.vincenty2}</p>

      <Finding title={copy.findingNaN}>
        <p>{copy.findingNaNBody}</p>
      </Finding>

      <h2>{copy.bearingHead}</h2>
      <p>{copy.bearing1}</p>

      <DataTable
        caption={copy.bearingTable}
        head={[copy.quantityColumn, copy.degreesColumn]}
        rows={[
          {
            key: 'initial',
            cells: ['initialBearing(TLV, NYC)', initialBearing(PLACES.telAviv, PLACES.newYork).toFixed(4)],
            numeric: [false, true],
          },
          {
            key: 'final',
            cells: ['finalBearing(TLV, NYC)', finalBearing(PLACES.telAviv, PLACES.newYork).toFixed(4)],
            numeric: [false, true],
          },
          {
            key: 'reverse',
            cells: ['initialBearing(NYC, TLV)', initialBearing(PLACES.newYork, PLACES.telAviv).toFixed(4)],
            numeric: [false, true],
          },
          {
            key: 'naive',
            cells: [
              'initialBearing(TLV, NYC) + 180',
              ((initialBearing(PLACES.telAviv, PLACES.newYork) + 180) % 360).toFixed(4),
            ],
            numeric: [false, true],
          },
        ]}
      />

      <p>{copy.bearing2}</p>

      <Finding title={copy.findingBearing}>
        <p>{copy.findingBearingBody}</p>
        <p>
          <Mono>{`arrived at ${fmt(roundTrip.arrived)}, ${roundTrip.error.toExponential(
            2,
          )} m from the target`}</Mono>
        </p>
      </Finding>

      <h2>{copy.midHead}</h2>
      <p>{copy.mid1}</p>

      <DataTable
        caption={copy.midTable}
        head={[copy.routeColumn, copy.positionColumn, copy.apartColumn]}
        rows={[
          {
            key: 'ocean',
            cells: [
              copy.legOcean,
              `${fmt(midpoint(PLACES.telAviv, PLACES.newYork))} / ${fmt(
                averagedMidpoint(PLACES.telAviv, PLACES.newYork),
              )}`,
              `${(
                haversine(
                  midpoint(PLACES.telAviv, PLACES.newYork),
                  averagedMidpoint(PLACES.telAviv, PLACES.newYork),
                ) / 1000
              ).toFixed(1)} km`,
            ],
            numeric: [false, false, true],
          },
          {
            key: 'pacific',
            cells: [
              copy.legPacific,
              `${fmt(midpoint(PLACES.tokyo, PLACES.honolulu))} / ${fmt(
                averagedMidpoint(PLACES.tokyo, PLACES.honolulu),
              )}`,
              `${(
                haversine(
                  midpoint(PLACES.tokyo, PLACES.honolulu),
                  averagedMidpoint(PLACES.tokyo, PLACES.honolulu),
                ) / 1000
              ).toFixed(1)} km`,
            ],
            numeric: [false, false, true],
          },
        ]}
      />

      <p>{copy.mid2}</p>

      <Finding title={copy.findingMid}>
        <p>{copy.findingMidBody}</p>
        <p>
          <Mono>{`halves: ${(haversine(PLACES.tokyo, midpoint(PLACES.tokyo, PLACES.honolulu)) / 1000).toFixed(
            3,
          )} km and ${(
            haversine(midpoint(PLACES.tokyo, PLACES.honolulu), PLACES.honolulu) / 1000
          ).toFixed(3)} km`}</Mono>
        </p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
