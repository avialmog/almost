import { useMemo, useState } from 'react'
import {
  DETERMINISTIC_BASES,
  EXACT_MODULUS_LIMIT,
  WITNESS_LADDER,
  carmichaelNumbers,
  countBySieve,
  countByTrialDivision,
  extendedGcd,
  fermatPseudoprimes,
  fermatTest,
  gcd,
  isPrime,
  millerRabin,
  modInverse,
  modPow,
  modPowAgrees,
  modPowNumber,
} from '../numerics/primes'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'modHead'
  | 'mod1'
  | 'readoutLimit'
  | 'readoutSquare'
  | 'readoutAbove'
  | 'readoutNear'
  | 'mod2'
  | 'findingBound'
  | 'findingBoundBody'
  | 'mod3'
  | 'findingFamous'
  | 'findingFamousBody'
  | 'sieveHead'
  | 'sieve1'
  | 'limitLabel'
  | 'readoutSieveCount'
  | 'readoutSieveMs'
  | 'readoutTrialMs'
  | 'readoutRatio'
  | 'sieve2'
  | 'fermatHead'
  | 'fermat1'
  | 'fermatTable'
  | 'numberColumn'
  | 'factorsColumn'
  | 'base2Column'
  | 'base3Column'
  | 'fermat2'
  | 'findingCarmichael'
  | 'findingCarmichaelBody'
  | 'ladderHead'
  | 'ladder1'
  | 'ladderTable'
  | 'basesColumn'
  | 'provenColumn'
  | 'survivorColumn'
  | 'ladder2'
  | 'findingNineteen'
  | 'findingNineteenBody'
  | 'inverseHead'
  | 'inverse1'
  | 'readoutGcd'
  | 'readoutBezout'
  | 'readoutInverse'
  | 'readoutCheck'
  | 'inverse2'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'ראשוניות היא השאלה השנייה באוסף הזה שאין לה טעות יחסית. התשובה היא "ראשוני" או "פריק", ושגרה שמחזירה את הלא נכונה אינה לא־מדויקת — היא שגויה. שני דברים נפרדים גורמים לזה כאן, ורק אחד מהם מתמטי.',
    intro2:
      'המתמטי: המבחנים המהירים אינם הוכחות. המשפט הקטן של פרמה אומר שאם n ראשוני אז ‎a^(n−1) ≡ 1‎; ההיפך שקרי, והמספרים שמפריכים אותו אינם נדירים. ההנדסי: אריתמטיקה מודולרית בשפה הזאת אינה אריתמטיקה מודולרית, כי ‎a * b % m‎ מדויק רק כל עוד המכפלה מתחת ל-‎2⁵³‎.',
    modHead: 'הגבול שמעליו הכפל המודולרי אינו כפל',
    mod1:
      'מכפלת שתי שאריות מתחת ל-m היא לכל היותר ‎(m−1)²‎, וזה חייב להישאר מתחת ל-‎2⁵³‎. לכן יש מודולוס מקסימלי שעבורו הנוסחה מהספר *מובטחת* מדויקת: ‎⌊√(2⁵³)⌋‎.',
    readoutLimit: 'הגבול המובטח',
    readoutSquare: 'הריבוע שלו',
    readoutAbove: 'שגיאות באלף המודולוסים שמעליו',
    readoutNear: 'שגיאות ב-100 מודולוסים ליד 10⁹',
    mod2:
      'שתי הקריאות האחרונות הן הממצא. מעל הגבול המובטח, באלף המודולוסים האי־זוגיים הראשונים, אין ולו תשובה שגויה אחת. ליד ‎10⁹‎ — מאה מתוך מאה שגויות.',
    findingBound: 'הגבול אינו המקום שבו זה מתחיל להישבר',
    findingBoundBody:
      'זו אותה צורה בדיוק כמו החסם בשיעור המיון: הבטחה היא טענה על המקרה הגרוע, לא על המקרה שלפניך. הגבול לא נשבר ולא "נמתח" — הוא פשוט הפסיק להיות אינפורמטיבי. מי שבודק את הקוד שלו עם מודולוס של תשע ספרות רואה הצלחה, ומי שמריץ אותו בייצור עם ‎10⁹ + 7‎ מקבל שאריות שגויות לחלוטין.',
    mod3:
      'ו-‎10⁹ + 7‎ הוא כנראה המודולוס הנפוץ ביותר בתוכנה. הוא ראשוני, ולכן המשפט הקטן של פרמה אומר ש-‎2^(p−1) ≡ 1‎:',
    findingFamous: 'התשובה השגויה נראית בדיוק כמו תשובה',
    findingFamousBody:
      'השארית שחוזרת היא מספר בן תשע ספרות בטווח הנכון, בלי שום דבר שמבדיל אותו מתשובה. אין חריגה, אין אינסוף, ואין אף אחד מהערכים המיוחדים שמסמנים כישלון. זו הסיבה שהתיקון אינו "להיזהר" אלא להחליף טיפוס: ב-BigInt ‎a * b % m‎ היא הפעולה שהיא טוענת להיות.',
    sieveHead: 'הכברה, שהגבול שלה הוא זיכרון',
    sieve1:
      'נפת ארטוסתנס מוחקת כפולות. ההתחלה מ-‎n²‎ ולא מ-‎2n‎ אינה פרט אופטימיזציה: לכל כפולה קטנה יותר של n יש גורם ראשוני קטן יותר והיא כבר נמחקה. המחיר הוא בייט אחד לכל מועמד:',
    limitLabel: 'הגבול',
    readoutSieveCount: 'ראשוניים',
    readoutSieveMs: 'נפה (מ״ש)',
    readoutTrialMs: 'חלוקת ניסיון (מ״ש)',
    readoutRatio: 'היחס',
    sieve2:
      'והמדידה החיה למעלה סותרת את מה שעמדתי לכתוב כאן. בגבולות הקטנים האלה היחס קרוב ל-1, ולפעמים *מתחת* לו: הנפה משלמת מראש על הקצאת מערך, וחלוקת ניסיון על מספרים קטנים נעצרת מהר מאוד. היתרון האסימפטוטי מגיע רק אחר כך — עד מיליון הנפה מהירה פי 44, וזה לא נמדד כאן בשידור חי כי חלוקת ניסיון עד מיליון לוקחת שנייה שלמה ותתקע את הדף. ומה שעוצר את הנפה בסוף אינו הזמן בכלל: נפה עד ‎10⁹‎ רוצה ג׳יגה־בייט, ושם עוברים לנפה מקטעית.',
    fermatHead: 'מבחן פרמה, שאינו הוכחה',
    fermat1:
      'אם n ראשוני אז ‎a^(n−1) ≡ 1 (mod n)‎. ההיפך אינו נכון, והמספר הראשון שמפריך אותו הוא 341 — ‎11 × 31‎. ובסיס 3 תופס אותו, וזה בדיוק הקו המחשבתי שמוביל לנסות עוד בסיסים:',
    fermatTable: 'פריקים שעוברים את מבחן פרמה',
    numberColumn: 'המספר',
    factorsColumn: 'הגורמים',
    base2Column: 'בסיס 2',
    base3Column: 'בסיס 3',
    fermat2:
      'מתחת לעשרת אלפים יש 22 פריקים שעוברים בבסיס 2. אבל השורות עם 561 ו-1105 הן מסוג אחר לגמרי.',
    findingCarmichael: 'מספרי קרמייקל עוברים עבור *כל* בסיס',
    findingCarmichaelBody:
      'זו הסיבה שאי אפשר להציל את מבחן פרמה בעוד בסיסים. ‎561 = 3 · 11 · 17‎ עובר עבור כל בסיס שזר לו, וכך גם 1105, 1729, 2465 ו-2821. ב-1994 הוכיחו Alford, Granville ו-Pomerance שיש אינסוף כאלה. מילר־רבין, שמוסיף את התנאי ששורשי היחידה היחידים מודולו ראשוני הם ‎±1‎, אינו מתבלבל מאף אחד מהם.',
    ladderHead: 'סולם העדים, שהוא הוכחה מתחת לחסם',
    ladder1:
      'מילר־רבין נקרא "מבחן הסתברותי", וזה מדויק רק אם לא יודעים את החסם. לכל קבוצת בסיסים ראשונה קיים הפריק *הקטן ביותר* ששורד אותה, הוא נמצא בחיפוש ממצה, ומתחת אליו הקבוצה היא הוכחה:',
    ladderTable: 'הסולם, מאומת ולא מצוטט',
    basesColumn: 'הבסיסים',
    provenColumn: 'הוכחה מתחת ל־',
    survivorColumn: 'השורד הקטן ביותר',
    ladder2:
      'שבעת הבסיסים הראשונים הם הוכחת ראשוניות לכל מספר מתחת ל-‎3.4 × 10¹⁴‎, וזה מכסה כל מה שנכנס ב-double. מעל זה הפונקציה כאן זורקת חריגה במקום לנחש.',
    findingNineteen: 'הוספת בסיס 19 אינה קונה דבר',
    findingNineteenBody:
      'כתבתי בדיקה שטוענת שכל שורד נתפס על ידי הבסיס הראשוני הבא, והמדידה סתרה אותה בשלב האחרון: ‎341,550,071,728,321‎ הוא פסאודו־ראשוני חזק לכל *שמונת* הבסיסים הראשונים, ובסיס 23 הוא העד הראשון נגדו. לכן הטבלאות המפורסמות קופצות משבעה בסיסים ישר לתשעה — השמיני חינם וחסר ערך.',
    inverseHead: 'ההופכי המודולרי, שלפעמים אינו קיים',
    inverse1:
      'האלגוריתם המורחב של אוקלידס מחזיר את ‎gcd(a, b)‎ יחד עם ‎x, y‎ של זהות בזו. ה-x הוא ההופכי — וההופכי קיים רק אם ה-gcd הוא 1:',
    readoutGcd: 'gcd(240, 46)',
    readoutBezout: 'בזו: 240x + 46y',
    readoutInverse: 'ההופכי של 3 מודולו 11',
    readoutCheck: 'בדיקה: 3 · 4 mod 11',
    inverse2:
      'ואין ערך שיכול לייצג "אין הופכי". לכן ‎modInverse(6, 9)‎ זורק חריגה ולא מחזיר 0 — כי 0 הוא הדבר היחיד שהקורא היה מכפיל בו בלי לשים לב.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שתי מסקנות, ושתיהן על ההבדל בין "בדרך כלל" ל"תמיד". מבחן מהיר הוא הוכחה מתחת לחסם ידוע והסתברות מעליו, והמעבר השקט בין השניים הוא הבאג; הכפל המודולרי מובטח מדויק מתחת ל-94,906,265 ונכשל בוודאות ליד ‎10⁹‎, והגבול המובטח אינו המקום שבו הוא מתחיל להיכשל. בשני המקרים התשובה השגויה נראית בדיוק כמו תשובה.',
  },
  en: {
    intro1:
      'Primality is the second question in this collection with no relative error. The answer is "prime" or "composite", and a routine that returns the wrong one is not inaccurate — it is wrong. Two separate things cause that here, and only one of them is mathematical.',
    intro2:
      'The mathematical one: the fast tests are not proofs. Fermat’s little theorem says that if n is prime then a^(n−1) ≡ 1; the converse is false, and the numbers that falsify it are not rare. The engineering one: modular arithmetic in this language is not modular arithmetic, because a * b % m is exact only while the product stays under 2⁵³.',
    modHead: 'The bound above which modular multiplication is not multiplication',
    mod1:
      'The product of two residues below m is at most (m−1)², and that has to stay under 2⁵³. So there is a largest modulus for which the textbook routine is *guaranteed* exact: ⌊√(2⁵³)⌋.',
    readoutLimit: 'The guaranteed bound',
    readoutSquare: 'Its square',
    readoutAbove: 'Wrong answers in the first 1,000 above it',
    readoutNear: 'Wrong answers in 100 moduli near 1e9',
    mod2:
      'The last two readouts are the finding. Above the guaranteed bound, across the first thousand odd moduli, there is not one wrong answer. Near 1e9 — a hundred out of a hundred are wrong.',
    findingBound: 'The bound is not where it starts breaking',
    findingBoundBody:
      'This is exactly the shape of the comparison bound in the sorting lesson: a guarantee is a claim about the worst case, not about the case in front of you. The bound has not been broken or "stretched" — it has simply stopped being informative. Test your code with a nine-digit modulus and it passes; run it in production against 1e9 + 7 and every residue is wrong.',
    mod3:
      'And 1e9 + 7 is probably the most widely used modulus in software. It is prime, so Fermat’s little theorem says 2^(p−1) ≡ 1:',
    findingFamous: 'The wrong answer looks exactly like an answer',
    findingFamousBody:
      'What comes back is a nine-digit residue in the right range, with nothing to distinguish it from a result. No exception, no Infinity, and none of the special values that mark a failure. Which is why the fix is not "be careful" but a change of type: in BigInt, a * b % m is the operation it claims to be.',
    sieveHead: 'The sieve, whose limit is memory',
    sieve1:
      'The sieve of Eratosthenes strikes out multiples. Starting at n² rather than 2n is not an optimisation detail: every smaller multiple of n has a smaller prime factor and has already been struck. The cost is one byte per candidate:',
    limitLabel: 'Limit',
    readoutSieveCount: 'Primes',
    readoutSieveMs: 'Sieve (ms)',
    readoutTrialMs: 'Trial division (ms)',
    readoutRatio: 'Ratio',
    sieve2:
      'And the live measurement above contradicts what I was about to write here. At these small limits the ratio is close to 1 and sometimes *below* it: the sieve pays for its array up front, and trial division on small numbers stops almost immediately. The asymptotic advantage arrives later — by a million the sieve is 44 times faster, which is not measured live on this page because trial division to a million takes a full second and would freeze it. And what stops a sieve in the end is not time at all: a sieve to 1e9 wants a gigabyte, and that is where a segmented sieve starts.',
    fermatHead: 'Fermat’s test, which is not a proof',
    fermat1:
      'If n is prime then a^(n−1) ≡ 1 (mod n). The converse is false, and the first number to falsify it is 341 = 11 × 31. Base 3 catches that one, which is exactly the line of thought that leads to trying more bases:',
    fermatTable: 'Composites that pass Fermat’s test',
    numberColumn: 'Number',
    factorsColumn: 'Factors',
    base2Column: 'Base 2',
    base3Column: 'Base 3',
    fermat2:
      'Below ten thousand there are 22 composites that pass in base 2. But the rows for 561 and 1105 are a different kind of thing altogether.',
    findingCarmichael: 'A Carmichael number passes for *every* base',
    findingCarmichaelBody:
      'This is why Fermat’s test cannot be rescued with more bases. 561 = 3 · 11 · 17 passes for every base coprime to it, and so do 1105, 1729, 2465 and 2821. Alford, Granville and Pomerance proved in 1994 that there are infinitely many. Miller–Rabin, which adds the condition that the only square roots of 1 modulo a prime are ±1, is fooled by none of them.',
    ladderHead: 'The witness ladder, which is a proof below its bound',
    ladder1:
      'Miller–Rabin is called a probabilistic test, and that is only accurate if you do not know the bound. For each initial set of bases there is a *smallest* composite that survives it, found by exhaustive search, and below that number the set is a proof:',
    ladderTable: 'The ladder, verified rather than quoted',
    basesColumn: 'Bases',
    provenColumn: 'Proof below',
    survivorColumn: 'Smallest survivor',
    ladder2:
      'The first seven prime bases prove primality for every number below 3.4 × 10¹⁴, which covers everything that fits in a double. Above that the function here throws instead of guessing.',
    findingNineteen: 'Adding base 19 buys nothing at all',
    findingNineteenBody:
      'I wrote a test asserting that every survivor is caught by the next prime base, and the measurement contradicted it at the last rung: 341,550,071,728,321 is a strong pseudoprime to all of the first *eight* prime bases, and base 23 is the first witness against it. That is why the published tables jump from seven bases straight to nine — the eighth is free and worthless.',
    inverseHead: 'The modular inverse, which sometimes does not exist',
    inverse1:
      'The extended Euclidean algorithm returns gcd(a, b) together with the x and y of Bézout’s identity. That x is the inverse — and the inverse exists only when the gcd is 1:',
    readoutGcd: 'gcd(240, 46)',
    readoutBezout: 'Bézout: 240x + 46y',
    readoutInverse: 'The inverse of 3 mod 11',
    readoutCheck: 'Check: 3 · 4 mod 11',
    inverse2:
      'And no value can stand for "there is no inverse". So modInverse(6, 9) throws rather than returning 0 — because 0 is the one thing a caller would multiply by without noticing.',
    closeHead: 'What to take from this',
    close1:
      'Two conclusions, both about the difference between "usually" and "always". A fast test is a proof below a known bound and a probability above it, and crossing quietly between the two is the bug; modular multiplication is guaranteed exact below 94,906,265 and certainly wrong near 1e9, and the guaranteed bound is not where it begins to fail. In both cases the wrong answer looks exactly like an answer.',
  },
}

