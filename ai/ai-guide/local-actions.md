# Local actions: merge, check, miller, table, sql

Part of the sf-data AI guide ([index](../AI_GUIDE.md)). The YAML keys of each action are in
[config.md](config.md); `transform` and `check` functions are in [scripts.md](scripts.md).
These actions (and `transform`) never contact Salesforce and need no credentials.

## merge

```yaml
- name: "Merge Data"
  type: "merge"
  primarySheet: "base"
  secondarySheet: "extra"
  outputSheet: "merged"
  idField: "Id"
```

- Output columns: all primary columns, then the secondary-only columns (matched ignoring case).
- Rows are matched on `idField` (exact column name in both sheets). In a matched row the
  primary value wins unless it is blank, then the secondary value fills it.
- Rows with a blank id (either side) and secondary rows whose id is not in the primary sheet are
  appended unchanged.
- A duplicate non-blank id in either sheet is a fatal error.
- Without a `table` action it runs in memory; if either sheet has a `table`, it uses SQLite.

## check

```yaml
- name: "Enough Employees"
  type: "check"
  inputSheets: ["employees"]
  continueOnError: false
```

Runs the function keyed by the action name in `scripts.js` and produces no output sheet.
Returning `false` writes a one-row `<name>-errors` sheet and stops the pipeline unless
`continueOnError: true`. A non-boolean return or a thrown error is fatal. Function signature:
[scripts.md](scripts.md).

## miller

```yaml
- name: "Top Earners In Engineering"
  type: "miller"
  inputSheets: ["employees"]
  outputSheet: "engineering-top-earners"
  command: "filter '$Department == \"Engineering\"' then sort -nr Salary then cut -f FirstName,LastName,Salary"
```

- Requires the `mlr` binary on `PATH`; otherwise the run fails at preflight. No `--scriptFile`.
- `command` is the Miller **verb chain only**: the app runs `mlr --csv <command> <input files>`
  and captures stdout as `outputSheet`. Never include `mlr`, `--csv`, or file paths.
- The command is tokenized in-process (single and double quotes respected, `\` escapes) and
  passed as an argv array, never through a shell, so DSL expressions such as `filter '$age > 30'`
  and `then` chains are safe.
- Inputs are appended in order. To place an input mid-command, use a `{{sheetName}}` placeholder
  (must name one of `inputSheets`, ignoring case); inputs without a placeholder are still
  appended. Join verbs need this, because Miller's `-f` names the left file:

  ```yaml
  inputSheets: ["accounts", "contacts"]      # accounts = left (-f), contacts = streamed right
  command: "join -j AccountId -f {{accounts}}"
  ```
- Miller transforms the whole sheet or fails (no per-row errors); a failure shows Miller's stderr.
- Useful verbs: `sort -f Name` / `-nr Amount`, `filter '...'`, `cut -f A,B`, `rename Old,New`,
  `head -n 1 -g Key` (deduplicate by key), `uniq -g Key`, `join`, `nest`, `put '$C = $A . $B'`.

## table

```yaml
- name: "Index Employees"
  type: "table"
  inputSheet: "employees"
  columns:
    - { source: "First Name", name: "first_name" }   # rename
    - { source: "Salary", type: "INTEGER" }          # typed column
```

- Loads the sheet into a SQLite table as a **side effect**: no output sheet, no CSV.
- The table name is the **sheet name lowercased**. Columns are the sheet's field names, all
  `TEXT` unless listed in `columns` with a `type` (`TEXT`, `INTEGER`, `REAL`, `NUMERIC`). Give
  numeric columns a numeric type so comparisons and `ORDER BY` work numerically.
- `columns[].source` must be a field of the sheet; renames that collide (ignoring case) fail.
- A renamed column is renamed for every later consumer of that sheet: `sql`, and also `merge`
  and `lookup`/`lookupAll` on that sheet.
- Blank cells are stored as `''` (empty text), not `NULL`, even in numeric columns.
- A CSV-backed input is streamed from disk, so files larger than memory work; later `merge` and
  lookups on that sheet use SQLite instead of memory.
- Producing the same sheet again (any action writing that sheet name) drops its table until a
  `table` action recreates it.
- The database is `.sfdata-cache/work.sqlite` next to the config, kept after the run for
  inspection (its path is printed). Re-running a `table` action replaces that table. With
  `cleanOutputFolderBeforeExecution`, the tables of the `table` actions being run are dropped
  first.

## sql

```yaml
- name: "Headcount And Pay By Department"
  type: "sql"
  inputSheets: ["employees"]
  outputSheet: "department-summary"
  query: >
    SELECT "Department", COUNT(*) AS "Headcount", SUM("Salary") AS "TotalSalary"
    FROM employees
    WHERE "Salary" <> ''
    GROUP BY "Department"
    ORDER BY "TotalSalary" DESC
```

- Read-only: the query must start with `SELECT` or `WITH`. SQLite dialect.
- Every sheet in `inputSheets` needs a `table` action that runs **in the same run** (with
  `--fromTask`, start at or before the `table` actions).
- Reference tables by sheet name and columns by their (possibly renamed) names. Quote names with
  spaces, hyphens, or reserved words: `FROM "contacts-ready"`, `"First Name"`.
- Handle blanks explicitly: `NULLIF("Salary", '')`, `WHERE "Salary" <> ''`.
- Result columns become the output sheet; every value is text and `NULL` becomes `''`.
