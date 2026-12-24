/** The guests' port on a live Adminium: a public client for each browser key, made when its first door is asked. */
import { createPublicClient, pictureUrl, PublicApiError, type PublicClient, type PublicConfig, type TreeRows } from "@adminiumjs/public-client";
import type { CustomerConfig } from "@adminiumjs/public-client/config";
import { frameStore } from "@adminiumjs/public-client/frame";

import { APP_KEY } from "../../surface-nav.ts";
import { idOf, str, type Row } from "../rows.ts";
import { keyOf, refOf } from "./doors.ts";
import { LEGAL_KINDS, Refused, type Door, type DoorQuery, type KeyName, type PublicPort, type Room } from "./port.ts";

/** The most rows a door gives at once. */
const PAGE = 100;
const said = (error: unknown): never => {
  if (error instanceof PublicApiError) throw new Refused(error.status, error.code, error.message, (error as { params?: Record<string, unknown> }).params ?? {});
  throw error;
};
const below = (children: Record<string, readonly Row[]> | undefined): TreeRows | undefined => (children === undefined ? undefined : Object.fromEntries(Object.entries(children).map(([ref, rows]) => [ref, rows.map((values) => ({ values }))])));
/** A key is text everywhere in this app, as it stands in an address. */
const keyed = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "number" && (k === "id" || k.endsWith("_id")) ? String(v) : v]));

/** Null when the page has no key to ask with. */
export async function livePublic(config: Pick<CustomerConfig, "baseUrl" | "publishableKey" | "publicKeys">, { framed = false, fetchImpl }: { framed?: boolean; fetchImpl?: typeof fetch } = {}): Promise<PublicPort | null> {
  const clients = new Map<KeyName, PublicClient>();
  const configs = new Map<KeyName, PublicConfig>();
  // A tab that is loaded again keeps the row it was opened on: the link's own key, in this tab only.
  const store = frameStore();
  const kept = (key: KeyName) => `${APP_KEY}-link-${key}`;
  const client = (key: KeyName): PublicClient => {
    const made = clients.get(key);
    if (made !== undefined) return made;
    const publishableKey = key === "customer" ? config.publishableKey : config.publicKeys?.[key];
    const next = publishableKey === undefined ? null : createPublicClient({ baseUrl: config.baseUrl, publishableKey, humanCheck: { claim: true }, framed, ...(fetchImpl === undefined ? {} : { fetch: fetchImpl }) });
    if (next === null) throw new Refused(404, "PUBLIC_KEY_MISSING", `this page has no key "${key}"`);
    clients.set(key, next);
    return next;
  };
  if (config.publishableKey === "") return null;
  const site = await client("customer").config();
  configs.set("customer", site);
  const offset = site.now === undefined ? 0 : Date.parse(site.now) - Date.now();
  const at = (door: Door) => client(keyOf(door));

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
  /** A link opens its row for half an hour. A page left open longer opens it once more by itself, and asks again. */
  const still = async <T>(door: Door, run: (at: PublicClient) => Promise<T>): Promise<T> => {
    const key = keyOf(door);
    try {
      return await run(client(key));
    } catch (error) {
      const token = key === "customer" ? null : store.get(kept(key));
      if (!(error instanceof PublicApiError) || error.code !== "PUBLIC_REF_NOT_FOUND" || token === null || !(await open(key, token))) return said(error);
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

  return {
    source: "live",
    now: () => Date.now() + offset,
    zone: () => site.timezone,
    currency: () => site.currency ?? str(company["currency"]) ?? "EUR",
    company: () => company,
    rows,
    row: async (door, id) => (await rows(door)).find((r) => String(r["id"]) === id) ?? null,
    picture: (door, row, column) => {
      const said = configs.get(keyOf(door));
      const id = idOf(row["id"]);
      return said === undefined || id === null ? null : pictureUrl(config.baseUrl, said, refOf(door), id, column, row[column]);
    },
    quote: async (door, values, children) => {
      const got = await at(door).quote<Row>(refOf(door), { values, ...(children === undefined ? {} : { children: below(children)! }) }).catch(said);
      return { row: keyed(got.data), children: Object.fromEntries(Object.entries(got.children).map(([ref, list]) => [ref, list.map((r) => keyed(r as unknown as Row))])), room: got.capacity.every((c) => c.state === "available") };
    },
    make: async (door, values, { children, expect, clientKey } = {}) => {
      const all = clientKey === undefined ? values : { ...values, client_key: clientKey };
      const made = await at(door).createTree<Row>(refOf(door), { values: all, ...(children === undefined ? {} : { children: below(children)! }), ...(expect === undefined ? {} : { expect: { total: expect } }) }).catch(said);
      if (made.link !== null && made.link.key !== "customer") await open(made.link.key as KeyName, made.link.token);
      return { row: keyed(made.data), token: made.link?.token ?? null };
    },
    change: async (door, id, patch) => keyed(await still(door, (at) => at.update<Row>(refOf(door), id, patch))),
    room: async (programs) => {
      const all = await Promise.all(programs.map((under) => at("room").parentAvailability(refOf("room"), { under }).catch(said)));
      return new Map(all.flat().map((r): [string, Room] => [String(r.id), { state: r.state, left: r.left ?? null }]));
    },
    open,
    holds: (key) => (clients.get(key)?.isClaimed() ?? false),
    sendLink: async (email, lang) => void (await client("customer").requestLink({ email, lang }).catch(said)),
    openSignIn: (token) => open("customer", token),
    enterCode: async (email, code) => (await client("customer").verifyLinkCode({ email, code }).catch(said)).ok,
    signOut: async () => {
      await client("customer").signOut().catch(said);
      for (const key of ["link", "supplier", "waiting"] as const) store.remove(kept(key));
    },
    newLink: (booking) => client("customer").newLink(refOf("my_bookings"), booking).catch(said),
    canPay: async () => (await client(clients.has("link") ? "link" : "customer").payments.available().catch(() => ({ online: false }))).online,
    pay: async (door, id) => (await still(door, (at) => at.payments.start(refOf(door), id))).payUrl,
    payment: async (door, id) => (await still(door, (at) => at.payments.state(refOf(door), id))).state,
    myData: async () => (await client("customer").downloadMyData().catch(said)).blob,
    forgetMe: async () => void (await client("customer").forgetMe().catch(said)),
    legal: async () => {
      const { version, publishedAt, texts } = await client("customer").legal().catch(said);
      return { version, publishedAt, texts: Object.fromEntries(LEGAL_KINDS.flatMap((kind) => (texts[kind] === undefined ? [] : [[kind, { body: texts[kind].body, language: texts[kind].language ?? null }]]))) };
    },
  };
}
