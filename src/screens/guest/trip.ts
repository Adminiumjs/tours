/**
 * What the guest's screens carry from one to the next, in this tab alone: the party somebody is putting together, and which
 * booking they are looking at. A page that is loaded anew after an update has what was typed back.
 */
import { newKey } from "../../staff/port.ts";
import type { Party, Who } from "../../data/public/booking.ts";
import { carry } from "../../lib/pieces.tsx";
import { createStore, useStore } from "../../state/store.ts";
import { customer, goCustomer, isOwn, type OwnView } from "../../state/customer.ts";

export interface Trip {
  /** The departure it is for; a party for one day is not kept for another tour. */
  departure: string | null;
  tour: string | null;
  party: Party;
  step: "party" | "who";
  who: Who;
  codes: string[];
  /** How the departure stood when it was picked: a change since then is said. */
  seen: { starts: string; point: string | null } | null;
  /** The key of the press that books: the same one until an answer has come. */
  key: string;
  /** The booking this press made, once the places are held. */
  held: string | null;
}
const NOBODY: Who = { name: "", email: "", phone: "", acknowledged: false, news: false };
const fresh = (): Trip => ({ departure: null, tour: null, party: {}, step: "party", who: NOBODY, codes: [], seen: null, key: newKey(), held: null });
export const trip = createStore<Trip>(fresh());
export const useTrip = <T,>(pick: (s: Trip) => T): T => useStore(trip, pick);
carry<Trip>("guest-trip", () => (trip.get().departure === null ? undefined : trip.get()), (kept) => trip.set({ ...fresh(), ...kept }));

/** Begins with a departure. The same tour on another day keeps who comes and who books; the tick is given again. */
export function begin(departure: string, tour: string): void {
  const s = trip.get();
  if (s.departure === departure) return;
  const same = s.tour === tour;
  trip.set({ departure, tour, party: same ? s.party : {}, codes: same ? s.codes : [], step: "party", seen: null, key: newKey(), held: null, who: { ...s.who, acknowledged: false } });
}
/** Another try for the same party: a new press, and nothing held. */
export const anew = (patch: Partial<Trip> = {}): void => trip.set({ key: newKey(), held: null, ...patch });
export const forget = (): void => trip.set(fresh());

// ── over a page of the payment service and back ──
const memory = new Map<string, string>();
const place = (): Storage | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};
const read = (key: string): string | null => {
  try {
    return place()?.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
};
const write = (key: string, value: string | null): void => {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) place()?.removeItem(key);
    else place()?.setItem(key, value);
  } catch {
    // This tab keeps nothing: memory does until it is closed.
  }
};
const [PICKED, NEW] = ["tours-booking", "tours-new"];
/** Which of one's own bookings is on show, for somebody signed in; null: the one the private link opened. */
export const picked = (): string | null => {
  const { view, rest } = customer.get();
  return (isOwn(view) ? rest : null) ?? read(PICKED);
};
export const pick = (id: string | null): void => write(PICKED, id);
/** To a page of the booking on show; which one it is stands in the address, where there are several. */
export const goOwn = (view: OwnView): void => goCustomer(view, picked());
/** A booking made in this tab, and where its mail goes (never the whole address): the page then says "You're booked" once. */
export interface JustMade { id: string; mail: string }
export function justMade(): JustMade | null {
  const [id, mail = ""] = (read(NEW) ?? "").split("|");
  return id === undefined || id === "" ? null : { id, mail };
}
export const made = (now: JustMade | null): void => write(NEW, now === null ? null : `${now.id}|${now.mail}`);
