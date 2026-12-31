/** The guests' port on a live Adminium: a public client for each browser key, made when its first door is asked. */
import { createPublicClient, pictureUrl, PublicApiError, type PublicClient, type HeldSession, type PublicConfig, type TreeRows } from "@adminiumjs/public-client";
import type { CustomerConfig } from "@adminiumjs/public-client/config";
import { frameStore } from "@adminiumjs/public-client/frame";

import { APP_KEY } from "../../surface-nav.ts";
import { codeOf, idOf, type Row } from "../rows.ts";
import { keyOf, refOf } from "./doors.ts";
import { LEGAL_KINDS, Refused, SIGNED_OUT, type Door, type DoorQuery, type KeyName, type PublicPort, type Room } from "./port.ts";

/** The most rows a door gives at once. */
const PAGE = 100;
const said = (error: unknown): never => {
  if (error instanceof PublicApiError) throw new Refused(error.status, error.code, error.message, (error as { params?: Record<string, unknown> }).params ?? {});
  throw error;
};
const below = (children: Record<string, readonly Row[]> | undefined): TreeRows | undefined => (children === undefined ? undefined : Object.fromEntries(Object.entries(children).map(([ref, rows]) => [ref, rows.map((values) => ({ values }))])));
/** A key is text everywhere in this app, as it stands in an address. */
const keyed = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "number" && (k === "id" || k.endsWith("_id")) ? String(v) : v]));

/** What the tab kept of a sign-in; nothing when it is over, or was none. */
function heldIn(text: string | null): HeldSession | null {
  try {
    const held = JSON.parse(text ?? "null") as HeldSession | null;
    return typeof held?.token === "string" && held.expiresAt > Date.now() ? held : null;
  } catch {
    return null;
  }
}

