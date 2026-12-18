import { Command, CommanderError } from 'commander';
import { describe, expect, it, vi } from 'vitest';
import { createUiProgram, UiProgramHandlers } from '../../src/cli/UiProgram';
import { readAppVersion } from '../../src/cli/CliModes';

function setup(overrides: Partial<UiProgramHandlers> = {}) {
  const handlers = {
    runUi: vi.fn(overrides.runUi ?? (() => undefined)),
    runInit: vi.fn(overrides.runInit ?? (() => undefined)),
  };
  const output: string[] = [];
  const program = createUiProgram(handlers);
  for (const command of [program, ...program.commands] as Command[]) {
    command.exitOverride().configureOutput({
      writeOut: text => { output.push(text); },
      writeErr: text => { output.push(text); },
    });
  }
  const parse = (...args: string[]) => program.parse(args, { from: 'user' });
  return { handlers, output, parse };
}

function commanderErrorCode(run: () => void): string {
  try {
    run();
  } catch (error) {
    if (error instanceof CommanderError) return error.code;
    throw error;
  }
  throw new Error('Expected a commander error');
}

describe('sfdataui command line', () => {
  it('starts the UI in the current folder and opens the browser by default', () => {
    const { handlers, parse } = setup();
    parse();
    expect(handlers.runUi).toHaveBeenCalledWith({ folder: undefined, port: undefined, open: true });
    expect(handlers.runInit).not.toHaveBeenCalled();
  });

  it('accepts a project folder, --port / -p, and --no-open', () => {
    const { handlers, parse } = setup();
    parse('-p', '4000', '--no-open', 'projects/import');
    expect(handlers.runUi).toHaveBeenCalledWith({ folder: 'projects/import', port: '4000', open: false });

    const long = setup();
    long.parse('--port', '4001');
    expect(long.handlers.runUi).toHaveBeenCalledWith({ folder: undefined, port: '4001', open: true });
  });

  it('runs init in the current folder or in a given folder, without starting the UI', () => {
    const { handlers, parse } = setup();
    parse('init');
    expect(handlers.runInit).toHaveBeenCalledWith({ folder: undefined });

    const withFolder = setup();
    withFolder.parse('init', 'projects/new');
    expect(withFolder.handlers.runInit).toHaveBeenCalledWith({ folder: 'projects/new' });
    expect(handlers.runUi).not.toHaveBeenCalled();
    expect(withFolder.handlers.runUi).not.toHaveBeenCalled();
  });

  it('prints the version and the help', () => {
    const { output, parse } = setup();
    expect(commanderErrorCode(() => parse('--version'))).toBe('commander.version');
    expect(output.join('')).toContain(readAppVersion());
    expect(commanderErrorCode(() => setup().parse('-V'))).toBe('commander.version');
    expect(commanderErrorCode(() => setup().parse('--help'))).toBe('commander.helpDisplayed');
  });

  it('rejects pipeline options and the --ui flag', () => {
    for (const args of [['-c', 'conf.yaml'], ['--confFile', 'conf.yaml'], ['--ui'], ['-i', 'input'], ['--fromTask', '1']]) {
      const { handlers, parse } = setup();
      expect(commanderErrorCode(() => parse(...args))).toBe('commander.unknownOption');
      expect(handlers.runUi).not.toHaveBeenCalled();
    }
  });

  it('rejects options on init and extra arguments', () => {
    const cases: Array<[string[], string]> = [
      [['init', '--port', '4000'], 'commander.unknownOption'],
      [['init', '-p', '4000'], 'commander.unknownOption'],
      [['init', '--no-open'], 'commander.unknownOption'],
      [['init', 'a', 'b'], 'commander.excessArguments'],
      [['a', 'b'], 'commander.excessArguments'],
    ];
    for (const [args, code] of cases) {
      const { handlers, parse } = setup();
      expect(commanderErrorCode(() => parse(...args))).toBe(code);
      expect(handlers.runInit).not.toHaveBeenCalled();
      expect(handlers.runUi).not.toHaveBeenCalled();
    }
  });

  it('reports a handler failure as a command-line error', () => {
    const { output, parse } = setup({ runUi: () => { throw new Error('Invalid --port value: abc'); } });
    expect(commanderErrorCode(() => parse('--port', 'abc'))).toBe('commander.error');
    expect(output.join('')).toContain('Invalid --port value: abc');
  });
});
