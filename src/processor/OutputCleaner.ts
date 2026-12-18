import * as fs from 'fs';
import * as path from 'path';

export interface OutputCleanupResult {
  deletedOutputFiles: number;
  deletedErrorFiles: number;
}

export class OutputCleaner {
  /**
   * Deletes the `<sheet>.csv` files of the given sheets (the outputs of the actions about
   * to run) and, when `deleteErrors` is set, every previous error CSV. Only top-level files
   * are touched; anything else in the output folder is preserved.
   */
  static clean(
    outputFolder: string,
    sheetNames: string[],
    deleteErrors: boolean,
    errorSheetNames: string[],
    protectedFiles: string[] = []
  ): OutputCleanupResult {
    const result: OutputCleanupResult = { deletedOutputFiles: 0, deletedErrorFiles: 0 };
    const resolved = path.resolve(outputFolder);
    if ((sheetNames.length === 0 && !deleteErrors) || !fs.existsSync(resolved)) {
      return result;
    }

    const outputFiles = new Set(sheetNames.map(name => `${name}.csv`.toLocaleLowerCase()));
    const configuredErrorFiles = new Set(
      errorSheetNames.map(name => `${name}.csv`.toLocaleLowerCase())
    );
    const files = fs.readdirSync(resolved, { withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => entry.name);

    const outputTargets = files.filter(name => outputFiles.has(name.toLocaleLowerCase()));
    this.assertNotProtected(resolved, outputTargets, protectedFiles);
    for (const name of outputTargets) {
      fs.rmSync(path.join(resolved, name), { force: true });
      result.deletedOutputFiles++;
    }

    if (deleteErrors) {
      for (const name of files) {
        const normalizedName = name.toLocaleLowerCase();
        if (
          !outputFiles.has(normalizedName)
          && (normalizedName.endsWith('-errors.csv') || configuredErrorFiles.has(normalizedName))
        ) {
          fs.rmSync(path.join(resolved, name), { force: true });
          result.deletedErrorFiles++;
        }
      }
    }
    return result;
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
