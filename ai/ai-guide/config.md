# conf.yaml reference

Part of the sf-data AI guide ([index](../AI_GUIDE.md)). Behavior of the Salesforce actions is
in [salesforce-actions.md](salesforce-actions.md), of the local actions in
[local-actions.md](local-actions.md), and the script functions in [scripts.md](scripts.md).

## Root keys

Unknown keys are rejected at every level. Only `appConfiguration` and `actions` carry required
content. The script file is **not** referenced in the YAML; it is passed with `--scriptFile`.

```yaml
name: "Contacts import"     # optional display name (single line, max 200 chars); no runtime effect
appConfiguration: { ... }   # global settings
sheets: [ ... ]             # optional header -> Salesforce API-name mappings
actions: [ ... ]            # ordered pipeline steps
```

## appConfiguration (all optional, defaults shown)

```yaml
appConfiguration:
  processingType: "api"                   # "api" (sync) | "bulk" (Bulk API v2) | "auto" (per action by row count)
  autoBulkThreshold: 10000                # auto: >= this many records -> bulk, else api
  apiVersion: "58.0"                      # examples use "63.0"; MUST be quoted (a number is rejected)
  queryApiBatchSize: 2000                 # 200..2000, synchronous Query page size
  bulkApiMaxWaitSec: null                 # bulk job timeout (runtime default 300)
  bulkApiPollIntervalSec: null            # bulk poll interval (runtime default 5)
  cleanOutputFolderBeforeExecution: false # delete the output/error CSVs and tables of the actions being run
  deleteErrorFilesBeforeExecution: false  # delete the error CSVs of the actions being run
  # theme: "dark"                         # UI only: "light" | "dark"; omitted (default) follows the OS
```

How to choose `processingType` is explained in [salesforce-actions.md](salesforce-actions.md).

## sheets — rename input columns to API names (optional)

Applies to sheets loaded from disk (input files, and CSVs reused from the output folder in
partial runs). `apiName` defaults to `name`. Sheet names are case-insensitive and must be
unique. After the rename, actions and scripts see only the new names.

```yaml
sheets:
  - name: "contacts"          # CSV file name without extension, or Excel worksheet name
    fields:
      - name: "Account"       # header in the file (exact)
        apiName: "AccountId"  # name used from here on
```

## actions

Actions run **sequentially in listed order**. A sheet produced by one action (`outputSheet`)
is consumed by a later action (`inputSheet`/`inputSheets`). Action names must be unique
(ignoring case). An action's `errorSheet` must differ from its own input and output sheets.

**Common fields on every action:**

| Field | Default | Meaning |
|---|---|---|
| `name` | (required) | Unique logical name. No `/ \ ..` or control characters. Also the key of its function in `scripts.js` for `transform`/`check`. |
| `type` | (required) | `get`/`insert`/`update`/`upsert`/`delete`/`transform`/`merge`/`check`/`miller`/`table`/`sql` |
| `waitBeforeSeconds` | `0` | Delay before running this action |
| `continueOnError` | `false` | If `true`, row errors don't stop the pipeline (fatal errors always do) |
| `errorSheet` | `<name>-errors` | Sheet/CSV for failed rows (adds `_ErrorMessage`) |
| `errorRows` | `errors` | `errors` = only failed rows; `all` = every row |

**Per-type keys:**

```yaml
# GET — SOQL into a sheet (no input); replaces the sheet if it exists
- name: "Get Accounts"
  type: "get"
  outputSheet: "Accounts"               # required
  query: "SELECT Id, Name FROM Account" # required

# INSERT
- name: "Insert Contacts"
  type: "insert"
  object: "Contact"                     # required (SF object API name)
  inputSheet: "contacts-ready"          # required
  outputSheet: "Inserted IDs"           # optional; columns _InputRow,Id
  fields: ["FirstName","LastName","Email","AccountId"]  # optional; must NOT include Id

# UPDATE — by Id; no outputSheet
- name: "Update Opps"
  type: "update"
  object: "Opportunity"
  inputSheet: "opps"
  fields: ["Id","StageName","Amount"]   # optional; if given MUST include Id

# UPSERT — by external id; no outputSheet
- name: "Upsert Products"
  type: "upsert"
  object: "Product2"
  inputSheet: "products"
  externalIdField: "External_Id__c"     # required
  fields: ["External_Id__c","Name"]     # optional; if given MUST include externalIdField

# DELETE — sends only the Id column; no fields / outputSheet
- name: "Delete Old"
  type: "delete"
  object: "Account"
  inputSheet: "to-delete"

# TRANSFORM — JS function per row, from scripts.js (key = action name)
- name: "Resolve Accounts"
  type: "transform"
  inputSheet: "contacts"                # required
  outputSheet: "contacts-ready"         # required

# MERGE — join two sheets on a key (local)
- name: "Merge Data"
  type: "merge"
  primarySheet: "base"                  # non-empty primary cells win
  secondarySheet: "extra"               # must differ from primarySheet
  outputSheet: "merged"
  idField: "Id"

# CHECK — JS assertion over sheets, from scripts.js (local)
- name: "Enough Employees"
  type: "check"
  inputSheets: ["employees"]

# MILLER — Miller (mlr) verb chain over sheets (local)
- name: "Sort Employees"
  type: "miller"
  inputSheets: ["employees"]            # one or more
  outputSheet: "employees-sorted"
  command: "sort -nr Salary"            # verb chain only; {{sheetName}} places an input

# TABLE — load a sheet into SQLite (local; no output sheet)
- name: "Index Employees"
  type: "table"
  inputSheet: "employees"
  columns:                              # optional; only fields to rename or type
    - { source: "First Name", name: "first_name" }
    - { source: "Salary", type: "INTEGER" }          # TEXT (default) | INTEGER | REAL | NUMERIC

# SQL — read-only query over tables into a sheet (local)
- name: "Headcount By Department"
  type: "sql"
  inputSheets: ["employees"]            # each needs an earlier table action
  outputSheet: "department-summary"
  query: 'SELECT "Department", COUNT(*) AS "Headcount" FROM employees GROUP BY "Department"'
```

## Name matching

| What | Matching |
|---|---|
| Action names; sheet names (`inputSheet`, `outputSheet`, `inputSheets`, `primarySheet`, `secondarySheet`, the `lookup` sheet argument, `{{placeholders}}`) | Ignore case. The spelling used when a sheet is first created becomes its output file name. |
| `--fromTask` / `--toTask` | Ignore case, or a 1-based index |
| Field names in `fields`, `idField`, `externalIdField`, `sheets[].fields[].name`, lookup match fields, `row` keys, `fieldNames.indexOf(...)` | **Exact, case-sensitive.** `email` does not match `Email`. |
| Keys in `scripts.js` | Exactly the action `name` |
| `merge` output columns | Secondary columns merge into primary ones ignoring case; `idField` must match exactly in both sheets |
| SQL table and column names | Ignore case (SQLite) |
