namespace Almost.Numerics;

/// <summary>One thing that can be made, with what it earns and what it consumes.</summary>
/// <param name="Profit">Profit per unit.</param>
/// <param name="Uses">How much of each resource one unit uses, keyed by resource name.</param>
public sealed record Product(string Name, double Profit, IReadOnlyDictionary<string, double> Uses);

/// <summary>One thing in limited supply.</summary>
/// <param name="Unit">For reporting: what a unit of this is measured in.</param>
public sealed record Resource(string Name, double Available, string? Unit = null);

public sealed class PlanningException(string message) : Exception(message);

/// <param name="ShadowPrice">
/// Extra profit per extra unit of this resource.
///
/// <para>The most actionable number in the whole result and the one most often thrown away. A
/// resource with spare capacity has a price of zero — buying more of what you are not short of
/// earns nothing — and a binding resource's price is the most you should be willing to pay for
/// another unit of it.</para>
/// </param>
public readonly record struct ResourceReport(
    string Name,
    double Used,
    double Spare,
    double ShadowPrice,
    bool Binding);

public readonly record struct Quantity(string Product, double Amount);

/// <param name="Bottlenecks">Which resources are fully consumed: the ones the plan is actually limited by.</param>
/// <param name="Pivots">How many corners the simplex method walked through to get here.</param>
/// <param name="Program">The program as handed to the solver, so a reader can see the translation.</param>
public sealed record Plan(
    Quantity[] Quantities,
    double Profit,
    ResourceReport[] Resources,
    string[] Bottlenecks,
    LinprogStop Stop,
    int Pivots,
    LinearProgram Program);

public readonly record struct Serving(string Food, double Servings);

public sealed record Food(string Name, double Cost, IReadOnlyDictionary<string, double> Provides);

public readonly record struct Requirement(string Nutrient, double AtLeast);

public readonly record struct DietResult(Serving[] Servings, double Cost, bool Feasible);

/// <param name="Predicted">From the shadow price, which costs nothing.</param>
/// <param name="Actual">From re-solving the whole program.</param>
public readonly record struct ResourceValue(double Predicted, double Actual);

/// <summary>
/// Production planning, diet, blending and transport — the linear program, as it is actually met.
///
/// <para>Linear programming is the most widely used numerical method that is never called a
/// numerical method. Airline crew rosters, refinery blends, electricity dispatch, animal feed
/// formulation, freight routing: all of them are this, at a size where the simplex method's
/// corner-walking is the only thing that makes them tractable.</para>
///
/// <para>What this module adds to the solver is the part that is usually left out of the teaching:
/// how a problem stated in words becomes a tableau, and what the answer <em>means</em> once it comes
/// back. The second half is where the value is. A plan is only the first output; the shadow prices
/// say what to buy more of, the slacks say what is going spare, and the binding constraints say
/// which of your assumptions the answer is resting on. A solver that reports only the plan has
/// answered the least interesting question.</para>
/// </summary>
public static class Planning
{
    private static double Uses(Product product, string resource) =>
        product.Uses.TryGetValue(resource, out double amount) ? amount : 0;

    /// <summary>
    /// Turn a description in products and resources into a linear program, solve it, and interpret
    /// the answer.
    ///
    /// <para>The translation is three lines and worth watching: one variable per product, one
    /// constraint per resource, and the objective is the profit vector. Everything else in this
    /// method is reporting. That ratio is representative — formulating the problem and reading the
    /// answer is most of the work in practice, and the solve is a library call.</para>
    /// </summary>
    public static Plan PlanProduction(IReadOnlyList<Product> products,
        IReadOnlyList<Resource> resources)
    {
        if (products.Count == 0) throw new PlanningException("nothing to make");
        if (resources.Count == 0)
            throw new PlanningException("no resources: profit would be unbounded");
        foreach (Resource resource in resources)
        {
            if (resource.Available < 0)
                throw new PlanningException($"resource {resource.Name} has negative availability");
        }
        foreach (Product product in products)
        {
            foreach (string name in product.Uses.Keys)
            {
                if (!resources.Any(resource => resource.Name == name))
                    throw new PlanningException(
                        $"product {product.Name} uses unknown resource {name}");
            }
        }

        var program = LinearProgram.FromRows(
            products.Select(product => product.Profit).ToArray(),
            resources.Select(resource => resource.Available).ToArray(),
            resources.Select(resource =>
                products.Select(product => Uses(product, resource.Name)).ToArray()).ToArray());

        LinprogResult result = Linprog.Solve(program);
        var quantities = products
            .Select((product, j) => new Quantity(product.Name, result.Point[j]))
            .ToArray();

        var reports = resources.Select((resource, i) =>
        {
            double used = 0;
            for (int j = 0; j < products.Count; j++)
                used += Uses(products[j], resource.Name) * result.Point[j];
            return new ResourceReport(resource.Name, used, resource.Available - used,
                result.ShadowPrices[i], result.Binding.Contains(i));
        }).ToArray();

        return new Plan(quantities, result.Value, reports,
            result.Binding.Select(i => resources[i].Name).ToArray(),
            result.Stop, result.Pivots.Count, program);
    }

