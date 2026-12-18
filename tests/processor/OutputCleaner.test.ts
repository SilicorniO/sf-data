import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { OutputCleaner } from '../../src/processor/OutputCleaner';

const temporaryFolders: string[] = [];

function temporaryFolder(): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'sfdata-output-cleaner-'));
  temporaryFolders.push(folder);
  return folder;
}

afterEach(() => {
  for (const folder of temporaryFolders.splice(0)) {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

describe('OutputCleaner', () => {
  it('deletes default and configured error files while preserving other outputs', () => {
    const folder = temporaryFolder();
    fs.writeFileSync(path.join(folder, 'Insert-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Custom Failures.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Accounts.csv'), 'data');

    const result = OutputCleaner.clean(folder, [], true, ['Custom Failures']);

    expect(result).toEqual({ deletedOutputFiles: 0, deletedErrorFiles: 2 });
    expect(fs.readdirSync(folder)).toEqual(['Accounts.csv']);
  });

  it('deletes only the CSVs of the given sheets, ignoring case', () => {
    const folder = temporaryFolder();
    const nested = path.join(folder, 'old');
    fs.mkdirSync(nested);
    fs.writeFileSync(path.join(nested, 'Accounts.csv'), 'data');
    fs.writeFileSync(path.join(folder, 'Accounts.csv'), 'data');
    fs.writeFileSync(path.join(folder, 'Load Accounts-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Contacts.csv'), 'data');
    fs.writeFileSync(path.join(folder, 'Earlier-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'notes.txt'), 'keep');

    const result = OutputCleaner.clean(folder, ['accounts', 'Load Accounts-errors'], false, []);

    expect(result).toEqual({ deletedOutputFiles: 2, deletedErrorFiles: 0 });
    expect(fs.readdirSync(folder).sort()).toEqual(['Contacts.csv', 'Earlier-errors.csv', 'notes.txt', 'old']);
    expect(fs.readdirSync(nested)).toEqual(['Accounts.csv']);
  });

  it('combines sheet cleanup with deleting every previous error file', () => {
    const folder = temporaryFolder();
    fs.writeFileSync(path.join(folder, 'Accounts.csv'), 'data');
    fs.writeFileSync(path.join(folder, 'Load-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Earlier-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Contacts.csv'), 'data');

    const result = OutputCleaner.clean(folder, ['Accounts', 'Load-errors'], true, []);

    expect(result).toEqual({ deletedOutputFiles: 2, deletedErrorFiles: 1 });
    expect(fs.readdirSync(folder)).toEqual(['Contacts.csv']);
  });

  it('does nothing when the output folder does not exist', () => {
    const folder = path.join(temporaryFolder(), 'missing');

    expect(OutputCleaner.clean(folder, ['Accounts'], true, [])).toEqual({
      deletedOutputFiles: 0,
      deletedErrorFiles: 0,
    });
  });

  it('refuses to delete an input file', () => {
    const folder = temporaryFolder();
    const inputFile = path.join(folder, 'Accounts.csv');
    fs.writeFileSync(inputFile, 'Name\nAcme');
    fs.writeFileSync(path.join(folder, 'Contacts.csv'), 'data');

    expect(() => OutputCleaner.clean(folder, ['Accounts', 'Contacts'], false, [], [inputFile]))
      .toThrow(/is an input or configuration file/);
    expect(fs.readdirSync(folder).sort()).toEqual(['Accounts.csv', 'Contacts.csv']);
  });
});
