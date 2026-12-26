/**
 * What the guide's phone holds while the page is open: their days, the lists that were read, and the saves that wait for a
 * signal. The three pages share it, so a list that was open once goes on without a signal, and a tick made there is sent
 * when the signal is back, also after the page was closed: the saves are kept on the phone itself.
 *
 * The lists hold names and numbers of guests. They are in memory only and go with the page.
 */
import { memoryStore, openQueue, phoneStore, queueName, type Queue, type QueueLine, type QueueSaved, type QueueSession } from "@adminiumjs/app-kit/offline";
import { useEffect } from "react";

import { idOf, num, str, type Row } from "../../data/rows.ts";
import { newKey, refusalOf, type StaffPort } from "../../staff/port.ts";
import { bringTo, guestList, myDays, noteOnce, notesOf, type Days, type Party } from "../../staff/ports/guide.ts";
import { beforeSignOut } from "../../staff/leaving.ts";
import { staff } from "../../staff/state.ts";
import { createStore, useStore } from "../../state/store.ts";

export interface List {
  tour: Row;
  point: Row | null;
  parties: Party[];
  notes: Row[];
  /** When it was read, by the server's clock. */
  at: number;
  /** Booked since the list was first read, and not here yet. */
  fresh: string[];
  /** On the list once, and not any more. */
  gone: Party[];
}
export interface Phone {
  /** Whose all this is: what one guide's phone held is nobody else's, not for a moment. */
  whose: StaffPort | null;
  days: Days | null;
  daysAt: number | null;
  /** What went wrong with the last read of the days, while there are none to show. */
  daysError: unknown;
  /** `null`: this tour is not, or no longer, theirs. */
  lists: Record<string, List | null>;
  /** What a tour that went was called and when it began, to say which one it is. */
  went: Record<string, Row>;
  errors: Record<string, unknown>;
  lines: readonly QueueLine[];
  /** The last thing asked of Adminium got no answer. */
  lost: boolean;
  signedOut: boolean;
  /** What went out when the signal came back; it stays to be read until the next save. */
  back: { ticks: number; notes: number; at: number } | null;
}
const EMPTY: Phone = { whose: null, days: null, daysAt: null, daysError: null, lists: {}, went: {}, errors: {}, lines: [], lost: false, signedOut: false, back: null };
export const phone = createStore<Phone>(EMPTY);
export const usePhone = <T,>(pick: (s: Phone) => T): T => useStore(phone, (s) => pick(s.whose === staff.get().port ? s : EMPTY));

// ── the queue over the staff's port ──
const lostError = () => Object.assign(new Error("no answer"), { name: "LostReply" });
async function answered(work: () => Promise<Row>): Promise<QueueSaved> {
  try {
    return { state: "saved", row: await work() };
  } catch (error) {
    if (refusalOf(error) === null) return { state: "unknown" };
    const { status, code, message, details } = error as { status: number; code: string; message: string; details?: unknown };
    return { state: "refused", error: { status, code, message, details } };
  }
}
const online = (): boolean => typeof navigator === "undefined" || navigator.onLine !== false;

/** A tick is a number a party is brought to, and a note is written once: both can be sent again. */
export const sessionOf = (port: StaffPort, connectionId: string): QueueSession => ({
  connectionId,
  now: () => new Date(port.now()),
  create: (table, values, key) =>
    answered(async () => {
      if (table === "arrivals") {
        const [booking, people, seen] = [String(values["booking_id"]), num(values["people"]) ?? 0, num(values["seen"]) ?? 0];
        return { id: booking, here: await bringTo(port, { booking, people, seen }, key, Date.parse(String(values["came_at"]))) };
      }
      return noteOnce(port, String(values["departure_id"]), String(values["text"]));
    }),
  update: (table, id, values, more) => answered(() => port.update(table, String(id), values, undefined, more?.seen)),
  act: async () => ({ state: "unknown" }),
  get: (table, id) => port.row(table, String(id)),
  list: async (table, query) => ({ rows: await port.rows(table, { ...(query?.where === undefined ? {} : { where: [query.where] }), ...(query?.limit === undefined ? {} : { limit: query.limit }) }) }),
  call: (method, path, body) => (method === "PUT" ? Promise.reject(lostError()) : port.call(method, path, body)),
});

