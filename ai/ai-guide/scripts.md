# scripts.js: transform and check functions

Part of the sf-data AI guide ([index](../AI_GUIDE.md)). Ready-made functions are in
[recipes.md](recipes.md).

## Module contract

- **One shared CommonJS file** for the whole config, passed with `--scriptFile` / `-s` (resolved
  against the current working directory). It exports an object **keyed by action name**:

  ```js
  module.exports = {
    'Resolve Contact Accounts': function (row, context) { /* transform */ return row; },
    'Enough Employees': function (sheets, context) { /* check */ return true; },
  };
  ```

- Each key **exactly equals** a `transform` or `check` action `name`.
- The file is loaded once and validated before any action runs: a missing key or a non-function
  value fails preflight and nothing runs. `--scriptFile` is required as soon as the config has
  any `transform` or `check`, even outside the `--fromTask`/`--toTask` range.
- Functions run synchronously as trusted Node.js code: no `await`, no network calls.
- Quick syntax check: `node -e "require('./scripts.js')"`.

## Writing the file so it survives the UI

The user may open the project in the browser UI and save, which rebuilds the file from one
editor per action. Follow these rules so nothing is lost:

- **Use `function (...) { ... }` values only** (named or anonymous). Arrow functions and
  `async function`s run in the CLI, but a UI save replaces them with
  `function (row) { return row; }`: a transform silently stops transforming, and a check fails
  because it no longer returns a boolean.
- **Markers.** A UI-saved file wraps each function in comment markers:

  ```js
  module.exports = {
    // >>> action: Resolve Accounts
      "Resolve Accounts": function (row, { lookup }) {
        return row;
      },
    // <<< action: Resolve Accounts
  };
  ```

  If the file contains any `// >>> action:` line, the UI reads **only** functions between
  markers. Keep every existing pair, wrap each new function in its own pair with the exact
  action name, and rename the markers together with the key. A file without markers is matched
  by key and needs none.
- **No module-level code.** Top-level `const`/`require` run in the CLI but are dropped on a UI
  save. Put helpers inside each function, or `require('./helpers')` inside the function body
  with the helper file next to `scripts.js`.

## Transform functions — `function (row, context)` returns the row or `null`

- `row` is a mutable object `{ [field]: string }`: every value is a string, keyed by the mapped
  field names (exact case). Mutate it or return a new object.
- Return the row to keep it; return **`null` to drop it**. Any other return (a non-object, an
  array, or `undefined` from a missing `return`) is a row error.
- Returned values are converted with `String(value)`; `null`/`undefined` become `""`.
- Output columns are the union of returned keys in first-seen order; a row missing a column gets
  `""`. `delete row.Temp` drops a column only if no row keeps it. If every row is dropped, the
  output keeps the input headers with zero rows.
- A thrown error is a **row error**: the row (as mutated so far) goes to the error sheet with
  `_ErrorMessage`, the other rows continue, and the pipeline stops after the action unless
  `continueOnError: true`. Put the offending value in the message.
- Delete helper keys before returning when the next write action has no explicit `fields`.

```js
module.exports = {
  'Resolve Contact Accounts': function (row, { lookup }) {
    const account = lookup('Accounts', 'Name', row.AccountId);
    if (!account) throw new Error(`Account "${row.AccountId}" was not found.`);
    row.AccountId = account.Id;   // replace the name with the real Salesforce Id
    return row;
  },
};
```

## Lookups (transforms and checks)

- `context.lookup(sheetName, matchField, value)` returns the first row whose `matchField` equals
  `value`, or `undefined`. `context.lookupAll(...)` returns every match.
- Comparison is exact: case-sensitive, no trimming. Normalize the value you pass
  (`row.Name.trim()`).
- Rows are **objects** keyed by field name, and they are copies.
- `sheetName` ignores case and can be an input file, a sheet produced earlier in the run, or a
  CSV left in `output/` by a previous run. An unknown sheet, or a `matchField` the sheet does not
  have, throws, so **every** row becomes a row error.
- Lookups are indexed, so they are fine on large sheets.

## Check functions — `function (sheets, context)` returns a boolean

**A different shape from transforms.**

- `sheets` is keyed by the action's `inputSheets` (as written in the YAML). Each value is a
  `DataSheet`: `{ name: string, fieldNames: string[], data: string[][] }`. Rows in `data` are
  **arrays**; find a column with `sheet.fieldNames.indexOf('Department')`.
- `context` has the same `lookup`/`lookupAll` (returning objects).
- Return `true` or `false`. `false` writes a one-row error sheet (`Check "<name>" failed.`) and
  stops the pipeline unless `continueOnError: true`. A non-boolean return or a thrown error is
  **fatal**, regardless of `continueOnError`. `console.log` the offending rows before returning
  `false` so the log explains why.

```js
module.exports = {
  'Enough Employees': function (sheets) {
    return sheets['employees'].data.length > 3;
  },
  'No Placeholder Departments': function (sheets) {
    const sheet = sheets['employees'];
    const column = sheet.fieldNames.indexOf('Department');
    if (column < 0) return true;                   // column absent -> nothing to check
    return sheet.data.every(row => row[column] !== 'XXXX');
  },
};
```
