/**
 * The column makers every table module uses, and the table type.
 *
 * Money is `money`; instants are `timestamptz` and read on the company's clock;
 * an opening hour is `HH:MM` text, because it is not an instant.
 * Every label goes through `l()`, so a word with no translation is reported
 * when the manifest is written.
 */
import { l, type Labels } from "./labels.ts";

export type Tone = "pos" | "warn" | "danger" | "info" | "neutral" | "accent";

export interface Column {
  ref: string;
  type: "int" | "text" | "money" | "decimal" | "bool" | "enum" | "date" | "timestamptz" | "fk" | "json";
  role?: "pk" | "created_at";
  semantic?: "name" | "email" | "image" | "money";
  nullable?: true;
  enum?: string[];
  references?: string;
  default?: string | number | boolean;
  maxLength?: number;
  scale?: number | "currency";
  unique?: true;
  /** On a link that a limit or a sum counts by: PostgreSQL makes no index for a link by itself. */
  index?: true;
  rules?: Record<string, unknown>;
  label?: Labels;
}

export interface Table {
  ref: string;
  label: Labels;
  labelPlural: Labels;
  keyField?: string;
  /** Sets of columns that together name one row. */
  unique?: string[][];
  /** What the table's rows hand to an add-on's ledger, and when. */
  postings?: Record<string, unknown>[];
  /** The life of a row: the moves its state may make, and the ones Adminium makes by itself. */
  states?: Record<string, unknown>;
  /** The law makes the company keep these rows: an erasure leaves them as they are. */
  keep?: { law: "tax" | "health" | "contract" | "safety" };
  /** How many rows a pool takes: the places of a tour. */
  capacity?: Record<string, unknown> | Record<string, unknown>[];
  /** Who and what the row takes for its time: nobody leads two tours at once. */
  occupies?: Record<string, unknown>;
  /** The rows a new one takes from the row it is made after: a departure its program's parts, in the same save. */
  fromTemplate?: { column: string; tasks: string; children: string; copy: string[] };
  /** Dated rows made from weekly ones, so many weeks ahead. */
  timetable?: Record<string, unknown>;
  /** The price an add-on lowers inside the save. */
  adjust?: Record<string, unknown>;
  /** Whose a row is, for a role that reaches its own rows only. */
  belongs?: Record<string, unknown>[];
  columns: Column[];
}

export const id: Column = { ref: "id", type: "int", role: "pk" };
export const createdAt: Column = { ref: "created_at", type: "timestamptz", role: "created_at", default: "now", label: l("Created") };

/** A screen's per-action key: a retried create finds the row the first try saved. Kept hashed, so longer than what is sent. */
export const clientKey: Column = { ref: "client_key", type: "text", maxLength: 64, nullable: true, unique: true, label: l("Action key") };

export const opt = { nullable: true } as const;

export function text(ref: string, maxLength: number, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", maxLength, label: l(label), ...more };
}
export function int(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "int", label: l(label), ...more };
}
export function bool(ref: string, label: string, value: boolean | null, more: Partial<Column> = {}): Column {
  return { ref, type: "bool", ...(value === null ? {} : { default: value }), label: l(label), ...more };
}
/** Money: as many places as the company's currency has, none for the yen, three for the dinar. Adminium rounds what it works out to them. */
export function money(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "money", scale: "currency", label: l(label), ...more };
}
export function decimal(ref: string, label: string, scale: number | "currency", more: Partial<Column> = {}): Column {
  return { ref, type: "decimal", scale, label: l(label), ...more };
}
export function fk(ref: string, references: string, label: string, nullable = false, more: Partial<Column> = {}): Column {
  return { ref, type: "fk", references, label: l(label), ...(nullable ? opt : {}), ...more };
}
export function date(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "date", label: l(label), ...more };
}
export function at(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "timestamptz", label: l(label), ...more };
}

/** An enum whose values read as words, with the tone each shows in. */
export function choice(
  ref: string,
  label: string,
  values: Record<string, string>,
  more: Partial<Column> & { tones?: Record<string, Tone> } = {},
): Column {
  const { tones, rules, ...rest } = more;
  return {
    ref,
    type: "enum",
    enum: Object.keys(values),
    label: l(label),
    ...rest,
    rules: {
      ...rules,
      enumLabels: {
        labels: Object.fromEntries(Object.entries(values).map(([value, word]) => [value, l(word)])),
        ...(tones === undefined ? {} : { tones }),
      },
    },
  };
}

/** `HH:MM` on the company's clock. */
export function hhmm(ref: string, label: string, nullable = false): Column {
  return { ref, type: "text", maxLength: 5, label: l(label), ...(nullable ? opt : {}), rules: { validation: { minLength: 5, maxLength: 5 } } };
}

export const WEEKDAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

/** Stamped with the moment `column` becomes one of `values`. */
export const stampNow = (column: string, values: (string | number | boolean)[]) => ({ stamp: { set: "now", on: { column, values } } });
/** Stamped with who is signed in, on create. */
export const stampWho = { stamp: { set: "user-name", on: "create" } };

/** A setting's column, as a rule names it. */
export const setting = (column: string) => ({ table: "settings", column });

/** The law makes the company keep its money records for the tax years. */
export const KEPT_FOR_TAX = { law: "tax" } as const;
/** A contract's record: what was sold, to whom, under which terms. */
export const KEPT_FOR_CONTRACT = { law: "contract" } as const;

