/** Every table of the app, with its states and what the law keeps. */
import type { Table } from "./columns.ts";
import { STATES } from "./states.ts";
import { DEPARTURE_NOTES, DEPARTURE_PARTS, DEPARTURE_SLOTS, DEPARTURES } from "./tables/departures.ts";
import { ARRIVALS, BOOKING_CODES, BOOKING_LINES, BOOKING_PEOPLE, BOOKINGS, CUSTOMERS, REQUESTS, WAITLIST } from "./tables/guests.ts";
import { CREDITS, INVOICE_LINES, INVOICES } from "./tables/invoices.ts";
import { BROADCASTS, MESSAGES } from "./tables/messages.ts";
import { PAYMENTS, REFUNDS, RESELLER_STATEMENTS, RESELLERS, STATEMENT_LINES } from "./tables/money.ts";
import { DEPARTURE_GUIDES, GUIDE_ABSENCES, GUIDES, PROGRAM_GUIDES, SUPPLIERS } from "./tables/people.ts";
import { PROGRAM_PARTS, PROGRAM_PRICES, PROGRAM_TEXTS, PROGRAMS } from "./tables/programs.ts";
import { CLOSURES, MEETING_POINTS, SETTINGS, SLOT_REFUSALS, VEHICLES } from "./tables/setup.ts";

const ALL: Table[] = [
  SETTINGS, MEETING_POINTS, VEHICLES, SUPPLIERS,
  PROGRAMS, PROGRAM_TEXTS, PROGRAM_PRICES, PROGRAM_PARTS, GUIDES, PROGRAM_GUIDES, GUIDE_ABSENCES,
  DEPARTURE_SLOTS, CLOSURES, SLOT_REFUSALS, CUSTOMERS, REQUESTS, DEPARTURES, DEPARTURE_PARTS, DEPARTURE_GUIDES, DEPARTURE_NOTES,
  RESELLERS, WAITLIST, BOOKINGS, BOOKING_LINES, BOOKING_PEOPLE, BOOKING_CODES, ARRIVALS,
  PAYMENTS, REFUNDS, INVOICES, INVOICE_LINES, CREDITS, RESELLER_STATEMENTS, STATEMENT_LINES, BROADCASTS, MESSAGES,
];

export const TABLES: Table[] = ALL.map((t) => {
  const states = STATES[t.ref];
  return states === undefined ? t : { ...t, states };
});
/** Every table by its name. */
export const tableOf = (ref: string): Table => {
  const found = TABLES.find((t) => t.ref === ref);
  if (found === undefined) throw new Error(`no table "${ref}"`);
  return found;
};
