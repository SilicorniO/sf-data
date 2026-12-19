import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isVsCodeTerminal, parsePort, printStartupBanner, readAppVersion, resolveProjectFolder } from '../../src/cli/CliModes';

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

  it('detects the VS Code integrated terminal', () => {
    expect(isVsCodeTerminal({ TERM_PROGRAM: 'vscode' })).toBe(true);
    expect(isVsCodeTerminal({ TERM_PROGRAM: 'Apple_Terminal' })).toBe(false);
    expect(isVsCodeTerminal({})).toBe(false);
  });

  it('prints the URL on its own line, apart from the project folder', () => {
    const url = 'http://127.0.0.1:3111/#token=abc';
    const banner = (vsCodeHint: boolean): string[] => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
      printStartupBanner({ url, cwd: '/work/project', vsCodeHint });
      const lines = String(log.mock.calls[0][0]).replace(/\x1b\[[0-9;]*m/g, '').split('\n');
      log.mockRestore();
      return lines;
    };

    const lines = banner(false);
    const urlIndex = lines.findIndex(line => line.includes(url));
    const folderIndex = lines.findIndex(line => line.includes('/work/project'));
    expect(lines[urlIndex].trim()).toBe(url);
    expect(lines[urlIndex - 1].trim()).toBe('');
    expect(lines[urlIndex + 1].trim()).toBe('');
    expect(folderIndex).toBeGreaterThan(urlIndex + 1);
    expect(lines[folderIndex].trim()).toBe('Project folder: /work/project');
    expect(lines.some(line => line.includes('VS Code:'))).toBe(false);

    expect(banner(true).some(line => line.includes('VS Code:') && line.includes('workbench.browser.openLocalhostLinks'))).toBe(true);
  });
});
