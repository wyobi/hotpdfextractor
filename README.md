# HOTPDFExtractoR

Hot, config-driven PDF extraction. Three modes off one schema-driven engine:

- **Fields** — named values from anywhere in the document.
- **Section** — the text block between two markers.
- **Table** — a repeating structure parsed into an array of typed row objects.

Pure JS (`pdf-parse`), cross-platform, typed.

```bash
npm install wyobi/hotpdfextractor
```

## Input

Every method accepts the same `Input`: a **file path**, a **`Buffer`**/`Uint8Array`,
or an already-parsed **`{ text }`** object.

```js
const { HotPDFExtractor } = require('hotpdfextractor');
const extractor = new HotPDFExtractor();

await extractor.extractTable('report.pdf', opts);        // file path
await extractor.extractTable(buffer, opts);              // Buffer (e.g. an email attachment)
await extractor.extractTable({ text: rawText }, opts);   // pre-parsed text
```

## Fields

One record of named values from the whole document.

```js
const { HotPDFExtractor, FieldSchema } = require('hotpdfextractor');

const extractor = new HotPDFExtractor([
  new FieldSchema('invoice', { pattern: /INV-\d+/ }),
  new FieldSchema('amount', { pattern: /\$[\d,]+\.?\d*/, transform: 'currency' }),
]);

await extractor.extractFields('invoice.pdf');
// { invoice: 'INV-0001', amount: 1234.56 }
// (extractor.run(...) is a back-compatible alias)
```

## Table

A repeating table → an array of row objects. Rows are found by `rowStart`; each
row's text is run through `columns`. Values that appear once per section (a report
date, a page header) are matched from the lines **between** rows via `carry` and
merged into every following row.

```js
const rows = await extractor.extractTable('orders_report.pdf', {
  rowStart: /ORD-\d{3}-\d{4}-[A-Za-z]\d{4}/,   // a line beginning with this starts a row
  skipUntil: /Amount/i,                        // ignore everything before the header
  stop: /Grand Total/,                         // (optional) stop at the footer
  carry: [
    { name: 'loadDate', pattern: /([A-Z][a-z]+ \d{1,2},?\s*\d{4})/, transform: 'date' },
  ],
  columns: [
    { name: 'ref',      pattern: /ORD-\d{3}-\d{4}-[A-Za-z]\d{4}/ },
    { name: 'status',   pattern: /(Pending|Packed|Completed|Cancelled)/ },
    { name: 'location', pattern: /(?:Pending|Packed|Completed|Cancelled)(ACME [A-Za-z ]+?)(?=R\s?[\d,]+\.\d{2})/ },
    { name: 'amount',   pattern: /R\s?[\d,]+\.\d{2}/, transform: 'currency' },
    { name: 'route',    pattern: /(RT\d{4}\s*-\s*ACME [A-Z ]+)$/ },
  ],
});
// [
//   { loadDate: '2026-06-...', ref: 'ORD-100-2001-A1001', status: 'Pending',
//     location: 'ACME Central', amount: 120000, route: 'RT1001 - ACME CENTRAL' },
//   ... one object per row
// ]
```

### Table options

| option | type | description |
|--------|------|-------------|
| `rowStart` | `RegExp \| string` | **required** — a line matching this begins a new row |
| `columns` | `Field[]` | applied to each row's text |
| `carry` | `Field[]` | section-level values (e.g. a date) from the lines between rows, merged into each following row (last match wins) |
| `skipUntil` | `RegExp \| string` | ignore everything up to & including the first match (a header) |
| `stop` | `RegExp \| string` | stop at the first matching line (a footer/total) |
| `multiline` | `boolean` | append non-row lines to the current row instead of the next row's preamble |

## Section

The text between two markers (regex or substring).

```js
const block = await extractor.extractSection('statement.pdf', {
  start: /Transactions/,
  end: /Closing Balance/,
});
```

`start`/`end` are optional (default: top / end of document); `includeStart` /
`includeEnd` keep the marker text.

## FieldSchema / column options

Columns and fields share the same shape — a `FieldSchema` instance or a plain
`{ name, pattern, ... }` config.

| option | type | default | description |
|--------|------|---------|-------------|
| `name` | `string` | required | key in the result/row |
| `pattern` | `RegExp` | `/.*/` | regex matched against the text/row |
| `transform` | `string \| function` | `null` | type conversion (below) |
| `priority` | `number` | `0` | higher wins ordering in a field record |
| `limit` | `number` | `1` | max matches returned per field |

### Built-in transforms

| name | input | output |
|------|-------|--------|
| `'currency'` | `"R 12,500.00"` / `"$1,234.56"` | `12500` / `1234.56` |
| `'float'` | `"469.00"` | `469` |
| `'int'` | `"42"` | `42` |
| `'date'` | `"June 22, 2026"` | `"2026-06-22T..."` (ISO) |
| `'string'` | anything | `String(value)` |

Custom functions work too: `{ transform: (v) => v.trim().toUpperCase() }`.

### Capture groups

A pattern with `(...)` returns only the captured group:

```js
{ pattern: /Total:\s*\$([\d,]+\.\d{2})/ }   // "1,234.56", not "Total: $1,234.56"
```

## Test

```bash
node dist/test.js         # fields (unit)
node dist/test-table.js   # table + section against the example PDF
node dist/test-real.js    # fields against real PDFs
```
