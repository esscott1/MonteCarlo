// Every input on every tab of the Optimizer, and the controls above them (spec User Story 2, scenario 7; FR-013), driven
// by its field inventory. One test per field, so a failure names it.
import { test } from '../support/fixtures.js';
import { defineFieldTests } from '../support/fields.js';
import { openOptimizer } from '../support/pages.js';
import inventory from '../fields/optimizer.js';

defineFieldTests(test, inventory, {
    open: openOptimizer,
    form: '#optimal-form',
    submit: '#optimal-submit',
    api: '/api/optimal',
});
