import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  BEALE_CYCLE,
  type LinearProgram,
  bruteForceCorners,
  simplex,
  verify,
} from '../numerics/linprog'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'shopHead'
  | 'shop1'
  | 'shop2'
  | 'programBlock'
  | 'cornerTable'
  | 'pivotColumn'
  | 'enteringColumn'
  | 'leavingColumn'
  | 'pointColumn'
  | 'objectiveColumn'
  | 'shop3'
  | 'readoutOptimum'
  | 'readoutValue'
  | 'readoutPivots'
  | 'readoutBrute'
  | 'shadowHead'
  | 'shadow1'
  | 'shadow2'
  | 'shadowTable'
  | 'constraintColumn'
  | 'usedColumn'
  | 'limitColumn'
  | 'priceColumn'
  | 'shadow3'
  | 'findingShadow'
  | 'findingShadowBody'
  | 'ruleHead'
  | 'rule1'
  | 'rule2'
  | 'ruleLabel'
  | 'ruleTitle'
  | 'ruleSubtitle'
  | 'axisPivot'
  | 'axisObjective'
  | 'seriesDantzig'
  | 'seriesBland'
  | 'rule3'
  | 'degenerateHead'
  | 'degenerate1'
  | 'findingCycle'
  | 'findingCycleBody'
  | 'degenerate2'
  | 'cornersHead'
  | 'corners1'
  | 'corners2'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'שיטת הסימפלקס של דנציג פותרת תכנית לינארית: למקסם ביטוי לינארי כשכל האילוצים לינאריים. היא לא שותפה לשום דבר עם נלדר־מיד מלבד השם — מה שחולקים הוא המילה סימפלקס, ושם היא מתארת את התחום ולא את כלי החיפוש.',
    intro2:
      'המבנה שהופך אותה לאפשרית הוא שהאופטימום של בעיה לינארית תמיד יושב בפינה. לכן אין צורך לחפש בתוך התחום — צריך רק ללכת מפינה לפינה, כל פעם לכיוון שמשפר, ולעצור כשאין כזה.',
    shopHead: 'נגרייה',
    shop1:
      'שולחן מכניס 70, כיסא מכניס 50. שולחן דורש 4 שעות נגרות ו-2 שעות גימור; כיסא דורש 3 ו-1. יש 240 שעות נגרות ו-100 שעות גימור. כמה מכל אחד?',
    shop2:
      'זאת בעיה שאפשר לפתור בראש בערך, וזה בדיוק הערך שלה כאן: ניתן לבדוק כל צעד. הסימפלקס מתחיל באפס־אפס, שהיא פינה חוקית, וצועד:',
    programBlock: 'התכנית',
    cornerTable: 'הדרך מפינה לפינה',
    pivotColumn: 'ציר',
    enteringColumn: 'נכנס',
    leavingColumn: 'יוצא',
    pointColumn: 'הפינה',
    objectiveColumn: 'הערך',
    shop3:
      'שני צעדים. הפתרון הוא 30 שולחנות ו-40 כיסאות, בשווי 4,100 — ושתי מכונות העבודה מנוצלות עד הסוף, מה שאומר שזאת באמת פינה שבה שני אילוצים נפגשים.',
    readoutOptimum: 'הפתרון',
    readoutValue: 'ההכנסה',
    readoutPivots: 'צירים',
    readoutBrute: 'בדיקה: סריקת כל הפינות',
    shadowHead: 'המחירים הצלליים: הפלט שמתעלמים ממנו',
    shadow1:
      'הפלט השימושי ביותר של תכנית לינארית אינו הפתרון אלא המחירים הצלליים: כמה הערך היה משתפר אם היה עוד יחיד אחד מכל משאב.',
    shadow2:
      'כאן המחיר הצללי של שעת נגרות הוא 15 והמחיר הצללי של שעת גימור הוא 5. כלומר: אם אפשר לקנות שעת נגרות ב-12, זה כדאי; ב-18, לא.',
    shadowTable: 'המשאבים באופטימום',
    constraintColumn: 'משאב',
    usedColumn: 'בשימוש',
    limitColumn: 'זמין',
    priceColumn: 'מחיר צללי',
    shadow3:
      'זאת התשובה לשאלה "מה לעשות עכשיו", והיא יוצאת מאותו חישוב בחינם. כמעט כל שימוש בתכנון לינארי בפועל הוא בעצם שאלה על המחירים האלה ולא על הפתרון.',
    findingShadow: 'אילוץ שאינו הדוק שווה אפס',
    findingShadowBody:
      'מחיר צללי של אילוץ שלא מוצה הוא אפס בדיוק, וזה לא קירוב: עוד ממשהו שלא חסר אינו שווה כלום. זה החצי השני של משפט הקומפלמנטריות — או שהאילוץ הדוק, או שהמחיר שלו אפס, ולעולם לא שניהם חיוביים.',
    ruleHead: 'איזה עמוד להכניס',
    rule1:
      'בכל צעד יש בדרך כלל כמה עמודים שמשפרים, וצריך לבחור. הכלל של דנציג בוחר את המשפר ביותר לכל יחידה — "עליית התלול". הכלל של בלנד בוחר את בעל האינדקס הקטן ביותר מבין הזכאים.',
    rule2:
      'בלנד נראה שרירותי ואיטי, ויש לו תכונה אחת שאין לדנציג: הוכחה שהוא תמיד מסתיים. לכן הוא ברירת המחדל כאן.',
    ruleLabel: 'הבעיה',
    ruleTitle: 'הערך אחרי כל ציר',
    ruleSubtitle:
      'הערך לא יורד אף פעם — זה מובטח. השאלה היא רק בכמה צירים. עליית התלול מגיעה בשניים לבעיה בת שמונה משתנים; בלנד צריך חמישה ומתחיל בהרבה פחות.',
    axisPivot: 'ציר',
    axisObjective: 'הערך',
    seriesDantzig: 'עליית התלול (דנציג)',
    seriesBland: 'הכלל של בלנד',
    rule3:
      'בבעיה הגדולה דנציג מנצח בפער גדול: שני צירים מול חמישה. בבעיה הנגרית שתי השיטות זהות. זה הסחר־חליפין: ברירת המחדל הבטוחה היא איטית יותר ברוב המקרים, ובמקרה הרע שומרת עליכם.',
    degenerateHead: 'ניוון, והמקום שבו זה מתפרק',
    degenerate1:
      'פינה מנוונת היא פינה שבה נפגשים יותר אילוצים ממספר המשתנים. אז מבחן היחס המינימלי מגיע לשוויון, והאלגוריתם יכול לבצע ציר שלא משנה את הפינה בכלל — רק את הבסיס. הבעיה הקלאסית לכך היא זו של ביל.',
    findingCycle: 'ציפיתי למחזור, קיבלתי קיפאון',
    findingCycleBody:
      'בספרי הלימוד הבעיה של ביל היא הדוגמה הקנונית למחזור: טבלה שחוזרת למצב שהיא כבר הייתה בו ולופ אינסופי. הרצתי אותה. עם כללי השוויון של המימוש כאן היא לא נכנסת ללופ — היא עושה חמישה צירים בפינה מנוונת שבה הערך תקוע על אפס, ואז יוצאת, ומסיימת בשש. בלנד מסיים בחמש. כלומר בבעיה שאמורה להיות נקודת הנצחון של בלנד, הוא מנצח בציר אחד, והטענה החזקה על מחזור לא מתקיימת כאן. "ייתכן קיפאון בלתי חסום" היא הטענה שהמדידה מאשרת; "הוא מתמחזר" היא טענה שתלויה בפרטי יישום.',
    degenerate2:
      'שימו לב מה המדידה הזאת כן שומרת: עליית התלול יכולה לבזבז מספר לא חסום של צירים בפינה מנוונת, ואין בשיטה שום דבר שחוסם את זה. לבלנד יש הוכחת סיום. שתי הטענות האלה נכונות בלי תלות בפרטים.',
    cornersHead: 'בדיקה בלתי תלויה',
    corners1:
      'לבעיה בת שני משתנים אפשר לספור את כל הפינות ישירות: כל פינה היא חיתוך של שני מישורים תוחמים, ויש מספר סופי כזה. פתרתי את הבעיה הנגרית בשתי הדרכים.',
    corners2:
      'הסריקה המלאה מחזירה בדיוק אותה פינה ואותו ערך. זה לא מחליף את הסימפלקס — ב-20 משתנים מספר הפינות הוא אסטרונומי — אבל זה אומר שהבדיקה אינה מסתמכת על הקוד שהיא בודקת.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'הפתרון הוא החלק הקטן. הדברים שכדאי לקרוא הם שדה הסיבה (אופטימלי? בלתי חסום? נגמרו הצירים?), האילוצים ההדוקים, והמחירים הצלליים — ואת זה האחרון כדאי לקרוא גם כשלא שאלתם.',
  },
  en: {
    intro1:
      'Dantzig’s simplex method solves a linear program: maximise a linear expression where every constraint is linear. It shares nothing with Nelder–Mead but the name — what they share is the word simplex, and here it describes the domain rather than the search tool.',
    intro2:
      'The structure that makes it possible is that the optimum of a linear problem always sits at a corner. So there is no need to search the interior — only to walk corner to corner, each time in a direction that improves, and stop when there is none.',
    shopHead: 'A furniture shop',
    shop1:
      'A table earns 70, a chair earns 50. A table takes 4 hours of carpentry and 2 of finishing; a chair takes 3 and 1. There are 240 carpentry hours and 100 finishing hours. How many of each?',
    shop2:
      'This is a problem you can roughly solve in your head, which is exactly its value here: every step can be checked. The simplex starts at zero-zero, which is a feasible corner, and walks:',
    programBlock: 'The program',
    cornerTable: 'The walk from corner to corner',
    pivotColumn: 'Pivot',
    enteringColumn: 'Entering',
    leavingColumn: 'Leaving',
    pointColumn: 'Corner',
    objectiveColumn: 'Value',
    shop3:
      'Two steps. The answer is 30 tables and 40 chairs, worth 4,100 — and both workshops are used to the hour, which is what makes this genuinely a corner where two constraints meet.',
    readoutOptimum: 'The solution',
    readoutValue: 'Revenue',
    readoutPivots: 'Pivots',
    readoutBrute: 'Check: enumerate every corner',
    shadowHead: 'Shadow prices: the output people ignore',
    shadow1:
      'The most useful output of a linear program is not the solution but the shadow prices: how much the objective would improve given one more unit of each resource.',
    shadow2:
      'Here an hour of carpentry has a shadow price of 15 and an hour of finishing 5. Which is to say: if a carpentry hour can be bought for 12, buy it; at 18, do not.',
    shadowTable: 'The resources at the optimum',
    constraintColumn: 'Resource',
    usedColumn: 'Used',
    limitColumn: 'Available',
    priceColumn: 'Shadow price',
    shadow3:
      'That is the answer to "what should we do next", and it falls out of the same computation for free. Almost every real use of linear programming is in fact a question about these prices rather than about the solution.',
    findingShadow: 'A slack constraint is worth zero',
    findingShadowBody:
      'The shadow price of a constraint that was not exhausted is exactly zero, and that is not an approximation: more of something you are not short of is worth nothing. This is the other half of complementary slackness — either the constraint is tight or its price is zero, never both positive.',
    ruleHead: 'Which column to bring in',
    rule1:
      'At each step there are usually several columns that improve, and one must be chosen. Dantzig’s rule takes the one that improves most per unit — steepest ascent. Bland’s rule takes the lowest-indexed eligible column.',
    rule2:
      'Bland’s looks arbitrary and slow, and it has one property Dantzig’s lacks: a proof that it always terminates. Which is why it is the default here.',
    ruleLabel: 'Problem',
    ruleTitle: 'The objective after each pivot',
    ruleSubtitle:
      'The value never falls — that is guaranteed. The only question is how many pivots. Steepest ascent gets there in two on an eight-variable problem; Bland’s needs five and starts far lower.',
    axisPivot: 'Pivot',
    axisObjective: 'Objective',
    seriesDantzig: 'Steepest ascent (Dantzig)',
    seriesBland: 'Bland’s rule',
    rule3:
      'On the larger problem Dantzig wins comfortably: two pivots against five. On the furniture problem the two are identical. That is the trade: the safe default is slower in most cases, and in the bad case it saves you.',
    degenerateHead: 'Degeneracy, and where this comes apart',
    degenerate1:
      'A degenerate corner is one where more constraints meet than there are variables. The minimum ratio test then ties, and the algorithm can pivot without moving the corner at all — only the basis. The classic problem for this is Beale’s.',
    findingCycle: 'I expected cycling and measured stalling',
    findingCycleBody:
      'In the textbooks Beale’s problem is the canonical example of cycling: a tableau returning to a state it has already occupied and looping forever. I ran it. With this implementation’s tie-breaking rules it does not loop — it pivots five times at a degenerate corner with the objective pinned at zero, then escapes, finishing in six. Bland’s rule finishes in five. So on the problem that is supposed to be Bland’s vindication, it wins by one pivot, and the strong claim about cycling does not hold here. "Unbounded stalling is possible" is the claim the measurement supports; "it cycles" is a claim that depends on implementation detail.',
    degenerate2:
      'Notice what the measurement does preserve: steepest ascent can spend an unbounded number of pivots at a degenerate corner, and nothing in the method bounds it. Bland’s rule has a termination proof. Both of those are true independently of the details.',
    cornersHead: 'An independent check',
    corners1:
      'For a two-variable problem every corner can be enumerated directly: each is the intersection of two bounding planes, and there are finitely many. I solved the furniture problem both ways.',
    corners2:
      'The exhaustive sweep returns exactly the same corner and the same value. It does not replace the simplex — at 20 variables the corner count is astronomical — but it means the check does not rely on the code it is checking.',
    closeHead: 'What to take from this',
    close1:
      'The solution is the small part. The things worth reading are the reason field (optimal? unbounded? out of pivots?), which constraints are binding, and the shadow prices — and that last one is worth reading even when you did not ask.',
  },
}

