import * as fs from 'fs';
import * as path from 'path';

export interface OutputCleanupResult {
  deletedOutputFiles: number;
  deletedErrorFiles: number;
}

export class OutputCleaner {
  /**
   * Deletes the `<sheet>.csv` files of the given output and error sheets (those of the
   * actions about to run). Only top-level files are touched; anything else in the output
   * folder is preserved.
   */
  static clean(
    outputFolder: string,
    outputSheets: string[],
    errorSheets: string[],
    protectedFiles: string[] = []
  ): OutputCleanupResult {
    const result: OutputCleanupResult = { deletedOutputFiles: 0, deletedErrorFiles: 0 };
    const resolved = path.resolve(outputFolder);
    if ((outputSheets.length === 0 && errorSheets.length === 0) || !fs.existsSync(resolved)) {
      return result;
    }

    const files = fs.readdirSync(resolved, { withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => entry.name);
    const outputTargets = this.matchingFiles(files, outputSheets);
    const errorTargets = this.matchingFiles(files, errorSheets)
      .filter(name => !outputTargets.includes(name));
    this.assertNotProtected(resolved, [...outputTargets, ...errorTargets], protectedFiles);

    for (const name of outputTargets) {
      fs.rmSync(path.join(resolved, name), { force: true });
      result.deletedOutputFiles++;
    }
    for (const name of errorTargets) {
      fs.rmSync(path.join(resolved, name), { force: true });
      result.deletedErrorFiles++;
    }
    return result;
  }

  private static matchingFiles(files: string[], sheetNames: string[]): string[] {
    const targets = new Set(sheetNames.map(name => `${name}.csv`.toLocaleLowerCase()));
    return files.filter(name => targets.has(name.toLocaleLowerCase()));
  }

  private static assertNotProtected(folder: string, fileNames: string[], protectedFiles: string[]): void {
    const protectedPaths = new Set(protectedFiles.map(file => this.realPath(path.resolve(file))));
    for (const name of fileNames) {
      const target = path.join(folder, name);
      if (protectedPaths.has(this.realPath(target))) {
        throw new Error(
          `Refusing to delete "${target}" because it is an input or configuration file.`
        );
      }
    }
  }

  private static realPath(file: string): string {
    return fs.existsSync(file) ? fs.realpathSync(file) : file;
  }
}
