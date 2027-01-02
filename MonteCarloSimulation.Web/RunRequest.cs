using MonteCarloSimulation.Core;
using MonteCarloSimulation.Optimizer;

namespace MonteCarloSimulation.Web
{
    public class RunRequest : AssetMixRequest, IPlanInputs
    {
        public int Years { get; set; }
        public int Iterations { get; set; }
        public double Withdrawal { get; set; }
        // The Life Phases tab's events (Plus): 0-7 dated changes in spending (SpendingEventRequest)
        public List<SpendingEventRequest> SpendingEvents { get; set; } = [];
        public DateOnly Birthdate { get; set; }
        public DateOnly RetirementDate { get; set; }
        // "single" (or omitted) or "married": FilingStatusInput
        public string? FilingStatus { get; set; }
        public double InitialTaxableBalance { get; set; }
        public double InitialRothBasis { get; set; }
        public double InitialRothUnrealizedGain { get; set; }
        public double InitialBrokerageBasis { get; set; }
        public double InitialBrokerageUnrealizedGain { get; set; }
        // Money arriving after retirement (0-3 rows, Plus unless every amount is 0): MoneyArrivalRequest
        public List<MoneyArrivalRequest> MoneyArrivals { get; set; } = [];
        public DateOnly SocialSecurityStartDate { get; set; }
        public double SocialSecurityMonthlyAmount { get; set; }
        public double AnnualStandardDeduction { get; set; }
        public bool EnableRothConversions { get; set; }
        // The Annuity tab (Plus, its COLA too): the annuities to buy, 0-3 rows (AnnuityRequest). None is no annuity.
        public List<AnnuityRequest> Annuities { get; set; } = [];
        // The Employment tab (every tier): one W-2 job, or null/0 pay for none (EmploymentRequest)
        public EmploymentRequest? Employment { get; set; }

        [System.Text.Json.Serialization.JsonIgnore]
        public bool HasAnnuity => Annuities is { Count: > 0 };

        // The simulation /api/run runs: these inputs as the engine takes them (the app picks the order and conversion line)
        public SimulationParameters ToParameters()
        {
            var assetMix = ToAssetMix();
            return new SimulationParameters
            {
                Years = Years,
                Iterations = Iterations,
                Withdrawal = Withdrawal,
                SpendingEvents = SpendingEventRequest.ToEvents(SpendingEvents),
                Birthdate = Birthdate,
                RetirementDate = RetirementDate,
                FilingStatus = FilingStatusInput.Of(this),
                InitialTaxableBalance = InitialTaxableBalance,
                InitialRothBasis = InitialRothBasis,
                InitialRothUnrealizedGain = InitialRothUnrealizedGain,
                InitialBrokerageBasis = InitialBrokerageBasis,
                InitialBrokerageUnrealizedGain = InitialBrokerageUnrealizedGain,
                Mean = assetMix.ExpectedReturn,
                StdDev = assetMix.StdDev,
                AssetMix = assetMix,
                MoneyArrivals = MoneyArrivalRequest.ToArrivals(MoneyArrivals),
                SocialSecurityStartDate = SocialSecurityStartDate,
                SocialSecurityMonthlyAmount = SocialSecurityMonthlyAmount,
                Annuities = AnnuityRequest.ToAnnuities(Annuities),
                Employment = EmploymentRequest.ToEmployment(Employment),
                AnnualStandardDeduction = AnnualStandardDeduction,
                EnableRothConversions = EnableRothConversions,
                ScenarioDescription = MixDescription()
            };
        }

        // The age on the Retire On date, when a suggested annuity would be bought (as the SPIA rate takes it)
        [System.Text.Json.Serialization.JsonIgnore]
        public double AgeAtRetirement => (RetirementDate.DayNumber - Birthdate.DayNumber) / 365.25;

        // The Scenario runner's Optimize (/api/run/optimize): the Optimizer on these inputs, with the fewest simulated
        // markets (SpendingOptimizer.PathChoices' last, 167). Its withdrawal and run count are solved for or unused, and
        // the one Social Security claim becomes the curve through it (SocialSecurityCurve.FromClaim), so every claiming
        // age 62-70 is tried. The scenario's annuities (each a purchase) are weighed as #151 says, and count towards the Optimizer's
        // limit of three annuities in all (AnnuityPurchase.MaxAnnuities): with fewer, it still weighs buying more.
        public OptimizationInputs ToOptimizerInputs(AnnuityPurchaseOptions? purchase) => new()
        {
            Template = ToParameters(),
            SocialSecurity = SocialSecurityCurve.FromClaim(Birthdate, SocialSecurityStartDate, SocialSecurityMonthlyAmount),
            Paths = SpendingOptimizer.PathChoices[^1],
            Purchase = purchase
        };

        public Dictionary<string, string> Validate()
        {
            var errors = new Dictionary<string, string>();
            if (Years <= 0) errors["years"] = "Years must be a positive integer.";
            if (Iterations <= 0) errors["iterations"] = "Iterations must be a positive integer.";
            if (Withdrawal < 0) errors["withdrawal"] = "Spending must be non-negative.";
            bool retirementValid = false;
            if (Birthdate == default || Birthdate > DateOnly.FromDateTime(DateTime.Today) || Birthdate < DateOnly.FromDateTime(DateTime.Today).AddYears(-120))
                errors["birthdate"] = "Birthdate must be a valid date in the past.";
            else
            {
                if (RetirementDate < new DateOnly(FederalTaxBrackets.Year, 1, 1) || RetirementDate <= Birthdate || RetirementDate > Birthdate.AddYears(100))
                    errors["retirementDate"] = $"The Balances as of date must be after your birthdate, no earlier than {FederalTaxBrackets.Year}, and before age 100.";
                else retirementValid = true;
                if (SocialSecurityStartDate < Birthdate.AddYears(62) || SocialSecurityStartDate > Birthdate.AddYears(70))
                    errors["socialSecurityStartDate"] = "Social Security can start between ages 62 and 70.";
            }
            if (InitialTaxableBalance < 0) errors["initialTaxableBalance"] = "Initial taxable balance must be non-negative.";
            if (InitialRothBasis < 0) errors["initialRothBasis"] = "Initial Roth basis must be non-negative.";
            if (InitialRothUnrealizedGain < 0) errors["initialRothUnrealizedGain"] = "Initial Roth unrealized gain must be non-negative.";
            if (InitialBrokerageBasis < 0) errors["initialBrokerageBasis"] = "Initial Brokerage basis must be non-negative.";
            if (InitialBrokerageUnrealizedGain < 0) errors["initialBrokerageUnrealizedGain"] = "Initial Brokerage unrealized gain must be non-negative.";
            MoneyArrivalRequest.Validate(MoneyArrivals, RetirementDate, Years, retirementValid, errors);
            SpendingEventRequest.Validate(SpendingEvents, Birthdate, RetirementDate, Years, retirementValid, errors);
            if (SocialSecurityMonthlyAmount < 0) errors["socialSecurityMonthlyAmount"] = "Must be non-negative.";
            if (AnnualStandardDeduction < 0) errors["annualStandardDeduction"] = "Must be non-negative.";
            AnnuityRequest.Validate(Annuities, RetirementDate, Years, retirementValid, retirementValid ? Birthdate : null, errors);
            EmploymentRequest.Validate(Employment, RetirementDate, Years, retirementValid, errors);
            FilingStatusInput.Validate(this, errors);
            ValidateAssetMix(errors);
            return errors;
        }
    }
}
