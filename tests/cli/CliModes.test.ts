import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parsePort, readAppVersion, resolveProjectFolder } from '../../src/cli/CliModes';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('CLI mode helpers', () => {
  it('reads the version from the repo package.json', () => {
    expect(readAppVersion()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('parses --port, falls back to PORT, and rejects invalid values', () => {
    vi.stubEnv('PORT', '');
    delete process.env.PORT;
    expect(parsePort()).toBeUndefined();
    expect(parsePort('4000')).toBe(4000);
    vi.stubEnv('PORT', '5000');
    expect(parsePort()).toBe(5000);
    expect(parsePort('4000')).toBe(4000);
    for (const invalid of ['abc', '0', '-1', '3.5', '70000']) {
      expect(() => parsePort(invalid)).toThrow(`Invalid --port value: ${invalid}`);
    }
  });

  it('resolves the project folder against the invocation folder', () => {
    vi.stubEnv('INIT_CWD', '/work/here');
    expect(resolveProjectFolder()).toBe('/work/here');
    expect(resolveProjectFolder('project')).toBe(path.resolve('/work/here', 'project'));
    expect(resolveProjectFolder('/elsewhere/project')).toBe(path.resolve('/elsewhere/project'));
  });
});
