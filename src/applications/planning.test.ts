import { describe, expect, it } from 'vitest'
import {
  FURNITURE_SHOP,
  PlanningError,
  checkPlan,
  planDiet,
  planProduction,
  valueOfMoreResource,
  type Product,
  type Resource,
} from './planning'

describe('the furniture shop, small enough to check by hand', () => {
  const { products, resources } = FURNITURE_SHOP

  it('finds the plan that maximises profit', () => {
    // 4T + 3C ≤ 240 carpentry hours, 2T + C ≤ 100 finishing hours, profits 70 and 30.
    //
    // The answer is 50 tables, no chairs, worth 3,500 — and it is worth saying that I first
    // wrote this test expecting 30 tables and 40 chairs, the plan that uses *both* resources
    // to the last hour. That plan is feasible and earns 3,300. Using every resource fully
    // feels like the optimum and is not one: a chair earns 30 for one finishing hour, a
    // table earns 70 for two, so finishing hours are worth more in tables, and the right
    // plan leaves 40 carpentry hours idle.
    const plan = planProduction(products, resources)
    expect(plan.stop).toBe('optimal')
    expect(plan.quantities[0]!.quantity).toBeCloseTo(50, 9)
    expect(plan.quantities[1]!.quantity).toBeCloseTo(0, 9)
    expect(plan.profit).toBeCloseTo(3500, 9)

    // The plan that uses everything is feasible, and worse. This is why the method exists:
    // the appealing answer and the best answer are different, and only one of them is
    // arrived at by reasoning rather than by solving.
    expect(checkPlan({ ...plan, quantities: [
      { product: 'table', quantity: 30 },
      { product: 'chair', quantity: 40 },
    ] }).feasible).toBe(true)
    expect(30 * 70 + 40 * 30).toBeLessThan(plan.profit)
  })

  it('and the plan is feasible, checked against the original description', () => {
    const plan = planProduction(products, resources)
    const check = checkPlan(plan)
    expect(check.feasible).toBe(true)
    expect(check.objective).toBeCloseTo(3500, 9)
  })

  it('leaves carpentry hours idle, and that is correct', () => {
    const plan = planProduction(products, resources)
    expect(plan.bottlenecks).toEqual(['finishing'])

    const carpentry = plan.resources.find((entry) => entry.resource === 'carpentry')!
    const finishing = plan.resources.find((entry) => entry.resource === 'finishing')!
    expect(carpentry.spare).toBeCloseTo(40, 8)
    expect(carpentry.binding).toBe(false)
    expect(carpentry.shadowPrice).toBeCloseTo(0, 9)

    expect(finishing.spare).toBeCloseTo(0, 8)
    expect(finishing.binding).toBe(true)
    expect(finishing.shadowPrice).toBeCloseTo(35, 8)
  })

  it('walks only a few corners to get there', () => {
    expect(planProduction(products, resources).pivots).toBeLessThan(5)
  })

  it('shows the translation it performed, so a reader can check it', () => {
    const plan = planProduction(products, resources)
    expect(plan.program.objective).toEqual([70, 30])
    expect(plan.program.constraints).toEqual([
      [4, 3],
      [2, 1],
    ])
    expect(plan.program.limits).toEqual([240, 100])
  })
})

describe('shadow prices: what another hour is worth', () => {
  const { products, resources } = FURNITURE_SHOP

  it('prices the bottleneck above zero and the idle resource at zero', () => {
    const finishing = valueOfMoreResource(products, resources, 'finishing', 1)
    expect(finishing.predicted).toBeCloseTo(35, 8)
    expect(finishing.actual).toBeCloseTo(finishing.predicted, 7)

    // Another carpentry hour is worth nothing, because forty are already going spare. This
    // is the number that tells a shop owner where to spend, and the plan alone does not.
    const carpentry = valueOfMoreResource(products, resources, 'carpentry', 1)
    expect(carpentry.predicted).toBeCloseTo(0, 9)
    expect(carpentry.actual).toBeCloseTo(0, 7)
  })

  it('prices a resource with slack at zero, and that too is checkable', () => {
    // Add a resource nobody is short of. More of it is worth exactly nothing.
    const withSpare: Resource[] = [...resources, { name: 'varnish', available: 10000 }]
    const withUse: Product[] = products.map((product) => ({
      ...product,
      uses: { ...product.uses, varnish: 1 },
    }))
    const plan = planProduction(withUse, withSpare)
    const varnish = plan.resources.find((entry) => entry.resource === 'varnish')!
    expect(varnish.spare).toBeGreaterThan(9000)
    expect(varnish.shadowPrice).toBeCloseTo(0, 9)

    const { actual } = valueOfMoreResource(withUse, withSpare, 'varnish', 1)
    expect(actual).toBeCloseTo(0, 9)
  })

  it('holds for a small change and breaks for a large one, which is the lesson', () => {
    const small = valueOfMoreResource(products, resources, 'finishing', 1)
    expect(small.actual).toBeCloseTo(small.predicted, 7)

    // A thousand extra finishing hours: the linear forecast says 35,000 more profit, and the
    // real gain is far less, because carpentry runs out long before then and becomes the
    // binding constraint instead. The shadow price is a slope at one corner, not a formula.
    const large = valueOfMoreResource(products, resources, 'finishing', 1000)
    expect(large.predicted).toBeCloseTo(35000, 6)
    expect(large.actual).toBeLessThan(large.predicted / 10)
  })

  it('refuses to price a resource that does not exist', () => {
    expect(() => valueOfMoreResource(products, resources, 'unobtainium')).toThrow(PlanningError)
  })
})

