// The Life Phases tab's inputs, the same on both pages (#167): the two phase ages, and every kind of event. A row's names
// carry its place, and each kind has its own inputs, so an entry says which row (`at`) is the first of its kind
// (ROWS.event in support/fields.js adds a mortgage, then Medicare, then another event).
import { ROWS } from '../support/fields.js';

const event = { tab: 'panel-phases', requires: 'graduated-withdrawals', rows: ROWS.event };

export default [
    // A wrong age has a message of its own and doesn't stop a run (flows/life-phases.spec.js)
    { name: 'slowGoAge', tab: 'panel-phases', kind: 'text', valid: { value: '72' } },
    { name: 'laterLifeAge', tab: 'panel-phases', kind: 'text', valid: { value: '88' } },

    { ...event, name: 'eventDate{i}', kind: 'date', valid: { value: '2036-05-01' }, invalid: { value: '2026-06-01', key: 'inputs.date.range' } },
    // An event's age (#189) is a second way to enter its date: it has no rule of its own (flows/life-phases.spec.js)
    { ...event, name: 'eventAge{i}', kind: 'text', valid: { value: '70' }, dependent: { eventDate0: '2039-07-07' } },
    { ...event, name: 'eventChange{i}', kind: 'money', valid: { value: '-1500', shows: '-1,500' }, invalid: { value: '', validity: 'valueMissing' } },
    { ...event, name: 'eventFutureDollars{i}', kind: 'checkbox', valid: { value: false } },
    { ...event, name: 'eventPremium{i}', at: 1, kind: 'money', valid: { value: '1400', shows: '1,400' }, invalid: { value: '', validity: 'valueMissing' } },
    // Emptied, it goes back to the estimate (flows/life-phases.spec.js)
    { ...event, name: 'eventCosts{i}', at: 1, kind: 'money', valid: { value: '1500', shows: '1,500' } },
    { ...event, name: 'eventName{i}', at: 2, kind: 'text', valid: { value: 'Año de viajes ~ <b>' }, invalid: { value: '   ', key: 'phases.event.nameRequired' } },
];
