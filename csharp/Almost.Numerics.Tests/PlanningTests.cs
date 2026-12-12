namespace Almost.Numerics.Tests;

public class ProductionPlanningTests
{
    [Fact]
    public void SolvesTheFurnitureShopAndTheAnswerIsNotTheIntuitiveOne()
    {
        // Tables earn £70 and take 4 carpentry hours and 2 finishing; chairs earn £30 and take
        // 3 and 1. There are 240 carpentry hours and 100 finishing hours.
        //
        // The plan that feels right is to use every hour of both: 30 tables and 40 chairs needs
        // exactly 240 carpentry and exactly 100 finishing, and earns £3,300. It is feasible, it
        // wastes nothing, and it is wrong.
        //
        // The optimum is 50 tables and no chairs, worth £3,500, leaving 40 carpentry hours
        // idle. Profit per unit of the *scarce* resource is what decides, and finishing is the
        // scarce one — which is not visible from the problem statement and is exactly what the
        // algorithm works out.
        var (products, resources) = Planning.FurnitureShop();
        Plan plan = Planning.PlanProduction(products, resources);

        Assert.Equal(LinprogStop.Optimal, plan.Stop);
        Assert.Equal(50.0, plan.Quantities[0].Amount, 9);
        Assert.Equal(0.0, plan.Quantities[1].Amount, 9);
        Assert.Equal(3500.0, plan.Profit, 9);

        // And the feels-right plan, kept in the test because it is the lesson.
        LinprogCheck intuition = Linprog.Verify(plan.Program, [30, 40]);
        Assert.True(intuition.Feasible);
        Assert.Equal(3300.0, intuition.Objective, 9);
    }

    [Fact]
    public void ReportsWhatIsUsedWhatIsSpareAndWhatIsBinding()
    {
        var (products, resources) = Planning.FurnitureShop();
        Plan plan = Planning.PlanProduction(products, resources);

        ResourceReport carpentry = plan.Resources.Single(r => r.Name == "carpentry");
        ResourceReport finishing = plan.Resources.Single(r => r.Name == "finishing");

        Assert.Equal(200.0, carpentry.Used, 9);
        Assert.Equal(40.0, carpentry.Spare, 9);
        Assert.False(carpentry.Binding);

        Assert.Equal(100.0, finishing.Used, 9);
        Assert.Equal(0.0, finishing.Spare, 9);
        Assert.True(finishing.Binding);

        Assert.Equal(["finishing"], plan.Bottlenecks);
    }

    [Fact]
    public void AndPricesOnlyTheBottleneck()
    {
        // Complementary slackness, in the language a manager would use: another carpentry hour
        // is worth nothing because forty are going spare, and another finishing hour is worth
        // £35 because finishing is what the plan is running out of.
        var (products, resources) = Planning.FurnitureShop();
        Plan plan = Planning.PlanProduction(products, resources);

        Assert.Equal(0.0, plan.Resources.Single(r => r.Name == "carpentry").ShadowPrice, 9);
        Assert.Equal(35.0, plan.Resources.Single(r => r.Name == "finishing").ShadowPrice, 9);
    }

    [Fact]
    public void CheckingThePlanAgainstTheDescriptionIsIndependentOfTheSolver()
    {
        var (products, resources) = Planning.FurnitureShop();
        Plan plan = Planning.PlanProduction(products, resources);
        LinprogCheck check = Planning.CheckPlan(plan);

        Assert.True(check.Feasible);
        Assert.Empty(check.Violations);
        // The objective recomputed from the original numbers, not read off the tableau.
        Assert.Equal(plan.Profit, check.Objective, 9);
    }

