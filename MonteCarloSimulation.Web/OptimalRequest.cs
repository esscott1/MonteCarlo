using MonteCarloSimulation.Core;
using MonteCarloSimulation.Optimizer;

namespace MonteCarloSimulation.Web
{
    // Input for the Optimal page: the main page's inputs (the asset mix included) minus the withdrawal (which is solved for), the run count
    // (replaced by Paths, the number of market paths: one of SpendingOptimizer.PathChoices, DefaultPaths when
    // omitted) and the single Social Security amount/date - replaced by the monthly benefit estimates at 62, 67 and 70. Plus
    // the survival range the Optimizer aims for (80-85 unless a Plus visitor sends another).
    public class OptimalRequest : AssetMixRequest, IPlanInputs
    {
        public int Years { get; set; }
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
        public double SocialSecurityAt62 { get; set; }
        public double SocialSecurityAt67 { get; set; }
        public double SocialSecurityAt70 { get; set; }
        public double AnnualStandardDeduction { get; set; }
        public bool EnableRothConversions { get; set; }
        public int? Paths { get; set; }
        // The annuitant for a suggested annuity's rate: "male" (or omitted) or "female", which needs annuity-gender (Pro)
        public string? AnnuitySex { get; set; }
        // The Annuity tab's "Consider buying an annuity" (Plus): false skips the purchase search. Omitted means true.
        public bool ConsiderAnnuities { get; set; } = true;
        // The Employment tab (every tier): one W-2 job, or null/0 pay for none (EmploymentRequest)
        public EmploymentRequest? Employment { get; set; }
        // The survival range to aim for (Plus: optimizer-full), in whole percents from 50 to 99, the minimum below the
        // maximum: both or neither, neither meaning 80 and 85. Read as numbers so a fraction gets a keyed 400 (Validate),
        // not the JSON reader's unkeyed one.
        public double? SurvivalMin { get; set; }
        public double? SurvivalMax { get; set; }
        // The Asset Classes tab's "Let the Optimizer choose the mix" (Plus: optimizer-full): the Optimizer also chooses the
        // stocks/bonds/cash allocation, starting from (and compared with) the one sent. Omitted means false.
        public bool OptimizeMix { get; set; }
        // The Graduated Withdrawals tab (Plus): 0-5 changes, each an annual signed change to the spending from its year
        // (WithdrawalChangeRequest's shape, its amount a change, not a total), building on each other in year order
        // (WithdrawalOffsets). The spend found is the starting amount.
        public List<WithdrawalChangeRequest> WithdrawalChanges { get; set; } = [];

        public bool AnnuitantIsFemale => string.Equals(AnnuitySex?.Trim(), "female", StringComparison.OrdinalIgnoreCase);

        public Dictionary<string, string> Validate()
        {
            var errors = new Dictionary<string, string>();
            if (Years <= 0 || Years > 100) errors["years"] = "Years must be between 1 and 100.";
            var today = DateOnly.FromDateTime(DateTime.Today);
            bool retirementValid = false;
            if (Birthdate == default || Birthdate > today || Birthdate < today.AddYears(-120))
                errors["birthdate"] = "Birthdate must be a valid date in the past.";
            else if (RetirementDate < new DateOnly(FederalTaxBrackets.Year, 1, 1) || RetirementDate <= Birthdate || RetirementDate > Birthdate.AddYears(100))
                errors["retirementDate"] = $"The Balances as of date must be after your birthdate, no earlier than {FederalTaxBrackets.Year}, and before age 100.";
            else retirementValid = true;
            if (InitialTaxableBalance < 0) errors["initialTaxableBalance"] = "Must be non-negative.";
            if (InitialRothBasis < 0) errors["initialRothBasis"] = "Must be non-negative.";
            if (InitialRothUnrealizedGain < 0) errors["initialRothUnrealizedGain"] = "Must be non-negative.";
            if (InitialBrokerageBasis < 0) errors["initialBrokerageBasis"] = "Must be non-negative.";
            if (InitialBrokerageUnrealizedGain < 0) errors["initialBrokerageUnrealizedGain"] = "Must be non-negative.";
            MoneyArrivalRequest.Validate(MoneyArrivals, RetirementDate, Years, retirementValid && Years is > 0 and <= 100, errors);
            EmploymentRequest.Validate(Employment, RetirementDate, Years, retirementValid && Years is > 0 and <= 100, errors);
            WithdrawalChangeRequest.Validate(WithdrawalChanges, RetirementDate, Years, retirementValid && Years is > 0 and <= 100, errors, allowNegative: true);
            if (SocialSecurityAt62 < 0 || SocialSecurityAt67 < 0 || SocialSecurityAt70 < 0)
                errors["socialSecurity"] = "Social Security amounts must be non-negative.";
            else if (SocialSecurityAt62 > SocialSecurityAt67 || SocialSecurityAt67 > SocialSecurityAt70)
                errors["socialSecurity"] = "Social Security amounts should increase with age: 62 <= 67 <= 70.";
            if (AnnualStandardDeduction < 0) errors["annualStandardDeduction"] = "Must be non-negative.";
            FilingStatusInput.Validate(this, errors);
            if (Paths is int paths && !SpendingOptimizer.PathChoices.Contains(paths))
                errors["paths"] = $"Simulated markets must be one of {string.Join(", ", SpendingOptimizer.PathChoices)}.";
            ValidateSurvival(errors);
            ValidateAssetMix(errors);
            if (!string.IsNullOrWhiteSpace(AnnuitySex) && !AnnuitantIsFemale
                && !string.Equals(AnnuitySex.Trim(), "male", StringComparison.OrdinalIgnoreCase))
                errors["annuitySex"] = "Gender must be male or female.";
            return errors;
        }

