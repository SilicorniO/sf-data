# Salesforce actions: get, insert, update, upsert, delete

Part of the sf-data AI guide ([index](../AI_GUIDE.md)). The YAML keys of each action are in
[config.md](config.md).

## Choosing processingType

- `api`: synchronous REST (Query API and sObject Collections). Good for small and medium loads
  and immediate per-row results.
- `bulk`: Bulk API v2. Good for large volumes (tens of thousands of rows and up).
- `auto`: each action decides by row count (`autoBulkThreshold`, default 10000). Writes use
  their input row count. `get` first runs `SELECT COUNT()` with the same `WHERE`; queries with
  `LIMIT`, `OFFSET`, `GROUP BY`, or aggregate functions skip the count and use `api`.

`api` and `bulk` behave differently for blank cells on updates and for relationship columns in
`get` (below), so choose deliberately.

## get

- Output columns come from the first returned record. A query with no results produces an empty
  sheet whose headers come from the SELECT list.
- Write field names in the SOQL with their exact API casing (`Name`, not `name`) so the headers
  that later actions and lookups match on are predictable.
- **Relationship fields differ by mode.** `SELECT Id, Account.Name FROM Contact`:
  - `api`: one column named `Account` holding JSON (`{"attributes":{...},"Name":"Acme"}`);
    parent-to-child subqueries also become a JSON column.
  - `bulk`: a flat column named `Account.Name` (Bulk does not support subqueries).
  To stay mode-independent, select the Id field (`AccountId`) and resolve names with a second
  `get` + `lookup`, or parse the JSON in a transform ([recipes.md](recipes.md)).
- `api` pages use `queryApiBatchSize` (Salesforce may return fewer); `bulk` downloads pages of
  up to 50,000 rows. If Bulk rejects compound fields (e.g. `BillingAddress`), `get` logs a
  warning and retries with `api` automatically.

## insert, update, upsert, delete

- **Which columns are sent.** With `fields`, only those columns; each must exist in the input
  sheet with the exact name, or the action fails. Without `fields`, **every** input column is
  sent, including helper columns a transform added, which Salesforce rejects as unknown fields.
  Prefer an explicit `fields` list.
- **Blank cells.** In `api` mode an empty cell is sent as `null`: on `update`/`upsert` it
  **clears** the field. In `bulk` mode an empty value is ignored on update (the field keeps its
  value); send the literal `#N/A` to clear a field with Bulk. List in `fields` only the columns
  you mean to change, and make sure they are populated.
- **Partial success.** `api` sends batches of 200 records with `allOrNone: false`; Bulk processes
  rows independently. Failed rows go to the error sheet (all input columns + `_ErrorMessage`);
  successful rows are not rolled back. Re-running the same insert creates duplicates: re-run
  only the failed rows or use `upsert`.
- **Local validation.** `update`/`delete` rows with a blank `Id`, and `upsert` rows with a blank
  external id, become row errors without being sent. An input sheet without the `Id` /
  external-id column is a fatal error.
- **Empty input sheet**: nothing is sent and there is no error; an insert with `outputSheet`
  still writes an empty `_InputRow,Id` sheet.
- **Insert `outputSheet`**: columns `_InputRow,Id` for successful rows only; `_InputRow` is the
  1-based data-row number in the insert's input sheet. To link child records to new parents,
  re-query the parents with a `get` ([recipes.md](recipes.md)) instead of relying on positions.
- `delete` sends only the `Id` column. `update` and `upsert` have no `outputSheet`.

## Value formats

Salesforce rejects values that are not in its format. Convert them in a transform
([recipes.md](recipes.md)):

| Type | Format |
|---|---|
| Date | `2026-12-18` |
| Datetime | ISO 8601, `2026-12-18T10:00:00Z` |
| Boolean | `true` / `false` |
| Number, currency, percent | plain digits, `.` as decimal point, no thousands separators or symbols |
| Multi-select picklist | values joined with `;` |
| Lookup / master-detail | 15- or 18-character record Id (never a name) |

Excel inputs give dates as serial numbers (e.g. `46009`), which must be converted.

## Authentication

Performed only when the selected range contains a `get`/`insert`/`update`/`upsert`/`delete`
action. Precedence: **bearer token → client credentials → Salesforce CLI**.

- **Bearer:** `SF_ACCESS_TOKEN` + `SF_INSTANCE_URL`.
- **Client credentials:** `SF_CLIENT_ID` + `SF_CLIENT_SECRET` + `SF_INSTANCE_URL`.
- **Salesforce CLI fallback:** when none are set, the `sf` CLI default org is used
  (`sf org login web --alias my-org`, then `sf config set target-org=my-org`).

Variables can be exported in the shell or placed in a `.env` file in the working directory.
Setting only part of a group (e.g. `SF_INSTANCE_URL` alone) is an error, not a fallback. The log
line `Connected to: <host>` shows the org used. Never print, copy, or commit tokens or secrets.
Pipelines with only local actions need no credentials.