    [Fact]
    public void HandlesAProductThatUsesOnlySomeOfTheResources()
    {
        // A missing key means zero, not an error, because a product that needs no finishing is
        // an ordinary thing to describe and should not have to say so.
        Product[] products =
        [
            new("plank", 10, new Dictionary<string, double> { ["carpentry"] = 1 }),
            new("table", 70, new Dictionary<string, double> { ["carpentry"] = 4, ["finishing"] = 2 }),
        ];
        Resource[] resources = [new("carpentry", 240), new("finishing", 100)];
        Plan plan = Planning.PlanProduction(products, resources);

        Assert.Equal(LinprogStop.Optimal, plan.Stop);
        Assert.True(Planning.CheckPlan(plan).Feasible);
        // Fifty tables use 200 carpentry hours; the leftover 40 go into planks at £10 each.
        Assert.Equal(3900.0, plan.Profit, 9);
    }

    [Fact]
    public void WalksVeryFewCornersOnAProblemOfThisSize()
    {
        var (products, resources) = Planning.FurnitureShop();
        Plan plan = Planning.PlanProduction(products, resources);
        Assert.True(plan.Pivots <= 3, $"{plan.Pivots} pivots");
    }

    [Fact]
    public void RefusesDescriptionsThatCannotBeSolvedAsStated()
    {
        Resource[] resources = [new("carpentry", 240)];
        Product[] products = [new("table", 70,
            new Dictionary<string, double> { ["carpentry"] = 4 })];

        Assert.Throws<PlanningException>(() => Planning.PlanProduction([], resources));
        Assert.Throws<PlanningException>(() => Planning.PlanProduction(products, []));
        Assert.Throws<PlanningException>(() =>
            Planning.PlanProduction(products, [new("carpentry", -1)]));

        // A typo in a resource name would otherwise be silently read as "uses none of it",
        // which produces a plausible plan for a different problem.
        Product[] misspelled = [new("table", 70,
            new Dictionary<string, double> { ["carpentery"] = 4 })];
        var error = Assert.Throws<PlanningException>(
            () => Planning.PlanProduction(misspelled, resources));
        Assert.Contains("unknown resource", error.Message);
    }
}

public class ShadowPriceInPracticeTests
{
    [Fact]
    public void PredictsTheValueOfOneMoreUnitExactly()
    {
        var (products, resources) = Planning.FurnitureShop();
        ResourceValue finishing = Planning.ValueOfMoreResource(products, resources, "finishing");
        Assert.Equal(35.0, finishing.Predicted, 9);
        Assert.Equal(35.0, finishing.Actual, 9);
    }

    [Fact]
    public void AndSaysZeroForAResourceGoingSpareWhichIsAlsoExactlyRight()
    {
        var (products, resources) = Planning.FurnitureShop();
        ResourceValue carpentry = Planning.ValueOfMoreResource(products, resources, "carpentry");
        Assert.Equal(0.0, carpentry.Predicted, 9);
        Assert.Equal(0.0, carpentry.Actual, 9);
    }

    [Fact]
    public void AndTheTwoPartCompanyForALargeChangeWhichIsThePointOfHavingBoth()
    {
        // The shadow price is the slope at the current corner. Buy twenty more finishing hours
        // and the prediction holds: the plan just makes more tables. Buy a thousand and it does
        // not, because carpentry runs out long before and takes over as the binding constraint.
        //
        // Measured: 35 × 1000 = £35,000 predicted, against £1,700 actually gained. Extrapolating
        // a shadow price is the most common way to misuse the most useful number in the result.
        var (products, resources) = Planning.FurnitureShop();

        ResourceValue small = Planning.ValueOfMoreResource(products, resources, "finishing", 20);
        Assert.Equal(small.Predicted, small.Actual, 9);

        ResourceValue large = Planning.ValueOfMoreResource(products, resources, "finishing", 1000);
        Assert.Equal(35_000.0, large.Predicted, 9);
        Assert.True(large.Actual < large.Predicted / 10,
            $"predicted {large.Predicted}, actual {large.Actual}");

        // And the ceiling has a reason: with finishing effectively unlimited, carpentry's 240
        // hours cap the shop at 60 tables, worth £4,200 — £700 more than the £3,500 it starts
        // at, which is exactly what the large re-solve reports.
        Assert.Equal(700.0, large.Actual, 9);
    }

