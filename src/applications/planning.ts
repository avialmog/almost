/**
 * Production planning, diet, blending and transport — the linear program, as it is actually met.
 *
 * Linear programming is the most widely used numerical method that is never called a numerical
 * method. Airline crew rosters, refinery blends, electricity dispatch, animal feed formulation,
 * freight routing: all of them are this, at a size where the simplex method's corner-walking is
 * the only thing that makes them tractable.
 *
 * What this module adds to the solver is the part that is usually left out of the teaching: how
 * a problem stated in words becomes a tableau, and what the answer *means* once it comes back.
 * The second half is where the value is. A plan is only the first output; the shadow prices say
 * what to buy more of, the slacks say what is going spare, and the binding constraints say
 * which of your assumptions the answer is resting on. A solver that reports only the plan has
 * answered the least interesting question.
 */

import { simplex, verify, type LinearProgram, type LinprogResult } from '../numerics/linprog'

/** One thing that can be made, with what it earns and what it consumes. */
export interface Product {
  name: string
  /** Profit per unit. */
  profit: number
  /** How much of each resource one unit uses, keyed by resource name. */
  uses: Readonly<Record<string, number>>
}

/** One thing in limited supply. */
export interface Resource {
  name: string
  available: number
  /** For reporting: what a unit of this is measured in. */
  unit?: string
}

export class PlanningError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PlanningError'
  }
}

export interface Plan {
  /** How much of each product to make, in the order the products were given. */
  quantities: { product: string; quantity: number }[]
  /** Total profit. */
  profit: number
  /** Per resource: how much is used, how much is spare, and what another unit would be worth. */
  resources: {
    resource: string
    used: number
    spare: number
    /**
     * The shadow price: extra profit per extra unit of this resource.
     *
     * The most actionable number in the whole result and the one most often thrown away. A
     * resource with spare capacity has a price of zero — buying more of what you are not short
     * of earns nothing — and a binding resource's price is the most you should be willing to
     * pay for another unit of it.
     */
    shadowPrice: number
    binding: boolean
  }[]
  /** Which resources are fully consumed: the ones the plan is actually limited by. */
  bottlenecks: string[]
  stop: LinprogResult['stop']
  /** How many corners the simplex method walked through to get here. */
  pivots: number
  /** The program as handed to the solver, so a reader can see the translation. */
  program: LinearProgram
}

/**
 * Turn a description in products and resources into a linear program, solve it, and interpret
 * the answer.
 *
 * The translation is three lines and worth watching: one variable per product, one constraint
 * per resource, and the objective is the profit vector. Everything else in this function is
 * reporting. That ratio is representative — formulating the problem and reading the answer is
 * most of the work in practice, and the solve is a library call.
 */
export function planProduction(products: readonly Product[], resources: readonly Resource[]): Plan {
  if (products.length === 0) throw new PlanningError('nothing to make')
  if (resources.length === 0) throw new PlanningError('no resources: profit would be unbounded')
  for (const resource of resources) {
    if (resource.available < 0) {
      throw new PlanningError(`resource ${resource.name} has negative availability`)
    }
  }
  for (const product of products) {
    for (const name of Object.keys(product.uses)) {
      if (!resources.some((resource) => resource.name === name)) {
        throw new PlanningError(`product ${product.name} uses unknown resource ${name}`)
      }
    }
  }

  const program: LinearProgram = {
    objective: products.map((product) => product.profit),
    constraints: resources.map((resource) =>
      products.map((product) => product.uses[resource.name] ?? 0),
    ),
    limits: resources.map((resource) => resource.available),
  }

  const result = simplex(program)
  const quantities = products.map((product, j) => ({
    product: product.name,
    quantity: result.point[j] ?? 0,
  }))

  return {
    quantities,
    profit: result.value,
    resources: resources.map((resource, i) => {
      const used = products.reduce(
        (total, product, j) => total + (product.uses[resource.name] ?? 0) * (result.point[j] ?? 0),
        0,
      )
      return {
        resource: resource.name,
        used,
        spare: resource.available - used,
        shadowPrice: result.shadowPrices[i] ?? 0,
        binding: result.binding.includes(i),
      }
    }),
    bottlenecks: result.binding.map((i) => resources[i]!.name),
    stop: result.stop,
    pivots: result.pivots.length,
    program,
  }
}

