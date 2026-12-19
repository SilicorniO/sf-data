# sf-data — AI Guide (start here)

`sf-data` runs an **ordered pipeline** of actions between CSV/Excel sheets and Salesforce,
defined by one YAML file (`conf.yaml`) and, when needed, one JavaScript module (`scripts.js`).
This index holds the rules you must always follow. **Open only the topic files your task
needs** (table below); each one is self-contained.

**Layouts.** In a project created by `sfdata init` / `sfdataui init`, this file sits next to
`conf.yaml`, `scripts.js`, `input/`, `output/`, `ai-guide/`, and `skills/`, and these files are
the authority. In the sf-data source repository this file is `ai/AI_GUIDE.md`, the schema
`src/schema/ExecConfSchema.ts` and the runnable `examples/01..10/` are the source of truth, and
you run `node dist/Index.js` (after `npm run build`) instead of `sfdata`. Ignore `input/*.yaml`
files: that is a deprecated, rejected format.

## Which files to read

| Task | Read |
|---|---|
| Create or edit `conf.yaml` | [ai-guide/config.md](ai-guide/config.md) |
| …with `get`, `insert`, `update`, `upsert`, `delete`; Salesforce value formats; authentication | also [ai-guide/salesforce-actions.md](ai-guide/salesforce-actions.md) |
| …with `merge`, `check`, `miller`, `table`, `sql` | also [ai-guide/local-actions.md](ai-guide/local-actions.md) |
| Write or fix `scripts.js` (transform and check functions) | [ai-guide/scripts.md](ai-guide/scripts.md) |
| Run a pipeline; inputs, outputs, partial runs, CLI flags, what the UI does to your files | [ai-guide/running.md](ai-guide/running.md) |
| A common job: minimal project, parent–child insert, update by key, skip existing, upsert, delete by query, validation gate, SQL join, date/format conversion | [ai-guide/recipes.md](ai-guide/recipes.md) |
| A run failed, or an `*-errors.csv` exists | [ai-guide/troubleshooting.md](ai-guide/troubleshooting.md) |

## May you run pipelines? Decide first

There are two executables, built from the same code and reading the same files:

- **`sfdata` mode** (default): you may run pipelines from the shell, with the approval rule
  in step 6 below.
- **`sfdataui` mode**: use it when the user says they use `sfdataui`, or when `sfdata
  --version` fails and you are not inside the sf-data source repository. In this mode:
  - Only create or edit `conf.yaml` and `scripts.js` (and input files the user asks for).
  - **Never run a pipeline** in any way: do not start `sfdataui`, do not call its local HTTP
    endpoints (e.g. `127.0.0.1:3111`), do not look for its access token, and do not use
    `node`, `npx`, or another copy of sf-data.
  - Hand over: ask the human to **reload the sf-data page** (otherwise the page overwrites
    your edits with its previous state), review, and click **Run** — first with **To** set to
    the last action before the first write, then the rest. If the UI is not running, ask them
    to start `sfdataui` in the project folder.
  - Reading results is fine: pasted logs and the CSVs in `output/`.

## Workflow

1. Decide the mode (above).
2. Read the **real input headers**: first line of each CSV in `input/`, first row of each
   Excel worksheet. Field names are matched exactly, case included.
3. Read the existing `conf.yaml` and `scripts.js` and modify them in place.
4. Write the files following the topic files. Every `transform`/`check` action name must equal
   its key in `scripts.js`.
5. **Dry run** (`sfdata` mode): run with `--toTask "<last action before the first write>"` and
   inspect the CSVs in `output/`. Offline actions never touch Salesforce; `get` only reads.
6. **Approval before writes:** before any range containing `insert`, `update`, `upsert`, or
   `delete`, tell the user the target org (`SF_INSTANCE_URL` from the environment/`.env`, or
   `sf org display`), the write actions, and their row counts, and wait for a clear yes. The
   CLI has no production confirmation; this check is your responsibility.
7. Run, read the log and every `*-errors.csv` (`_ErrorMessage` column), fix, and re-run the
   failed part with `--fromTask`.

```bash
sfdata -c conf.yaml -s scripts.js -i input -o output [--fromTask <name|n>] [--toTask <name|n>]
```

