/**
 * What a staff screen reads and writes, in one port: the signed-in person and what they may do, and the rows of the app's
 * tables by their short names. `live.ts` is Adminium's own session, under that person's rights; `sample.ts` is the made-up
 * company in memory. A screen never knows which, and asks `can` instead of comparing the name of a role.
 *
 * What a part of the app needs beyond rows is a function over this port, in `ports/<part>.ts`.
 */
import type { TableAction } from "@adminiumjs/app-kit/staff";

import type { Row } from "../data/rows.ts";

export type { Row, TableAction };
/** In the order in which somebody with several of them is greeted. */
export const STAFF_ROLES = ["owner", "office", "money", "desk", "guide"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export interface StaffMe {
  /** The person's id in Adminium. */
  id: string | null;
  name: string;
  email: string;
  /** Their roles in this app, first the one with the most to do; whoever holds the whole Adminium is an owner. */
  roles: readonly StaffRole[];
  can: (table: string, action: TableAction) => boolean;
  /** Their role needs a second factor and they have none yet: until then it opens nothing. */
  secondFactorNeeded: boolean;
}

export interface Condition {
  column: string;
  op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "in" | "ilike" | "is_null" | "not_null";
  value?: unknown;
}
export interface RowsQuery {
  /** Every condition holds. */
  where?: Condition[];
  /** `column.desc`; by id when left out. */
  order?: string;
  /** At most so many rows; every one when left out. */
  limit?: number;
}
/** Rows a save writes below its row, by their table's short name; two levels at most. All are written, or none. */
export type ChildRows = Record<string, readonly (Row & { children?: ChildRows })[]>;
export interface SaveOptions {
  children?: ChildRows;
  /** The press's own key (`newKey()`), on the tables that take one: sent again after a broken save, it finds the first one's row. */
  clientKey?: string;
}

export interface StaffPort {
  readonly source: "sample" | "live";
  me(): StaffMe;
  /** Now by the company's server, in milliseconds. */
  now(): number;
  zone(): string;
  currency(): string;
  /** The add-ons attached and switched on, by key: their tables are read as `<key>/<table>` (`inventory/items`). */
  addOns(): readonly string[];
  /** The rows of a table this person may read, every page of them: narrow a long one with `where`. */
  rows(table: string, query?: RowsQuery): Promise<Row[]>;
  row(table: string, id: string): Promise<Row | null>;
  save(table: string, values: Row, options?: SaveOptions): Promise<Row>;
  /**
   * `from` says what a step back takes back: the state as the screen shows it. `seen` holds columns as the screen shows
   * them: refused (`ROW_CHANGED`) when somebody else was quicker, so two people never both change one tour.
   */
  update(table: string, id: string, patch: Row, from?: Row, seen?: Row): Promise<Row>;
  remove(table: string, id: string): Promise<void>;
  /** A photo sent for a file column: what the column then holds. */
  upload(table: string, column: string, file: Blob, name: string, recordId?: string): Promise<string>;
  /** Where a file column's file is shown from; null when it holds none. */
  fileUrl(ref: unknown): string | null;
  /** The company's terms as its guests read them today; null while none are published, or its pages are switched off. */
  terms(): Promise<Terms | null>;
  /** Which of the texts only the company can write are published; none while its pages are switched off. */
  published(): Promise<readonly OwnText[]>;
  /** Whether a text can go out at all: a provider is connected and not switched off. When it can't be asked: no. */
  texts(): Promise<boolean>;
  /** Whether a mail can go out at all: Adminium has a mail server. Null when it can't be asked. */
  mails(): Promise<boolean | null>;
  /** Adminium answers so many questions a minute: until when this page waits for its turn, or null. */
  waitsUntil(): number | null;
  /** The page for guests, asked as a guest's browser asks it: where it is, and whether it answers. */
  customerPage(): Promise<CustomerPage>;
  /** The currency set in Adminium, which its mails and papers go by; null while none is, and `currency()` stands in for it. */
  money(): Promise<Money>;
  /** Sets it there, for whoever may. */
  setCurrency(code: string): Promise<void>;
  /** Who can sign in to this Adminium, by name; null when it does not say so to this person. */
  signIns(): Promise<readonly SignIn[] | null>;
  /** The address of each account, for whoever may see the accounts; null for everybody else. */
  addresses(): Promise<ReadonlyMap<string, string> | null>;
  /**
   * One question to Adminium beyond rows, under this person's session: a pay link, a paper, a text. A part of the app that
   * needs one asks here from its own file in `ports/`, and gives the sample its answer (`src/data/sample/<part>.ts`).
   */
  call<T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T>;
  /** What an e-invoice of a row nobody has saved yet would lack, and what is worth a look: nothing is stored, no number taken. */
  check(kind: string, table: string, values: Row, children: ChildRows): Promise<Checked>;
  /** Where the paper of a row is opened, waited for while its original is being made; null where the add-on draws none for it. */
  paper(kind: string, table: string, id: string, locale: string): Promise<string | null>;
  /** Where a table of the app is in this Adminium, for such a question. */
  place(table: string): Promise<{ connectionId: string; installId: string | null; table: string }>;
  signOut(): Promise<void>;
}
/** Something that holds an e-invoice back, or is only worth a look: in every language the add-on speaks. */
export interface Said {
  code: string;
  /** Where it is put right: the customer's details, the invoice itself, or the add-on's settings. */
  about?: string;
  text: Readonly<Record<string, string>>;
}
export interface Checked {
  reasons: readonly Said[];
  hints: readonly Said[];
}
/** In the reader's language, else in English. */
export const saidIn = ({ text, code }: Said, locale: string): string => text[locale] ?? text["en-US"] ?? code;
export const OWN_TEXTS = ["terms", "privacy", "legal_notice"] as const;
export type OwnText = (typeof OWN_TEXTS)[number];
/** Adminium itself notes the version a booking was made under (`legal_version`). */
export interface Terms {
  version: string;
  body: string;
  /** The language the text is written in. */
  language: string;
}

/**
 * `off`: Adminium's public API is switched off. `unserved`: the server was started without it. `closed`: Adminium has shut
 * the page itself, or has no key for it. `unknown`: it could not be asked.
 */
export type PageState = "on" | "off" | "unserved" | "closed" | "unknown";
export interface CustomerPage {
  state: PageState;
  /** Where it is, or null where this address does not tell. */
  url: string | null;
}
export interface Money {
  currency: string | null;
  /** This person may change what is set in Adminium itself. */
  mayChange: boolean;
}
export interface SignIn {
  id: string;
  name: string;
}

/** A key for one press of a save button. Keep it until the save has answered, so a second try is the same press. */
export const newKey = (): string => crypto.randomUUID();

/** Why a save was refused: Adminium's code, the column it was about, and what it said beside it. */
export interface Refusal {
  code: string;
  status: number;
  column: string | null;
  /** What a move waits for (`may_be_off`), or a column's own reason (`required`, `taken`). */
  reason: string | null;
  /** What an e-invoice of it lacks, so it is not issued (`DOCUMENT_HELD_BACK`), or was and could not be drawn (`DOCUMENT_NOT_DRAWN`). */
  held: readonly Said[];
}
export function refusalOf(error: unknown): Refusal | null {
  const e = error as { status?: unknown; code?: unknown; details?: { fields?: Record<string, { code?: string }>; column?: string; requires?: string; reason?: string; reasons?: Said[] } | null } | null;
  if (typeof e?.status !== "number" || e.status < 400 || e.status >= 500 || typeof e.code !== "string") return null;
  const [field] = Object.entries(e.details?.fields ?? {});
  return { code: e.code, status: e.status, column: field?.[0] ?? e.details?.column ?? null, reason: e.details?.requires ?? field?.[1].code ?? e.details?.reason ?? null, held: e.code === "DOCUMENT_HELD_BACK" || e.code === "DOCUMENT_NOT_DRAWN" ? (e.details?.reasons ?? []) : [] };
}
