/**
 * The invoices of a booking: written from what was sold, something taken off one, one taken back whole. The add-on Invoices
 * draws them, and where the company has switched e-invoices on it says beforehand what one lacks. No sum is sent: Adminium
 * takes every one from the booking's own lines, and the number in the same save.
 */
import { addressOf } from "../../data/address.ts";
import { idOf, num, str, wordsIn, yes, type Row } from "../../data/rows.ts";
import { addDays, dayIn, tidy } from "../../i18n/format.ts";
import { KEPT_WORDS, MARGIN_WORDS, PAID_WORDS } from "../../manifest/tables/programs.ts";
import type { Checked, ChildRows, Condition, StaffPort } from "../port.ts";
import { exact } from "./money.ts";

const eq = (column: string, value: unknown): Condition => ({ column, op: "eq", value });
export const INVOICES = "invoices";
const clean = (row: Row): Row => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined));
const wordsOf = (all: Readonly<Record<string, string>>, language: string): string => wordsIn(all, language);

/** Who an invoice is for, as they are written on that one: it keeps them as they stood on that day. */
export interface Buyer {
  business: boolean;
  name: string;
  street: string;
  postcode: string;
  town: string;
  /** Two letters; empty where nobody said it. */
  country: string;
  taxId: string;
  reference: string;
  /** The number of a business's own order. */
  order: string;
}
/** As the guest typed it for their invoice. */
export function buyerOf(booking: Row): Buyer {
  const of = (column: string) => str(booking[column])?.trim() ?? "";
  return {
    business: of("company") !== "",
    name: of("company") || of("buyer_name"),
    ...addressOf(booking), country: of("country").toUpperCase(), taxId: of("tax_id"), reference: of("their_ref"), order: "",
  };
}

/** As the last one said it, one taken back too: whoever writes the next seldom starts anew. */
export const buyerFrom = (invoice: Row): Buyer => {
  const of = (column: string) => str(invoice[column]) ?? "";
  return { business: yes(invoice["business"]), name: of("buyer_name"), street: of("buyer_street"), postcode: of("buyer_postcode"), town: of("buyer_town"), country: of("buyer_country"), taxId: of("buyer_tax_id"), reference: of("buyer_reference"), order: of("order_number") };
};

export interface Papers {
  /** The newest first; one of them stands at most. */
  invoices: Row[];
  credits: Row[];
  /** Drawn from the booking itself, before invoices had numbers of the company's own (up to 0.1.5). */
  before: { id: string; url: string; madeAt: number }[];
}
export const isBack = (invoice: Row): boolean => invoice["state"] === "void";
export const standing = ({ invoices }: Pick<Papers, "invoices">): Row | null => invoices.find((i) => !isBack(i) && saysNow(i) > 0) ?? null;
/** What an invoice still says: its total, less what was taken off it. */
export const saysNow = (invoice: Row): number => tidy((num(invoice["total"]) ?? 0) - (num(invoice["credited"]) ?? 0));

interface Listed { documents: { id: string; connectionId?: string | null; entityTable?: string | null; createdAt?: number; replaced?: boolean; redacted?: boolean; hasContent?: boolean }[] }
export async function readPapers(port: StaffPort, booking: string): Promise<Papers> {
  const of = { where: [eq("booking_id", booking)], order: "id.desc" };
  const [invoices, credits, before] = await Promise.all([port.rows("invoices", of), port.rows("credits", of), paperBefore(port, booking)]);
  return { invoices, credits, before };
}
async function paperBefore(port: StaffPort, booking: string): Promise<Papers["before"]> {
  if (port.source === "sample") return [];
  const { connectionId, table } = await port.place("bookings");
  // Asked for by the row's number alone: the register names a table with its schema, which differs from one database to the next.
  const { documents } = await port.call<Listed>("GET", `/api/v1/documents?entityId=${encodeURIComponent(`id=${booking}`)}&limit=500`);
  const ours = documents.filter((d) => d.connectionId === connectionId && d.entityTable?.split(".").at(-1) === table);
  return ours.filter((d) => d.redacted !== true && d.replaced !== true && d.hasContent !== false).map((d) => ({ id: d.id, url: `/api/v1/documents/${encodeURIComponent(d.id)}/print`, madeAt: d.createdAt ?? 0 }));
}

