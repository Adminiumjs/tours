/**
 * The guests' port on the made-up company: the manifest's own doors (what each may read, write and how far it reaches) over
 * the rows in memory, so a page on the sample is told no more than on a real Adminium. Money goes nowhere: paying is done
 * at once.
 */
import { SessionPortError } from "@adminiumjs/app-kit/staff";

import { PUBLIC_ACCESS } from "../../manifest/public.ts";
import { TABLES } from "../../manifest/tables.ts";
import { idOf, str, type Row } from "../rows.ts";
import { ADMINIUM, type World } from "../world.ts";
import { LEGAL } from "../sample/legal.ts";
import { PLACES } from "../sample/words.ts";
import fjord from "./pics/fjord.svg";
import pier from "./pics/pier.svg";
import quay from "./pics/quay.svg";
import tabletop from "./pics/table.svg";
import { Refused, type Door, type DoorQuery, type KeyName, type PublicPort, type Room } from "./port.ts";

interface Filter { column: string; op: string; value?: unknown }
interface Entry {
  table: string;
  key?: string;
  name?: string;
  kind?: string;
  methods: string[];
  select?: string[];
  filters?: Filter[];
  writable?: string[];
  writableValues?: Record<string, unknown[]>;
  writableWhen?: { state: string[] };
  requires?: string[];
  defaults?: Row;
  visibleWith?: { table: string; via: string };
  children?: Record<string, { writable: string[]; min?: number; max?: number }>;
}
const ENTRIES = PUBLIC_ACCESS as unknown as Entry[];
const find = (table: string, key: KeyName, post = false, name?: string) =>
  ENTRIES.find((e) => e.table === table && (e.key ?? "customer") === key && e.kind === undefined && e.methods.includes("POST") === post && (name === undefined || e.name === name))!;
/** Each door's entry in the manifest, and what it hangs off when it gives a claimed row's own. */
const DOORS: Record<Exclude<Door, "room">, Entry> = {
  settings: find("settings", "customer"), programs: find("programs", "customer"), texts: find("program_texts", "customer"), prices: find("program_prices", "customer"), places: find("meeting_points", "customer"), departures: find("departures", "customer"),
  book: find("bookings", "customer", true), join_list: find("waitlist", "customer", true), ask_private: find("requests", "customer", true),
  me: find("customers", "customer"), my_bookings: find("bookings", "customer", false, "my_bookings"), my_voucher: find("bookings", "customer", false, "my_voucher"), my_lines: find("booking_lines", "customer"), my_names: find("booking_people", "customer"), my_payments: find("payments", "customer"), my_refunds: find("refunds", "customer"),
  own_booking: find("bookings", "link", false, "own"), own_voucher: find("bookings", "link", false, "own_voucher"), own_lines: find("booking_lines", "link"), own_names: find("booking_people", "link"), own_payments: find("payments", "link"), own_refunds: find("refunds", "link"), other_days: find("departures", "link"), bank: find("settings", "link"),
  part: find("departure_parts", "supplier"), supplier_place: find("meeting_points", "supplier"), supplier_settings: find("settings", "supplier"), place_on_list: find("waitlist", "waiting"), waiting_settings: find("settings", "waiting"),
};
/** What each private link opens: the one row that carries it. */
const LINKED: Record<Exclude<KeyName, "customer">, string> = { link: "bookings", supplier: "departure_parts", waiting: "waitlist" };
/** The made-up company has drawings where a real one has photographs, by a tour's address and a meeting point's name. */
const DRAWN: Record<string, string> = {
  "harbour-walk": quay, "fjord-trip": fjord, "cheese-and-cider": tabletop,
  ...Object.fromEntries(([[PLACES.clock, quay], [PLACES.pier, pier], [PLACES.cellar, tabletop]] as const).flatMap(([place, picture]) => Object.values(place.name.texts).map((name) => [name, picture]))),
};
const OPEN_TO_ALL: readonly Door[] = ["settings", "programs", "texts", "prices", "places", "departures"];
/** One voucher the made-up company gave out; every other code is none. */
export const SAMPLE_VOUCHER = { code: "TOUREN150", worth: 150 };
const HELD = TABLES.find((t) => t.ref === "bookings")!.capacity as { countWhere: { values: string[] } };

