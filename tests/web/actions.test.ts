import { describe, expect, it } from 'vitest';
// @ts-ignore -- plain ES module from the browser UI, no type declarations
import { isProductionWrite, isSalesforceActionType, rangeRequiresSalesforce, runConfirmMessage, runNeedsConfirmation } from '../../web/src/actions.js';

const ACTIONS = [
  { name: 'Fetch', type: 'get' },
  { name: 'Shape', type: 'transform' },
  { name: 'Join', type: 'merge' },
  { name: 'Load', type: 'insert' },
];

describe('isSalesforceActionType', () => {
  it('matches get and the write actions only', () => {
    for (const type of ['get', 'insert', 'update', 'upsert', 'delete']) {
      expect(isSalesforceActionType(type)).toBe(true);
    }
    for (const type of ['transform', 'merge', 'check', 'miller', 'table', 'sql']) {
      expect(isSalesforceActionType(type)).toBe(false);
    }
  });
});

describe('rangeRequiresSalesforce', () => {
  it('is true when the range includes a Salesforce action', () => {
    expect(rangeRequiresSalesforce(ACTIONS)).toBe(true);
    expect(rangeRequiresSalesforce(ACTIONS, 'Join')).toBe(true);
    expect(rangeRequiresSalesforce(ACTIONS, undefined, 'Fetch')).toBe(true);
  });

  it('is false when the range only has local actions', () => {
    expect(rangeRequiresSalesforce(ACTIONS, 'Shape', 'Join')).toBe(false);
    expect(rangeRequiresSalesforce(ACTIONS, 'shape', 'JOIN')).toBe(false);
    expect(rangeRequiresSalesforce([{ name: 'Shape', type: 'transform' }])).toBe(false);
    expect(rangeRequiresSalesforce([])).toBe(false);
  });

  it('considers every action when the range cannot be resolved', () => {
    expect(rangeRequiresSalesforce(ACTIONS, 'Missing', 'Join')).toBe(true);
    expect(rangeRequiresSalesforce(ACTIONS, 'Join', 'Shape')).toBe(true);
  });
});

describe('runConfirmMessage', () => {
  const GENERIC = 'Run 4 action(s) against x?';
  const PRODUCTION = {
    domain: 'acme.my.salesforce.com',
    isProduction: true,
    verified: true,
    writeOperations: [
      { index: 2, name: 'Load accounts', type: 'insert', object: 'Account' },
      { index: 5, name: 'Purge contacts', type: 'delete', object: 'Contact' },
    ],
  };

  it('replaces the generic confirm with the production one for production writes', () => {
    const message = runConfirmMessage(PRODUCTION, GENERIC);
    expect(message).toBe(
      'Production org: acme.my.salesforce.com\n\nThese operations will modify data:\n'
      + '  2. insert Account (Load accounts)\n  5. delete Contact (Purge contacts)'
    );
    expect(message).not.toContain('conf.yaml');
    expect(isProductionWrite(PRODUCTION)).toBe(true);
  });

  it('says when the org type could not be confirmed', () => {
    expect(runConfirmMessage({ ...PRODUCTION, verified: false }, GENERIC))
      .toContain('could not be confirmed, so it is treated as production');
  });

  it('keeps the generic confirm for sandboxes and runs without writes', () => {
    expect(runConfirmMessage({ ...PRODUCTION, isProduction: false }, GENERIC)).toBe(GENERIC);
    expect(runConfirmMessage({ ...PRODUCTION, writeOperations: [] }, GENERIC)).toBe(GENERIC);
    expect(runConfirmMessage({ writeOperations: [], isProduction: null, domain: null }, GENERIC)).toBe(GENERIC);
    expect(isProductionWrite({ ...PRODUCTION, isProduction: false })).toBe(false);
  });
});

describe('runNeedsConfirmation', () => {
  const WRITES = [{ index: 2, name: 'Load accounts', type: 'insert', object: 'Account' }];

  it('skips the confirm for read-only runs', () => {
    expect(runNeedsConfirmation({ writeOperations: [], isProduction: true, domain: 'acme.my.salesforce.com' })).toBe(false);
    expect(runNeedsConfirmation({ writeOperations: [], isProduction: null, domain: null })).toBe(false);
    expect(runNeedsConfirmation({})).toBe(false);
  });

  it('asks for confirmation when the range modifies data', () => {
    expect(runNeedsConfirmation({ writeOperations: WRITES, isProduction: true })).toBe(true);
    expect(runNeedsConfirmation({ writeOperations: WRITES, isProduction: false })).toBe(true);
  });
});
