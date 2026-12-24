/** What a code means at the quay, on this list and at this minute: from the phone's own lists first, then from Adminium. */
import { idOf, num, type Row } from "../../data/rows.ts";
import type { StaffPort } from "../../staff/port.ts";
import { oursByLook, partiesBy, ticketOf, whoseIs, type Party } from "../../staff/ports/guide.ts";
import { hereOf, phone, readList, type List } from "./phone.ts";

export type Answer =
  | { is: "party"; party: Party }
  /** Everybody of it was counted before. */
  | { is: "twice"; party: Party }
  /** It was on this list and is not any more. */
  | { is: "dropped"; party: Party }
  | { is: "elsewhere"; booking: Row; tour: Row }
  | { is: "cancelled" }
  /** Looks like ours, and Adminium shows this person no such booking. */
  | { is: "unknown" }
  /** Looks like ours, and there is no signal to ask with. */
  | { is: "unsure" }
  | { is: "foreign" };

const COMING = ["booked", "moving", "resold", "to_choose", "held", "offered", "awaiting_transfer", "kept"];
const onList = (list: List, typed: string): Party | null => {
  const few = partiesBy(list.parties, typed);
  return ticketOf(list.parties, typed) ?? (!oursByLook(typed) && few.length === 1 ? few[0]! : null);
};

/** `typed`: letters of the booking's number, where a camera could not help. */
export async function answerTo(port: StaffPort, id: string, code: string, typed = false): Promise<Answer> {
  const here = (): Answer | null => {
    const { lists, lines } = phone.get();
    const list = lists[id];
    if (list == null) return null;
    const party = typed ? onList(list, code) : ticketOf(list.parties, code);
    if (party !== null) return { is: hereOf(party, lines, list.at) >= (num(party.booking["seats"]) ?? 0) ? "twice" : "party", party };
    const gone = typed ? null : ticketOf(list.gone, code);
    return gone === null ? null : { is: "dropped", party: gone };
  };
  const known = here();
  if (known !== null) return known;
  if (!typed && !oursByLook(code)) return { is: "foreign" };
  for (const [other, list] of Object.entries(phone.get().lists)) {
    const party = list === null || other === id ? null : typed ? onList(list, code) : ticketOf(list.parties, code);
    if (party !== null) return { is: "elsewhere", booking: party.booking, tour: list!.tour };
  }
  if (phone.get().lost) return { is: "unsure" };
  let found;
  try {
    found = await whoseIs(port, code);
  } catch {
    return { is: "unsure" };
  }
  if (found === null) return { is: "unknown" };
  if (!COMING.includes(String(found.booking["state"]))) return { is: "cancelled" };
  if (idOf(found.booking["departure_id"]) !== id) return found.tour === null ? { is: "unknown" } : { is: "elsewhere", booking: found.booking, tour: found.tour };
  // Booked since the list was read.
  await readList(port, id);
  return here() ?? { is: "unknown" };
}
