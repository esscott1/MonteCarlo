// The AI Gordon's tools on the Optimizer (contracts/gordon-turn.md): read and fill the Optimizer's inputs, press Find
// optimal and explain its recommendation (optimizer-story.js), and open it in the Scenario runner, where the conversation
// carries on. gordon.js makes them with the fields both pages share (create(shared)); every tool uses the page's own
// controls (optimal.js), so a search Gordon starts is the visitor's own.
window.GordonOptimizerPage = (() => {
    function create(shared) {
        const { form, el, nextEvent, invalidFields, isLocked, setCommonField, setInputs, commonState, COMMON_FIELDS } = shared;
        const submit = document.getElementById('optimal-submit');

        const FIELDS = {
            ...COMMON_FIELDS,
            socialSecurityEstimates: ['socialSecurityAt62', 'socialSecurityAt67', 'socialSecurityAt70'],
            simulatedMarkets: ['paths'],
        };
        // The fields a last purchase lowered: set by Gordon, they're the whole balance (restoreFullBalances, optimal.js)
        const BALANCES = ['taxDeferred', 'roth', 'brokerage', 'moneyArriving'];

        // The latest result on the page (whoever ran it)
        let lastDigest = null;
        document.addEventListener('optimizer:result', (e) => { lastDigest = OptimizerStory.facts(e.detail); });

        // A search in progress, whoever started it: a tool waits for it
        async function idle() {
            while (submit.disabled) await nextEvent('optimizer:result');
        }

        function setField(field, value) {
            switch (field) {
                case 'socialSecurityEstimates': {
                    let shown = null;
                    for (const [age, name] of [['at62', 'socialSecurityAt62'], ['at67', 'socialSecurityAt67'], ['at70', 'socialSecurityAt70']]) {
                        if (value?.[age] === undefined || el[name].classList.contains('locked')) continue;
                        el[name].value = Inputs.formatWithCommas(String(Math.round(value[age] * 100) / 100));
                        el[name].dispatchEvent(new Event('input', { bubbles: true }));
                        shown ??= el[name];
                    }
                    return shown;
                }
                case 'simulatedMarkets': {
                    const radio = form.querySelector(`input[name="paths"][value="${Number(value)}"]`);
                    if (!radio) return null;
                    radio.checked = true;
                    radio.dispatchEvent(new Event('change', { bubbles: true }));
                    return radio.closest('fieldset') ?? radio;
                }
                default: return setCommonField(field, value);
            }
        }

        return {
            get_page_state: async () => {
                const request = readRequest();
                return {
                    page: 'optimizer',
                    inputs: {
                        ...commonState(request),
                        socialSecurityEstimates: { at62: request.socialSecurityAt62, at67: request.socialSecurityAt67, at70: request.socialSecurityAt70 },
                        simulatedMarkets: request.paths,
                        considerAnnuities: request.considerAnnuities,
                    },
                    locked: Object.keys(FIELDS).filter((field) => isLocked(field, FIELDS)),
                    allowed: Paywall.me.features ?? [],
                    lastResult: lastDigest,
                };
            },

            set_inputs: async (input) => {
                await idle();
                if (BALANCES.some((field) => field in input)) restoreFullBalances();
                const result = setInputs(input, FIELDS, setField);
                if (input.simulatedMarkets !== undefined && !form.querySelector(`input[name="paths"][value="${Number(input.simulatedMarkets)}"]`)) {
                    result.invalid.simulatedMarkets = 'Must be 500, 333 or 167.';
                }
                return result;
            },

            find_optimal: async () => {
                await idle();
                const invalid = invalidFields();
                if (Object.keys(invalid).length) return { ok: false, errors: invalid };
                const previous = lastDigest;
                const result = nextEvent('optimizer:result');
                form.requestSubmit();
                const after = OptimizerStory.facts(await result);
                return after.ok ? { ok: true, digest: after, previous } : { ok: false, errors: after.message, previous };
            },

            // Its Run in Scenario runner button, once the conversation has kept this call (GordonAi.LEAVING): the
            // Scenario runner runs the recommendation and sends that run's digest as this tool's result
            open_in_scenario_runner: async () => {
                await idle();
                const button = document.querySelector('#optimal-card .run-in-simulator');
                if (!button) return { ok: false, errors: 'There is no recommendation to open yet: use find_optimal first.' };
                setTimeout(() => button.click(), 0);
                return GordonAi.LEAVING;
            },
        };
    }

    return { create };
})();
