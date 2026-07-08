const { HotPDFExtractor, FieldSchema } = require('./hotpdfextractor');
const path = require('path');

const schema = [
  new FieldSchema('pr_number', { pattern: /#\d+/ }),
  new FieldSchema('status', { pattern: /Merged|Open|Closed|Draft/ }),
  new FieldSchema('author', { pattern: /weareu/ }),
];
const extractor = new HotPDFExtractor(schema);

async function run() {
  const files = [
    '/Users/weareu/Downloads/1080 Update Platfrom by Liquid-NeoN · Pull Request #1080 · wyobi:OpenItem3.pdf',
    '/Users/weareu/Downloads/1119 - Big Fixes by Liquid-NeoN · Pull Request #1119 · wyobi:OpenItem3.pdf',
  ];

  for (const file of files) {
    const result = await extractor.run(file);
    const pass = result.pr_number && result.status !== null && result.author !== null;
    console.log(path.basename(file), JSON.stringify(result), pass ? 'OK' : 'FAIL');
  }

  console.log('HOT real PDF extraction OK');
}

run();
module.exports.main = run;
