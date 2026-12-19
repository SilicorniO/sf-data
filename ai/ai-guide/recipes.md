# Recipes

Part of the sf-data AI guide ([index](../AI_GUIDE.md)). Each recipe starts with "Use when";
read only the one you need. Adapt names to the real headers (exact case). Script values are
`function` expressions with helpers inside them ([scripts.md](scripts.md)).

## 1. Minimal complete project

Use when: starting a project from scratch (lookup a parent Id, then insert).

```yaml
# conf.yaml — input/contacts.csv has FirstName, LastName, Email, AccountName
name: "Contacts import"
appConfiguration:
  processingType: "api"
  apiVersion: "63.0"
actions:
  - name: "Get Accounts"
    type: "get"
    outputSheet: "Accounts"
    query: "SELECT Id, Name FROM Account"
  - name: "Resolve Contact Accounts"
    type: "transform"
    inputSheet: "contacts"
    outputSheet: "contacts-ready"
  - name: "Insert Contacts"
    type: "insert"
    object: "Contact"
    inputSheet: "contacts-ready"
    outputSheet: "Inserted Contact IDs"
    fields: ["FirstName", "LastName", "Email", "AccountId"]
```

```js
// scripts.js
module.exports = {
  'Resolve Contact Accounts': function (row, { lookup }) {
    const account = lookup('Accounts', 'Name', row.AccountName.trim());
    if (!account) throw new Error(`Account "${row.AccountName}" was not found.`);
    row.AccountId = account.Id;
    delete row.AccountName;
    return row;
  },
};
```

```bash
sfdata -c conf.yaml -s scripts.js -i input -o output --toTask "Resolve Contact Accounts"   # dry run
sfdata -c conf.yaml -s scripts.js -i input -o output --fromTask "Insert Contacts"          # after approval
```

## 2. Parent–child insert

Use when: inserting parents and children in one pipeline (children need the new parent Ids).

```yaml
actions:
  - name: "Insert Accounts"
    type: "insert"
    object: "Account"
    inputSheet: "accounts"                  # Name, Industry
    fields: ["Name", "Industry"]
  - name: "Get Accounts"                    # re-query to get the new Ids by a unique key
    type: "get"
    outputSheet: "sf-accounts"
    query: "SELECT Id, Name FROM Account WHERE CreatedDate = TODAY"
  - name: "Link Contacts"
    type: "transform"
    inputSheet: "contacts"                  # FirstName, LastName, Email, AccountName
    outputSheet: "contacts-ready"
  - name: "Insert Contacts"
    type: "insert"
    object: "Contact"
    inputSheet: "contacts-ready"
    fields: ["FirstName", "LastName", "Email", "AccountId"]
```

`Link Contacts` is the function of recipe 1 reading `sf-accounts`. Prefer an external-id field
over `Name` as the key when the org has one.

## 3. Update existing records by a natural key

Use when: the file has a business key (email, code) but no Salesforce `Id`.

```yaml
actions:
  - name: "Get Contacts"
    type: "get"
    outputSheet: "sf-contacts"
    query: "SELECT Id, Email FROM Contact WHERE Email != null"
  - name: "Match Contacts"
    type: "transform"
    inputSheet: "phone-updates"             # Email, Phone
    outputSheet: "contacts-to-update"
  - name: "Update Phones"
    type: "update"
    object: "Contact"
    inputSheet: "contacts-to-update"
    fields: ["Id", "Phone"]                 # only the columns being changed
```

```js
'Match Contacts': function (row, { lookup }) {
  const contact = lookup('sf-contacts', 'Email', row.Email.trim());
  if (!contact) throw new Error(`No contact with email "${row.Email}".`);
  if (!row.Phone) return null;              // never send a blank that would clear the field
  return { Id: contact.Id, Phone: row.Phone };
},
```

If the key's case may differ between file and Salesforce, add a lowercased key column to
`sf-contacts` with a transform first and look up `row.Email.trim().toLowerCase()` against it.

## 4. Skip records that already exist

Use when: re-running an insert must not create duplicates and there is no external id.

```yaml
actions:
  - name: "Get Existing Opportunities"
    type: "get"
    outputSheet: "existing-opps"
    query: "SELECT Id, Name FROM Opportunity"
  - name: "Keep New Opportunities"
    type: "transform"
    inputSheet: "opportunities"
    outputSheet: "opps-to-insert"
  - name: "Insert Opportunities"
    type: "insert"
    object: "Opportunity"
    inputSheet: "opps-to-insert"
    fields: ["Name", "AccountId", "StageName", "CloseDate", "Amount"]
```

