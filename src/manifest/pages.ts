/** The app's pages in the dashboard: plain pages over the tables, for whoever runs the server and for what no screen covers. */
import { l, titles } from "./labels.ts";

export const NAV_GROUPS = [
  { key: "tours", label: l("Tours"), order: 1 },
  { key: "guests", label: l("Guests"), order: 2 },
  { key: "money", label: l("Money"), order: 3 },
  { key: "company", label: l("The company"), order: 4 },
];

type Field = Record<string, unknown>;
const f = (column: string, control?: string): Field => ({ column, ...(control === undefined ? {} : { control }) });
const title = (column: string): Field => ({ column, control: "title", span: 2 });
const wide = (column: string): Field => ({ column, control: "textarea", span: 2 });
const yes = (column: string): Field => f(column, "toggle-row");
const ref = (column: string) => f(column, "reference");
const sel = (column: string) => f(column, "select");
const when = (column: string) => f(column, "datetime");
const day = (column: string) => f(column, "date");
const num = (column: string) => f(column, "number");
const sumOf = (column: string) => f(column, "currency");

interface Spec { ref: string; title: string; group: string; icon: string; order: number; table: string; fields: Field[] }
const page = (key: string, name: string, group: string, icon: string, order: number, table: string, fields: Field[]): Spec => ({ ref: `tours-${key}`, title: name, group, icon, order, table, fields });

const SPECS: Spec[] = [
  page("departures", "Departures", "tours", "calendar-days", 1, "departures", [ref("program_id"), when("starts_at"), when("ends_at"), f("language"), ref("guide_id"), ref("vehicle_id"), ref("meeting_point_id"), num("places"), num("minimum")]),
  page("weekly", "Weekly departures", "tours", "repeat", 2, "departure_slots", [ref("program_id"), sel("weekday"), f("starts"), num("places"), f("language"), ref("guide_id"), ref("vehicle_id"), day("from_on"), day("until_on"), yes("active")]),
  page("not-made", "Departures not made", "tours", "calendar-x", 3, "slot_refusals", [ref("slot_id"), day("slot_on"), sel("reason"), f("detail"), yes("seen")]),
  page("parts", "Parts of departures", "tours", "puzzle", 4, "departure_parts", [title("title"), ref("departure_id"), sel("kind"), sel("source"), ref("supplier_id"), sel("cost_basis"), sumOf("cost"), f("reference"), wide("note")]),
  page("programs", "Programs", "tours", "map", 5, "programs", [title("name"), f("slug"), sel("kind"), num("minutes"), num("places"), num("minimum"), ref("meeting_point_id"), sel("state")]),
  page("guides", "Guides", "tours", "flag", 6, "guides", [title("name"), f("phone"), f("email", "email"), f("licence_no"), day("licence_until"), yes("freelance"), yes("active")]),
  page("bookings", "Bookings", "guests", "ticket", 1, "bookings", [ref("customer_id"), ref("program_id"), ref("departure_id"), sel("way"), f("buyer_name"), f("email", "email"), f("phone"), num("seats"), sel("state"), wide("note")]),
  page("guests", "Guests", "guests", "users", 2, "customers", [title("name"), f("email", "email"), f("phone"), f("language")]),
  page("waiting", "Waiting list", "guests", "hourglass", 3, "waitlist", [ref("departure_id"), f("name"), f("email", "email"), num("seats"), sel("state")]),
  page("requests", "Requests", "guests", "message-square", 4, "requests", [ref("program_id"), f("buyer_name"), f("email", "email"), num("people"), day("wish_on"), sel("state"), wide("answer_text")]),
  page("messages", "Messages", "guests", "mail", 5, "messages", [sel("kind"), ref("customer_id"), f("to_address"), sel("state"), when("due_at"), when("sent_at"), f("error")]),
  page("payments", "Payments", "money", "credit-card", 1, "payments", [ref("booking_id"), sumOf("amount"), sel("method"), f("till_receipt"), when("paid_at"), yes("voided"), wide("void_reason")]),
  page("refunds", "Money given back", "money", "undo-2", 2, "refunds", [ref("payment_id"), sumOf("amount"), sel("method"), wide("reason")]),
  page("invoices", "Invoices", "money", "receipt", 3, "invoices", [ref("booking_id"), f("buyer_name"), f("buyer_street"), f("buyer_postcode"), f("buyer_town"), f("buyer_country"), f("buyer_tax_id"), day("due_on"), sel("state"), wide("void_reason")]),
  page("credit-notes", "Credit notes", "money", "receipt-text", 4, "credits", [ref("invoice_id"), sumOf("amount"), wide("reason")]),
  page("resellers", "Resellers", "money", "store", 5, "resellers", [title("name"), sel("kind"), f("email", "email"), f("code"), sel("collects"), sel("terms"), num("percent"), yes("active")]),
  page("statements", "Statements", "money", "file-text", 6, "reseller_statements", [ref("reseller_id"), day("month"), f("invoice_no"), sel("state")]),
  page("suppliers", "Suppliers", "company", "truck", 1, "suppliers", [title("name"), sel("kind"), f("contact_name"), f("email", "email"), f("phone"), num("payment_days"), yes("active"), wide("note")]),
  page("vehicles", "Boats and buses", "company", "ship", 2, "vehicles", [title("name"), sel("kind"), num("places"), yes("active"), wide("note")]),
  page("meeting-points", "Meeting points", "company", "map-pin", 3, "meeting_points", [title("name"), f("street"), f("postcode"), f("town"), yes("active")]),
  page("closures", "Days without tours", "company", "calendar-off", 4, "closures", [title("reason"), day("from_on"), day("to_on"), yes("active")]),
  page("settings", "Company settings", "company", "settings", 5, "settings", [title("name"), f("street"), f("city"), f("phone"), f("email", "email"), f("tax_id"), f("currency"), num("weeks_ahead"), num("hold_minutes"), num("choose_hours")]),
];

export const pages = (): unknown[] =>
  SPECS.map((spec) => ({
    ref: spec.ref,
    template: "page-crud",
    title: { key: `mft.${spec.ref.replaceAll("-", ".")}`, fallback: spec.title },
    titles: titles(spec.title),
    nav: { group: spec.group, icon: spec.icon, order: spec.order },
    bindings: { rows: spec.table },
    config: { form: { v: 2, sections: [{ id: "s1", fields: spec.fields }] } },
  }));
export const PAGE_TABLES: Record<string, string> = Object.fromEntries(SPECS.map((spec) => [spec.ref, spec.table]));