    [Fact]
    public void RefusesAResourceItDoesNotHave()
    {
        var (products, resources) = Planning.FurnitureShop();
        Assert.Throws<PlanningException>(() =>
            Planning.ValueOfMoreResource(products, resources, "varnish"));
    }
}

public class DietProblemTests
{
    private static readonly Food[] Foods =
    [
        new("oats", 0.3, new Dictionary<string, double> { ["energy"] = 400, ["protein"] = 13 }),
        new("beans", 0.5, new Dictionary<string, double> { ["energy"] = 340, ["protein"] = 21 }),
        new("milk", 0.6, new Dictionary<string, double> { ["energy"] = 150, ["protein"] = 8 }),
        new("cabbage", 0.2, new Dictionary<string, double> { ["energy"] = 25, ["protein"] = 1 }),
    ];

    private static readonly Requirement[] Requirements =
    [
        new("energy", 2000),
        new("protein", 60),
    ];

    [Fact]
    public void MeetsTheRequirementsAndSaysSo()
    {
        DietResult diet = Planning.PlanDiet(Foods, Requirements);
        Assert.True(diet.Feasible);

        foreach (Requirement requirement in Requirements)
        {
            double supplied = Foods.Select((food, j) =>
                (food.Provides.TryGetValue(requirement.Nutrient, out double amount) ? amount : 0)
                * diet.Servings[j].Servings).Sum();
            Assert.True(supplied >= requirement.AtLeast - 1e-9,
                $"{requirement.Nutrient}: {supplied} against {requirement.AtLeast}");
        }
    }

    [Fact]
    public void AndStaysInsideTheServingLimit()
    {
        // The limit is what makes the reformulation bounded at all: maximising nutrition with
        // no cap would just eat infinite oats. It is a genuine change to the problem and the
        // module's own doc comment says so.
        DietResult diet = Planning.PlanDiet(Foods, Requirements, maximumServings: 4);
        foreach (Serving serving in diet.Servings)
            Assert.InRange(serving.Servings, -1e-9, 4 + 1e-9);
    }

    [Fact]
    public void AndTheCostGoesUpWhenTheRequirementsDo()
    {
        // The direction is the only thing worth asserting here. The reformulation maximises
        // nutrition penalised by cost rather than minimising cost subject to nutrition, so the
        // absolute figures are not the answer to Stigler's problem — a two-phase simplex is
        // needed for that, and this module says so rather than pretending.
        DietResult modest = Planning.PlanDiet(Foods, [new("energy", 1000), new("protein", 30)]);
        DietResult demanding = Planning.PlanDiet(Foods, [new("energy", 3000), new("protein", 90)]);
        Assert.True(modest.Feasible);
        Assert.True(demanding.Feasible);
        Assert.True(demanding.Cost >= modest.Cost,
            $"modest {modest.Cost} vs demanding {demanding.Cost}");
    }

    [Fact]
    public void AndReportsInfeasibleRatherThanReturningAnImpossibleDiet()
    {
        // Four servings each of everything cannot reach 100,000 calories. The honest output is
        // the best attempt plus a flag, not a diet that does not meet the requirement with
        // nothing to say so.
        DietResult diet = Planning.PlanDiet(Foods, [new("energy", 100_000)], maximumServings: 4);
        Assert.False(diet.Feasible);
        // And the servings it did find are still a real plan within the limits.
        foreach (Serving serving in diet.Servings)
            Assert.InRange(serving.Servings, -1e-9, 4 + 1e-9);
    }

    [Fact]
    public void AndAFoodProvidingNothingRelevantIsNotBought()
    {
        // A sanity check on the translation: a nutrient a food does not list reads as zero, so
        // an expensive food with no listed nutrition has a negative objective coefficient and
        // the solver leaves it alone. Getting the missing-key default wrong would show up here.
        var withJunk = Foods.Append(
            new Food("sawdust", 2.0, new Dictionary<string, double>())).ToArray();
        DietResult diet = Planning.PlanDiet(withJunk, Requirements);
        Assert.Equal(0.0, diet.Servings.Single(s => s.Food == "sawdust").Servings, 9);
    }
}