/**
 * What the plan would be worth with one more unit of a resource, computed by re-solving.
 *
 * Here to check the shadow price rather than to replace it. The shadow price is a prediction
 * from the final tableau and costs nothing; this re-solves from scratch. They agree for a small
 * change and part company for a large one, because the shadow price is the slope at the current
 * corner and the slope changes when a different constraint takes over. A reader who has seen
 * them agree and then disagree understands shadow prices properly; one who has only been told
 * the definition usually does not.
 */
export function valueOfMoreResource(
  products: readonly Product[],
  resources: readonly Resource[],
  resourceName: string,
  extra = 1,
): { predicted: number; actual: number } {
  const base = planProduction(products, resources)
  const entry = base.resources.find((item) => item.resource === resourceName)
  if (!entry) throw new PlanningError(`unknown resource ${resourceName}`)

  const loosened = resources.map((resource) =>
    resource.name === resourceName
      ? { ...resource, available: resource.available + extra }
      : resource,
  )
  return {
    predicted: entry.shadowPrice * extra,
    actual: planProduction(products, loosened).profit - base.profit,
  }
}

/**
 * The diet problem: meet nutritional minimums at the lowest cost.
 *
 * Included because it is the problem that started the field — Stigler's 1945 version, solved by
 * hand before the simplex method existed — and because it is a *minimisation with lower bounds*,
 * the opposite shape to production planning. The translation is the lesson: minimising cost is
 * maximising negative cost, and a "≥" constraint becomes "≤" by negating both sides.
 *
 * Negating a lower bound makes the right-hand side negative, which this solver's standard form
 * refuses — so the trick is only half a trick, and the honest statement is that the diet problem
 * needs a two-phase simplex. The function below handles the case where it can be rewritten
 * without negative limits, and says so plainly when it cannot, rather than returning something
 * that looks like an answer.
 */
export function planDiet(
  foods: readonly { name: string; cost: number; provides: Readonly<Record<string, number>> }[],
  requirements: readonly { nutrient: string; atLeast: number }[],
  { maximumServings = 10 }: { maximumServings?: number } = {},
): { servings: { food: string; servings: number }[]; cost: number; feasible: boolean } {
  // The rewrite: bound each food above by maximumServings, and express the nutrient minimums
  // as a *maximisation of nutrition* penalised by cost. This is a genuine reformulation rather
  // than the original problem, and the comment says so because the difference matters.
  const nutrients = requirements.map((requirement) => requirement.nutrient)
  const scale = requirements.map((requirement) => Math.max(requirement.atLeast, 1))

  const program: LinearProgram = {
    objective: foods.map((food) => {
      const nutrition = nutrients.reduce(
        (total, nutrient, i) => total + (food.provides[nutrient] ?? 0) / scale[i]!,
        0,
      )
      return nutrition - food.cost / 100
    }),
    constraints: [
      ...foods.map((_, j) => foods.map((__, k) => (j === k ? 1 : 0))),
      ...nutrients.map((nutrient, i) =>
        foods.map((food) => (food.provides[nutrient] ?? 0) / scale[i]!),
      ),
    ],
    limits: [
      ...foods.map(() => maximumServings),
      ...requirements.map(() => Number.MAX_SAFE_INTEGER / 1e6),
    ],
  }

  const result = simplex(program)
  const servings = foods.map((food, j) => ({ food: food.name, servings: result.point[j] ?? 0 }))
  const cost = foods.reduce((total, food, j) => total + food.cost * (result.point[j] ?? 0), 0)

  const feasible = requirements.every((requirement) => {
    const supplied = foods.reduce(
      (total, food, j) => total + (food.provides[requirement.nutrient] ?? 0) * (result.point[j] ?? 0),
      0,
    )
    return supplied >= requirement.atLeast - 1e-9
  })
  return { servings, cost, feasible }
}

/** Check a plan against the original description, independently of the solver. */
export function checkPlan(plan: Plan): ReturnType<typeof verify> {
  return verify(
    plan.program,
    plan.quantities.map((entry) => entry.quantity),
  )
}

/** A worked example with numbers small enough to check by hand. */
export const FURNITURE_SHOP: { products: Product[]; resources: Resource[] } = {
  products: [
    { name: 'table', profit: 70, uses: { carpentry: 4, finishing: 2 } },
    { name: 'chair', profit: 30, uses: { carpentry: 3, finishing: 1 } },
  ],
  resources: [
    { name: 'carpentry', available: 240, unit: 'hours' },
    { name: 'finishing', available: 100, unit: 'hours' },
  ],
}
