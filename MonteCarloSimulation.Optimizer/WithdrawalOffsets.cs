using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer
{
    // The Optimizer page's withdrawal changes (#156): each is a change to the spending, in annual today's dollars, plus or
    // minus, from its model year on, and the changes build on each other in year order. Apply turns them into the
    // engine's cumulative offsets from the starting amount and turns offsets on, so every spend the Optimizer tries keeps
    // each change at its exact dollars (each changed year spending max(0, start + the changes so far)). The Scenario
    // runner's changes are totals and its Optimize scales them; it never calls this.
    public static class WithdrawalOffsets
    {
        // Changes as the page sends them: (Year, Amount) with Amount the annual signed change. None: the template is
        // left exactly as it was.
        public static void Apply(SimulationParameters template, IReadOnlyList<WithdrawalChange> changes)
        {
            if (changes.Count == 0) return;
            double running = 0;
            var offsets = new List<WithdrawalChange>(changes.Count);
            foreach (var change in changes.OrderBy(c => c.Year))
            {
                running += change.Amount;
                offsets.Add(new WithdrawalChange(change.Year, running));
            }
            template.WithdrawalChanges = offsets;
            template.WithdrawalChangesAreOffsets = true;
        }
    }
}
