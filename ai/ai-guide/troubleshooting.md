# Errors and troubleshooting

Part of the sf-data AI guide ([index](../AI_GUIDE.md)). Start with the log line that says
`FAILED` or `PRECHECK FAILED`, then open the `*-errors.csv` files in the output folder (the
`_ErrorMessage` column explains each row).

## What happens on an error

| Kind | Examples | Effect | Files | Exit |
|---|---|---|---|---|
| Config / preflight | YAML schema error, missing `--scriptFile`, missing script key, `mlr` not found, unknown `--fromTask` | `FAILED` in phase 1 or `PRECHECK FAILED`; **no action runs** | none | 1 |
| Row error | Salesforce rejects a record, transform throws, blank `Id` on update, check returns `false` | The action finishes the other rows; the pipeline stops after it unless `continueOnError: true` | `<action>-errors.csv`: failed rows + `_ErrorMessage` (all rows with `errorRows: all`) | 1, or 0 with `continueOnError` |
| Fatal action error | Authentication, invalid SOQL, missing input sheet or column, duplicate merge id, Miller/SQL failure, check throws | The pipeline stops immediately, regardless of `continueOnError` | one-row `<action>-errors.csv` with `_ErrorMessage` | 1 |

Sheets produced before the failure are already written. After fixing, re-run from the failed
action with `--fromTask` ([running.md](running.md)). For a failed insert, re-run only the failed
rows (or use `upsert`), because the successful rows were already created.

## Messages and fixes

| Message (excerpt) | Cause | Fix |
|---|---|---|
| `Error parsing configuration: actions.2.fields: INSERT fields must not contain Id` (any `path: message`) | Schema violation at that path (0-based action index) | Fix that key; for a vague `Invalid input` on an action, check `type` and that every key is valid for it ([config.md](config.md)) |
| `apiVersion: Invalid input: expected string, received number` | Unquoted `apiVersion` | Quote it: `"63.0"` |
| `requires a shared script; pass it with --scriptFile` | Config has a transform/check, no `-s` | Pass `-s scripts.js` |
| `does not export a function for action "X"` | Key missing or misspelled in `scripts.js` | Make the key equal the action name exactly |
| `Unable to load ... script file` | Syntax error or failing `require` | `node -e "require('./scripts.js')"` shows the error |
| `Input DataSheet "x" was not found` | Sheet name typo, missing input, or produced by a later/skipped action | Compare with input file names and earlier `outputSheet`s; for `--fromTask`, check `output/` |
| `Duplicate input sheet names differ only by case` | Two inputs give the same sheet name | Rename or remove one file |
| `Input sheet "x" is missing required fields: A, B` | `fields` lists columns not in the sheet (exact case) | Fix `fields`, the `sheets` mapping, or the transform |
| `Input sheet "x" is missing required field: Id` | update/delete input has no `Id` column | Resolve `Id` with `get` + `lookup` |
| `UPDATE rows require a non-empty Id` / `UPSERT rows require a non-empty <field>` | Blank key on some rows | Fix those rows, or drop them with `return null` |
| `Field "X" was not found in sheet "Y"` | Lookup match field wrong (case) | Use the exact header of sheet `Y` |
| `Transform function must return a row object or null` | Missing `return` or non-object result | Return `row` or `null` on every path |
| `Check function ... must return a boolean` | Non-boolean result, often after a UI save replaced an arrow function | Return `true`/`false`; use `function` expressions ([scripts.md](scripts.md)) |
| `Check "X" failed.` | The check returned `false` | Inspect the data; fix the input or the check |
| `has a duplicate <idField> value` | `merge` key not unique | Deduplicate first (`miller` `head -n 1 -g Key`, or `sql` `GROUP BY`) |
| `needs a table for "x"` | `sql` input has no `table` action in this run | Add the `table` action and include it in the range |
| `no such table` / `no such column` (SQLite) | Unquoted name with spaces/hyphens, or a renamed column | Quote identifiers; use renamed names ([local-actions.md](local-actions.md)) |
| `Miller (mlr) is required` / `Miller command failed` | `mlr` missing, or a bad verb chain | Install Miller; fix the verbs (stderr is shown) |
| `Cannot deserialize instance of date` / `INVALID_TYPE_ON_FIELD_IN_RECORD` / `Invalid number` | Value not in Salesforce format | Convert in a transform ([recipes.md](recipes.md)) |
| `INVALID_FIELD` / `No such column 'X' on entity` | Wrong API name, or helper columns sent because `fields` is omitted | Fix the name; list `fields` explicitly |
| `REQUIRED_FIELD_MISSING` | A required field was not sent | Add it to the data and to `fields` |
| `INVALID_CROSS_REFERENCE_KEY` / `MALFORMED_ID` | A lookup field holds a name or a wrong Id | Resolve names to Ids with `get` + `lookup` |
| `DUPLICATE_VALUE` / `DUPLICATES_DETECTED` | Unique field or duplicate rule | Use `upsert`, or skip existing records ([recipes.md](recipes.md)) |
| `job exceeded the maximum wait time` | Bulk job slower than `bulkApiMaxWaitSec` | Increase `bulkApiMaxWaitSec` |
| `SF_INSTANCE_URL is required when using SF_ACCESS_TOKEN` / `... must be provided together` | Incomplete credentials | Complete or remove the group ([salesforce-actions.md](salesforce-actions.md)) |
| `INVALID_SESSION_ID` / `Session expired` | Token expired | Refresh the token, or `sf org login web` again |
| `Refusing to delete ... because it is an input or configuration file` | Output folder overlaps inputs with cleanup on | Use a separate output folder |
| `Unknown fromTask "x". Available actions: ...` | Wrong action name or index | Use one of the listed names |