```js
'Keep New Opportunities': function (row, { lookup }) {
  return lookup('existing-opps', 'Name', row.Name) ? null : row;
},
```

## 5. Upsert by external id

Use when: the object has an External ID field; safe to re-run.

```yaml
actions:
  - name: "Upsert Products"
    type: "upsert"
    object: "Product2"
    inputSheet: "products"                  # must contain External_Id__c
    externalIdField: "External_Id__c"       # must be an External ID field in the org
    fields: ["External_Id__c", "Name", "ProductCode", "IsActive"]
```

## 6. Delete records selected by SOQL

Use when: deleting a set of records defined by a query.

```yaml
actions:
  - name: "Get Test Leads"
    type: "get"
    outputSheet: "leads-to-delete"
    query: "SELECT Id, Name FROM Lead WHERE LeadSource = 'Test'"
  - name: "Delete Test Leads"
    type: "delete"
    object: "Lead"
    inputSheet: "leads-to-delete"           # only Id is sent
```

Run `--toTask "Get Test Leads"` first, show the user the row count of
`output/leads-to-delete.csv`, and get approval before the delete.

## 7. Validation gate before writing

Use when: bad input must stop the pipeline before anything is written.

```yaml
actions:
  - name: "Contacts Have Emails"
    type: "check"
    inputSheets: ["contacts"]               # continueOnError defaults to false -> stops here
  - name: "Insert Contacts"
    type: "insert"
    object: "Contact"
    inputSheet: "contacts"
    fields: ["FirstName", "LastName", "Email"]
```

```js
'Contacts Have Emails': function (sheets) {
  const sheet = sheets['contacts'];
  const email = sheet.fieldNames.indexOf('Email');
  if (email < 0) return false;
  const missing = sheet.data.filter(row => !row[email]);
  if (missing.length) console.log(`Rows without Email: ${missing.length}`);
  return missing.length === 0;
},
```

## 8. Join or aggregate large files with SQL

Use when: joining or summarizing big CSVs. Use `merge` for "fill blanks from the other sheet",
`miller` for sort/filter/reshape, and a transform + `lookup` for per-row logic.

```yaml
actions:
  - name: "Table Orders"
    type: "table"
    inputSheet: "orders"
    columns:
      - { source: "Amount", type: "REAL" }
  - name: "Table Customers"
    type: "table"
    inputSheet: "customers"
  - name: "Orders With Customer"
    type: "sql"
    inputSheets: ["orders", "customers"]
    outputSheet: "orders-enriched"
    query: >
      SELECT o.*, c."Email" AS "CustomerEmail"
      FROM orders o
      LEFT JOIN customers c ON c."CustomerId" = o."CustomerId"
      WHERE o."Amount" <> ''
```

## 9. Convert Excel dates and values to Salesforce formats

Use when: inputs come from Excel or from people (dates, amounts, yes/no, lists).

```js
'Prepare Opportunities': function (row) {
  const excelDate = serial => new Date(Math.round((Number(serial) - 25569) * 86400000))
    .toISOString().slice(0, 10);                          // 46009 -> "2025-12-18"
  const euDate = text => {                                // "18/12/2026" -> "2026-12-18"
    const [d, m, y] = text.split('/');
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  };
  if (/^\d+(\.\d+)?$/.test(row.CloseDate)) row.CloseDate = excelDate(row.CloseDate);
  else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(row.CloseDate)) row.CloseDate = euDate(row.CloseDate);
  row.Amount = row.Amount.replace(/[^\d.-]/g, '');        // "1,200.50 EUR" -> "1200.50" (adapt to the locale)
  row.IsPrivate = /^(y|yes|true|1|x|si|sí)$/i.test(row.IsPrivate.trim()) ? 'true' : 'false';
  row.Regions__c = row.Regions__c.split(',').map(v => v.trim()).filter(Boolean).join(';');
  return row;
},
```

## 10. Read a relationship field from an api-mode get

Use when: `processingType: "api"` and the query selects `Parent.Field`.

`SELECT Id, Account.Name FROM Contact` yields a JSON column `Account` in `api` mode (a flat
`Account.Name` column in `bulk` mode):

```js
'Flatten Contacts': function (row) {
  const account = row.Account ? JSON.parse(row.Account) : null;
  row.AccountName = account ? account.Name : '';
  delete row.Account;
  return row;
},
```
