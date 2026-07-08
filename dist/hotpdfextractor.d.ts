// Type definitions for hotpdfextractor

export type BuiltinTransform = 'currency' | 'float' | 'int' | 'date' | 'string';
export type Transform = BuiltinTransform | ((value: any) => any);

export interface FieldConfig {
  name?: string;
  /** Regex matched against the text/row. A capture group, if present, wins over the full match. */
  pattern?: RegExp;
  /** Built-in name or a custom (value) => value function. */
  transform?: Transform | null;
  /** Higher priority wins ordering when building a field record. */
  priority?: number;
  /** Max matches returned per field (default 1). */
  limit?: number;
}

/** A single column/field definition. */
export declare class FieldSchema {
  name: string;
  pattern: RegExp;
  priority: number;
  limit: number;
  transform: Transform | null;
  constructor(name: string, opts?: FieldConfig);
  apply(value: any): any;
}

/** A FieldSchema instance or an equivalent plain config (name required). */
export type Field = FieldSchema | (FieldConfig & { name: string });

/** Anything the extractor can read: a file path, raw bytes, or already-parsed text. */
export type Input = string | Buffer | Uint8Array | { text: string };

export interface SectionOptions {
  /** Start marker (regex or substring). Omit to start at the top. */
  start?: RegExp | string;
  /** End marker (regex or substring). Omit to run to the end. */
  end?: RegExp | string;
  /** Include the start marker text in the result (default false). */
  includeStart?: boolean;
  /** Include the end marker text in the result (default false). */
  includeEnd?: boolean;
}

export interface TableOptions {
  /** A line matching this begins a new row. Required. */
  rowStart: RegExp | string;
  /** Columns applied to each row's text. */
  columns?: Field[];
  /**
   * Section-level values (e.g. a report date) found on the lines between rows;
   * merged into each following row (last match wins).
   */
  carry?: Field[];
  /** Ignore everything up to & including the first matching line (a header). */
  skipUntil?: RegExp | string;
  /** Stop at the first matching line (a footer/total). */
  stop?: RegExp | string;
  /** Append non-row lines to the current row instead of the next row's preamble. */
  multiline?: boolean;
}

export type Row = Record<string, any>;

export declare class HotPDFExtractor {
  constructor(schema?: Field[]);
  /** Back-compatible alias for extractFields. */
  run(input: Input): Promise<Record<string, any>>;
  /** Extract one record of named fields from the whole document. */
  extractFields(input: Input): Promise<Record<string, any>>;
  /** Extract the text between two markers. */
  extractSection(input: Input, opts?: SectionOptions): Promise<string>;
  /** Extract a repeating table into an array of row objects. */
  extractTable(input: Input, opts: TableOptions): Promise<Row[]>;
}

export declare const BUILTIN_TRANSFORMS: Record<BuiltinTransform, (v: any) => any>;
