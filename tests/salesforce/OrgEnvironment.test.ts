import { describe, expect, it } from 'vitest';
import { detectOrgEnvironment } from '../../src/salesforce/OrgEnvironment';

function fakeConnection(query: () => Promise<any>): any {
  return { instanceUrl: 'https://acme.my.salesforce.com', query };
}

describe('detectOrgEnvironment', () => {
  it('classifies an org with IsSandbox = false as production', async () => {
    const org = await detectOrgEnvironment(fakeConnection(async () => ({ records: [{ IsSandbox: false }] })));
    expect(org).toEqual({ domain: 'acme.my.salesforce.com', isProduction: true, verified: true });
  });

  it('classifies an org with IsSandbox = true as non-production', async () => {
    const org = await detectOrgEnvironment(fakeConnection(async () => ({ records: [{ IsSandbox: true }] })));
    expect(org).toEqual({ domain: 'acme.my.salesforce.com', isProduction: false, verified: true });
  });

  it('treats the org as production when the query fails', async () => {
    const org = await detectOrgEnvironment(fakeConnection(async () => { throw new Error('INVALID_TYPE'); }));
    expect(org).toEqual({ domain: 'acme.my.salesforce.com', isProduction: true, verified: false });
  });

  it('treats the org as production when IsSandbox is missing', async () => {
    const org = await detectOrgEnvironment(fakeConnection(async () => ({ records: [] })));
    expect(org.isProduction).toBe(true);
    expect(org.verified).toBe(false);
  });
});