`-s` is required whenever the config has a `transform` or `check` action.

## Config at a glance

```yaml
name: "Contacts import"        # optional display name
appConfiguration:              # optional; defaults: processingType "api", apiVersion "58.0"
  processingType: "api"        # "api" | "bulk" | "auto"
  apiVersion: "63.0"           # MUST be quoted
sheets:                        # optional: rename input headers to API names
  - name: "contacts"
    fields: [{ name: "Account", apiName: "AccountId" }]
actions:                       # run top to bottom; an outputSheet feeds later inputSheets
  - name: "Get Accounts"
    type: "get"
    outputSheet: "Accounts"
    query: "SELECT Id, Name FROM Account"
```

| `type` | Required keys | Optional keys | Salesforce |
|---|---|---|---|
| `get` | `outputSheet`, `query` | — | reads |
| `insert` | `object`, `inputSheet` | `outputSheet` (`_InputRow,Id`), `fields` (without `Id`) | writes |
| `update` | `object`, `inputSheet` | `fields` (must include `Id`) | writes |
| `upsert` | `object`, `inputSheet`, `externalIdField` | `fields` (must include it) | writes |
| `delete` | `object`, `inputSheet` | — (sends only `Id`) | writes |
| `transform` | `inputSheet`, `outputSheet` | — (function in `scripts.js`) | no |
| `merge` | `primarySheet`, `secondarySheet`, `outputSheet`, `idField` | — | no |
| `check` | `inputSheets` | — (function in `scripts.js`) | no |
| `miller` | `inputSheets`, `outputSheet`, `command` | — (needs `mlr`) | no |
| `table` | `inputSheet` | `columns` | no |
| `sql` | `inputSheets`, `outputSheet`, `query` | — | no |

Every action also accepts `waitBeforeSeconds` (0), `continueOnError` (false), `errorSheet`
(`<name>-errors`), and `errorRows` (`errors` | `all`). Unknown keys are rejected.

## Rules that bite

- **Field names are exact and case-sensitive** (`fields`, `idField`, `externalIdField`,
  mappings, lookups, `row.X`). Sheet and action names ignore case.
- **Script values must be `function (...) { ... }`**: arrow and `async` functions are replaced
  by a do-nothing function when the user saves from the UI. Keep any `// >>> action:` /
  `// <<< action:` markers and wrap new functions in them. Put helpers inside each function.
- **Blank cells clear fields** on `update`/`upsert` in `api` mode (sent as `null`); `bulk`
  ignores blanks. List in `fields` only the columns you mean to change.
- **Always give write actions an explicit `fields` list**; without it every column is sent,
  including helper columns.
- **Writes are not transactional**: rows succeed or fail one by one. Re-running an insert
  duplicates the rows that already succeeded.
- **Values must be in Salesforce format** (dates `YYYY-MM-DD`, booleans `true`/`false`, plain
  numbers, Ids instead of names). Excel dates arrive as serial numbers.
- **`get` relationship fields differ by mode**: `Account.Name` is a JSON column `Account` in
  `api` mode and a flat `Account.Name` column in `bulk` mode.
- **SQL**: quote sheet names with spaces or hyphens (`FROM "contacts-ready"`); a `sql` action's
  `table` actions must run in the same range.
- **Output folder ≠ input folder.** Partial runs read earlier results from `output/`.
- **Saving from the UI rewrites `conf.yaml` without comments**; don't keep important notes there.

## Checklist

- [ ] Every `inputSheet` is an input file's sheet name or an earlier action's `outputSheet`.
- [ ] Field names match the real headers exactly; `fields` rules per type are honored.
- [ ] Write actions list explicit `fields`; values are in Salesforce format; no unintended blanks.
- [ ] Each `transform`/`check` has a `function` keyed by its exact name in `scripts.js`;
      transforms return `row` or `null`, checks return a boolean; markers kept.
- [ ] `miller` commands are verb chains only; `sql` queries start with `SELECT`/`WITH`.
- [ ] Inputs via `-v`/`-e`/`-i`; `-s` passed if scripts exist; output folder separate.
- [ ] Credentials available if a Salesforce action runs.
- [ ] Offline part dry-run and inspected; user approved the target org before any write.
