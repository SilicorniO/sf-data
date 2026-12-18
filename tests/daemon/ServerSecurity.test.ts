import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { startUiServer } from '../../src/daemon/Server';

// Access control of the UI daemon: loopback-only binding, the per-launch session token,
// the printed/opened page URL, and the port-in-use error. No request here spawns the CLI.

const SESSION_TOKEN = 'test-session-token';

let server: http.Server;
let workFolder: string;
let port: number;
let readyUrl: string | undefined;

beforeAll(async () => {
  workFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'sfdata-security-'));
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  server = startUiServer({ port: 0, cwd: workFolder, token: SESSION_TOKEN, onReady: url => { readyUrl = url; } });
  await new Promise<void>(resolve => server.once('listening', () => resolve()));
  port = (server.address() as any).port;
});

afterEach(() => {
  process.exitCode = undefined;
});

afterAll(() => {
  vi.restoreAllMocks();
  server?.close();
  if (workFolder) fs.rmSync(workFolder, { recursive: true, force: true });
});

function get(routePath: string, headers: Record<string, string> = {}): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: routePath, headers }, response => {
      let text = '';
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode ?? 0, text }));
    }).on('error', reject);
  });
}

describe('UI daemon access control', () => {
  it('listens on the loopback interface only', () => {
    expect((server.address() as any).address).toBe('127.0.0.1');
  });

  it('reports the page URL with the session token once listening', () => {
    expect(readyUrl).toBe(`http://127.0.0.1:${port}/#token=${SESSION_TOKEN}`);
  });

  it('serves the page without a token', async () => {
    const { status } = await get('/');
    expect(status).not.toBe(401);
  });

  it('rejects API requests without a token', async () => {
    for (const route of ['/status', '/auth', '/config', '/inputs', '/unknown']) {
      const { status, text } = await get(route);
      expect(status).toBe(401);
      expect(JSON.parse(text).needsSessionToken).toBe(true);
    }
  });

  it('rejects API requests with a wrong token', async () => {
    expect((await get('/status', { 'X-SFData-Token': 'wrong' })).status).toBe(401);
    expect((await get('/status', { 'X-SFData-Token': `${SESSION_TOKEN}x` })).status).toBe(401);
  });

  it('accepts API requests with the session token', async () => {
    const { status, text } = await get('/status', { 'X-SFData-Token': SESSION_TOKEN });
    expect(status).toBe(200);
    expect(JSON.parse(text).cwd).toBe(workFolder);
  });

  it('generates a random token when none is given', async () => {
    let url: string | undefined;
    const other = startUiServer({ port: 0, cwd: workFolder, onReady: value => { url = value; } });
    await new Promise<void>(resolve => other.once('listening', () => resolve()));
    try {
      expect(url).toMatch(/#token=[A-Za-z0-9_-]{32}$/);
    } finally {
      other.close();
    }
  });

  it('reports a port that is already in use instead of crashing', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const clash = startUiServer({ port, cwd: workFolder, token: SESSION_TOKEN });
    await new Promise<void>(resolve => clash.once('error', () => resolve()));
    expect(errors).toHaveBeenCalledWith(expect.stringContaining(`Port ${port} is already in use`));
    expect(process.exitCode).toBe(1);
    errors.mockRestore();
  });
});
