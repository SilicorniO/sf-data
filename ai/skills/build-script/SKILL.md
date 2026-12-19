---
name: build-script
description: Author or edit the shared sf-data script module (scripts.js) that holds transform and check functions. Use when asked to write, build, or fix a transform function, a check function, scripts.js, or a --scriptFile module for an sf-data pipeline.
---

# Build an sf-data script module (`scripts.js`)

Follow the rules in [AI_GUIDE.md](../../AI_GUIDE.md) (always read it first). The full contract
is in [scripts.md](../../ai-guide/scripts.md): read it before writing. Ready-made functions
(lookups, filtering, date and value conversion, validation) are in
[recipes.md](../../ai-guide/recipes.md). A starter is in [templates/scripts.js](templates/scripts.js).
The companion **build-config** skill authors the `conf.yaml` these functions serve.

## Essentials

- One CommonJS file exporting an object keyed by the exact `transform`/`check` action names.
- Values are `function (...) { ... }` expressions (no arrow or `async`), helpers inside each
  function, and any `// >>> action:` markers kept (new functions wrapped in their own pair).
- Transform: `function (row, { lookup, lookupAll })` returns the row object or `null`.
- Check: `function (sheets, { lookup, lookupAll })` returns a boolean; rows in
  `sheets[name].data` are arrays.

## After writing

1. Every `transform`/`check` action has a matching key; every transform returns `row` or `null`
   on every path; every check returns a boolean.
2. Syntax check: `node -e "require('./scripts.js')"`.
3. **`sfdata` mode:** run with `-s scripts.js --toTask "<the transform>"` and inspect its output
   CSV before any write action ([running.md](../../ai-guide/running.md)).
   **`sfdataui` mode:** don't run anything; ask the user to reload the sf-data page and click **Run**.
4. Row errors are in `<action>-errors.csv`; see [troubleshooting.md](../../ai-guide/troubleshooting.md).
