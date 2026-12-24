/**
 * What this app needs that its Adminium cannot run yet, each with the exact place where it goes in. A word Adminium does not
 * know stays out of `manifest.json` until the release that carries it, so nothing here pretends to be kept.
 */
export interface Pending {
  id: "part-refund" | "parts-with-departure" | "offline-page" | "links-in-texts";
  /** What is missing, in one line. */
  what: string;
  /** Where it goes in, once a release carries it. */
  where: string[];
  /** What the app does until then. */
  untilThen: string;
}

export const PENDING: Pending[] = [
  {
    id: "part-refund",
    what: "Part of a payment goes back by itself when a move happens",
    where: ["payments.ts, `refundOn`: `amount: { column: 'give_back' }`, and `cancelled_part` and `cancelled_by_us` among its moves", "src/contract/money.test.ts: what stands in `waitsFor('part-refund', …)`"],
    untilThen: "A free cancel and a tour called off give everything back by themselves. A cancel that keeps a share says at once what comes back; the office sends it from the booking.",
  },
  {
    id: "parts-with-departure",
    what: "Rows below a row that takes a guide's or a boat's time, made in the same save or from a template",
    where: ["tables/departures.ts, DEPARTURE_PARTS: `fromTemplate` over program_parts for a new departure", "staff/ports/office.ts, `fillParts` and the second save in `saveDeparture` go", "src/contract/proofs.test.ts: what stands in `waitsFor('parts-with-departure', …)`"],
    untilThen: "The office's port writes a hand-made departure and then its parts, all of them or none. A departure of the weekly plan gets its parts when the office opens it.",
  },
  {
    id: "offline-page",
    what: "The staff pages open without a signal",
    where: ["build.ts, the staff frontend", "screens/guide: the guest list kept on the phone for 36 hours"],
    untilThen: "An open guest list goes on counting without a signal and sends its arrivals later, each with its own retry key. A page closed meanwhile does not open again until there is a signal.",
  },
  {
    id: "links-in-texts",
    what: "A text carries the way to the booking",
    where: ["translations/mail: the six texts"],
    untilThen: "A text says what happened and that the link is in the mail.",
  },
];