export function samplePublic(world: World, { signedIn = null as string | null } = {}): PublicPort {
  const claimed = new Map<KeyName, string>(signedIn === null ? [] : [["customer", signedIn]]);
  const table = (ref: string): Row[] => world.read(ADMINIUM, ref);
  const no = (status: number, code: string, message = code): never => {
    throw new Refused(status, code, message);
  };
  const keyFor = (door: Door): KeyName => ((DOORS[door as "me"].key ?? "customer") as KeyName);
  const holds = (row: Row, { column, op, value }: Filter): boolean => {
    const v = row[column];
    if (op === "not-before-now") return Date.parse(String(v)) >= world.now();
    if (op === "in") return (value as unknown[]).some((x) => String(x) === String(v));
    if (op === "eq") return typeof value === "boolean" ? Boolean(v) === value : String(v ?? "") === String(value);
    const [a, b] = [String(v), String(value)];
    return v !== null && v !== undefined && (op === "gte" ? a >= b : op === "lte" ? a <= b : op === "gt" ? a > b : a < b);
  };
  /** The rows a door gives this visitor, whole. */
  const within = (door: Exclude<Door, "room">): Row[] => {
    const entry = DOORS[door];
    const mine = claimed.get(keyFor(door));
    if (!OPEN_TO_ALL.includes(door) && mine === undefined) return [];
    let list = table(entry.table).filter((r) => (entry.filters ?? []).every((f) => holds(r, f)));
    if (door === "me") list = list.filter((r) => String(r["id"]) === mine);
    else if (door === "my_bookings" || door === "my_voucher") list = list.filter((r) => String(r["customer_id"]) === mine);
    else if (entry.key !== undefined && LINKED[entry.key as "link"] === entry.table) list = list.filter((r) => String(r["id"]) === mine);
    if (entry.visibleWith !== undefined) {
      const { table: above, via } = entry.visibleWith;
      const parents = new Set((above === "programs" ? within("programs") : within(entry.key === undefined ? "my_bookings" : "own_booking")).map((r) => String(r["id"])));
      list = list.filter((r) => parents.has(String(r[via])));
    }
    return list;
  };
  const shown = (entry: Entry, row: Row): Row => {
    const out = Object.fromEntries((entry.select ?? []).map((c) => [c, row[c] ?? null]));
    if ("code" in out && Number(row["code_open"] ?? 0) === 0) out["code"] = null;
    return out;
  };
  const rows = async (door: Door, { where = [], order, limit }: DoorQuery = {}): Promise<Row[]> => {
    await Promise.resolve();
    if (door === "room") return [];
    const [column, way] = (order ?? "id.asc").split(".") as [string, string];
    const found = within(door).filter((r) => where.every((w) => holds(r, w)));
    found.sort((a, b) => (way === "desc" ? -1 : 1) * String(a[column] ?? "").localeCompare(String(b[column] ?? ""), "en", { numeric: true }));
    return found.slice(0, limit ?? found.length).map((r) => shown(DOORS[door], r));
  };
  const checked = (entry: Entry, values: Row, children: Record<string, readonly Row[]> = {}, quote = false): Row => {
    for (const [column, v] of Object.entries(values)) {
      if (!(entry.writable ?? []).includes(column)) no(400, "PUBLIC_WRITE_REFUSED", `"${column}" is not written here`);
      if (entry.writableValues?.[column]?.includes(v) === false && v !== null) no(400, "PUBLIC_WRITE_REFUSED", `"${column}" is not written so`);
    }
    // What a price does not hang on may still be missing while it is only asked for.
    if (entry.methods.includes("POST") && !quote) for (const column of entry.requires ?? []) if ((values[column] ?? "") === "") no(400, "PUBLIC_WRITE_REFUSED", `"${column}" is missing`);
    for (const [ref, list] of Object.entries(children)) {
      const rule = entry.children?.[ref];
      if (rule === undefined || list.some((r) => Object.keys(r).some((c) => !rule.writable.includes(c))) || list.length > (rule.max ?? Infinity)) no(400, "PUBLIC_WRITE_REFUSED", `"${ref}" is not written so`);
    }
    // No digits in a name: nobody sends an advertisement in the company's name.
    for (const column of ["buyer_name", "name"]) if (/\d/.test(String(values[column] ?? ""))) no(400, "PUBLIC_WRITE_REFUSED", `"${column}" takes no digits`);
    return { ...entry.defaults, ...values };
  };
  /** What a save says no with, as a public page hears it. */
  const asPublic = <T,>(run: () => T): T => {
    try {
      return run();
    } catch (error) {
      if (error instanceof SessionPortError) throw new Refused(error.status, error.code === "CAPACITY_FULL" ? "PUBLIC_SOLD_OUT" : error.status === 422 ? "PUBLIC_WRITE_REFUSED" : error.code, error.message, (error.details ?? {}) as Record<string, unknown>);
      throw error;
    }
  };
  /** What a code takes off, as the add-on for offers would: a voucher pays what it is worth, and a code that is none is refused. */
  const reduced = (entry: Entry, values: Row, children: Record<string, readonly Row[]>): Row => {
    const codes = (children["booking_codes"] ?? []).map((c) => String(c["typed"]).trim().toUpperCase());
    if (codes.length === 0) return values;
    if (codes.some((c) => c !== SAMPLE_VOUCHER.code)) no(400, "PUBLIC_WRITE_REFUSED", "This is not a valid code.");
    const { subtotal } = world.dryRun(ADMINIUM, entry.table, { ...values, departure_id: null }, children).row;
    return { ...values, discount: Math.min(Number(subtotal ?? 0), SAMPLE_VOUCHER.worth) };
  };
  /** The guest a new row belongs to: known by the address, or new. */
  const guestOf = (values: Row): Row => {
    const email = String(values["email"] ?? "").trim().toLowerCase();
    const known = table("customers").find((c) => c["email"] === email);
    return known ?? world.save(ADMINIUM, "customers", { email, name: values["buyer_name"] ?? values["name"] ?? null, phone: values["phone"] ?? null, language: values["language"] ?? null });
  };
  const port: PublicPort = {
    source: "sample",
    now: () => world.now(),
    zone: () => world.zone,
    currency: () => world.currency,
    company: () => shown(DOORS.settings, table("settings")[0] ?? {}),
    rows,
    opens: () => true,
    row: async (door, id) => (await rows(door)).find((r) => String(r["id"]) === id) ?? null,
    picture: (_door, row, column) => (str(row[column]) !== null ? `${import.meta.env.BASE_URL}${String(row[column])}` : column === "photo" ? (DRAWN[String(row["slug"] ?? row["name"])] ?? null) : null),
    quote: async (door, values, children = {}) => {
      await Promise.resolve();
      const entry = DOORS[door as "book"];
      const checkedValues = asPublic(() => reduced(entry, checked(entry, values, children, true), children));
      let room = true;
      const dry = (more: Row) => world.dryRun(ADMINIUM, entry.table, { ...checkedValues, ...more }, children);
      const got = asPublic(() => {
        try {
          return dry({});
        } catch (error) {
          if ((error as { code?: string }).code !== "CAPACITY_FULL") throw error;
          room = false;
          return dry({ departure_id: null });
        }
      });
      return { row: shown(entry, got.row), children: got.children, room };
    },
    make: async (door, values, { children = {}, expect, clientKey } = {}) => {
      await Promise.resolve();
      const entry = DOORS[door as "book"];
      const all = asPublic(() => reduced(entry, checked(entry, values, children), children));
      return asPublic(() => {
        if (expect !== undefined && Number(world.dryRun(ADMINIUM, entry.table, all, children).row["total"]) !== Number(expect)) no(409, "PUBLIC_PRICE_CHANGED", "The price is another one now.");
        // The same press again, after a line that broke: the row it made is given once more.
        const again = clientKey === undefined ? undefined : table(entry.table).find((r) => r["client_key"] === clientKey);
        const row = again ?? world.save(ADMINIUM, entry.table, { ...all, customer_id: guestOf(values)["id"], ...(clientKey === undefined ? {} : { client_key: clientKey }) }, children);
        const key = (Object.keys(LINKED) as Exclude<KeyName, "customer">[]).find((k) => LINKED[k] === entry.table);
        if (key === "link") claimed.set("link", String(row["id"]));
        return { row: shown(entry, row), token: key === "link" ? str(row["link_token"]) : null };
      });
    },
    change: async (door, id, patch) => {
      await Promise.resolve();
      const entry = DOORS[door as "own_booking"];
      const row = within(door as "own_booking").find((r) => String(r["id"]) === id) ?? no(404, "PUBLIC_NOT_FOUND");
      if (entry.writableWhen?.state.includes(String(row["state"])) === false) no(409, "PUBLIC_WRITE_REFUSED", "It is no longer changed.");
      return asPublic(() => shown(entry, world.update(ADMINIUM, entry.table, id, checked(entry, patch))));
    },
    room: async (programs) => {
      await Promise.resolve();
      const taken = (id: unknown) => table("bookings").filter((b) => String(b["departure_id"]) === String(id) && HELD.countWhere.values.includes(String(b["state"]))).reduce((sum, b) => sum + Number(b["seats"]), 0);
      return new Map(
        within("departures")
          .filter((d) => programs.includes(String(d["program_id"])))
          .map((d): [string, Room] => {
            const left = Number(d["places"]) - taken(d["id"]);
            const over = d["sales_close_at"] !== null && Date.parse(String(d["sales_close_at"])) <= world.now();
            return [String(d["id"]), { state: over ? "ended" : left <= 0 ? "soldout" : "on", left: !over && left > 0 && left < 6 ? left : null }];
          }),
      );
    },
    open: async (key, token) => {
      const row = table(LINKED[key]).find((r) => r["link_token"] === token);
      if (row !== undefined) claimed.set(key, String(row["id"]));
      return row !== undefined;
    },
    holds: (key) => claimed.has(key),
    lapsed: () => false,
    sendLink: async () => undefined,
    openSignIn: async (token) => {
      const guest = table("customers").find((c) => idOf(c["id"]) === token);
      if (guest !== undefined) claimed.set("customer", token);
      return guest !== undefined;
    },
    // Any six digits open the sample: there is no mail to read them in.
    enterCode: async (email, code) => {
      const guest = table("customers").find((c) => c["email"] === email.trim().toLowerCase());
      if (guest === undefined || !/^\d{6}$/.test(code)) return false;
      claimed.set("customer", String(guest["id"]));
      return true;
    },
    signOut: async () => claimed.clear(),
    newLink: async () => undefined,
    canPay: async () => true,
    pay: async (door, id) => {
      const row = within(door as "own_booking").find((r) => String(r["id"]) === id) ?? no(404, "PUBLIC_NOT_FOUND");
      if (Number(row["due"]) <= 0 || Number(row["not_right"]) !== 0) no(409, "PUBLIC_PAYMENT_REFUSED", "There is nothing to pay.");
      asPublic(() => {
        world.save(ADMINIUM, "payments", { booking_id: id, amount: row["due"], method: "online" });
        if (["held", "offered", "awaiting_transfer"].includes(String(row["state"]))) world.update(ADMINIUM, "bookings", id, { state: "booked" });
      });
      return "";
    },
    payment: async (door, id) => {
      const row = within(door as "own_booking").find((r) => String(r["id"]) === id);
      return row !== undefined && Number(row["paid"] ?? 0) > 0 && Number(row["due"]) <= 0 ? "paid" : "none";
    },
    myData: async () => new Blob([JSON.stringify({ me: await rows("me"), bookings: await rows("my_bookings") }, null, 2)], { type: "application/json" }),
    forgetMe: async () => {
      const id = claimed.get("customer") ?? no(401, "PUBLIC_CLAIM_REQUIRED");
      world.update(ADMINIUM, "customers", id, { name: null, phone: null, forgotten_at: new Date(world.now()).toISOString() });
      claimed.clear();
    },
    legal: async () => LEGAL,
  };
  return port;
}