/** Null when the page has no key to ask with. */
export async function livePublic(config: Pick<CustomerConfig, "baseUrl" | "publishableKey" | "publicKeys" | "rehearsal">, { framed = false, fetchImpl }: { framed?: boolean; fetchImpl?: typeof fetch } = {}): Promise<PublicPort | null> {
  const clients = new Map<KeyName, PublicClient>();
  const configs = new Map<KeyName, PublicConfig>();
  // A tab that is loaded again, or comes back from the pay page, keeps the row it was opened on and who signed in: in this tab only.
  const store = frameStore();
  const kept = (key: KeyName) => `${APP_KEY}-link-${key}`;
  const SIGNED_IN = `${APP_KEY}-signed-in`;
  const session = heldIn(store.get(SIGNED_IN));
  const lapsed = session === null && store.get(SIGNED_IN) !== null;
  if (lapsed) store.remove(SIGNED_IN);
  const keep = (held: HeldSession | null) => (held === null ? store.remove(SIGNED_IN) : store.set(SIGNED_IN, JSON.stringify(held)));
  // Whoever of the company rehearses paying has a token of their own from Adminium: what they pay is a trial.
  const client = (key: KeyName): PublicClient => {
    const made = clients.get(key);
    if (made !== undefined) return made;
    const publishableKey = key === "customer" ? config.publishableKey : config.publicKeys?.[key];
    const next = publishableKey === undefined ? null : createPublicClient({ baseUrl: config.baseUrl, publishableKey, humanCheck: { claim: true }, framed, csrfToken: () => config.rehearsal?.csrfToken, ...(fetchImpl === undefined ? {} : { fetch: fetchImpl }), ...(key === "customer" ? { onSessionChange: keep, ...(session === null ? {} : { session }) } : {}) });
    if (next === null) throw new Refused(404, "PUBLIC_KEY_MISSING", `this page has no key "${key}"`);
    clients.set(key, next);
    return next;
  };
  if (config.publishableKey === "") return null;
  const site = await client("customer").config();
  configs.set("customer", site);
  const offset = site.now === undefined ? 0 : Date.parse(site.now) - Date.now();

  const open = async (key: KeyName, token: string): Promise<boolean> => {
    // A sign-in link by mail is one thing, the link a row carries another.
    const opened = await (key === "customer" ? client(key).openLink(token).then((home) => home !== false) : client(key).openShared(token).then((how) => how === "opened")).catch((error: unknown) => {
      if (error instanceof PublicApiError && error.status < 500 && error.status !== 429) return false;
      return said(error);
    });
    if (!opened) return false;
    if (key !== "customer") store.set(kept(key), token);
    configs.set(key, await client(key).config().catch(said));
    return true;
  };
  const over = (error: unknown): boolean => error instanceof PublicApiError && error.code === "PUBLIC_REF_NOT_FOUND";
  /**
   * What somebody opened lasts half an hour. A page left open longer opens its private link once more by itself, and asks
   * again. Signing in by mail is not repeated for anybody: what is theirs is said to be over, and the shop window is read
   * once more as a stranger reads it.
   */
  const still = async <T>(door: Door, run: (at: PublicClient) => Promise<T>): Promise<T> => {
    const key = keyOf(door);
    try {
      return await run(client(key));
    } catch (error) {
      if (!over(error)) return said(error);
      if (key === "customer") {
        if (!client(key).isClaimed()) return said(error);
        // A door may be shut to everybody (what makes vouchers was switched off): whoever is signed in stays signed in.
        if (door === "my_voucher" && (await client(key).list(refOf("me"), { limit: 1 }).then(() => true, () => false))) return said(error);
        await client(key).signOut().catch(() => undefined);
        if (door === "me" || door.startsWith("my_")) throw new Refused(401, SIGNED_OUT, "Signed out after half an hour.");
      } else {
        const token = store.get(kept(key));
        if (token === null || !(await open(key, token))) return said(error);
      }
      return run(client(key)).catch(said);
    }
  };

  const rows = async (door: Door, { where = [], order, limit = Number.POSITIVE_INFINITY }: DoorQuery = {}): Promise<Row[]> => {
    const out: Row[] = [];
    for (;;) {
      const ask = Math.min(PAGE, limit - out.length);
      const { data } = await still(door, (at) => at.list<Row>(refOf(door), { limit: ask, offset: out.length, ...(order === undefined ? {} : { order }), ...(where.length === 0 ? {} : { where: { and: [...where] } as never }) }));
      out.push(...data.map(keyed));
      if (data.length < ask || out.length >= limit) return out;
    }
  };
  const [company = {}] = await rows("settings").catch((error: unknown) => {
    // A page that may not read them says nothing of the company; anything else is a fault, and is heard.
    if (error instanceof Refused) return [] as Row[];
    throw error;
  });
  for (const key of ["link", "supplier", "waiting"] as const) {
    const token = store.get(kept(key));
    if (token !== null && config.publicKeys?.[key] !== undefined && !(await open(key, token).catch(() => true))) store.remove(kept(key));
  }
  await client("customer").resume().catch(() => false);
  /** What this page prints beside every price. */
  const shown = codeOf(site.currency) ?? codeOf(company["currency"]) ?? "EUR";
  /** A payment is asked in the currency of the company's settings: where that is another one than the page prints, nothing is paid. */
  const asksAsShown = (settings: Row | undefined): boolean => (codeOf(settings?.["currency"]) ?? shown) === shown;

  return {
    source: "live",
    now: () => Date.now() + offset,
    zone: () => site.timezone,
    currency: () => shown,
    company: () => company,
    rows,
    opens: (door) => configs.get(keyOf(door))?.refs[refOf(door)] !== undefined,
    row: async (door, id) => (await rows(door)).find((r) => String(r["id"]) === id) ?? null,
    picture: (door, row, column) => {
      const said = configs.get(keyOf(door));
      const id = idOf(row["id"]);
      return said === undefined || id === null ? null : pictureUrl(config.baseUrl, said, refOf(door), id, column, row[column]);
    },
    quote: async (door, values, children) => {
      const got = await still(door, (at) => at.quote<Row>(refOf(door), { values, ...(children === undefined ? {} : { children: below(children)! }) }));
      return { row: keyed(got.data), children: Object.fromEntries(Object.entries(got.children).map(([ref, list]) => [ref, list.map((r) => keyed(r.data))])), room: got.capacity.every((c) => c.state === "available") };
    },
    make: async (door, values, { children, expect, clientKey } = {}) => {
      const all = clientKey === undefined ? values : { ...values, client_key: clientKey };
      const made = await still(door, (at) => at.createTree<Row>(refOf(door), { values: all, ...(children === undefined ? {} : { children: below(children)! }), ...(expect === undefined ? {} : { expect: { total: expect } }) }));
      if (made.link !== null && made.link.key !== "customer") await open(made.link.key as KeyName, made.link.token);
      return { row: keyed(made.data), token: made.link?.token ?? null };
    },
    change: async (door, id, patch) => keyed(await still(door, (at) => at.update<Row>(refOf(door), id, patch))),
    room: async (programs) => {
      const all = await Promise.all(programs.map((under) => still("room", (at) => at.parentAvailability(refOf("room"), { under }))));
      return new Map(all.flat().map((r): [string, Room] => [String(r.id), { state: r.state, left: r.left ?? null }]));
    },
    open,
    holds: (key) => (clients.get(key)?.isClaimed() ?? false),
    lapsed: () => lapsed,
    sendLink: async (email, lang) => void (await client("customer").requestLink({ email, lang }).catch(said)),
    openSignIn: (token) => open("customer", token),
    enterCode: async (email, code) => (await client("customer").verifyLinkCode({ email, code }).catch(said)).ok,
    signOut: async () => {
      await client("customer").signOut().catch(said);
      for (const key of ["link", "supplier", "waiting"] as const) store.remove(kept(key));
    },
    newLink: (booking) => still("my_bookings", (at) => at.newLink(refOf("my_bookings"), booking)),
    canPay: async () => asksAsShown(company) && (await client(clients.has("link") ? "link" : "customer").payments.available().catch(() => ({ online: false }))).online,
    pay: async (door, id) => {
      // Read again: the settings may have changed since this page was opened.
      if (!asksAsShown((await rows("settings"))[0])) throw new Refused(409, "OTHER_CURRENCY", "Payments are asked in another currency than this page shows.");
      return (await still(door, (at) => at.payments.start(refOf(door), id))).payUrl;
    },
    payment: async (door, id) => (await still(door, (at) => at.payments.state(refOf(door), id))).state,
    myData: async () => (await still("me", (at) => at.downloadMyData())).blob,
    forgetMe: async () => void (await still("me", (at) => at.forgetMe())),
    legal: async () => {
      const { version, publishedAt, texts } = await client("customer").legal().catch(said);
      return { version, publishedAt, texts: Object.fromEntries(LEGAL_KINDS.flatMap((kind) => (texts[kind] === undefined ? [] : [[kind, { body: texts[kind].body, language: texts[kind].language ?? null }]]))) };
    },
  };
}
