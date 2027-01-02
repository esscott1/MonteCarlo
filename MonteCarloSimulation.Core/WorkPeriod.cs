namespace MonteCarloSimulation.Core
{
    // A stretch of going back to the job (SimulationParameters.ReturnToWork): from Start through End, the last day
    // worked, at the job's own pay and on its paydays (Employment). Only Play the game sets one (#190), when the player
    // takes the on-ramp after stopping work, or keeps working past a last day that fell inside a year.
    public sealed record WorkPeriod(DateOnly Start, DateOnly End);
}