const FURNITURE: LinearProgram = {
  objective: [70, 50],
  constraints: [
    [4, 3],
    [2, 1],
  ],
  limits: [240, 100],
}

/** Eight variables, six constraints, coefficients from a fixed pattern so it is reproducible. */
const LARGER: LinearProgram = {
  objective: Array.from({ length: 8 }, (_, j) => ((j * 7) % 11) + 1),
  constraints: Array.from({ length: 6 }, (_, i) =>
    Array.from({ length: 8 }, (_, j) => ((i * 3 + j) % 5) + 1),
  ),
  limits: Array.from({ length: 6 }, (_, i) => 30 + i * 7),
}

const PROBLEMS: Record<string, LinearProgram> = {
  larger: LARGER,
  beale: BEALE_CYCLE,
  furniture: FURNITURE,
}

export default function LinprogLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [problemId, setProblemId] = useState('larger')

  const shop = useMemo(() => simplex(FURNITURE), [])
  const brute = useMemo(() => bruteForceCorners(FURNITURE), [])
  const resourceNames = useMemo(
    () => (copy.constraintColumn === 'משאב' ? ['נגרות', 'גימור'] : ['Carpentry', 'Finishing']),
    [copy],
  )

  const comparison = useMemo(() => {
    const program = PROBLEMS[problemId]!
    const byDantzig = simplex(program, { pivoting: 'dantzig', maxIterations: 500 })
    const byBland = simplex(program, { pivoting: 'bland', maxIterations: 500 })
    return { byDantzig, byBland }
  }, [problemId])

  const ruleSeries: Series[] = [
    {
      name: copy.seriesDantzig,
      slot: 0,
      points: comparison.byDantzig.pivots.map((pivot) => ({
        x: pivot.iteration,
        y: pivot.objective,
      })),
    },
    {
      name: copy.seriesBland,
      slot: 1,
      points: comparison.byBland.pivots.map((pivot) => ({
        x: pivot.iteration,
        y: pivot.objective,
      })),
    },
  ]

  const used = FURNITURE.constraints.map((row) =>
    row.reduce((total, coefficient, j) => total + coefficient * shop.point[j]!, 0),
  )

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.shopHead}</h2>
      <p>{copy.shop1}</p>

      <p>
        <strong>{copy.programBlock}</strong>
        <br />
        <Mono>{'max 70·tables + 50·chairs'}</Mono>
        <br />
        <Mono>{'4·tables + 3·chairs ≤ 240'}</Mono>
        <br />
        <Mono>{'2·tables + 1·chairs ≤ 100'}</Mono>
      </p>

      <p>{copy.shop2}</p>

      <DataTable
        caption={copy.cornerTable}
        head={[
          copy.pivotColumn,
          copy.enteringColumn,
          copy.leavingColumn,
          copy.pointColumn,
          copy.objectiveColumn,
        ]}
        rows={shop.pivots.map((pivot) => ({
          key: String(pivot.iteration),
          cells: [
            pivot.iteration,
            <Mono key="e">{`x${pivot.entering + 1}`}</Mono>,
            <Mono key="l">{`x${pivot.leaving + 1}`}</Mono>,
            <Mono key="p">{`(${pivot.point.map((v) => formatValue(v, 4, locale)).join(', ')})`}</Mono>,
            formatValue(pivot.objective, 6, locale),
          ],
          numeric: [true, true, true, true, true],
        }))}
      />

      <p>{copy.shop3}</p>

      <Readouts>
        <Readout
          label={copy.readoutOptimum}
          value={
            <Mono>{`(${shop.point.map((v) => formatValue(v, 4, locale)).join(', ')})`}</Mono>
          }
          note={shop.stop}
        />
        <Readout label={copy.readoutValue} value={formatValue(shop.value, 6, locale)} />
        <Readout label={copy.readoutPivots} value={shop.pivots.length} />
        <Readout
          label={copy.readoutBrute}
          value={formatValue(brute.value, 6, locale)}
          note={<Mono>{`(${brute.point.map((v) => formatValue(v, 4, locale)).join(', ')})`}</Mono>}
        />
      </Readouts>

      <h2>{copy.shadowHead}</h2>
      <p>{copy.shadow1}</p>

      <DataTable
        caption={copy.shadowTable}
        head={[copy.constraintColumn, copy.usedColumn, copy.limitColumn, copy.priceColumn]}
        rows={FURNITURE.limits.map((limit, i) => ({
          key: String(i),
          cells: [
            resourceNames[i]!,
            formatValue(used[i]!, 6, locale),
            limit,
            formatValue(shop.shadowPrices[i]!, 4, locale),
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <p>{copy.shadow2}</p>
      <p>{copy.shadow3}</p>

      <Finding title={copy.findingShadow}>
        <p>{copy.findingShadowBody}</p>
      </Finding>

      <h2>{copy.ruleHead}</h2>
      <p>{copy.rule1}</p>
      <p>{copy.rule2}</p>

      <Controls>
        <Choices
          label={copy.ruleLabel}
          value={problemId}
          options={[
            { value: 'larger', label: '8 × 6' },
            { value: 'beale', label: 'Beale' },
            { value: 'furniture', label: '2 × 2' },
          ]}
          onChange={setProblemId}
        />
      </Controls>

      <LineChart
        title={copy.ruleTitle}
        subtitle={copy.ruleSubtitle}
        series={ruleSeries}
        xLabel={copy.axisPivot}
        yLabel={copy.axisObjective}
        includeZero
        locale={locale}
        labels={labels}
      />

      <p>{copy.rule3}</p>

      <h2>{copy.degenerateHead}</h2>
      <p>{copy.degenerate1}</p>

      <Finding title={copy.findingCycle}>
        <p>{copy.findingCycleBody}</p>
      </Finding>

      <p>{copy.degenerate2}</p>

      <h2>{copy.cornersHead}</h2>
      <p>{copy.corners1}</p>
      <p>{copy.corners2}</p>

      <Readouts>
        <Readout
          label="verify"
          value={verify(FURNITURE, shop.point).feasible ? 'feasible' : 'infeasible'}
          note={formatValue(verify(FURNITURE, shop.point).objective, 6, locale)}
        />
      </Readouts>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
