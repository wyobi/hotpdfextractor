const { HotPDFExtractor } = require('./hotpdfextractor');
const path = require('path');
const assert = require('assert');

// Exercises the real extractTable API against the shipped sample report — a
// config-driven schema (rowStart + columns + a carried report date), NO
// hand-rolled slicing. The sample is fully synthetic (fictional "ACME" data).
async function main() {
  const extractor = new HotPDFExtractor();
  const file = path.join(__dirname, '..', 'example', 'sample_orders_report.pdf');

  const rows = await extractor.extractTable(file, {
    rowStart: /ORD-\d{3}-\d{4}-[A-Za-z]?\d/,
    skipUntil: /Amount/i,
    carry: [
      { name: 'loadDate', pattern: /(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s*([A-Z][a-z]+ \d{1,2},?\s*\d{4})/, transform: 'date' },
    ],
    columns: [
      { name: 'ref', pattern: /ORD-\d{3}-\d{4}-[A-Za-z]\d{4}/ },
      { name: 'status', pattern: /(Pending|Packed|Completed|Cancelled)/ },
      { name: 'location', pattern: /(?:Pending|Packed|Completed|Cancelled)(ACME [A-Za-z ]+?)(?=R\s?[\d,]+\.\d{2})/ },
      { name: 'amount', pattern: /R\s?[\d,]+\.\d{2}/, transform: 'currency' },
      { name: 'route', pattern: /(RT\d{4}\s*-\s*ACME [A-Z ]+)$/ },
    ],
  });

  assert.strictEqual(rows.length, 14, 'expected 14 rows, got ' + rows.length);
  assert.strictEqual(rows[0].amount, 120000);
  assert.strictEqual(rows[1].amount, 135000);
  assert.strictEqual(rows[0].ref, 'ORD-100-2001-A1001');
  assert.strictEqual(rows[0].route, 'RT1001 - ACME CENTRAL');
  assert.ok(rows.every((r) => typeof r.amount === 'number'), 'every amount is numeric');
  assert.ok(rows.every((r) => /^ORD-/.test(r.ref || '')), 'every row has an ORD ref');
  assert.ok(rows.every((r) => typeof r.loadDate === 'string' && r.loadDate.length > 0), 'every row carries the date');

  const total = rows.reduce((s, r) => s + r.amount, 0);
  console.log('extractTable -> ' + rows.length + ' rows, total amount ' + total);

  // Section extraction: grab the block from the header to the footer.
  const section = await extractor.extractSection(file, { start: /Amount/i, end: /ACME Orders Report\s*$/ });
  assert.ok(section.indexOf('ORD-') >= 0, 'section contains rows');
  console.log('extractSection -> ' + section.split('\n').length + ' lines');

  console.log('HOT table + section extraction OK');
}

main().catch((e) => { console.error(e); process.exit(1); });
module.exports.main = main;
