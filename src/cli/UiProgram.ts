// src/cli/UiProgram.ts
//
// Command line of the UI-only `sfdataui` executable. It accepts only what starting the browser
// UI or scaffolding a project needs; pipeline options are rejected as unknown, so a pipeline can
// only be run from the UI. The handlers are injected so tests can parse without side effects.
import { Command } from 'commander';
import { readAppVersion } from './CliModes';

export interface UiProgramHandlers {
  runUi(options: { folder?: string; port?: string; open: boolean }): void;
  runInit(options: { folder?: string }): void;
}

export function createUiProgram(handlers: UiProgramHandlers): Command {
  const program = new Command('sfdataui')
    .description('SF Data UI: build and run sf-data pipelines from the browser')
    .version(readAppVersion(), '-V, --version')
    .argument('[folder]', 'Project folder (default: the current folder)')
    .option('-p, --port <number>', 'Port for the UI (default 3111, or the PORT environment variable)')
    .option('--no-open', 'Do not open the browser automatically')
    .allowExcessArguments(false)
    // Root options are only recognized before `init`, so `init --port` is rejected.
    .enablePositionalOptions()
    .showHelpAfterError()
    .action((folder: string | undefined, options: { port?: string; open: boolean }) => {
      try {
        handlers.runUi({ folder, port: options.port, open: options.open });
      } catch (error: any) {
        program.error(error.message);
      }
    });

  const init = program
    .command('init')
    .description('Create a base project (input/, output/, conf.yaml, scripts.js, AI guide) and exit')
    .argument('[folder]', 'Project folder, created if missing (default: the current folder)')
    .allowExcessArguments(false)
    .action((folder: string | undefined) => {
      try {
        handlers.runInit({ folder });
      } catch (error: any) {
        init.error(error.message);
      }
    });

  return program;
}
