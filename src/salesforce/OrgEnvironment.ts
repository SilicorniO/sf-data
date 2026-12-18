// src/salesforce/OrgEnvironment.ts
//
// Classifies the connected org as production or not by asking Salesforce itself
// (Organization.IsSandbox). Any org whose type cannot be confirmed is treated as
// production, so data-modifying runs against it still require explicit confirmation.
import { Connection } from 'jsforce';

export interface OrgEnvironment {
  /** Host of the org's instance URL, e.g. "acme.my.salesforce.com". */
  domain: string;
  isProduction: boolean;
  /** False when IsSandbox could not be read and the org is assumed to be production. */
  verified: boolean;
}

export async function detectOrgEnvironment(connection: Connection): Promise<OrgEnvironment> {
  const domain = hostOf(connection.instanceUrl);
  try {
    const result = await connection.query<{ IsSandbox?: boolean }>(
      'SELECT IsSandbox FROM Organization LIMIT 1'
    );
    const isSandbox = result.records?.[0]?.IsSandbox;
    if (typeof isSandbox !== 'boolean') {
      return { domain, isProduction: true, verified: false };
    }
    return { domain, isProduction: !isSandbox, verified: true };
  } catch {
    return { domain, isProduction: true, verified: false };
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