        // The survival range: neither end (80-85), or both, each a whole percent from 50 to 99, the minimum below the
        // maximum. A missing end is an error on that end.
        private void ValidateSurvival(Dictionary<string, string> errors)
        {
            if (SurvivalMin is null && SurvivalMax is null) return;
            static bool IsPercent(double? value) =>
                value is double v && v == Math.Floor(v) && v >= SurvivalRange.Lowest && v <= SurvivalRange.Highest;
            bool minValid = IsPercent(SurvivalMin), maxValid = IsPercent(SurvivalMax);
            if (!minValid) errors["survivalMin"] = $"Confidence must be a whole percent from {SurvivalRange.Lowest} to {SurvivalRange.Highest}.";
            if (!maxValid) errors["survivalMax"] = $"Confidence must be a whole percent from {SurvivalRange.Lowest} to {SurvivalRange.Highest}.";
            if (minValid && maxValid && SurvivalMin >= SurvivalMax) errors["survivalMin"] = "The minimum confidence must be below the maximum.";
        }

        // The age on the Retire On date, when a suggested annuity would be bought (as the SPIA rate takes it)
        public double AgeAtRetirement => (RetirementDate.DayNumber - Birthdate.DayNumber) / 365.25;

        // The annuity purchases to consider, at a woman's rate or a man's, level only or with the app's COLA too, with Tax
        // Deferred money only or with after-tax money (Brokerage, then Roth) too, on the Retire On date and with each
        // money-arriving row: none without figures, or when the index has no rate for any of those ages
        public AnnuityPurchaseOptions? PurchaseOptions(SpiaFigures? figures, bool female, bool cola = false, bool afterTax = false) =>
            PurchaseOptionsAt(figures, AgeAtRetirement, female, cola, afterTax, ArrivalAges(Birthdate, RetirementDate, MoneyArrivals));

        // The household's age on the day each money-arriving row could buy an annuity: January 1 after it arrives
        // (MoneyArrival.PurchaseDate), counted as the Retire On age is
        public static IReadOnlyList<double> ArrivalAges(DateOnly birthdate, DateOnly retirementDate, IReadOnlyList<MoneyArrivalRequest>? arrivals) =>
            arrivals is null
                ? []
                : arrivals.Select(arrival => (MoneyArrival.PurchaseDate(retirementDate, arrival.Years).DayNumber - birthdate.DayNumber) / 365.25).ToList();

        // The same for any household, by its age on the Retire On date and, for a purchase after money arrives (from the
        // account it landed in), its age on that purchase's date (`arrivalAges`, by row; none or null weighs no such purchase). Each is today's rate for that
        // age: future rates are unknown. An age the index has no rate for (outside 55-80) weighs no purchase then.
        public static AnnuityPurchaseOptions? PurchaseOptionsAt(
            SpiaFigures? figures, double ageAtRetirement, bool female, bool cola, bool afterTax, IReadOnlyList<double>? arrivalAges = null)
        {
            if (figures is null) return null;
            var sex = female ? AnnuitantSex.Female : AnnuitantSex.Male;
            var rate = figures.Model.MonthlyPer100k(ageAtRetirement, sex);
            IReadOnlyList<double?>? arrivalRates = arrivalAges is { Count: > 0 }
                ? arrivalAges.Select(age => figures.Model.MonthlyPer100k(age, sex)?.Monthly).ToList()
                : null;
            if (rate is null && (arrivalRates is null || arrivalRates.All(r => r is null))) return null;
            return new AnnuityPurchaseOptions(rate?.Monthly ?? 0, figures.AsOf, ConsiderCola: cola, ConsiderAfterTax: afterTax, ArrivalRates: arrivalRates);
        }

        // The range aimed for: the one sent, or 80-85 when neither end is. Only for a request that passed Validate (a
        // method, so serializing the request never evaluates it)
        public SurvivalRange ToSurvivalRange() =>
            SurvivalMin is double min && SurvivalMax is double max ? new SurvivalRange((int)min, (int)max) : SurvivalRange.Default;

        public OptimizationInputs ToInputs(AnnuityPurchaseOptions? purchase = null)
        {
            var mix = ToAssetMix();
            var template = new SimulationParameters
            {
                Years = Years,
                Iterations = 1,
                Birthdate = Birthdate,
                RetirementDate = RetirementDate,
                InitialTaxableBalance = InitialTaxableBalance,
                InitialRothBasis = InitialRothBasis,
                InitialRothUnrealizedGain = InitialRothUnrealizedGain,
                InitialBrokerageBasis = InitialBrokerageBasis,
                InitialBrokerageUnrealizedGain = InitialBrokerageUnrealizedGain,
                MoneyArrivals = MoneyArrivalRequest.ToArrivals(MoneyArrivals),
                Employment = EmploymentRequest.ToEmployment(Employment),
                FilingStatus = FilingStatusInput.Of(this),
                AnnualStandardDeduction = AnnualStandardDeduction,
                EnableRothConversions = EnableRothConversions,
                Mean = mix.ExpectedReturn,
                StdDev = mix.StdDev,
                AssetMix = mix,
                ScenarioDescription = MixDescription()
            };
            // The Graduated Withdrawals tab's changes, kept at their exact dollars by every spend tried
            if (WithdrawalChanges.Count > 0) WithdrawalOffsets.Apply(template, WithdrawalChangeRequest.ToChanges(WithdrawalChanges));
            return new OptimizationInputs
            {
                Template = template,
                SocialSecurity = new SocialSecurityCurve(SocialSecurityAt62, SocialSecurityAt67, SocialSecurityAt70),
                Paths = Paths ?? SpendingOptimizer.DefaultPaths,
                Purchase = purchase,
                Survival = ToSurvivalRange(),
                OptimizeMix = OptimizeMix
            };
        }
    }
}
