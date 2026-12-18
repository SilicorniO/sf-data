# Changelog

## Unreleased

- `--ui`: pipelines whose selected range has no `get`, `insert`, `update`, `upsert`, or `delete` action run without a Salesforce org. The Run tab hides the authentication options, and the daemon no longer resolves credentials for these runs. The CLI also skips reading Salesforce credentials for them, so an incomplete `.env` no longer breaks a CSV-only run.

- `--ui`: a pasted access token and instance URL are kept only in the page's memory and are discarded when the page is closed or reloaded. They are no longer stored in `sessionStorage`.
- `--ui`: running `insert`, `update`, `upsert`, or `delete` actions against a production org (detected with `Organization.IsSandbox`) requires accepting a confirmation that lists those operations and the target domain. The daemon refuses unconfirmed runs. `get` and offline actions are not affected, and direct CLI runs are unchanged.
- `cleanOutputFolderBeforeExecution` now deletes only what the actions being executed produce: their output and error CSVs, and the SQLite tables of `table` actions. It follows `--fromTask` / `--toTask`, so a partial run keeps the outputs of the other actions. Other files in the output folder are no longer deleted, and the SQLite database is always kept after the run.
- Optional top-level `name` in `conf.yaml`. The `--ui` builder header shows it with the working folder path, and you can rename the project inline. The CLI prints it when it loads the configuration.

## 1.0.1

- Bulk API v2 queries that return a single column, such as `SELECT Id FROM Account`, parse correctly.

## 1.0.0

First release of sf-data.

- Ordered YAML pipelines: `get`, `insert`, `update`, `upsert`, `delete`, `transform`, `merge`, `check`, `miller`, `table`, and `sql`.
- `sfdata init` scaffolds a project folder. `sfdata --ui` opens the browser builder and runs the pipeline locally.
- Standalone binaries for macOS Apple Silicon, Linux x64, and Windows x64.
