using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer
{
    internal static class ParametersCopy
    {
        // A field-by-field copy, so each PathSimulator can change its own Withdrawal and Social Security fields.
        // (A test checks that every settable SimulationParameters property is copied.)
        public static SimulationParameters Of(SimulationParameters p) => new()
        {
            Years = p.Years,
            Iterations = p.Iterations,
            Withdrawal = p.Withdrawal,
            SpendingEvents = p.SpendingEvents,
            Birthdate = p.Birthdate,
            RetirementDate = p.RetirementDate,
            InitialTaxableBalance = p.InitialTaxableBalance,
            InitialRothBasis = p.InitialRothBasis,
            InitialRothUnrealizedGain = p.InitialRothUnrealizedGain,
            InitialBrokerageBasis = p.InitialBrokerageBasis,
            InitialBrokerageUnrealizedGain = p.InitialBrokerageUnrealizedGain,
            Mean = p.Mean,
            StdDev = p.StdDev,
            AssetMix = p.AssetMix,
            MoneyArrivals = p.MoneyArrivals,
            SocialSecurityStartDate = p.SocialSecurityStartDate,
            SocialSecurityMonthlyAmount = p.SocialSecurityMonthlyAmount,
            Annuities = p.Annuities,
            Employment = p.Employment,
            ReturnToWork = p.ReturnToWork,
            FilingStatus = p.FilingStatus,
            AnnualStandardDeduction = p.AnnualStandardDeduction,
            EnableRothConversions = p.EnableRothConversions,
            ConversionTaxFunding = p.ConversionTaxFunding,
            RothContributions = p.RothContributions,
            RothConversionTarget = p.RothConversionTarget,
            WithdrawalStrategy = p.WithdrawalStrategy,
            ScenarioDescription = p.ScenarioDescription
        };
    }
}
