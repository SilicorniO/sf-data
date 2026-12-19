---
name: build-config
description: Author or edit an sf-data pipeline configuration (conf.yaml). Use when asked to create, build, generate, or scaffold a sf-data config / conf.yaml / pipeline, or to add/modify an action (get, insert, update, upsert, delete, transform, merge, check, miller, table, sql).
---

# Build an sf-data `conf.yaml`

Follow the rules in [AI_GUIDE.md](../../AI_GUIDE.md) (always read it first: mode, workflow,
rules that bite). This skill adds the interview and the steps; the details live in the guide's
topic files, read only the ones you need:

- [config.md](../../ai-guide/config.md): root keys, `appConfiguration`, `sheets`, keys of every action type, name matching.
- [salesforce-actions.md](../../ai-guide/salesforce-actions.md): `get`/write behavior, `processingType`, value formats, auth.
- [local-actions.md](../../ai-guide/local-actions.md): `merge`, `check`, `miller`, `table`, `sql`.
- [recipes.md](../../ai-guide/recipes.md): ready-made pipelines for common jobs.

`transform` and `check` actions also need functions in `scripts.js`: use the **build-script**
skill. A starter config is in [templates/conf.yaml](templates/conf.yaml).

## Interview the user (in this order)

1. **Inputs.** Which CSV/Excel files? Read their real headers (exact case). Do any columns need
   renaming to API names (`sheets` mapping)? If `conf.yaml` exists, edit it in place.
2. **Ordered actions.** What must happen, in order? Check [recipes.md](../../ai-guide/recipes.md)
   for a matching pattern.
3. **Per action.** Object and field API names, the key for updates (`Id` or external id), and
   the exact `fields` to send.
4. **Processing.** `api`, `bulk`, or `auto` (volume, blank-cell and relationship-field effects).
5. **Errors.** Should row errors stop the pipeline (`continueOnError`)?

## After writing

1. Check each action against [config.md](../../ai-guide/config.md) and the index checklist.
2. Every `transform`/`check` has a function keyed by its exact name in `scripts.js`.
3. **`sfdata` mode:** dry-run with `--toTask "<last action before the first write>"`, inspect
   `output/`, get the user's approval for the target org, then run the rest with `--fromTask`
   ([running.md](../../ai-guide/running.md)).
   **`sfdataui` mode:** don't run anything; ask the user to reload the sf-data page, review, and
   click **Run**.
4. On failure, look the message up in [troubleshooting.md](../../ai-guide/troubleshooting.md).
