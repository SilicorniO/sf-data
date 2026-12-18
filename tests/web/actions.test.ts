import { describe, expect, it } from 'vitest';
// @ts-ignore -- plain ES module from the browser UI, no type declarations
import { isSalesforceActionType, rangeRequiresSalesforce } from '../../web/src/actions.js';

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
