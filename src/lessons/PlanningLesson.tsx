import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import {
  FURNITURE_SHOP,
  checkPlan,
  planDiet,
  planProduction,
  valueOfMoreResource,
} from '../applications/planning'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'translationHead'
  | 'translation1'
  | 'translation2'
  | 'programBlock'
  | 'planHead'
  | 'plan1'
  | 'planTable'
  | 'productColumn'
  | 'quantityColumn'
  | 'profitColumn'
  | 'plan2'
  | 'readoutProfit'
  | 'readoutPivots'
  | 'readoutCheck'
  | 'findingCorner'
  | 'findingCornerBody'
  | 'resourceHead'
  | 'resource1'
  | 'resourceTable'
  | 'resourceColumn'
  | 'usedColumn'
  | 'spareColumn'
  | 'priceColumn'
  | 'bindingColumn'
  | 'resource2'
  | 'rangeHead'
  | 'range1'
  | 'extraLabel'
  | 'rangeTitle'
  | 'rangeSubtitle'
  | 'axisExtra'
  | 'axisGain'
  | 'seriesPredicted'
  | 'seriesActual'
  | 'readoutPredicted'
  | 'readoutActual'
  | 'findingRange'
  | 'findingRangeBody'
  | 'range2'
  | 'dietHead'
  | 'diet1'
  | 'diet2'
  | 'dietTable'
  | 'foodColumn'
  | 'servingsColumn'
  | 'costColumn'
  | 'findingDiet'
  | 'findingDietBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'השיעור האחרון אינו על אלגוריתם חדש. הוא על מה שנמצא סביב האלגוריתם: תרגום של בעיה מדוברת לתכנית לינארית, וקריאה של התשובה בחזרה לשפה של מי ששאל.',
    intro2:
      'היחס בין שני החלקים האלה לבין הפתרון עצמו הוא מה שהשיעור מנסה להעביר. הפתרון הוא קריאה לספרייה. התרגום והפרשנות הם העבודה.',
    translationHead: 'התרגום, שהוא שלוש שורות',
    translation1:
      'משתנה אחד לכל מוצר, אילוץ אחד לכל משאב, והמטרה היא וקטור הרווחים. זה הכל. בנגרייה: שולחן מרוויח 70 ומשתמש ב-4 שעות נגרות ו-2 גימור; כיסא מרוויח 30 ומשתמש ב-3 ו-1. יש 240 שעות נגרות ו-100 שעות גימור.',
    translation2: 'אחרי התרגום הבעיה נראית כך, וזאת בדיוק מה שנמסר לפותר:',
    programBlock: 'התכנית',
    planHead: 'התשובה',
    plan1: 'הפותר מגיע לאופטימום בציר אחד:',
    planTable: 'מה לייצר',
    productColumn: 'מוצר',
    quantityColumn: 'כמות',
    profitColumn: 'רווח ליחידה',
    plan2:
      'חמישים שולחנות, אפס כיסאות, רווח 3,500. זאת תשובה שנראית מוזרה — כיסא מרוויח 30, למה לא לייצר אף אחד? — והיא נכונה, מסיבה שאי אפשר לראות בלי המחירים הצלליים.',
    readoutProfit: 'הרווח',
    readoutPivots: 'צירים',
    readoutCheck: 'בדיקה בלתי תלויה',
    findingCorner: 'כיסא מרוויח 30 ועולה 35',
    findingCornerBody:
      'שעת גימור היא צוואר הבקבוק, והמחיר הצללי שלה הוא 35. כיסא צורך שעת גימור אחת, כלומר הוא לוקח 35 של רווח פוטנציאלי ומחזיר 30. ייצור כיסא מפסיד חמישה. זה גם כל ההסבר למה פתרון של תכנית לינארית נוטה להיות בפינה שבה מוצרים שלמים נעלמים: המחיר האמיתי של מוצר אינו המחיר של החומרים שלו אלא מה שאפשר היה לעשות איתם.',
    resourceHead: 'המשאבים, וכמה שווה עוד אחד',
    resource1: 'אותו פתרון, מהצד של המשאבים:',
    resourceTable: 'המשאבים באופטימום',
    resourceColumn: 'משאב',
    usedColumn: 'בשימוש',
    spareColumn: 'פנוי',
    priceColumn: 'מחיר צללי',
    bindingColumn: 'הדוק',
    resource2:
      'שעות הנגרות אינן צוואר בקבוק: נשארו 40 פנויות, והמחיר הצללי הוא אפס. לקנות עוד שעת נגרות שווה בדיוק כלום. שעת גימור שווה 35, וזה הסכום המקסימלי שכדאי לשלם עליה.',
    rangeHead: 'המחיר הצללי הוא נגזרת, ולא הבטחה',
    range1:
      'אם שעת גימור שווה 35, 40 שעות שוות 1,400? זה הניסוח שכדאי לבדוק, והמודול בודק אותו בשתי דרכים: הוא מכפיל את המחיר הצללי (predicted) והוא פותר מחדש עם המשאב המוגדל (actual).',
    extraLabel: 'שעות גימור נוספות',
    rangeTitle: 'מה שעוד שעות גימור באמת מוסיפות',
    rangeSubtitle:
      'הקו הישר הוא המחיר הצללי כפול הכמות. הקו השני הוא פתרון מלא מחדש. הם נפרדים ב-+20 בדיוק, כי שם הנגרות נגמרת והיא הופכת לצוואר הבקבוק.',
    axisExtra: 'שעות גימור נוספות',
    axisGain: 'תוספת רווח',
    seriesPredicted: 'חיזוי מהמחיר הצללי',
    seriesActual: 'פתרון מחדש',
    readoutPredicted: 'חיזוי',
    readoutActual: 'בפועל',
    findingRange: 'ב-+40 החיזוי הוא 1,400 והאמת 700',
    findingRangeBody:
      'מדדתי: ב-+20 שעות גימור שתי התשובות 700. ב-+40 החיזוי הוא 1,400 וההוספה האמיתית נשארת 700. ב-+100 החיזוי הוא 3,500 והאמת עדיין 700. הסיבה: ב-120 שעות גימור הייצור הוא 60 שולחנות, שצורכים בדיוק 240 שעות נגרות. מכאן והלאה הנגרות היא הדוקה, והמחיר הצללי של הגימור ירד לאפס. מחיר צללי תקף בטווח, ומי שמכפיל אותו בלי לבדוק את הטווח קונה משאב ששווה אפס.',
    range2:
      'זאת גם הסיבה שהפונקציה מחזירה את שתי המספרים ולא רק את החיזוי: הפער ביניהם הוא המידע, לא רעש.',
    dietHead: 'בעיית התזונה, והגבול של הספרייה הזאת',
    diet1:
      'בעיית התזונה היא מה שהתחיל את התחום: לעמוד בדרישות תזונתיות במחיר המינימלי. היא הצורה ההפוכה של תכנון ייצור — מינימיזציה עם חסמים מלמטה במקום מקסימיזציה עם חסמים מלמעלה.',
    diet2:
      'והיא לא נפתרת כאן. הפותר במודול הזה מקבל צורה סטנדרטית שדורשת אגפים ימניים אי־שליליים, ושלילת חסם מלמטה מייצרת אגף ימני שלילי. התרגום הנכון דורש סימפלקס דו־פאזי, שלא כתבתי.',
    dietTable: 'מה שהניסוח המחודש מחזיר',
    foodColumn: 'מזון',
    servingsColumn: 'מנות',
    costColumn: 'עלות',
    findingDiet: 'התשובה חוקית ואינה הזולה',
    findingDietBody:
      'הניסוח המחודש — "למקסם תזונה פחות עלות, עם חסם עליון למנות" — מחזיר 10 מנות מכל מזון בעלות 23. זה עומד בכל הדרישות, ולכן feasible הוא true. זה גם פשוט לקנות את המקסימום מהכל, ואינו המינימום של שום דבר. השארתי את זה כך, עם הערה בקוד שאומרת זאת במפורש, כי "פונקציה שמחזירה משהו שנראה כמו תשובה" היא בדיוק מה שהשיעורים האלה מנסים ללמד לזהות — וקל יותר לזהות את זה כשזה בקוד שלי.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'שאלת התכנון האמיתית אינה "מה לייצר" אלא "מה לשנות", והתשובה לשנייה היא המחירים הצלליים והטווח שבו הם תקפים. הפתרון הוא קריאה לספרייה; התרגום, הטווח והבדיקה הבלתי תלויה הם מה שהופך אותו לתשובה.',
  },
  en: {
    intro1:
      'The last lesson is not about a new algorithm. It is about what surrounds one: translating a problem stated in words into a linear program, and reading the answer back into the language of whoever asked.',
    intro2:
      'The ratio between those two parts and the solve itself is what this lesson is trying to convey. The solve is a library call. The translation and the interpretation are the work.',
    translationHead: 'The translation, which is three lines',
    translation1:
      'One variable per product, one constraint per resource, and the objective is the profit vector. That is all. In the shop: a table earns 70 and uses 4 hours of carpentry and 2 of finishing; a chair earns 30 and uses 3 and 1. There are 240 carpentry hours and 100 finishing hours.',
    translation2: 'After the translation the problem looks like this, which is exactly what the solver was handed:',
    programBlock: 'The program',
    planHead: 'The answer',
    plan1: 'The solver reaches the optimum in one pivot:',
    planTable: 'What to make',
    productColumn: 'Product',
    quantityColumn: 'Quantity',
    profitColumn: 'Profit per unit',
    plan2:
      'Fifty tables, no chairs, a profit of 3,500. That looks odd — a chair earns 30, so why make none? — and it is correct, for a reason that cannot be seen without the shadow prices.',
    readoutProfit: 'Profit',
    readoutPivots: 'Pivots',
    readoutCheck: 'Independent check',
    findingCorner: 'A chair earns 30 and costs 35',
    findingCornerBody:
      'The finishing hour is the bottleneck, and its shadow price is 35. A chair consumes one finishing hour, so it takes 35 of potential profit and returns 30. Making a chair loses five. That is also the whole explanation for why a linear program’s answer tends to sit at a corner where entire products vanish: a product’s real cost is not the cost of its materials but what else those could have made.',
    resourceHead: 'The resources, and what one more is worth',
    resource1: 'The same answer, from the resource side:',
    resourceTable: 'The resources at the optimum',
    resourceColumn: 'Resource',
    usedColumn: 'Used',
    spareColumn: 'Spare',
    priceColumn: 'Shadow price',
    bindingColumn: 'Binding',
    resource2:
      'Carpentry hours are not a bottleneck: 40 are left spare, and the shadow price is zero. Buying another carpentry hour is worth exactly nothing. A finishing hour is worth 35, and that is the most it is worth paying for one.',
    rangeHead: 'A shadow price is a derivative, not a promise',
    range1:
      'If a finishing hour is worth 35, are 40 hours worth 1,400? That is the sentence worth checking, and the module checks it two ways: it multiplies out the shadow price (predicted) and it re-solves with the enlarged resource (actual).',
    extraLabel: 'Extra finishing hours',
    rangeTitle: 'What more finishing hours actually add',
    rangeSubtitle:
      'The straight line is the shadow price times the quantity. The other is a full re-solve. They part company at exactly +20, because that is where carpentry runs out and becomes the bottleneck instead.',
    axisExtra: 'Extra finishing hours',
    axisGain: 'Extra profit',
    seriesPredicted: 'Predicted from the shadow price',
    seriesActual: 'Re-solved',
    readoutPredicted: 'Predicted',
    readoutActual: 'Actual',
    findingRange: 'At +40 the prediction is 1,400 and the truth is 700',
    findingRangeBody:
      'Measured: at +20 finishing hours both answers are 700. At +40 the prediction is 1,400 and the real gain stays at 700. At +100 the prediction is 3,500 and the truth is still 700. The reason: at 120 finishing hours the plan is 60 tables, which consumes exactly 240 carpentry hours. From there on carpentry is binding and finishing’s shadow price has fallen to zero. A shadow price is valid over a range, and anyone who multiplies it out without checking the range buys a resource worth nothing.',
    range2:
      'Which is also why the function returns both numbers rather than only the prediction: the gap between them is the information, not noise.',
    dietHead: 'The diet problem, and this library’s limit',
    diet1:
      'The diet problem is what started the field: meet nutritional requirements at the lowest cost. It is the opposite shape to production planning — a minimisation with lower bounds rather than a maximisation with upper ones.',
    diet2:
      'And it is not solved here. The solver in this module takes a standard form that requires non-negative right-hand sides, and negating a lower bound produces a negative one. The correct translation needs a two-phase simplex, which I did not write.',
    dietTable: 'What the reformulation returns',
    foodColumn: 'Food',
    servingsColumn: 'Servings',
    costColumn: 'Cost',
    findingDiet: 'The answer is legal and is not the cheapest',
    findingDietBody:
      'The reformulation — "maximise nutrition minus cost, with an upper bound on servings" — returns 10 servings of every food at a cost of 23. It meets every requirement, so feasible is true. It is also simply buying the maximum of everything, and is the minimum of nothing. I left it that way, with a comment in the code saying so plainly, because "a function that returns something that looks like an answer" is exactly what these lessons are trying to teach you to spot — and it is easier to spot in my code than in somebody else’s.',
    closeHead: 'What to take from this',
    close1:
      'The real planning question is not "what should we make" but "what should we change", and the answer to the second is the shadow prices and the range over which they hold. The solve is a library call; the translation, the range and the independent check are what turn it into an answer.',
  },
}