interface Opened {
  port: StaffPort;
  /** Null until it is asked for, and again when it could not be opened. */
  queue: Promise<Queue> | null;
  stops: (() => void)[];
}
let opened: Opened | null = null;
async function start(port: StaffPort, stops: (() => void)[]): Promise<Queue> {
  const { connectionId, installId } = await port.place("arrivals");
  const queue = openQueue({ session: sessionOf(port, connectionId), store: port.source === "sample" ? memoryStore() : phoneStore(queueName("tours", connectionId, port.me().id ?? "nobody", installId)), online });
  const told = new Set<string>();
  const show = () => opened?.port === port && phone.set({ lines: queue.lines(), ...(queue.offline() && queue.busy() ? { lost: true } : {}) });
  stops.push(
    queue.subscribe(show),
    queue.onRound(() => {
      if (opened?.port !== port) return;
      const now = queue.lines().filter((l) => l.kept && l.state === "sent" && !told.has(l.id));
      for (const l of now) told.add(l.id);
      const many = (kind: string) => now.filter((l) => l.kind === kind).length;
      if (now.length > 0) phone.set({ back: { ticks: many("tick"), notes: many("note"), at: port.now() } });
      for (const id of new Set(queue.lines().filter((l) => l.state !== "waiting").map((l) => String(l.meta["tour"])))) if (phone.get().lists[id] != null) void readList(port, id);
    }),
    queue.watch(),
  );
  await queue.ready;
  for (const l of queue.lines()) if (l.state === "sent") told.add(l.id);
  show();
  return queue;
}
/** Opened once for whoever is signed in; somebody else on this page begins with nothing. */
export function phoneOf(port: StaffPort): Promise<Queue> {
  if (opened?.port !== port) {
    for (const stop of opened?.stops ?? []) stop();
    opened = { port, queue: null, stops: [] };
    phone.set({ ...EMPTY, whose: port });
  }
  const mine = opened;
  if (mine.queue !== null) return mine.queue;
  const queue = start(port, mine.stops);
  mine.queue = queue;
  // Where the saves are kept is asked of Adminium once; without an answer the next press asks again.
  queue.catch(() => {
    mine.queue = null;
  });
  return queue;
}

// Beside a tick that waits stands a guest's name: nothing of it stays on the phone of somebody who signed out.
beforeSignOut(async () => {
  const { port } = staff.get();
  if (port === null) return null;
  const queue = await phoneOf(port);
  return { waiting: queue.lines().filter((l) => l.state !== "sent").length, clear: () => queue.clear() };
});

// ── reading ──
type Said = { ok: true } | { ok: false; error: unknown };
async function reading(port: StaffPort, work: () => Promise<void>): Promise<Said> {
  try {
    if (!online()) throw lostError();
    await work();
    if (opened?.port === port && (phone.get().lost || phone.get().signedOut)) phone.set({ lost: false, signedOut: false });
    return { ok: true };
  } catch (error) {
    const r = refusalOf(error);
    if (opened?.port === port && (r === null || r.status === 401)) phone.set(r === null ? { lost: true } : { signedOut: true });
    return { ok: false, error };
  }
}
const asked = new Map<string, number>();
/** Reads a guest list again. What was held stays while there is no answer, and goes when the tour is no longer theirs. */
export async function readList(port: StaffPort, id: string): Promise<void> {
  const turn = (asked.get(id) ?? 0) + 1;
  asked.set(id, turn);
  const at = port.now();
  const said = await reading(port, async () => {
    const [tour, parties] = await Promise.all([port.row("departures", id), guestList(port, id)]);
    const [notes, point] = tour === null ? [[], null] : await Promise.all([port.me().can("departure_notes", "read") ? notesOf(port, id) : [], idOf(tour["meeting_point_id"]) === null ? null : port.row("meeting_points", String(tour["meeting_point_id"]))]);
    if (opened?.port !== port || asked.get(id) !== turn) return;
    phone.set((s) => ({ lists: { ...s.lists, [id]: tour === null ? null : listFrom(s.lists[id] ?? null, { tour, parties, notes, point, at }) }, errors: { ...s.errors, [id]: null }, ...(tour === null && s.lists[id] != null ? { went: { ...s.went, [id]: s.lists[id].tour } } : {}) }));
  });
  if (!said.ok && opened?.port === port && asked.get(id) === turn) phone.set((s) => ({ errors: { ...s.errors, [id]: said.error } }));
}
export function listFrom(before: List | null, now: Omit<List, "fresh" | "gone">): List {
  if (before === null) return { ...now, fresh: [], gone: [] };
  // A tour called off opens nobody's list any more: whoever stands at the quay still needs the one the phone has.
  if (now.tour["state"] === "called_off" && now.parties.length === 0) return { ...now, parties: before.parties, notes: now.notes, fresh: [], gone: before.gone };
  const ids = (list: readonly Party[]) => new Set(list.map((p) => String(p.booking["id"])));
  const [old, there] = [ids(before.parties), ids(now.parties)];
  return {
    ...now,
    fresh: now.parties.filter((p) => p.here === 0 && (!old.has(String(p.booking["id"])) || before.fresh.includes(String(p.booking["id"])))).map((p) => String(p.booking["id"])),
    gone: [...before.gone, ...before.parties].filter((p, i, all) => !there.has(String(p.booking["id"])) && all.findIndex((x) => x.booking["id"] === p.booking["id"]) === i),
  };
}
/** The tours whose lists are fetched before anybody asks: what is on in the next day and a half, three at most. */
const SOON = 36 * 3_600_000;
const STALE = 5 * 60_000;
export async function readDays(port: StaffPort, guide: string): Promise<void> {
  const at = port.now();
  const said = await reading(port, async () => {
    const days = await myDays(port, guide);
    if (opened?.port !== port) return;
    phone.set({ days, daysAt: at, daysError: null });
    const next = days.tours.filter((d) => Date.parse(String(d["ends_at"])) > at && Date.parse(String(d["starts_at"])) < at + SOON && d["state"] !== "called_off" && d["lead_state"] !== "asked").slice(0, 3);
    for (const d of next) {
      const held = phone.get().lists[String(d["id"])];
      if (held == null || at - held.at > STALE) await readList(port, String(d["id"]));
    }
  });
  if (!said.ok && opened?.port === port) phone.set({ daysError: said.error });
}
/** The other pages of the guide and the reader of codes come along while there is a signal. */
export function bringPages(): void {
  if (!online()) return;
  for (const load of [() => import("./GuestList.tsx"), () => import("./Scan.tsx"), () => import("jsqr")]) void load().catch(() => undefined);
  // The letters of a booking number are first drawn where one is typed, and that may be without a signal.
  void (document.fonts as FontFaceSet | undefined)?.load('600 16px "Overpass Mono"').catch(() => undefined);
}

