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
  it('deletes only the listed error sheets', () => {
    const folder = temporaryFolder();
    fs.writeFileSync(path.join(folder, 'Insert-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Custom Failures.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Earlier-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Accounts.csv'), 'data');

    const result = OutputCleaner.clean(folder, [], ['insert-errors', 'Custom Failures']);

    expect(result).toEqual({ deletedOutputFiles: 0, deletedErrorFiles: 2 });
    expect(fs.readdirSync(folder).sort()).toEqual(['Accounts.csv', 'Earlier-errors.csv']);
  });

  it('deletes only the CSVs of the given output sheets, ignoring case', () => {
    const folder = temporaryFolder();
    const nested = path.join(folder, 'old');
    fs.mkdirSync(nested);
    fs.writeFileSync(path.join(nested, 'Accounts.csv'), 'data');
    fs.writeFileSync(path.join(folder, 'Accounts.csv'), 'data');
    fs.writeFileSync(path.join(folder, 'Contacts.csv'), 'data');
    fs.writeFileSync(path.join(folder, 'Earlier-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'notes.txt'), 'keep');

    const result = OutputCleaner.clean(folder, ['accounts'], []);

    expect(result).toEqual({ deletedOutputFiles: 1, deletedErrorFiles: 0 });
    expect(fs.readdirSync(folder).sort()).toEqual(['Contacts.csv', 'Earlier-errors.csv', 'notes.txt', 'old']);
    expect(fs.readdirSync(nested)).toEqual(['Accounts.csv']);
  });

  it('deletes output and error sheets together, counting them separately', () => {
    const folder = temporaryFolder();
    fs.writeFileSync(path.join(folder, 'Accounts.csv'), 'data');
    fs.writeFileSync(path.join(folder, 'Load-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Earlier-errors.csv'), 'error');
    fs.writeFileSync(path.join(folder, 'Contacts.csv'), 'data');

    const result = OutputCleaner.clean(folder, ['Accounts'], ['Load-errors']);

    expect(result).toEqual({ deletedOutputFiles: 1, deletedErrorFiles: 1 });
    expect(fs.readdirSync(folder).sort()).toEqual(['Contacts.csv', 'Earlier-errors.csv']);
  });

  it('does nothing when the output folder does not exist', () => {
    const folder = path.join(temporaryFolder(), 'missing');

    expect(OutputCleaner.clean(folder, ['Accounts'], ['Accounts-errors'])).toEqual({
      deletedOutputFiles: 0,
      deletedErrorFiles: 0,
    });
  });

  it('refuses to delete an input file listed as an output sheet', () => {
    const folder = temporaryFolder();
    const inputFile = path.join(folder, 'Accounts.csv');
    fs.writeFileSync(inputFile, 'Name\nAcme');
    fs.writeFileSync(path.join(folder, 'Contacts.csv'), 'data');

    expect(() => OutputCleaner.clean(folder, ['Accounts', 'Contacts'], [], [inputFile]))
      .toThrow(/is an input or configuration file/);
    expect(fs.readdirSync(folder).sort()).toEqual(['Accounts.csv', 'Contacts.csv']);
  });

  it('refuses to delete an input file listed as an error sheet', () => {
    const folder = temporaryFolder();
    const inputFile = path.join(folder, 'Load-errors.csv');
    fs.writeFileSync(inputFile, 'Name\nAcme');
    fs.writeFileSync(path.join(folder, 'Accounts.csv'), 'data');

    expect(() => OutputCleaner.clean(folder, ['Accounts'], ['Load-errors'], [inputFile]))
      .toThrow(/is an input or configuration file/);
    expect(fs.readdirSync(folder).sort()).toEqual(['Accounts.csv', 'Load-errors.csv']);
  });
});