const SIEVE_LIMITS = [10_000, 25_000, 50_000, 100_000, 200_000]
const FERMAT_FACTORS: Record<number, string> = {
  341: '11 · 31',
  561: '3 · 11 · 17',
  645: '3 · 5 · 43',
  1105: '5 · 13 · 17',
  1387: '19 · 73',
  1729: '7 · 13 · 19',
  1905: '3 · 5 · 127',
}

export default function PrimesLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const [limitIndex, setLimitIndex] = useState(3)

  const limit = SIEVE_LIMITS[limitIndex - 1] ?? 50_000

  const timing = useMemo(() => {
    const t0 = performance.now()
    const count = countBySieve(limit)
    const t1 = performance.now()
    countByTrialDivision(limit)
    const t2 = performance.now()
    return { count, sieveMs: t1 - t0, trialMs: t2 - t1 }
  }, [limit])

  const aboveBound = useMemo(() => {
    let wrong = 0
    for (let m = EXACT_MODULUS_LIMIT + 1; m < EXACT_MODULUS_LIMIT + 2001; m += 2) {
      if (!modPowAgrees(3, 101, m)) wrong += 1
    }
    return wrong
  }, [])

  const near1e9 = useMemo(() => {
    let wrong = 0
    for (let m = 1_000_000_007; m < 1_000_000_207; m += 2) {
      if (!modPowAgrees(3, 1001, m)) wrong += 1
    }
    return wrong
  }, [])

  const pseudoprimes = useMemo(() => fermatPseudoprimes(2000), [])
  const carmichael = useMemo(() => carmichaelNumbers(3000), [])
  const bezout = extendedGcd(240n, 46n)

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.modHead}</h2>
      <p>{copy.mod1}</p>

      <Readouts>
        <Readout label={copy.readoutLimit} value={EXACT_MODULUS_LIMIT.toLocaleString(locale)} />
        <Readout label={copy.readoutSquare} value={EXACT_MODULUS_LIMIT ** 2 < 2 ** 53 ? '< 2^53' : '> 2^53'} />
        <Readout label={copy.readoutAbove} value={`${aboveBound} / 1000`} />
        <Readout label={copy.readoutNear} value={`${near1e9} / 100`} />
      </Readouts>

      <p>{copy.mod2}</p>

      <Finding title={copy.findingBound}>
        <p>{copy.findingBoundBody}</p>
      </Finding>

      <p>{copy.mod3}</p>

      <Readouts>
        <Readout label="BigInt" value={String(modPow(2n, 1_000_000_006n, 1_000_000_007n))} />
        <Readout
          label="number"
          value={modPowNumber(2, 1_000_000_006, 1_000_000_007).toLocaleString(locale)}
        />
        <Readout label="isPrime(1e9 + 7)" value={String(isPrime(1_000_000_007n))} />
        <Readout label="isPrime(1e9 + 11)" value={String(isPrime(1_000_000_011n))} />
      </Readouts>

      <Finding title={copy.findingFamous}>
        <p>{copy.findingFamousBody}</p>
      </Finding>

      <h2>{copy.sieveHead}</h2>
      <p>{copy.sieve1}</p>

      <Controls>
        <Slider label={copy.limitLabel} value={limitIndex} min={1} max={5} onChange={setLimitIndex} />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutSieveCount} value={timing.count.toLocaleString(locale)} />
        <Readout label={copy.readoutSieveMs} value={timing.sieveMs.toFixed(1)} />
        <Readout label={copy.readoutTrialMs} value={timing.trialMs.toFixed(1)} />
        <Readout label={copy.readoutRatio} value={`${(timing.trialMs / timing.sieveMs).toFixed(1)}×`} />
      </Readouts>

      <p>{copy.sieve2}</p>

      <h2>{copy.fermatHead}</h2>
      <p>{copy.fermat1}</p>

      <DataTable
        caption={copy.fermatTable}
        head={[copy.numberColumn, copy.factorsColumn, copy.base2Column, copy.base3Column]}
        rows={pseudoprimes.map((n) => ({
          key: String(n),
          cells: [
            <Mono key="n">{String(n)}</Mono>,
            <Mono key="f">{FERMAT_FACTORS[n] ?? ''}</Mono>,
            String(fermatTest(BigInt(n), 2n)),
            String(fermatTest(BigInt(n), 3n)),
          ],
          numeric: [true, false, false, false],
        }))}
      />

      <p>{copy.fermat2}</p>

      <Finding title={copy.findingCarmichael}>
        <p>{copy.findingCarmichaelBody}</p>
        <p>
          <Mono>{`Carmichael below 3000: ${carmichael.join(', ')}`}</Mono>
          <br />
          <Mono>{`561 passes every coprime base: ${[...Array(60).keys()]
            .map((i) => i + 2)
            .filter((a) => gcd(BigInt(a), 561n) === 1n)
            .every((a) => fermatTest(561n, BigInt(a)))}`}</Mono>
          <br />
          <Mono>{`millerRabin(561, [2]): ${millerRabin(561n, [2n])}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.ladderHead}</h2>
      <p>{copy.ladder1}</p>

      <DataTable
        caption={copy.ladderTable}
        head={[copy.basesColumn, copy.provenColumn, copy.survivorColumn]}
        rows={WITNESS_LADDER.map((rung) => ({
          key: String(rung.below),
          cells: [
            <Mono key="b">{rung.bases.join(', ')}</Mono>,
            Number(rung.below).toLocaleString(locale),
            <Mono key="s">{String(rung.smallestSurvivor)}</Mono>,
          ],
          numeric: [false, true, false],
        }))}
      />

      <p>{copy.ladder2}</p>

      <Finding title={copy.findingNineteen}>
        <p>{copy.findingNineteenBody}</p>
        <p>
          <Mono>{`with 2…17:     ${millerRabin(341_550_071_728_321n, DETERMINISTIC_BASES)}`}</Mono>
          <br />
          <Mono>{`with 2…19:     ${millerRabin(341_550_071_728_321n, [...DETERMINISTIC_BASES, 19n])}`}</Mono>
          <br />
          <Mono>{`with 2…23:     ${millerRabin(341_550_071_728_321n, [
            ...DETERMINISTIC_BASES,
            19n,
            23n,
          ])}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.inverseHead}</h2>
      <p>{copy.inverse1}</p>

      <Readouts>
        <Readout label={copy.readoutGcd} value={String(gcd(240n, 46n))} />
        <Readout label={copy.readoutBezout} value={`x = ${bezout.x}, y = ${bezout.y}`} />
        <Readout label={copy.readoutInverse} value={String(modInverse(3n, 11n))} />
        <Readout label={copy.readoutCheck} value={String((3n * modInverse(3n, 11n)) % 11n)} />
      </Readouts>

      <p>{copy.inverse2}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
