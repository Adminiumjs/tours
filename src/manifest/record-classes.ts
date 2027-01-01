/**
 * What the company keeps, and for how long. Each table is in one class. The owner may change a period, never what happens at
 * its end. The periods are a proposal: they are listed among the points to check.
 */
import { l } from "./labels.ts";

type Unit = "days" | "months" | "years";
const cls = (key: string, label: string, tables: string[], n: number, unit: Unit, from: string[], more: Record<string, unknown> = {}) => ({ key, label: l(label), tables, keep: { n, unit, from }, then: "delete", ...more });
const ofGuest = (tables: string[]) => ({ person: Object.fromEntries(tables.map((table) => [table, "customer_id"])) });

const BOOKED = ["bookings", "booking_lines", "booking_codes", "arrivals", "payments", "refunds", "invoices", "invoice_lines", "credits"];

export const RECORD_CLASSES = [
  // Nine years from the day cover eight whole ones, whenever the year ends.
  cls("accounting", "Bookings and money", BOOKED, 9, "years", ["created_at"], { law: "tax", ...ofGuest(BOOKED) }),
  cls("statements", "Statements of resellers", ["reseller_statements", "statement_lines"], 9, "years", ["created_at"]),
  cls("party", "Names of a party", ["booking_people"], 30, "days", ["booking_id", "starts_at"], ofGuest(["booking_people"])),
  cls("asked", "Asked and not booked", ["requests", "waitlist"], 6, "months", ["created_at"], ofGuest(["requests", "waitlist"])),
  cls("notes", "Notes on tours", ["departure_notes"], 12, "months", ["starts_at"]),
  cls("messages", "Messages sent", ["messages"], 12, "months", ["created_at"], ofGuest(["messages"])),
  cls("broadcasts", "Messages to a whole tour", ["broadcasts"], 12, "months", ["created_at"]),
];