// ── counting ──
const isTick = (line: QueueLine, booking: string): boolean => line.kind === "tick" && line.meta["booking"] === booking;
const newest = (lines: readonly QueueLine[], fits: (line: QueueLine) => boolean): QueueLine | undefined => lines.filter(fits).sort((a, b) => b.seq - a.seq)[0];
/** How many of a party are here: as the list says, and what this phone has counted since. */
export function hereOf(party: Party, lines: readonly QueueLine[], readAt: number): number {
  const line = newest(lines, (l) => isTick(l, String(party.booking["id"])) && l.state !== "refused");
  if (line === undefined || line.op.type !== "create") return party.here;
  if (line.state === "sent") return line.sentAt !== null && Date.parse(line.sentAt) >= readAt ? (num(line.row?.["here"]) ?? party.here) : party.here;
  const [people, seen] = [num(line.op.values["people"]) ?? 0, num(line.op.values["seen"]) ?? 0];
  return people < seen && party.here <= seen ? people : Math.max(people, party.here);
}
export const waits = (party: Party, lines: readonly QueueLine[]): boolean => lines.some((l) => isTick(l, String(party.booking["id"])) && (l.state === "waiting" || l.state === "sending"));
/** So many of the party are here. It counts at once, and goes to Adminium as soon as it can. */
export async function count(port: StaffPort, tour: string, party: Party, people: number): Promise<void> {
  const queue = await phoneOf(port);
  const booking = String(party.booking["id"]);
  const readAt = phone.get().lists[tour]?.at ?? 0;
  // Of a tick that has not left yet only the last number is sent, against what was seen before it.
  for (const line of queue.lines().filter((l) => isTick(l, booking) && (l.state === "waiting" || l.state === "refused"))) await queue.remove(line.id);
  const seen = hereOf(party, queue.lines(), readAt);
  phone.set({ back: null });
  if (people === seen) return;
  await queue.add({ kind: "tick", meta: { booking, tour, name: str(party.booking["buyer_name"]) ?? "", people }, op: { type: "create", table: "arrivals", key: newKey(), values: { booking_id: booking, people, seen, came_at: new Date(port.now()).toISOString() } } });
  if (online()) await readList(port, tour);
}
/** A note for the office. One that still waits is replaced; one that was sent stays, and this goes beside it. */
export async function note(port: StaffPort, tour: string, text: string): Promise<void> {
  const queue = await phoneOf(port);
  for (const line of queue.lines().filter((l) => l.kind === "note" && l.meta["tour"] === tour && (l.state === "waiting" || l.state === "refused"))) await queue.remove(line.id);
  phone.set({ back: null });
  await queue.add({ kind: "note", meta: { tour }, op: { type: "create", table: "departure_notes", key: newKey(), values: { departure_id: tour, text } } });
  if (online()) await readList(port, tour);
}
export interface Note {
  text: string;
  waits: boolean;
}
/** The guide's own last note on a tour. */
export function noteFor(list: List, lines: readonly QueueLine[], tour: string, name: string): Note | null {
  const line = newest(lines, (l) => l.kind === "note" && l.meta["tour"] === tour && l.state !== "refused");
  if (line !== undefined && line.op.type === "create" && (line.state !== "sent" || Date.parse(line.sentAt ?? "") >= list.at)) return { text: String(line.op.values["text"]), waits: line.state !== "sent" };
  const sent = list.notes.filter((n) => n["made_by"] === name).at(-1);
  return sent === undefined ? null : { text: str(sent["text"]) ?? "", waits: false };
}
export const dismiss = async (port: StaffPort, line: string): Promise<void> => void (await (await phoneOf(port)).remove(line));

/** What stands between the phone and Adminium, for the line under the head. */
export function useSignal(): { off: boolean; waiting: number } {
  const { lost, lines } = usePhone((s) => s);
  const waiting = lines.filter((l) => l.state === "waiting" || l.state === "sending");
  return { off: lost, waiting: waiting.filter((l) => l.kind === "tick").length };
}
export function usePhoneOf(port: StaffPort): void {
  useEffect(() => {
    void phoneOf(port).catch(() => undefined);
    const gone = () => phone.set({ lost: true });
    window.addEventListener("offline", gone);
    return () => window.removeEventListener("offline", gone);
  }, [port]);
}
