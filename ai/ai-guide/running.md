# Running pipelines: inputs, outputs, CLI, UI

Part of the sf-data AI guide ([index](../AI_GUIDE.md)). Before running anything, apply the mode
rule and the approval-before-writes rule in the index.

## Commands

```bash
# Project created by init
sfdata -c conf.yaml -s scripts.js -i input -o output

# Dry run up to (and including) the last action before the first write
sfdata -c conf.yaml -s scripts.js -i input -o output --toTask "Resolve Contact Accounts"

# Re-run from a failed action onward, reusing earlier outputs from output/
sfdata -c conf.yaml -s scripts.js -i input -o output --fromTask "Insert Contacts"

# Inside the sf-data source repository (after npm install && npm run build)
node dist/Index.js -c examples/02-insert-contacts/conf.yaml \
  -s examples/02-insert-contacts/scripts.js \
  -v examples/02-insert-contacts/contacts.csv -o output

# Same, from TypeScript without building
npx ts-node src/Index.ts -c <conf.yaml> -s <scripts.js> -v <data.csv> -o output
```

| Flag | Alias | Required | Default | Meaning |
|---|---|---|---|---|
| `--confFile <path>` | `-c` | **yes** | — | YAML config |
| `--csvFiles <paths...>` | `-v` | no | — | One or more CSV inputs |
| `--excelFile <path>` | `-e` | no | — | One Excel workbook |
| `--inputFolder <path>` | `-i` | no | — | Folder scanned (non-recursively) for CSV and Excel |
| `--scriptFile <path>` | `-s` | if a transform or check exists | — | Shared script module |
| `--outputFolder <path>` | `-o` | no | `./` | Output CSV folder (created if missing) |
| `--fromTask <name\|n>` | — | no | first action | Start action (name ignoring case, or 1-based index) |
| `--toTask <name\|n>` | — | no | last action | End action, inclusive |
| `--version` | `-V` | no | — | Print the version (`-v` is `--csvFiles`) |

Relative paths resolve against the current working directory. Other modes: `sfdata init`
scaffolds the **current** folder; `sfdataui init [folder]` scaffolds the given folder, creating
it if needed (both only create missing files). `sfdata --ui` and `sfdataui` start the browser
UI, which is for humans only: never start it or call it.

## Phases, logs, and exit codes

The log shows six phases: `[1/6]` load and validate the YAML, `[2/6]` prepare the output folder,
`[3/6]` index inputs, `[4/6]` field mappings and Salesforce authentication (only if a Salesforce
action is in range), `[5/6]` precheck scripts and `mlr`, then run each action
(`[i/n] TYPE "name" — started/completed`), `[6/6]` flush remaining sheets.

Exit code 1 on any failure, including row errors in an action without `continueOnError`.
Accepted row errors (`continueOnError: true`) exit 0 with a warning. Sheets produced before a
failure are already on disk. Error handling details: [troubleshooting.md](troubleshooting.md).

## Inputs

- **Sheet name** = CSV file name without extension, or the Excel worksheet name. Two inputs with
  the same sheet name (ignoring case) are rejected.
- **CSV:** read as UTF-8, delimiter auto-detected (comma, semicolon, tab…), first row is the
  header, empty lines skipped, quoted fields may contain delimiters and newlines. Ask users to
  save from Excel as "CSV UTF-8" to keep accents.
- **Excel:** the first row is the header. Cells are **raw values**: dates arrive as serial
  numbers (e.g. `46009`), numbers lose their formatting, formulas give their cached value,
  booleans become `true`/`false`. Reading stops at the **first fully blank row**. A worksheet
  without data rows loads as an empty sheet.
- Inputs load when an action first needs them and are released after their last use; an
  untouched input is not copied to the output folder.

## Outputs

- Each produced sheet is written as `<sheetName>.csv` (UTF-8, comma-separated, LF, header first)
  as soon as its action finishes, replacing any file with that name.
- Error sheets are written only when an error occurs: `<action name>-errors.csv` unless
  `errorSheet` is set.
- `cleanOutputFolderBeforeExecution` deletes only the output/error CSVs (and `table` tables) of
  the actions in the selected range; other files are kept. `deleteErrorFilesBeforeExecution`
  is scoped the same way and deletes only their error CSVs. Neither deletes an input file.
- **Keep the output folder separate from the input folder**, or produced CSVs become inputs on
  the next run.
- `.sfdata-cache/work.sqlite` next to the config holds SQLite tables; it is safe to delete.
- `.env` is read from the current working directory.

## Partial runs

With `--fromTask`, earlier actions are skipped and their sheets are not recomputed. Every CSV
already in the output folder (except `*-errors.csv`) whose name is not an input sheet is loaded
as a sheet instead, so later actions and lookups read the previous run's results. Make sure the
earlier run produced them. A `sql` action also needs its `table` actions inside the range.

## sfdataui mode details

- The UI always runs with `--inputFolder input --outputFolder output`, plus `--scriptFile
  scripts.js` when a transform or check exists, so sheet names come from the files in `input/`.
- `sfdataui` accepts only `[folder]`, `--port`, `--no-open`, `--version`, `--help`, and
  `init [folder]`; it has no pipeline options.
- The UI confirms writes to production orgs; the CLI does not. UI runs against a sandbox, or
  with only `get` and offline actions, start without a confirmation dialog.

## What the UI does to your files

When the human clicks **Save** or **Run** in the UI:

- `conf.yaml` is **rewritten** from its forms: comments are dropped, keys are reordered (`name`,
  `appConfiguration`, `sheets`, `actions`; in each action `type`, `name`, common fields, type
  fields), and default values are omitted. Keep important notes out of YAML comments.
- `scripts.js` is rewritten with `// >>> action:` markers, rebuilding each function from its
  editor (what survives: [scripts.md](scripts.md)).
- When the page opens it loads `conf.yaml` and `scripts.js` from the folder, taking precedence
  over its autosaved draft. That is why the human must reload the page after you edit.
