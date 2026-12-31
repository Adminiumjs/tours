/**
 * A SMALL TOUR COMPANY ON A REAL SERVER, for the tests that act in it as its people do: a desk, two guides, an office,
 * somebody for the money, and the owner, each signed in with their own role; and guests, suppliers and strangers at the
 * public doors. The Super Admin's session sets the company up and proves nothing: what a role may do is tried as that role.
 *
 * On a Friday morning of the server's own clock. Each file has a company of its own.
 */
import { afterAll, beforeAll, expect, vi } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { livePublic } from "../data/public/live.ts";
import type { PublicPort } from "../data/public/port.ts";
import { KEY } from "../manifest/build.ts";
import { addOnBundle, appBundle, boot, Caller, missing, missingAddOns, ok, solve, until, type Bundle, type Engine, type Reply, type Server } from "./contract-harness.ts";
import { FILES, type FileName } from "./files.ts";

/** Why it can't run here, or null. */
export const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
export const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 6241);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
export const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const PREFIX = `${KEY}_`;
/** Friday 11 June 2027, 09:40 in Kiel. */
export const NOW = Date.parse("2027-06-11T07:40:00Z");
export const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000];
export const ZONE = "Europe/Berlin";
export type Row = Record<string, unknown>;
export type Child = Row & { children?: Record<string, readonly (Row & { children?: never })[]> };
export type StaffKey = "desk" | "guide" | "guide2" | "office" | "money" | "owner";
const ROLE: Record<StaffKey, string> = { desk: "Desk", guide: "Guide", guide2: "Guide", office: "Office", money: "Money", owner: "Owner" };
const TWO_FACTORS: ReadonlySet<StaffKey> = new Set(["office", "money", "owner"]);
const EVERYBODY = Object.keys(ROLE) as StaffKey[];
export interface Mail { to: string; subject: string; text: string; html?: string }
/** Whose browser key: the company's page, or one row's private link. */
export type KeyName = "customer" | "link" | "supplier" | "waiting";

export interface CompanyOptions {
  /** Add-ons installed beside the app, from `ADD_ONS_REPO`. */
  addOns?: readonly string[];
  /** As it is right after it was installed: no name, no program, no guide. People can sign in, and that is all. */
  bare?: boolean;
  /** Paid online on the service that is only rehearsed. */
  online?: boolean;
  /** Adminium's own currency, where it isn't the euro; the company's own is then whatever its new row was given. */
  currency?: string;
  /** The app as it is installed; without it, this checkout's. */
  app?: Bundle;
}

// Clocks are moved and mails waited for: thirty seconds are not enough for a whole story.
vi.setConfig({ testTimeout: 300_000 });

/** Opens the company before the file's tests and closes it after. Call it inside a `describe`, once for each database. */
/** Adminium takes no digits in a guest's name: "Guest AB". */
const nameOf = (n: number): string => `Guest ${String.fromCharCode(65 + (Math.floor(n / 26) % 26), 65 + (n % 26))}`;