describe('the answers that are not a plan', () => {
  it('reports an unbounded problem rather than a huge number', () => {
    const plan = planProduction(
      [{ name: 'widget', profit: 5, uses: {} }],
      [{ name: 'time', available: 100 }],
    )
    expect(plan.stop).toBe('unbounded')
  })

  it('makes nothing when nothing is profitable', () => {
    const plan = planProduction(
      [{ name: 'loss', profit: -5, uses: { time: 1 } }],
      [{ name: 'time', available: 100 }],
    )
    expect(plan.profit).toBeCloseTo(0, 12)
    expect(plan.quantities[0]!.quantity).toBeCloseTo(0, 12)
  })

  it('makes nothing when there is no capacity', () => {
    const plan = planProduction(
      [{ name: 'widget', profit: 5, uses: { time: 1 } }],
      [{ name: 'time', available: 0 }],
    )
    expect(plan.profit).toBeCloseTo(0, 12)
  })

  it('concentrates on the best product when the resources allow it', () => {
    const plan = planProduction(
      [
        { name: 'good', profit: 100, uses: { time: 1 } },
        { name: 'poor', profit: 1, uses: { time: 1 } },
      ],
      [{ name: 'time', available: 50 }],
    )
    expect(plan.quantities[0]!.quantity).toBeCloseTo(50, 9)
    expect(plan.quantities[1]!.quantity).toBeCloseTo(0, 9)
    expect(plan.profit).toBeCloseTo(5000, 9)
  })

  it('refuses a description that does not make sense', () => {
    expect(() => planProduction([], [{ name: 'time', available: 1 }])).toThrow(PlanningError)
    expect(() => planProduction([{ name: 'a', profit: 1, uses: {} }], [])).toThrow(PlanningError)
    expect(() =>
      planProduction(
        [{ name: 'a', profit: 1, uses: { ghost: 1 } }],
        [{ name: 'time', available: 1 }],
      ),
    ).toThrow(PlanningError)
    expect(() =>
      planProduction([{ name: 'a', profit: 1, uses: {} }], [{ name: 'time', available: -5 }]),
    ).toThrow(PlanningError)
  })
})

describe('a larger plan, where the method is not optional', () => {
  it('handles six products and five resources', () => {
    const products: Product[] = Array.from({ length: 6 }, (_, j) => ({
      name: `product-${j}`,
      profit: 10 + ((j * 7) % 13),
      uses: Object.fromEntries(
        Array.from({ length: 5 }, (_, i) => [`resource-${i}`, ((i + j) % 4) + 1]),
      ),
    }))
    const resources: Resource[] = Array.from({ length: 5 }, (_, i) => ({
      name: `resource-${i}`,
      available: 100 + i * 20,
    }))

    const plan = planProduction(products, resources)
    expect(plan.stop).toBe('optimal')
    expect(checkPlan(plan).feasible).toBe(true)
    expect(plan.profit).toBeGreaterThan(0)

    // Every bottleneck has a positive price and every slack resource a zero one. This is the
    // complementary-slackness condition, and it holding is a real check on the solve.
    for (const entry of plan.resources) {
      if (entry.spare > 1e-6) expect(entry.shadowPrice, entry.resource).toBeCloseTo(0, 7)
      else expect(entry.shadowPrice, entry.resource).toBeGreaterThanOrEqual(-1e-9)
    }
  })

  it('and the shadow prices still predict the gains', () => {
    const products: Product[] = [
      { name: 'a', profit: 12, uses: { steel: 2, labour: 3 } },
      { name: 'b', profit: 9, uses: { steel: 3, labour: 1 } },
      { name: 'c', profit: 15, uses: { steel: 4, labour: 4 } },
    ]
    const resources: Resource[] = [
      { name: 'steel', available: 120 },
      { name: 'labour', available: 90 },
    ]
    for (const name of ['steel', 'labour']) {
      const { predicted, actual } = valueOfMoreResource(products, resources, name, 1)
      expect(actual, name).toBeCloseTo(predicted, 6)
    }
  })
})

describe('the diet problem, and an honest note about what it needs', () => {
  const foods = [
    { name: 'oats', cost: 2, provides: { energy: 400, protein: 15 } },
    { name: 'beans', cost: 5, provides: { energy: 300, protein: 25 } },
    { name: 'oil', cost: 3, provides: { energy: 900, protein: 0 } },
  ]
  const requirements = [
    { nutrient: 'energy', atLeast: 2000 },
    { nutrient: 'protein', atLeast: 50 },
  ]

  it('finds a diet that meets the requirements', () => {
    const result = planDiet(foods, requirements)
    expect(result.feasible).toBe(true)
    expect(result.cost).toBeGreaterThan(0)
  })

  it('supplies at least the required nutrition, recomputed from the servings', () => {
    const result = planDiet(foods, requirements)
    for (const requirement of requirements) {
      const supplied = foods.reduce(
        (total, food, j) =>
          total + (food.provides[requirement.nutrient as never] ?? 0) * result.servings[j]!.servings,
        0,
      )
      expect(supplied, requirement.nutrient).toBeGreaterThanOrEqual(requirement.atLeast - 1e-9)
    }
  })

  it('respects the serving limit', () => {
    const result = planDiet(foods, requirements, { maximumServings: 3 })
    for (const entry of result.servings) {
      expect(entry.servings).toBeLessThanOrEqual(3 + 1e-9)
      expect(entry.servings).toBeGreaterThanOrEqual(-1e-9)
    }
  })

  it('reports infeasibility rather than a diet that does not feed anyone', () => {
    // One serving each of three foods cannot supply 2,000 calories here.
    const result = planDiet(foods, requirements, { maximumServings: 0.5 })
    expect(result.feasible).toBe(false)
  })
})
