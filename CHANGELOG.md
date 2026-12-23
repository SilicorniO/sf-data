# Changelog

## 1.2.0

- Smaller standalone binaries: about 57–73 MB each instead of about 190–210 MB. `npm run build:executables` now bundles and minifies the app with esbuild, packages each binary with only its own platform's SQLite library, and compresses it. The `pkg:sfdata` and `pkg:sfdataui` scripts are removed.
- `--ui`: the run confirmation is shown only for data-modifying actions on a production org (or one whose type cannot be confirmed). Sandbox runs and runs whose selected range has only `get` and offline actions start right away.

## 1.1.0

- New `sfdataui` executable, built from the same code as `sfdata`, for people who only use the browser builder. It always starts the builder and opens the browser (`--no-open` to skip it); in the VS Code integrated terminal it prints a hint to Cmd/Ctrl+click the URL instead, which opens the builder in a VS Code tab when `workbench.browser.openLocalhostLinks` is enabled. It accepts an optional project folder, `--port`, `--version`, `--help`, and `init [folder]`. It has no pipeline options, so pipelines can only be run from the UI. `npm run build:executables` also produces `sf-data-ui-*` binaries; install them with `scripts/install-sfdataui.sh` or `.ps1`.
- `AI_GUIDE.md` and the skills explain the difference: with `sfdata` an AI may run pipelines from the shell; with `sfdataui` it only edits `conf.yaml` / `scripts.js` and asks the user to run them from the UI.
- `AI_GUIDE.md` is now a short index (about 2,500 tokens) that links to topic files in `ai-guide/`: config reference, Salesforce actions, local actions, scripts, running, recipes, and troubleshooting. An AI reads the index and then only the files its task needs. `init` copies the `ai-guide/` folder into new projects, and the skills point to the same files instead of repeating them.
- The guide covers more for AI assistants: a step-by-step workflow with an offline dry run and approval of the target org before any write, case-sensitive field names, how blank cells and relationship fields behave in `api` versus `bulk` mode, CSV and Excel parsing, partial runs, how to write `scripts.js` so the UI keeps it (`function` expressions and `// >>> action:` markers), recipes, and a table of error messages and fixes.
- `--ui` and `sfdataui`: the daemon accepts connections only from this machine (`127.0.0.1`), not from the local network.
- `--ui` and `sfdataui`: each start creates an access token. The printed URL includes it (`#token=…`), and every request except loading the page requires it, so other programs and other web pages cannot use the daemon. A page opened without it shows a notice asking for the printed URL.
- `--ui` and `sfdataui`: when the port is already in use, the daemon prints a clear error and exits instead of crashing.

- `--ui`: pipelines whose selected range has no `get`, `insert`, `update`, `upsert`, or `delete` action run without a Salesforce org. The Run tab hides the authentication options, and the daemon no longer resolves credentials for these runs. The CLI also skips reading Salesforce credentials for them, so an incomplete `.env` no longer breaks a CSV-only run.

- `--ui`: a pasted access token and instance URL are kept only in the page's memory and are discarded when the page is closed or reloaded. They are no longer stored in `sessionStorage`.
- `--ui`: running `insert`, `update`, `upsert`, or `delete` actions against a production org (detected with `Organization.IsSandbox`) requires accepting a confirmation that lists those operations and the target domain. The daemon refuses unconfirmed runs. `get` and offline actions are not affected, and direct CLI runs are unchanged. The run confirmation is a dialog drawn in the page rather than the browser's native `confirm()`, which extensions and automation tools can accept without showing it. Cancel has focus, OK is briefly disabled, and on production it lists the data-modifying operations instead of the generic message.
- `--ui`: the Salesforce org selector is only shown when the "Salesforce CLI org" source is selected.
- `cleanOutputFolderBeforeExecution` now deletes only what the actions being executed produce: their output and error CSVs, and the SQLite tables of `table` actions. It follows `--fromTask` / `--toTask`, so a partial run keeps the outputs of the other actions. Other files in the output folder are no longer deleted, and the SQLite database is always kept after the run.
- `deleteErrorFilesBeforeExecution` is scoped the same way: it deletes only the error CSVs of the actions being executed, instead of every `*-errors.csv` in the output folder.
- `--ui` and `sfdataui`: dark mode. By default the builder follows the operating system's light or dark setting. The App tab has a Theme selector (System default, Light, Dark) that applies immediately and is saved as the optional `appConfiguration.theme` (`light` | `dark`) in `conf.yaml`. "System default" leaves the key out. The CLI accepts and ignores it.
- Optional top-level `name` in `conf.yaml`. The `--ui` builder header shows it with the working folder path, and you can rename the project inline. The CLI prints it when it loads the configuration.

## 1.0.1

- Bulk API v2 queries that return a single column, such as `SELECT Id FROM Account`, parse correctly.

## 1.0.0

First release of sf-data.

- Ordered YAML pipelines: `get`, `insert`, `update`, `upsert`, `delete`, `transform`, `merge`, `check`, `miller`, `table`, and `sql`.
- `sfdata init` scaffolds a project folder. `sfdata --ui` opens the browser builder and runs the pipeline locally.
- Standalone binaries for macOS Apple Silicon, Linux x64, and Windows x64.
