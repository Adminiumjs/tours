/**
 * What this app does not do yet, each with the exact place where it goes in: a word its Adminium does not know, or one that is
 * not taken in. It stays out of `manifest.json` until then, so nothing here pretends to be kept.
 */
export interface Pending {
  id: "offline-page" | "links-in-texts";
  /** What is missing, in one line. */
  what: string;
  /** Where it goes in, once a release carries it. */
  where: string[];
  /** What the app does until then. */
  untilThen: string;
}

export const PENDING: Pending[] = [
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
