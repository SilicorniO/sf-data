// src/cli/CliModes.ts
//
// Modes shared by both executables: `sfdata` (src/Index.ts, the full CLI) and `sfdataui`
// (src/IndexUi.ts, UI only). Each entry parses its own command line and then calls these, so
// the executables differ only in which options they accept, never in what a mode does.
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { startUiServer } from '../daemon/Server';
import { initializeProject } from '../init/ProjectInitializer';

/**
 * Reads the app version from the repo-root package.json, two directories above this file.
 * That is the repo root for both src/cli (ts-node) and dist/cli (tsc and pkg).
 */
export function readAppVersion(): string {
  const packagePath = path.join(__dirname, '..', '..', 'package.json');
  const parsed = JSON.parse(fs.readFileSync(packagePath, 'utf8')) as { version?: string };
  return parsed.version ?? '0.0.0';
}

/**
 * Resolves the UI daemon port from `--port`, falling back to the PORT environment variable.
 * Returns undefined for the daemon default and throws on a value that is not a positive integer.
 */
export function parsePort(rawPort?: string): number | undefined {
  const raw = rawPort ?? process.env.PORT;
  if (raw === undefined) {
    return undefined;
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid --port value: ${raw}`);
  }
  return port;
}

/**
 * Resolves the project folder: `folder` when given (relative to the invocation folder),
 * otherwise the invocation folder itself. `npm run` rewrites process.cwd() to the package
 * root but preserves the real invocation directory in INIT_CWD, so prefer that when present.
 */
export function resolveProjectFolder(folder?: string): string {
  const invocationFolder = process.env.INIT_CWD || process.cwd();
  return folder ? path.resolve(invocationFolder, folder) : invocationFolder;
}

/** Opens `url` in the default browser. Failures are ignored: the URL is always printed too. */
export function openInBrowser(url: string): void {
  const [command, args, options] = process.platform === 'win32'
    ? ['cmd', ['/s', '/c', 'start', '""', '/b', `"${url}"`], { windowsVerbatimArguments: true }]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url], {}];
  try {
    const child = spawn(command as string, args as string[], { ...options, detached: true, stdio: 'ignore' });
    child.on('error', () => undefined);
    child.unref();
  } catch {
    // The printed URL is the fallback.
  }
}

export interface UiModeOptions {
  port?: number;
  cwd: string;
  /** Opens the daemon URL (including its access token) in the browser once it is listening. */
  openBrowser: boolean;
}

/**
 * Starts the UI daemon in `cwd`. The browser supplies the configuration, inputs, and auth
 * per run, so no pipeline options apply here.
 */
export function runUiMode(options: UiModeOptions): void {
  if (!fs.existsSync(options.cwd) || !fs.statSync(options.cwd).isDirectory()) {
    console.error(`Project folder not found: ${options.cwd}`);
    process.exitCode = 1;
    return;
  }
  startUiServer({
    port: options.port,
    cwd: options.cwd,
    onReady: options.openBrowser ? openInBrowser : undefined,
  });
}

/**
 * Scaffolds a base sf-data project (input/output folders, conf.yaml, scripts.js, AI_GUIDE.md,
 * the ai-guide/ topic files, and the skills/ folder) in `cwd`, creating the folder when it
 * does not exist yet.
 */
export function runInitMode(cwd: string): void {
  console.log('SF Data project initializer');
  console.log(`Creating base project in: ${cwd}`);
  try {
    const result = initializeProject(cwd);
    for (const item of result.created) {
      console.log(`  + created ${item}`);
    }
    for (const item of result.skipped) {
      console.log(`  = skipped ${item} (already exists)`);
    }
    console.log(
      `Done: ${result.created.length} item(s) created, ${result.skipped.length} left untouched.`
    );
  } catch (error: any) {
    console.error(`FAILED to initialize project: ${error.message}`);
    process.exitCode = 1;
  }
}
