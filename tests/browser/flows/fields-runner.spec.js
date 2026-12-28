// Every input on every tab of the Scenario runner (spec User Story 2, scenario 7; FR-013), driven by its field inventory:
// a valid sample and what the page shows for it, an invalid sample's message and Run refusing it, and each row type up
// to its most. One test per field, so a failure names it.
import { test } from '../support/fixtures.js';
import { defineFieldTests } from '../support/fields.js';
import { openRunner } from '../support/pages.js';
import inventory from '../fields/runner.js';

defineFieldTests(test, inventory, {
    open: openRunner,
    form: '#run-form',
    submit: '#run-form .withdrawal-focus button[type="submit"]',
    api: '/api/run',
});