const EXTRA_STEPS = [0, 5, 10, 15, 20, 25, 30, 40, 60, 80, 100]

const FOODS = [
  { name: 'oats', cost: 0.3, provides: { energy: 380, protein: 13, iron: 4 } },
  { name: 'milk', cost: 0.5, provides: { energy: 65, protein: 3.4, iron: 0 } },
  { name: 'lentils', cost: 0.6, provides: { energy: 350, protein: 25, iron: 7 } },
  { name: 'spinach', cost: 0.9, provides: { energy: 23, protein: 2.9, iron: 2.7 } },
]
const REQUIREMENTS = [
  { nutrient: 'energy', atLeast: 2000 },
  { nutrient: 'protein', atLeast: 60 },
  { nutrient: 'iron', atLeast: 14 },
]

export default function PlanningLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [extra, setExtra] = useState(40)

  const plan = useMemo(
    () => planProduction(FURNITURE_SHOP.products, FURNITURE_SHOP.resources),
    [],
  )
  const check = useMemo(() => checkPlan(plan), [plan])

  const sweep = useMemo(
    () =>
      EXTRA_STEPS.map((amount) => ({
        amount,
        ...valueOfMoreResource(
          FURNITURE_SHOP.products,
          FURNITURE_SHOP.resources,
          'finishing',
          amount,
        ),
      })),
    [],
  )

  const current = useMemo(
    () =>
      valueOfMoreResource(FURNITURE_SHOP.products, FURNITURE_SHOP.resources, 'finishing', extra),
    [extra],
  )

  const rangeSeries: Series[] = [
    {
      name: copy.seriesPredicted,
      slot: 0,
      points: sweep.map((row) => ({ x: row.amount, y: row.predicted })),
    },
    {
      name: copy.seriesActual,
      slot: 1,
      points: sweep.map((row) => ({ x: row.amount, y: row.actual })),
    },
  ]

  const diet = useMemo(() => planDiet(FOODS, REQUIREMENTS), [])

  const nameOf = (named: { name: string }) => named.name

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.translationHead}</h2>
      <p>{copy.translation1}</p>
      <p>{copy.translation2}</p>

      <p>
        <strong>{copy.programBlock}</strong>
        <br />
        <Mono>{`max [${plan.program.objective.join(', ')}] · x`}</Mono>
        <br />
        {plan.program.constraints.map((row, i) => (
          <span key={i}>
            <Mono>{`[${row.join(', ')}] · x ≤ ${plan.program.limits[i]}`}</Mono>
            <br />
          </span>
        ))}
        <Mono>
          {`x ≥ 0   (x = ${FURNITURE_SHOP.products.map(nameOf).join(', ')})`}
        </Mono>
      </p>

      <h2>{copy.planHead}</h2>
      <p>{copy.plan1}</p>

      <DataTable
        caption={copy.planTable}
        head={[copy.productColumn, copy.quantityColumn, copy.profitColumn]}
        rows={plan.quantities.map((entry, i) => ({
          key: entry.product,
          cells: [
            entry.product,
            formatValue(entry.quantity, 6, locale),
            FURNITURE_SHOP.products[i]!.profit,
          ],
          numeric: [false, true, true],
        }))}
      />

      <Readouts>
        <Readout label={copy.readoutProfit} value={formatValue(plan.profit, 6, locale)} />
        <Readout label={copy.readoutPivots} value={plan.pivots} note={plan.stop} />
        <Readout
          label={copy.readoutCheck}
          value={check.feasible ? 'feasible' : 'infeasible'}
          note={formatValue(check.objective, 6, locale)}
        />
      </Readouts>

      <p>{copy.plan2}</p>

      <h2>{copy.resourceHead}</h2>
      <p>{copy.resource1}</p>

      <DataTable
        caption={copy.resourceTable}
        head={[
          copy.resourceColumn,
          copy.usedColumn,
          copy.spareColumn,
          copy.priceColumn,
          copy.bindingColumn,
        ]}
        rows={plan.resources.map((entry) => ({
          key: entry.resource,
          cells: [
            entry.resource,
            formatValue(entry.used, 6, locale),
            formatValue(entry.spare, 6, locale),
            formatValue(entry.shadowPrice, 4, locale),
            entry.binding ? '✓' : '—',
          ],
          numeric: [false, true, true, true, false],
        }))}
      />

      <p>{copy.resource2}</p>

      <Finding title={copy.findingCorner}>
        <p>{copy.findingCornerBody}</p>
      </Finding>

      <h2>{copy.rangeHead}</h2>
      <p>{copy.range1}</p>

      <Controls>
        <Slider
          label={copy.extraLabel}
          value={extra}
          min={0}
          max={100}
          step={5}
          onChange={setExtra}
          display={String(extra)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutPredicted} value={formatValue(current.predicted, 6, locale)} />
        <Readout label={copy.readoutActual} value={formatValue(current.actual, 6, locale)} />
      </Readouts>

      <LineChart
        title={copy.rangeTitle}
        subtitle={copy.rangeSubtitle}
        series={rangeSeries}
        xLabel={copy.axisExtra}
        yLabel={copy.axisGain}
        includeZero
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingRange}>
        <p>{copy.findingRangeBody}</p>
      </Finding>

      <p>{copy.range2}</p>

      <h2>{copy.dietHead}</h2>
      <p>{copy.diet1}</p>
      <p>{copy.diet2}</p>

      <DataTable
        caption={copy.dietTable}
        head={[copy.foodColumn, copy.servingsColumn, copy.costColumn]}
        rows={[
          ...diet.servings.map((entry, i) => ({
            key: entry.food,
            cells: [
              entry.food,
              formatValue(entry.servings, 4, locale),
              formatValue(entry.servings * FOODS[i]!.cost, 4, locale),
            ],
            numeric: [false, true, true],
          })),
          {
            key: 'total',
            cells: ['Σ', '—', formatValue(diet.cost, 4, locale)],
            numeric: [false, true, true],
          },
        ]}
      />

      <Finding title={copy.findingDiet}>
        <p>{copy.findingDietBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}
