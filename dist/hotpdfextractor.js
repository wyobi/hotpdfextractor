'use strict';

const fs = require('fs');
const pdfParse = require('pdf-parse');

const BUILTIN_TRANSFORMS = {
  currency: (v) => {
    if (v == null) return v;
    const cleaned = String(v).replace(/[R$\s,]/g, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? v : num;
  },
  float: (v) => {
    if (v == null) return v;
    const cleaned = String(v).replace(/,/g, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? v : num;
  },
  int: (v) => {
    if (v == null) return v;
    const cleaned = String(v).replace(/[,\s]/g, '');
    const num = parseInt(cleaned, 10);
    return isNaN(num) ? v : num;
  },
  date: (v) => {
    if (v == null) return v;
    const d = new Date(String(v));
    return isNaN(d.getTime()) ? v : d.toISOString();
  },
  string: (v) => (v == null ? v : String(v)),
};

// A single column/field: a regex pattern, an optional transform, and match limits.
class FieldSchema {
  constructor(name, opts = {}) {
    this.name = name;
    this.pattern = opts.pattern || /.*/;
    this.priority = opts.priority || 0;
    this.limit = opts.limit || 1;
    this.transform = opts.transform || null;
  }

  apply(value) {
    if (value == null || !this.transform) return value;
    if (typeof this.transform === 'function') return this.transform(value);
    if (typeof this.transform === 'string' && BUILTIN_TRANSFORMS[this.transform]) {
      return BUILTIN_TRANSFORMS[this.transform](value);
    }
    return value;
  }
}

// Accept a FieldSchema instance OR a plain { name, pattern, ... } config.
function normalizeField(field) {
  if (field instanceof FieldSchema) return field;
  return new FieldSchema(field.name, field);
}

// Match one field against a chunk of text. Capture groups win over the full match;
// `limit` caps how many are returned. Returns the (transformed) value, or null.
function matchField(text, field) {
  const matches = String(text).match(field.pattern);
  if (!matches) return null;
  const hasCapture = matches.length > 1;
  const picked = hasCapture
    ? matches.slice(1, 1 + field.limit)
    : matches.slice(0, field.limit);
  const value = picked.length === 1 ? picked[0] : picked;
  return field.apply(value);
}

// A non-global tester for a RegExp or plain-string marker (string = substring match).
function test(marker, line) {
  if (marker == null) return false;
  if (typeof marker === 'string') return line.indexOf(marker) >= 0;
  return new RegExp(marker.source, marker.flags.replace(/g/g, '')).test(line);
}

// Locate a marker in text (from an offset). Returns { index, length } or null.
function locate(text, marker, from = 0) {
  if (marker == null) return null;
  if (typeof marker === 'string') {
    const i = text.indexOf(marker, from);
    return i < 0 ? null : { index: i, length: marker.length };
  }
  const re = new RegExp(marker.source, marker.flags.replace(/g/g, ''));
  const m = text.slice(from).match(re);
  return m ? { index: from + m.index, length: m[0].length } : null;
}

// Return the slice of `text` between two markers.
//   { start, end, includeStart, includeEnd }  — markers are RegExp or string.
// Missing `start` => from the top; missing/undiscovered `end` => to the end.
function extractSection(text, opts = {}) {
  const startLoc = opts.start != null ? locate(text, opts.start) : { index: 0, length: 0 };
  if (!startLoc) return '';
  const contentStart = opts.includeStart ? startLoc.index : startLoc.index + startLoc.length;

  let end = text.length;
  if (opts.end != null) {
    const endLoc = locate(text, opts.end, contentStart);
    if (endLoc) end = opts.includeEnd ? endLoc.index + endLoc.length : endLoc.index;
  }
  return text.slice(contentStart, end).trim();
}

// Extract a repeating table into an array of row objects.
//   rowStart   RegExp|string  (required) a line that begins a new row
//   columns    Array<FieldSchema|config>  applied to each row's text
//   carry      Array<FieldSchema|config>  section-level values (e.g. a report date)
//                                         found on the lines BETWEEN rows; merged into
//                                         each following row (last match wins)
//   skipUntil  RegExp|string  ignore everything up to & including the first match (header)
//   stop       RegExp|string  stop at the first matching line (footer)
//   multiline  boolean        append non-row lines to the current row instead of treating
//                             them as the next row's preamble (default false)
function extractTable(text, opts = {}) {
  if (opts.rowStart == null) {
    throw new Error('extractTable: opts.rowStart is required');
  }
  const columns = (opts.columns || []).map(normalizeField);
  const carry = (opts.carry || []).map(normalizeField);
  const multiline = !!opts.multiline;

  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  const carryValues = {};
  const blocks = [];
  let current = null;
  let preamble = '';
  let active = opts.skipUntil == null;

  for (const line of lines) {
    if (!active) {
      if (test(opts.skipUntil, line)) active = true;
      continue;
    }
    if (opts.stop != null && test(opts.stop, line)) break;

    if (test(opts.rowStart, line)) {
      for (const c of carry) {
        const v = matchField(preamble, c);
        if (v != null) carryValues[c.name] = v;
      }
      preamble = '';
      current = { text: line, carry: Object.assign({}, carryValues) };
      blocks.push(current);
    } else if (multiline && current) {
      current.text += ' ' + line;
    } else {
      preamble += (preamble ? ' ' : '') + line;
    }
  }

  return blocks.map((block) => {
    const row = Object.assign({}, block.carry);
    for (const col of columns) {
      row[col.name] = matchField(block.text, col);
    }
    return row;
  });
}

// Resolve any supported input to PDF text: a file path, a Buffer/Uint8Array
// (parsed here), or an already-parsed { text } object.
async function resolveText(input) {
  if (typeof input === 'string') {
    return (await pdfParse(fs.readFileSync(input))).text;
  }
  if (Buffer.isBuffer(input)) {
    return (await pdfParse(input)).text;
  }
  if (input instanceof Uint8Array) {
    return (await pdfParse(Buffer.from(input))).text;
  }
  if (input && typeof input === 'object' && typeof input.text === 'string') {
    return input.text;
  }
  throw new Error('hotpdfextractor: unsupported input — pass a file path, Buffer, Uint8Array, or { text }');
}

class HotPDFExtractor {
  constructor(schema = []) {
    this.schema = (schema || []).map(normalizeField).sort((a, b) => b.priority - a.priority);
  }

  // Back-compatible: single field-record from the constructor schema.
  async run(input) {
    return this.extractFields(input);
  }

  async extractFields(input) {
    const text = await resolveText(input);
    const results = {};
    for (const field of this.schema) {
      results[field.name] = matchField(text, field);
    }
    return results;
  }

  async extractSection(input, opts = {}) {
    return extractSection(await resolveText(input), opts);
  }

  async extractTable(input, opts = {}) {
    return extractTable(await resolveText(input), opts);
  }
}

module.exports = { HotPDFExtractor, FieldSchema, BUILTIN_TRANSFORMS };