export function companyOn(engine: Engine, file: FileName, options: CompanyOptions = {}) {
  const port = PORT_BASE + FILES.indexOf(file) * 12 + (["sqlite", "postgres", "mysql"] as const).indexOf(engine as "sqlite") * 4;
  const base = `http://127.0.0.1:${String(port)}`;
  let booted: Server | null = null;
  const up = (): Server => {
    if (booted === null) throw new Error("the server is not up yet");
    return booted;
  };
  /** The Super Admin of the server. */
  const root = new Caller(base, { origin: base });
  let connectionId = "";
  let ids: Record<string, string> = {};
  let clock = NOW;
  let setAt = Date.now();
  /** The server's clock. */
  const now = () => clock + (Date.now() - setAt);
  const iso = (at: number) => new Date(at).toISOString();
  let turn: Promise<unknown> = Promise.resolve();
  /** One move of the clock after the other, and never back. */
  const later = (at: number): Promise<void> => {
    const mine = turn.then(async () => {
      const far = at - now() > 3 * HOUR;
      if (at < now() - 5_000) return;
      await up().setClock(at);
      [clock, setAt] = [at, Date.now()];
      // A day's sign-in is over by then; whoever else is needed signs in again (`again`).
      if (far) await root.signIn(ADMIN.email, ADMIN.password);
    });
    turn = mine.catch(() => undefined);
    return mine;
  };

  const url = (ref: string) => {
    if (ids[ref] === undefined) throw new Error(`the app has no table "${ref}" here`);
    return `/api/v1/data/${connectionId}/${encodeURIComponent(ids[ref])}`;
  };
  const rows = async (ref: string, caller: Caller = root): Promise<Row[]> => {
    const out: Row[] = [];
    for (;;) {
      const page = ok(await caller.get<{ data: Row[] }>(`${url(ref)}?limit=200&offset=${String(out.length)}`)).data;
      out.push(...page);
      if (page.length < 200) return out;
    }
  };
  const row = async (ref: string, id: unknown, caller: Caller = root): Promise<Row> => ok(await caller.get<{ data: Row }>(`${url(ref)}/${String(id)}`)).data;
  const named = (children?: Record<string, readonly Child[]>): Record<string, unknown> | undefined =>
    children === undefined ? undefined : Object.fromEntries(Object.entries(children).map(([ref, list]) => [ref, list.map(({ children: below, ...values }) => ({ values, ...(below === undefined ? {} : { children: named(below as Record<string, readonly Child[]>) }) }))]));
  /** One save: a row, with the rows under it when there are any. */
  const save = (caller: Caller, ref: string, values: Row, children?: Record<string, readonly Child[]>, clientKey?: string): Promise<Reply<{ data: Row }>> =>
    caller.post<{ data: Row }>(url(ref), { values, ...(children === undefined ? {} : { children: named(children) }), ...(clientKey === undefined ? {} : { clientKey }) });
  const change = (caller: Caller, ref: string, id: unknown, values: Row, from?: string): Promise<Reply<{ data: Row }>> => caller.patch<{ data: Row }>(`${url(ref)}/${String(id)}`, { values, ...(from === undefined ? {} : { from }) });
  const make = async (ref: string, values: Row, children?: Record<string, readonly Child[]>, caller: Caller = root): Promise<Row> => ok(await save(caller, ref, values, children), 201).data;
  const set = async (ref: string, id: unknown, values: Row, caller: Caller = root): Promise<Row> => ok(await change(caller, ref, id, values)).data;
  const find = async (ref: string, fits: (r: Row) => boolean, caller: Caller = root): Promise<Row> => {
    const found = (await rows(ref, caller)).find(fits);
    if (found === undefined) throw new Error(`no such row in ${ref}`);
    return found;
  };

  // ── mails ──
  // Written to `day-guests.dev`: Adminium sends nothing to an address kept for examples. All of it ends in the post box of this bench.
  const mails = async (to?: string): Promise<Mail[]> => {
    const list = (await (await fetch(`${up().sink}/messages`)).json()) as (Omit<Mail, "to"> & { to: unknown })[];
    const all = list.map((m) => ({ ...m, to: Array.isArray(m.to) ? m.to.map(String).join(",") : String(m.to) }));
    return to === undefined ? all : all.filter((m) => m.to.toLowerCase().includes(to.toLowerCase()));
  };
  /** Every message the app queued of a kind, for one booking or for all. */
  const told = async (kind: string, link: Row = {}): Promise<Row[]> => (await rows("messages")).filter((m) => m["kind"] === kind && Object.entries(link).every(([k, v]) => String(m[k]) === String(v)));

  // ── strangers, guests and suppliers ──
  let keys: Record<string, string> = {};
  /** A browser at one of the four keys; with a private link it opens that row's session first. */
  const visitor = async (key: KeyName = "customer", link?: string, rehearses = false) => {
    let session: string | null = null;
    // Each from an address of their own: Adminium counts what one visitor does in an hour.
    const from = `10.${Array.from({ length: 3 }, () => String(1 + Math.floor(Math.random() * 250))).join(".")}`;
    const ask = async <T = Row>(method: string, path: string, body?: unknown, more: Record<string, string> = {}): Promise<Reply<{ data: T }>> => {
      for (let n = 0; ; n += 1) {
        const res = await fetch(`${base}/api/v1/public/${path}`, {
          method,
          headers: { authorization: `Bearer ${keys[key]!}`, origin: base, "x-visitor": from, ...(session === null ? {} : { "x-adminium-public-session": session }), ...(rehearses ? root.sessionHeaders(method) : {}), ...(body === undefined ? {} : { "content-type": "application/json" }), ...more },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        const words = await res.text();
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(words);
        } catch {
          // a file
        }
        const error = (parsed as { error?: { code?: string; details?: Record<string, unknown> } } | null)?.error;
        // Adminium counts requests by the minute: past them, the server's clock moves on by one.
        if (res.status === 429 && error?.code === "PUBLIC_RATE_LIMITED" && n < 4) {
          await later(now() + 61_000);
          continue;
        }
        return { status: res.status, body: parsed as { data: T }, code: error?.code, details: error?.details ?? {} };
      }
    };
    const proof = async (purpose = "write"): Promise<Record<string, string>> => {
      const { data } = ok(await ask<{ id: string; salt: string; difficulty: number }>("GET", `challenge?purpose=${purpose}`));
      return { "x-adminium-proof": `${data.id}.${solve(data.salt, data.difficulty)}` };
    };
    const open = async (token: string) => {
      const reply = await ask<{ session: string }>("POST", "claim/token", { token });
      if (reply.status === 200) session = reply.body.data.session;
      return reply;
    };
    if (link !== undefined) ok(await open(link));
    const person = {
      ask,
      proof,
      open,
      signedIn: () => session !== null,
      hold: (token: string | null) => void (session = token),
      list: async (ref: string, query = "limit=100"): Promise<Row[]> => {
        const reply = await ask<Row[]>("GET", `records/${ref}?${query}`);
        return reply.status === 200 ? reply.body.data : [];
      },
      make: async (ref: string, values: Row, children?: Record<string, Row[]>, more: Row = {}) =>
        ask<Row>("POST", `records/${ref}`, { values, ...(children === undefined ? {} : { children: Object.fromEntries(Object.entries(children).map(([k, list]) => [k, list.map((v) => ({ values: v }))])) }), ...more }, await proof()) as Promise<Reply<{ data: Row; link?: { token: string } }>>,
      change: (ref: string, id: unknown, values: Row) => ask<Row>("PATCH", `records/${ref}/${String(id)}`, { values }),
    };
    return person;
  };
  /** To Adminium's own pay page, in the tab of whoever rehearses: "succeeds" pays there and then. What is returned finishes it. */
  const checkout = async (key: KeyName, ref: string, id: unknown, link: string) => {
    const page = await visitor(key, link, true);
    const challenge = ok(await page.ask<{ id: string; salt: string; difficulty: number }>("GET", "challenge?purpose=pay-start")).data;
    const started = await page.ask<{ payUrl: string }>("POST", "payments/start", { ref, id: String(id) }, { "x-adminium-proof": `${challenge.id}.${solve(challenge.salt, challenge.difficulty)}` });
    if (started.status !== 200) return { reply: started, finish: async () => started as Reply };
    const token = new URL(started.body.data.payUrl, base).pathname.split("/").filter((p) => p !== "").at(-1)!;
    const sum = ok(await root.get<{ data?: { id: string; salt: string; difficulty: number } } & { id: string; salt: string; difficulty: number }>(`/pay/api/${token}/challenge`));
    const c = sum.data ?? sum;
    const go = async (path: string, body: unknown, more: Record<string, string> = {}): Promise<Reply<Record<string, string>>> => {
      const res = await fetch(`${base}${path}`, { method: "POST", headers: { origin: base, "content-type": "application/json", ...root.sessionHeaders("POST"), ...more }, body: JSON.stringify(body) });
      const parsed = (await res.json()) as Record<string, string> & { error?: { code: string } };
      return { status: res.status, body: parsed, code: parsed.error?.code, details: {} };
    };
    const opened = await go(`/pay/api/${token}/checkout`, { source: "demo" }, { "x-adminium-proof": `${c.id}.${solve(c.salt, c.difficulty)}` });
    if (opened.status !== 200) return { reply: opened as Reply, finish: async () => opened as Reply };
    const attempt = new URL(opened.body["url"]!, base).pathname.split("/").at(-1)!;
    return {
      reply: opened as Reply,
      attempt,
      finish: async (action = "succeeds"): Promise<Reply> => {
        const done = await go(`/pay/api/demo/${attempt}`, { action });
        if (done.status === 200 && done.body["back"] !== undefined) await root.get(`/pay/api/back/${done.body["back"].split("/").at(-1)!.split("?")[0]!}`);
        return done as Reply;
      },
    };
  };
  /** Signed in by the link in the mail, as a guest does who wants to see all their bookings. */
  const guest = async (email: string) => {
    const page = await visitor();
    const before = (await mails(email)).length;
    ok(await page.ask("POST", "claim/link", { email, lang: "en-US" }, await page.proof("claim")), 202);
    const mail = await until(async () => (await mails(email)).slice(before).find((m) => /#[A-Za-z0-9_-]{20,}/.test(m.text)), `the sign-in mail for ${email}`, 60_000, 250);
    const signed = await page.ask<{ session: string }>("POST", "claim/link/verify", { token: /#([A-Za-z0-9_-]{20,})/.exec(mail.text)![1]! });
    page.hold(ok(signed).data.session);
    return page;
  };

  // ── staff ──
  const staff: Record<StaffKey, { caller: Caller; id: string; email: string; password: string; secret: string | null }> = {} as never;
  const hire = async (who: StaffKey) => {
    const roles = ok(await root.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
    const role = roles.find((r) => r.name === ROLE[who]);
    if (role === undefined) throw new Error(`no role "${ROLE[who]}" among ${roles.map((r) => r.name).join(", ")}`);
    const email = `${who}.${engine}@day-guests.dev`;
    const invited = ok(await root.post<{ invite: { token: string }; user: { id: string } }>("/api/v1/users", { email, name: `${who} person`, roleIds: [role.id] }), 201);
    const password = `${crypto.randomUUID()}Aa1!`;
    ok(await new Caller(base, { origin: base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
    const caller = new Caller(base, { origin: base });
    await caller.signInToScreens(email, password, KEY);
    const secret = TWO_FACTORS.has(who) ? await caller.setUpSecondFactor(password, now()) : null;
    staff[who] = { caller, id: invited.user.id, email, password, secret };
  };

  /** The same person the next day, or after half an hour away: signed in once more. */
  const again = async (who: StaffKey): Promise<void> => {
    const { caller, email, password, secret } = staff[who];
    if (secret === null) await caller.signInToScreens(email, password, KEY);
    else await caller.signInWithCode(email, password, secret, now(), KEY);
  };

  // ── the company ──
  const at: Record<"settings" | "quay" | "boat" | "harbour" | "adult" | "child" | "jule" | "tarek", Row> = {} as never;
  let made = 0;
  /** A departure so many hours from now, on sale. */
  const departure = (hours: number, more: Row = {}, caller: Caller = root): Promise<Row> => {
    const starts = now() + hours * HOUR;
    return make("departures", { program_id: at.harbour["id"], starts_at: iso(starts), ends_at: iso(starts + 2 * HOUR), language: "en-US", places: 12, ...more }, undefined, caller);
  };
  /** A booking at the desk, held and not paid yet. */
  const booking = async (of: Row, party: { adults?: number; children?: number; more?: Row } = {}, caller: Caller = staff.desk.caller): Promise<Row> => {
    made += 1;
    const { adults = 2, children = 0, more = {} } = party;
    return make(
      "bookings",
      { program_id: of["program_id"], departure_id: of["id"], buyer_name: nameOf(made), email: `guest.${String(made)}.${file}.${engine}@day-guests.dev`, language: "en-US", seats: adults + children, acknowledged: true, ...more },
      { booking_lines: [...(adults > 0 ? [{ price_id: at.adult["id"], qty: adults }] : []), ...(children > 0 ? [{ price_id: at.child["id"], qty: children }] : [])] },
      caller,
    );
  };
  /** A stranger books on the company's page: the reply, and when it was taken the booking's id and its private link. */
  const books = async (of: Row, party: { adults?: number; children?: number; more?: Row; codes?: string[] } = {}, more: Row = {}) => {
    made += 1;
    const { adults = 1, children = 0 } = party;
    const email = String(party.more?.["email"] ?? `online.${String(made)}.${file}.${engine}@day-guests.dev`);
    const reply = (await (await visitor()).make(
      refOf("book"),
      { program_id: of["program_id"], departure_id: of["id"], buyer_name: nameOf(made), email, language: "en-US", seats: adults + children, acknowledged: true, ...party.more },
      {
        booking_lines: [...(adults > 0 ? [{ price_id: at.adult["id"], qty: adults }] : []), ...(children > 0 ? [{ price_id: at.child["id"], qty: children }] : [])],
        ...(party.codes === undefined ? {} : { booking_codes: party.codes.map((typed) => ({ typed })) }),
      },
      more,
    )) as Reply<{ data: Row; link?: { token: string } }>;
    return { reply, email, id: reply.status === 201 ? reply.body.data["id"] : null, link: reply.status === 201 ? reply.body.link!.token : "" };
  };
  /** The same, paid and booked: the money at the till, so that no service is needed. */
  const guestBooked = async (of: Row, party: Parameters<typeof books>[1] = {}) => {
    const made = await books(of, party);
    ok(made.reply, 201);
    await pays({ id: made.id });
    await set("bookings", made.id, { state: "booked" }, staff.desk.caller);
    return { ...made, id: made.id, page: await visitor("link", made.link) };
  };
  /** Paid at the till, whole or in part; a booking paid whole is booked. */
  const pays = async (of: Row, amount?: string, caller: Caller = staff.desk.caller): Promise<Row> => {
    const due = amount ?? String((await row("bookings", of["id"]))["due"]);
    return make("payments", { booking_id: of["id"], amount: due, method: "till", till_receipt: `T-${String((made += 1))}` }, undefined, caller);
  };
  const booked = async (of: Row, party: Parameters<typeof booking>[1] = {}): Promise<Row> => {
    const held = await booking(of, party);
    await pays(held);
    return set("bookings", held["id"], { state: "booked" }, staff.desk.caller);
  };

  beforeAll(async () => {
    booted = await boot(engine, port, `trs_${file.replaceAll("-", "_")}_${engine}${SUFFIX}`, { CONTRACT_NOW: String(NOW) });
    [clock, setAt] = [NOW, Date.now()];
    await root.signIn(ADMIN.email, ADMIN.password);
    await later(NOW);
    connectionId = ok(await root.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
    ok(await root.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: options.currency ?? "EUR" }));
    const upload = async (kind: "apps" | "add-ons", b: Bundle) => {
      const reply = await root.post(`/api/v1/${kind}/upload?expectedSha512=${encodeURIComponent(b.integrity)}`, b.buffer);
      expect([200, 201], `${b.key}: ${JSON.stringify(reply.body).slice(0, 1500)}`).toContain(reply.status);
    };
    const beside = (options.addOns ?? []).map(addOnBundle);
    for (const b of beside) await upload("add-ons", b);
    const app = options.app ?? appBundle();
    await upload("apps", app);
    const body = { key: app.key, version: app.version, connectionId };
    const { plan } = ok(await root.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", body));
    expect(plan.installable, JSON.stringify({ ...plan, create: undefined, references: undefined }).slice(0, 3000)).toBe(true);
    const installed = ok(await root.post<{ rules: { skipped: unknown[] } }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: beside.map(({ key, version }) => ({ key, version })) }));
    expect(JSON.stringify(installed.rules.skipped)).toBe("[]");
    const schema = ok(await root.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
    ids = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX) || /^(offers|earnings)_/.test(t.name)).map((t) => [t.name.startsWith(PREFIX) ? t.name.slice(PREFIX.length) : t.name.replace("_", "/"), t.id]));
    ok(await root.put("/api/v1/settings/email", { publicOrigin: base }));
    if (options.bare === true) {
      for (const who of EVERYBODY) await hire(who);
      return void (await later(now() + 31_000));
    }
    ok(await root.put("/api/v1/public-api", { enabled: true }));
    ok(await root.put("/api/v1/privacy/notice", { businessName: "Lotsenweg Touren", noticeUrl: "https://example.com/privacy" }));
    const doc = ok(await new Caller(base).get<{ publishableKey: string; publicKeys?: Record<string, string> }>(`/apps/${KEY}/customer/surface-config.json`));
    keys = { ...doc.publicKeys, customer: doc.publishableKey };
    for (const who of EVERYBODY) await hire(who);

    const company = { name: "Lotsenweg Touren", street: "Am Kai 4", city: "24103 Kiel", country: "DE", no_withdrawal: "1", ...(options.currency === undefined ? { currency: "EUR" } : {}), email: "hallo@day-guests.dev", phone: "0431 0000 42", transfer_holder: "Lotsenweg Touren", transfer_iban: "DE00 0000 0000 0000 0000 00" };
    const [found] = await rows("settings");
    at.settings = found === undefined ? await make("settings", company) : await set("settings", found["id"], company);
    const words = (en: string) => ({ "en-US": en });
    at.quay = await make("meeting_points", { name: "Quay 4", street: "Am Kai 4", postcode: "24103", town: "Kiel", how_to_find: words("By the blue sign.") });
    at.boat = await make("vehicles", { name: "Lotte", kind: "boat", places: 12 });
    at.harbour = await make("programs", { name: "Harbour by boat", slug: "harbour-by-boat", kind: "boat", minutes: 120, places: 12, minimum: 4, meeting_point_id: at.quay["id"], part_hours: 12, tax_rate: "19.00" });
    await make("program_texts", { program_id: at.harbour["id"], language: "en-US", title: "Harbour by boat", short: "Two hours on the water." });
    at.adult = await make("program_prices", { program_id: at.harbour["id"], label: "Adult", price: "38.00", seats: 1, is_adult: 1 });
    at.child = await make("program_prices", { program_id: at.harbour["id"], label: "Child", price: "19.00", seats: 1, is_adult: 0, age_to: 14 });
    at.harbour = await set("programs", at.harbour["id"], { state: "on_sale" });
    for (const [key, name, who] of [["jule", "Jule Harms", "guide"], ["tarek", "Tarek Nasser", "guide2"]] as const) {
      at[key] = await make("guides", { name, user_id: staff[who].id, email: staff[who].email, pay_tour: "60.00" });
      await make("program_guides", { program_id: at.harbour["id"], guide_id: at[key]["id"] });
    }
    if (options.online === true) {
      ok(await root.post("/api/v1/payments/apps/switch", { connectionId, appKey: KEY, enabled: true }));
      ok(await root.put("/api/v1/payments/rehearsal", { on: true }));
    }
    // Adminium reads which rows an app has made for it at most every 30 seconds: a company opens later than that.
    await later(now() + 31_000);
  }, 600_000);
  afterAll(async () => {
    const odd = booted?.log().split("\n").filter((line) => /"level":(50|60)|could not be (made|heard|sent)/.test(line)) ?? [];
    if (odd.length > 0) console.warn(engine, "errors in the server's log:", odd.length, odd.slice(0, 4).join("\n").slice(0, 3000));
    await booted?.stop();
  });
  type Init = Parameters<typeof fetch>[1];
  /** A tab of its own, with the port of the guests' page in it. A tab opened inside another gives that one its window back. */
  const inTab = async (keysOf: () => Promise<{ publishableKey: string; publicKeys: Record<string, string> }>, headers: (init: Init) => Record<string, string>, run: (page: PublicPort) => Promise<void>): Promise<void> => {
    const tab = new Map<string, string>();
    const store = { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v), removeItem: (k: string) => void tab.delete(k) };
    const outer = (globalThis as { window?: unknown }).window;
    vi.stubGlobal("window", { sessionStorage: store, localStorage: store, location: new URL(base) });
    try {
      await run((await livePublic({ baseUrl: base, ...(await keysOf()) }, { fetchImpl: (input, init) => fetch(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers)), ...headers(init), origin: base } }) }))!);
    } finally {
      if (outer === undefined) vi.unstubAllGlobals();
      else vi.stubGlobal("window", outer);
    }
  };
  /** The guests' page as a stranger has it. */
  const inBrowser = (run: (page: PublicPort) => Promise<void>): Promise<void> =>
    inTab(async () => {
      const { publishableKey, publicKeys = {} } = ok(await new Caller(base).get<{ publishableKey: string; publicKeys?: Record<string, string> }>(`/apps/${KEY}/customer/surface-config.json`));
      return { publishableKey, publicKeys };
    }, () => ({}), run);
  /**
   * The same page as somebody has it who rehearses paying: what they book there is a trial, and can be paid with no service. The
   * page's own keys and the guest's own link decide what they may read and change, as for everybody.
   */
  const rehearsed = (run: (page: PublicPort) => Promise<void>): Promise<void> =>
    inTab(() => {
      const { customer, ...publicKeys } = keys;
      return Promise.resolve({ publishableKey: customer!, publicKeys });
    }, (init) => root.sessionHeaders(init?.method ?? "GET"), run);
  return {
    base, server: up, inBrowser, rehearsed, root, at, staff, now, iso, later, url, rows, row, find, save, change, make, set, mails, told, visitor, checkout, guest, hire, again, departure, booking, books, guestBooked, pays, booked,
    ids: () => ids, connection: () => connectionId, keys: () => keys, until,
  };
}
export type Company = ReturnType<typeof companyOn>;
export { missingAddOns, ok, until };
