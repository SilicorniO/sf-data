import { describe, expect, it } from 'vitest';
// @ts-ignore -- plain ES module from the browser UI, no type declarations
import { isProductionWrite, isSalesforceActionType, productionConfirmMessage, rangeRequiresSalesforce } from '../../web/src/actions.js';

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

const PRODUCTION = {
  domain: 'acme.my.salesforce.com',
  isProduction: true,
  verified: true,
  writeOperations: [
    { index: 2, name: 'Load accounts', type: 'insert', object: 'Account' },
    { index: 5, name: 'Purge contacts', type: 'delete', object: 'Contact' },
  ],
};

describe('productionConfirmMessage', () => {
  it('lists the target domain and the data-modifying operations', () => {
    const message = productionConfirmMessage(PRODUCTION);
    expect(message).toBe(
      'Production org: acme.my.salesforce.com\n\nThese operations will modify data:\n'
      + '  2. insert Account (Load accounts)\n  5. delete Contact (Purge contacts)'
    );
    expect(message).not.toContain('conf.yaml');
  });

  it('says when the org type could not be confirmed', () => {
    expect(productionConfirmMessage({ ...PRODUCTION, verified: false }))
      .toContain('could not be confirmed, so it is treated as production');
  });
});

describe('isProductionWrite', () => {
  it('asks for confirmation for writes on production and on unverified orgs', () => {
    expect(isProductionWrite(PRODUCTION)).toBe(true);
    expect(isProductionWrite({ ...PRODUCTION, verified: false })).toBe(true);
  });

  it('skips the confirmation for sandbox writes and runs without writes', () => {
    expect(isProductionWrite({ ...PRODUCTION, isProduction: false })).toBe(false);
    expect(isProductionWrite({ ...PRODUCTION, writeOperations: [] })).toBe(false);
    expect(isProductionWrite({ writeOperations: [], isProduction: null, domain: null })).toBe(false);
    expect(isProductionWrite({})).toBe(false);
  });
});
