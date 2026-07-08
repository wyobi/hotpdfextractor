const { HotPDFExtractor, FieldSchema } = require('./hotpdfextractor');

const schema = [
  new FieldSchema('amount', { pattern: /\$[\d,]+\.?\d*/ }),
  new FieldSchema('inv', { pattern: /INV-\d+/ }),
];
const extractor = new HotPDFExtractor(schema);

async function main() {
  const testData = { text: '$1,234.56 INV-0001' };
  const result = await extractor.run(testData);

  console.log('Result:', JSON.stringify(result));

  if (result.amount === '$1,234.56' && result.inv === 'INV-0001') {
    console.log('HOT unit test OK');
  } else {
    throw new Error('HOT unit test FAILED');
  }
}

main();
module.exports.main = main;
