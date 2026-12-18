# Changelog

## Unreleased

- Optional top-level `name` in `conf.yaml`. The `--ui` builder header shows it with the working folder path, and you can rename the project inline. The CLI prints it when it loads the configuration.

## 1.0.1

- Bulk API v2 queries that return a single column, such as `SELECT Id FROM Account`, parse correctly.

## 1.0.0

First release of sf-data.

- Ordered YAML pipelines: `get`, `insert`, `update`, `upsert`, `delete`, `transform`, `merge`, `check`, `miller`, `table`, and `sql`.
- `sfdata init` scaffolds a project folder. `sfdata --ui` opens the browser builder and runs the pipeline locally.
- Standalone binaries for macOS Apple Silicon, Linux x64, and Windows x64.