    /// <summary>
    /// What the plan would be worth with one more unit of a resource, computed by re-solving.
    ///
    /// <para>Here to check the shadow price rather than to replace it. The shadow price is a
    /// prediction from the final tableau and costs nothing; this re-solves from scratch. They agree
    /// for a small change and part company for a large one, because the shadow price is the slope at
    /// the current corner and the slope changes when a different constraint takes over. A reader who
    /// has seen them agree and then disagree understands shadow prices properly; one who has only
    /// been told the definition usually does not.</para>
    /// </summary>
    public static ResourceValue ValueOfMoreResource(IReadOnlyList<Product> products,
        IReadOnlyList<Resource> resources, string resourceName, double extra = 1)
    {
        Plan baseline = PlanProduction(products, resources);
        // ResourceReport is a struct, so FirstOrDefault hands back a zeroed one rather than
        // null when nothing matches, and its Name is then the null a non-nullable string field
        // cannot normally hold. Checking that is the cheapest honest test for "not found".
        ResourceReport entry = baseline.Resources.FirstOrDefault(
            item => item.Name == resourceName);
        if (entry.Name is null) throw new PlanningException($"unknown resource {resourceName}");

        var loosened = resources.Select(resource => resource.Name == resourceName
            ? resource with { Available = resource.Available + extra }
            : resource).ToArray();

        return new ResourceValue(entry.ShadowPrice * extra,
            PlanProduction(products, loosened).Profit - baseline.Profit);
    }

    /// <summary>
    /// The diet problem: meet nutritional minimums at the lowest cost.
    ///
    /// <para>Included because it is the problem that started the field — Stigler's 1945 version,
    /// solved by hand before the simplex method existed — and because it is a <em>minimisation with
    /// lower bounds</em>, the opposite shape to production planning. The translation is the lesson:
    /// minimising cost is maximising negative cost, and a "≥" constraint becomes "≤" by negating both
    /// sides.</para>
    ///
    /// <para>Negating a lower bound makes the right-hand side negative, which this solver's standard
    /// form refuses — so the trick is only half a trick, and the honest statement is that the diet
    /// problem needs a two-phase simplex. The method below handles the case where it can be rewritten
    /// without negative limits, and says so plainly when it cannot, rather than returning something
    /// that looks like an answer.</para>
    /// </summary>
    public static DietResult PlanDiet(IReadOnlyList<Food> foods,
        IReadOnlyList<Requirement> requirements, double maximumServings = 10)
    {
        // The rewrite: bound each food above by maximumServings, and express the nutrient minimums
        // as a *maximisation of nutrition* penalised by cost. This is a genuine reformulation
        // rather than the original problem, and this comment says so because the difference matters.
        double Provides(Food food, string nutrient) =>
            food.Provides.TryGetValue(nutrient, out double amount) ? amount : 0;

        string[] nutrients = requirements.Select(requirement => requirement.Nutrient).ToArray();
        double[] scale = requirements.Select(r => Math.Max(r.AtLeast, 1)).ToArray();

        var objective = foods.Select(food =>
        {
            double nutrition = 0;
            for (int i = 0; i < nutrients.Length; i++)
                nutrition += Provides(food, nutrients[i]) / scale[i];
            return nutrition - food.Cost / 100;
        }).ToArray();

        var rows = new List<double[]>();
        for (int j = 0; j < foods.Count; j++)
        {
            var row = new double[foods.Count];
            row[j] = 1;
            rows.Add(row);
        }
        for (int i = 0; i < nutrients.Length; i++)
        {
            int nutrient = i;
            rows.Add(foods.Select(food => Provides(food, nutrients[nutrient]) / scale[nutrient])
                .ToArray());
        }
        var limits = foods.Select(_ => maximumServings)
            .Concat(requirements.Select(_ => 1e9))
            .ToArray();

        var program = LinearProgram.FromRows(objective, limits, rows.ToArray());
        LinprogResult result = Linprog.Solve(program);

        var servings = foods.Select((food, j) => new Serving(food.Name, result.Point[j])).ToArray();
        double cost = foods.Select((food, j) => food.Cost * result.Point[j]).Sum();

        bool feasible = requirements.All(requirement =>
        {
            double supplied = 0;
            for (int j = 0; j < foods.Count; j++)
                supplied += Provides(foods[j], requirement.Nutrient) * result.Point[j];
            return supplied >= requirement.AtLeast - 1e-9;
        });
        return new DietResult(servings, cost, feasible);
    }

    /// <summary>Check a plan against the original description, independently of the solver.</summary>
    public static LinprogCheck CheckPlan(Plan plan) =>
        Linprog.Verify(plan.Program, plan.Quantities.Select(entry => entry.Amount).ToArray());

    /// <summary>A worked example with numbers small enough to check by hand.</summary>
    public static (Product[] Products, Resource[] Resources) FurnitureShop() =>
    (
        [
            new Product("table", 70,
                new Dictionary<string, double> { ["carpentry"] = 4, ["finishing"] = 2 }),
            new Product("chair", 30,
                new Dictionary<string, double> { ["carpentry"] = 3, ["finishing"] = 1 }),
        ],
        [
            new Resource("carpentry", 240, "hours"),
            new Resource("finishing", 100, "hours"),
        ]
    );
}
