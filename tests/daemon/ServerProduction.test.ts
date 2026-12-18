import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startUiServer } from '../../src/daemon/Server';
import { OrgEnvironment } from '../../src/salesforce/OrgEnvironment';

// Boots the daemon with a stubbed org detector so the production gate can be exercised
// without contacting Salesforce. Every request here is rejected or answered before the
// CLI would be spawned, so no build is required.

const SESSION_TOKEN = 'test-session-token';
const DOMAIN = 'acme.my.salesforce.com';
const AUTH = { source: 'paste', instanceUrl: `https://${DOMAIN}`, accessToken: 'secret-token' };
const WRITE_YAML = [
  'actions:',
  '  - name: "Fetch"',
  '    type: "get"',
  '    outputSheet: "accounts"',
  '    query: "SELECT Id FROM Account"',
  '  - name: "Purge"',
  '    type: "delete"',
  '    object: "Account"',
  '    inputSheet: "accounts"',
].join('\n');

let server: http.Server;
let workFolder: string;
let port: number;
let org: OrgEnvironment;
let detections: NodeJS.ProcessEnv[];

beforeAll(async () => {
  workFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'sfdata-prod-'));
  server = startUiServer({
    port: 0,
    cwd: workFolder,
    token: SESSION_TOKEN,
    detectOrg: async env => {
      detections.push(env);
      return org;
    },
  });
  await new Promise<void>(resolve => server.once('listening', () => resolve()));
  port = (server.address() as any).port;
});

beforeEach(() => {
  org = { domain: DOMAIN, isProduction: true, verified: true };
  detections = [];
});

afterAll(() => {
  server?.close();
  if (workFolder) fs.rmSync(workFolder, { recursive: true, force: true });
});

function post(routePath: string, body: unknown): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const request = http.request(
      {
        host: '127.0.0.1',
        port,
        path: routePath,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          'X-SFData-Token': SESSION_TOKEN,
        },
      },
      response => {
        let text = '';
        response.on('data', chunk => { text += chunk; });
        response.on('end', () => resolve({ status: response.statusCode ?? 0, json: JSON.parse(text) }));
      }
    );
    request.on('error', reject);
    request.write(payload);
    request.end();
  });
}

describe('production write confirmation', () => {
  it('preflight lists the data-modifying operations and the production domain', async () => {
    const { status, json } = await post('/preflight', { yaml: WRITE_YAML, auth: AUTH });
    expect(status).toBe(200);
    expect(json).toEqual({
      requiresSalesforce: true,
      writeOperations: [{ index: 2, name: 'Purge', type: 'delete', object: 'Account' }],
      domain: DOMAIN,
      isProduction: true,
      verified: true,
    });
    expect(detections[0].SF_ACCESS_TOKEN).toBe('secret-token');
    expect(detections[0].SF_INSTANCE_URL).toBe(`https://${DOMAIN}`);
  });

  it('preflight does not check the org when the range has only get actions', async () => {
    const { status, json } = await post('/preflight', { yaml: WRITE_YAML, auth: AUTH, toTask: 'Fetch' });
    expect(status).toBe(200);
    expect(json.writeOperations).toEqual([]);
    expect(json.isProduction).toBeNull();
    expect(detections).toHaveLength(0);
  });

  it('rejects an unconfirmed production run before writing any file', async () => {
    const { status, json } = await post('/run', { yaml: WRITE_YAML, auth: AUTH });
    expect(status).toBe(409);
    expect(json.needsProductionConfirmation).toBe(true);
    expect(json.domain).toBe(DOMAIN);
    expect(fs.existsSync(path.join(workFolder, 'conf.yaml'))).toBe(false);
  });

  it('rejects a confirmation for a different domain', async () => {
    const { status } = await post('/run', {
      yaml: WRITE_YAML,
      auth: AUTH,
      confirmedProductionDomain: 'other.my.salesforce.com',
    });
    expect(status).toBe(409);
    expect(fs.existsSync(path.join(workFolder, 'conf.yaml'))).toBe(false);
  });

  it('preflight needs no org or credentials for a range without Salesforce actions', async () => {
    const yaml = [
      'actions:',
      '  - name: "Shape"',
      '    type: "transform"',
      '    inputSheet: "employees"',
      '    outputSheet: "shaped"',
    ].join('\n');
    // An "sf" source with no org would fail credential resolution if it were attempted.
    const { status, json } = await post('/preflight', { yaml, auth: { source: 'sf' } });
    expect(status).toBe(200);
    expect(json.requiresSalesforce).toBe(false);
    expect(json.writeOperations).toEqual([]);
    expect(detections).toHaveLength(0);
  });

  it('preflight skips credentials when the selected range excludes the Salesforce actions', async () => {
    const yaml = [
      WRITE_YAML,
      '  - name: "Shape"',
      '    type: "transform"',
      '    inputSheet: "accounts"',
      '    outputSheet: "shaped"',
    ].join('\n');
    const { status, json } = await post('/preflight', { yaml, fromTask: 'Shape' });
    expect(status).toBe(200);
    expect(json.requiresSalesforce).toBe(false);
    expect(detections).toHaveLength(0);
  });

  it('still requires a selected org when the range has Salesforce actions', async () => {
    const { status, json } = await post('/preflight', { yaml: WRITE_YAML, auth: { source: 'sf' } });
    expect(status).toBe(400);
    expect(json.error).toMatch(/No Salesforce org selected/);
  });

  it('reports a connection failure instead of running', async () => {
    const failing = startUiServer({
      port: 0,
      cwd: workFolder,
      token: SESSION_TOKEN,
      detectOrg: async () => { throw new Error('INVALID_SESSION_ID'); },
    });
    await new Promise<void>(resolve => failing.once('listening', () => resolve()));
    const failingPort = (failing.address() as any).port;
    const previousPort = port;
    port = failingPort;
    try {
      const { status, json } = await post('/run', { yaml: WRITE_YAML, auth: AUTH });
      expect(status).toBe(400);
      expect(json.error).toMatch(/INVALID_SESSION_ID/);
      expect(fs.existsSync(path.join(workFolder, 'conf.yaml'))).toBe(false);
    } finally {
      port = previousPort;
      failing.close();
    }
  });
});