/** An invoice as it is saved, with its lines: each names its booking's line, and what one says is in the guest's language. */
async function written(port: StaffPort, booking: Row, buyer: Buyer): Promise<{ values: Row; children: ChildRows }> {
  const language = str(booking["language"]) ?? "en-US";
  const said = (value: string) => str(value.trim()) ?? undefined;
  const tour = str(booking["tour"]) ?? undefined;
  const margin = booking["tax_way"] === "margin" ? wordsOf(MARGIN_WORDS, language) : undefined;
  const whole = ["awaiting_transfer", "booked", "moving", "resold"].includes(String(booking["state"]));
  const lines = whole ? await port.rows("booking_lines", { where: [eq("booking_id", booking["id"])], order: "id.asc" }).then((all) => all.filter((l) => num(l["qty"]) !== 0)) : [];
  const below: Row[] = whole
    ? lines.map((l) => ({ booking_line_id: l["id"], title: wordsIn(l["label_texts"], language) || (str(l["label"]) ?? "–") }))
    : [{ title: wordsOf(KEPT_WORDS, language) }];
  const today = dayIn(new Date(port.now()).toISOString(), port.zone());
  const starts = str(booking["starts_at"]);
  const ends = str(booking["ends_at"]) ?? starts;
  const open = (num(booking["due"]) ?? 0) > 0;
  // The day of an offer that was paid long ago is not when what is open now is due.
  const agreed = str(booking["pay_by"]) === null ? "" : dayIn(String(booking["pay_by"]), port.zone());
  return {
    values: clean({
      booking_id: booking["id"], business: buyer.business, buyer_name: said(buyer.name), buyer_street: said(buyer.street), buyer_postcode: said(buyer.postcode), buyer_town: said(buyer.town),
      buyer_country: said(buyer.country)?.toUpperCase(), buyer_reference: said(buyer.reference),
      // A firm's own numbers are no part of a private person's invoice.
      ...(buyer.business ? { buyer_tax_id: said(buyer.taxId), order_number: said(buyer.order) } : {}),
      service_from: starts === null ? undefined : dayIn(starts, port.zone()), service_to: ends === null ? undefined : dayIn(ends, port.zone()),
      ...(open ? { due_on: agreed >= today ? agreed : addDays(today, 7) } : { terms: wordsOf(PAID_WORDS, language) }),
    }),
    children: { invoice_lines: below.map((l, i) => clean({ ...l, tour, exempt_reason: margin, position: i + 1 })) },
  };
}
/**
 * What an e-invoice of this would lack, and what is worth a look first: asked before anything is saved. A check that fails
 * stops nobody, as the save itself says what is wrong.
 */
export async function checkInvoice(port: StaffPort, booking: Row, buyer: Buyer): Promise<Checked> {
  const { values, children } = await written(port, booking, buyer);
  return port.check("invoice", "invoices", values, children).catch(() => ({ reasons: [], hints: [] }));
}
export async function writeInvoice(port: StaffPort, booking: Row, buyer: Buyer, key: string): Promise<Row> {
  const { values, children } = await written(port, booking, buyer);
  return port.save("invoices", values, { clientKey: key, children });
}
/** What stood on the invoice stays on the booking too, for whoever opens it next: only what the sheet changed. */
export async function keepBuyer(port: StaffPort, booking: Row, buyer: Buyer): Promise<void> {
  const typed = (value: string) => str(value.trim());
  const now = { company: buyer.business ? typed(buyer.name) : null, street: typed(buyer.street), postcode: typed(buyer.postcode), town: typed(buyer.town), country: typed(buyer.country), ...(buyer.business ? { tax_id: typed(buyer.taxId) } : {}), their_ref: typed(buyer.reference) };
  const moved = Object.fromEntries(Object.entries(now).filter(([c, v]) => v !== (str(booking[c]) ?? null)));
  if (Object.keys(moved).length > 0) await port.update("bookings", String(booking["id"]), moved);
}
export const takeBack = (port: StaffPort, invoice: Row, reason: string): Promise<Row> => port.update("invoices", String(invoice["id"]), { state: "void", void_reason: reason.trim() }, undefined, { state: "sent" });
export const takeOff = (port: StaffPort, invoice: Row, amount: number, reason: string, key: string): Promise<Row> =>
  port.save("credits", { invoice_id: idOf(invoice["id"]), amount: exact(port, amount), reason: reason.trim() }, { clientKey: key });

/** Somebody was quicker: an invoice stands already, or a credit note took what was left. */
export const tooLate = (code: string | undefined): boolean => code !== undefined && (code === "ROW_CHANGED" || code === "BALANCE_EXCEEDED" || code.startsWith("CAPACITY"));

/** What no longer agrees: the booking is worth less or more than its invoice says, or is on another day. */
export interface Apart {
  /** Above nothing: the invoice says so much too much. Below: too little. */
  over: number;
  otherDay: boolean;
}
export function apartFrom(port: StaffPort, booking: Row, invoice: Row): Apart {
  const over = tidy(saysNow(invoice) - (num(booking["billable"]) ?? 0));
  const starts = str(booking["starts_at"]);
  const day = str(invoice["service_from"])?.slice(0, 10) ?? null;
  return { over, otherDay: yes(starts !== null && day !== null && (num(booking["billable"]) ?? 0) > 0 && dayIn(starts, port.zone()) !== day) };
}