export function table(ref: string, singular: string, plural: string, columns: Column[], more: Partial<Table> = {}): Table {
  return { ref, label: l(singular), labelPlural: l(plural), columns, ...more };
}

/** A value copied from the row a link points at, when the row is written. */
export const copied = (via: string, from: string) => ({ copy: { via, from } });
/** The same, kept in step when that row changes. */
export const followed = (via: string, from: string) => ({ copy: { via, from, mode: "always", follow: true } });
/** A link into an add-on's table. */
export function addOnLink(ref: string, addOn: string, table: string, label: string): Column {
  return { ref, type: "int", nullable: true, label: l(label), rules: { addOnLink: { addOn, table } } };
}
/** Free text with no limit of its own. */
export function longText(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", label: l(label), nullable: true, ...more };
}
/** The Adminium sign-in of a member of staff. */
export function staffUser(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", maxLength: 64, label: l(label), ...more, rules: { staff: true, ...more.rules } };
}
/** 1 or 0, worked out. */
export function flag(ref: string, label: string, condition: Record<string, unknown>): Column {
  return { ref, type: "int", default: 0, label: l(label), rules: { formula: { if: [condition, 1, 0] } } };
}
/** 1 or 0, worked out from personal data, and kept as that: an erasure empties it. */
export function personalFlag(ref: string, label: string, condition: Record<string, unknown>): Column {
  const made = flag(ref, label, condition);
  return { ...made, nullable: true, rules: { ...made.rules, ...personal } };
}
/** 1 or 0, worked out over a total: rules, mails and the rows Adminium makes hear it change. */
export function heard(ref: string, label: string, condition: Record<string, unknown>): Column {
  return { ref, type: "int", default: 0, label: l(label), rules: { announce: true, formula: { if: [condition, 1, 0] } } };
}
/** `before`, a column of the row, and words behind it in the language `language` names; English for any other. */
export function saidIn(language: string, before: string, words: Readonly<Record<string, string>> & { "en-US": string }): unknown {
  const { "en-US": english, ...others } = words;
  const behind = (word: string) => ({ join: [before, ` · ${word}`] });
  // Halved and halved again: Adminium reads a formula only eight steps deep.
  const pick = (list: [string, string][]): unknown => {
    if (list.length === 0) return behind(english);
    const [tag, word] = list[0]!;
    if (list.length < 3) return { if: [eq(language, tag), behind(word), pick(list.slice(1))] };
    const half = Math.ceil(list.length / 2);
    return { if: [among(language, ...list.slice(0, half).map(([t]) => t)), pick(list.slice(0, half)), pick(list.slice(half))] };
  };
  return pick(Object.entries(others));
}
/** How many rows of `from` name this one. */
export function count(ref: string, label: string, from: string, via: string, more: Record<string, unknown> = {}): Column {
  return { ref, type: "int", default: 0, label: l(label), rules: { rollup: { from, via, count: true, ...more } } };
}
/** A column of `from`, added up. */
export function sum(ref: string, label: string, from: string, via: string, column: string, more: Record<string, unknown> = {}, type: "money" | "int" = "money"): Column {
  return { ref, type, ...(type === "money" ? { scale: "currency" as const } : {}), default: 0, label: l(label), rules: { rollup: { from, via, sum: column, ...more } } };
}
/** Money worked out from the row's own columns. */
export function worked(ref: string, label: string, formula: unknown, more: Partial<Column> = {}): Column {
  return { ref, type: "money", scale: "currency", default: 0, label: l(label), ...more, rules: { ...more.rules, formula } };
}
/** A picture or several, uploaded by staff; what the camera writes beside it is taken out. */
export function photos(ref: string, label: string, maxCount: number, rules: Record<string, unknown> = {}): Column {
  return { ref, type: "json", nullable: true, label: l(label), rules: { ...rules, file: { accept: ["jpeg", "png", "webp"], maxBytes: 10_485_760, maxCount } } };
}
/** Shown to everybody, so no larger than Adminium serves to a stranger. */
export function photo(ref: string, label: string): Column {
  return { ref, type: "text", maxLength: 64, nullable: true, semantic: "image", label: l(label), rules: { file: { accept: ["jpeg", "png", "webp"], maxBytes: 5_242_880 } } };
}
/** A name written with a finger: a picture of it, kept with the row it signs. */
export function signature(ref = "signature", label = "Signature"): Column {
  return { ref, type: "text", maxLength: 64, nullable: true, label: l(label), rules: { file: { accept: ["png"], maxBytes: 524_288 } } };
}
/** A text in the company's languages: `{ "en-US": "…", "de-DE": "…" }`. The screen picks one and falls back to the first. */
export function words(ref: string, label: string, nullable = false): Column {
  return { ref, type: "json", label: l(label), ...(nullable ? opt : {}) };
}
/** Personal data: masked for a role that may not read it, found and erased with its person. */
export const personal = { personal: true } as const;

/** Copied when the link is set, whatever is typed, and never again: what held at that moment. */
export const taken = (via: string, from: string) => ({ copy: { via, from, mode: "always" } });
/** A child's own way to its guest, in step with the row above it: keeping periods and an erasure follow it. */
export const guestVia = (via: string): Column => fk("customer_id", "customers", "Guest", true, { rules: followed(via, "customer_id") });
export const zero = (column: string) => ({ coalesce: [column, 0] });
export const eq = (column: string, value: string | number | boolean) => ({ eq: [column, value] });
/** One of several values. */
export const among = (column: string, ...values: (string | number)[]) => ({ or: values.map((value) => eq(column, value)) });
