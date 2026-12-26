/**
 * What the guests' pages read and do, in one port over the public doors by name (`doors.ts`). `live.ts` asks Adminium with
 * the company's browser keys, `sample.ts` the made-up company in memory; a screen never knows which. What one part of the
 * page needs beyond a door is a function over this port, in a file beside the screens that use it.
 */
import type { Row } from "../rows.ts";
import type { Door, KeyName } from "./doors.ts";

export type { Door, KeyName, Row };
export const LEGAL_KINDS = ["legal_notice", "privacy", "terms", "accessibility"] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];
export interface Legal {
  version: number | null;
  publishedAt: string | null;
  texts: Partial<Record<LegalKind, { body: string; language: string | null }>>;
}
/** The company's own looks for this page, picked in its settings (`page_look`). */
export const LOOKS = ["line", "soft", "poster"] as const;
export type Look = (typeof LOOKS)[number];
export const lookOf = (v: unknown): Look => LOOKS.find((l) => l === v) ?? "line";

export interface DoorQuery {
  /** A stranger's list takes these four alone; anything else is refused, whatever the column. */
  where?: readonly { column: string; op: "eq" | "in" | "gte" | "lte"; value: unknown }[];
  order?: string;
  /** At most so many; every page of them when left out. */
  limit?: number;
}
export interface MakeOptions {
  /** The rows below it, by their table's name: a booking's lines, its people, its codes. */
  children?: Record<string, readonly Row[]>;
  /** The price shown on the button: refused when it is another by now. */
  expect?: string;
  /** The press's own key, on the doors that take one: sent again after a lost answer, it finds the first one's row. */
  clientKey?: string;
}
export interface Made {
  row: Row;
  /** The private link's key of what was just made; the page keeps it for this tab. */
  token: string | null;
}
export interface Quote {
  row: Row;
  children: Record<string, Row[]>;
  /** False when there are not enough places left. */
  room: boolean;
}
export interface Room {
  state: "on" | "soon" | "ended" | "soldout";
  /** Said only when few are left. */
  left: number | null;
}
export interface PublicPort {
  readonly source: "sample" | "live";
  now(): number;
  zone(): string;
  currency(): string;
  /** What the company says of itself: its name, its address, its rules in words. Read before the first screen. */
  company(): Row;
  rows(door: Door, query?: DoorQuery): Promise<Row[]>;
  row(door: Door, id: string): Promise<Row | null>;
  /** Whether Adminium keeps this door open: one that needs an add-on is shut while that is not there. */
  opens(door: Door): boolean;
  /** A row's picture as the page shows it, or null when there is none. */
  picture(door: Door, row: Row, column: string): string | null;
  /** What it would cost and whether there is room, nothing kept. */
  quote(door: Door, values: Row, children?: Record<string, readonly Row[]>): Promise<Quote>;
  make(door: Door, values: Row, options?: MakeOptions): Promise<Made>;
  change(door: Door, id: string, patch: Row): Promise<Row>;
  /** Which departures of these programs still have room, by their id. */
  room(programs: readonly string[]): Promise<ReadonlyMap<string, Room>>;
  /** Opens a private link; false when it opens nothing (never, no longer, or another one's). */
  open(key: Exclude<KeyName, "customer">, token: string): Promise<boolean>;
  /** Whether this tab holds a way in at a key: a link opened, or somebody signed in. */
  holds(key: KeyName): boolean;
  /** Signed in in this tab before, and the half hour ran out while the page was away. */
  lapsed(): boolean;
  /** Signing in without a password: a mail with a link and six digits. */
  sendLink(email: string, language: string): Promise<void>;
  openSignIn(token: string): Promise<boolean>;
  enterCode(email: string, code: string): Promise<boolean>;
  signOut(): Promise<void>;
  /** A new private link of a booking, mailed; the old one ends. */
  newLink(booking: string): Promise<void>;
  /** Paying online: whether it can be done, the address to pay at, and how a payment stands. */
  canPay(): Promise<boolean>;
  pay(door: Door, id: string): Promise<string>;
  payment(door: Door, id: string): Promise<"none" | "open" | "confirming" | "paid" | "failed" | "expired">;
  /** Everything Adminium holds about whoever is signed in, as a file; and forgetting them. */
  myData(): Promise<Blob>;
  forgetMe(): Promise<void>;
  legal(): Promise<Legal>;
}

/** What Adminium refused, as every screen reads it: its code, and what it said beside it. */
export class Refused extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "Refused";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
/** Whoever signed in by mail has been here for half an hour: they sign in once more. */
export const SIGNED_OUT = "PUBLIC_SIGNED_OUT";
export const isSignedOut = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === SIGNED_OUT;
/** Adminium answered, and said no: anything else is a line that broke. */
/** Signed in more than ten minutes ago: Adminium wants the six figures of a new mail before it hands out or deletes what it keeps. */
export const asksForCode = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === "PUBLIC_CODE_STEP_UP";
export const isRefusal = (error: unknown): error is Refused => typeof (error as { status?: unknown } | null)?.status === "number";
/** A door Adminium shut since the page was opened, because what it needs was switched off. */
export const isShut = (error: unknown): boolean => ["PUBLIC_REF_NOT_FOUND", "PUBLIC_SWITCHED_OFF"].includes(String((error as { code?: unknown } | null)?.code));
/** The places went while somebody was typing. */
export const isSoldOut = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === "PUBLIC_SOLD_OUT";
/** The price on the button is not the price any more. */
export const isOtherPrice = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === "PUBLIC_PRICE_CHANGED";
