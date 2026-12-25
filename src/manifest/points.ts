/**
 * What this app decided for everybody and a lawyer or a tax adviser should look at in the company's own country. Adminium
 * lists them for the owner; nothing waits for a mark.
 */
import { l } from "./labels.ts";

type Ask = "lawyer" | "tax";
const point = (key: string, ask: Ask, where: string[], title: string, does: string, why: string, choice: string, countries?: string[]) => ({
  key, rev: 1, ask, ...(countries === undefined ? {} : { countries }), where, title: l(title), does: l(does), why: l(why), choice: l(choice),
});

export const POINTS = {
  country: { table: "settings", column: "country" },
  list: [
    point("package-limit", "lawyer", ["legal:terms"], "When a day tour may be a package", "Above 500 a person with two kinds of service, a program goes on sale only once you write why it is no package.", "In Germany a day trip above that price can fall under package travel law. Which services count, and whether extras do, is a legal question.", "Prices are counted without extras, and a meal counts as one service.", ["DE"]),
    point("no-withdrawal", "lawyer", ["legal:terms"], "No right of withdrawal on dated tours", "Where your company sits in the EU, the EEA or the United Kingdom, the booking page says before the pay button that a tour on a fixed day has no 14-day right of withdrawal. Elsewhere it says nothing about it.", "The exception for leisure services on a fixed date is EU law, and its wording differs by country.", "The sentence stands above the button on every booking.", ["EU"]),
    point("too-few-guests", "lawyer", ["setting:settings.minimum_text", "setting:settings.choose_hours", "email:tours-called-off"], "Calling off for too few guests, and the days to choose", "The number of guests needed and the day of the decision stand before the pay button. After a call-off a guest has 72 hours to pick another day, a voucher or the money; without an answer the money goes back.", "Whether a tour may be called off for this reason, and whether anybody may be made to wait for their money, depends on your terms and your country.", "72 hours, all the money, no fee. Set 0 to give the money back at once."),
    point("cancel-steps", "lawyer", ["legal:terms", "email:tours-cancelled"], "What a cancelled booking costs", "Free until 24 hours before, then all is kept; a step in between is up to you, on the tour's page. Guests read that they may show that your loss was lower.", "Flat charges have to match a typical loss and may be void where they are too high.", "The three steps can be set for each program."),
    point("big-change", "lawyer", ["email:tours-changed"], "Silence after a big change", "When time or place change a lot, a guest may leave or move free of charge for 72 hours. Without an answer the booking stands.", "Some courts want a clear yes to a changed contract.", "Silence keeps the booking, and mail and text say so."),
    point("keeping", "lawyer", ["legal:privacy"], "How long data is kept", "Bookings and money nine years, names of a party 30 days after the tour, requests six months, messages a year.", "Tax and privacy law set these periods, and they differ by country.", "Long enough for eight full tax years; everything else as short as the work allows."),
    point("margin-scheme", "tax", ["setting:settings.small_trader"], "VAT under the travel margin scheme", "Each program is taxed normally or under the margin scheme. The app prints the right words and never works out the margin.", "Who buys in parts of a tour may have to use the margin scheme, also for a day tour.", "Normal VAT is preset.", ["EU"]),
    point("kept-money", "tax", ["email:tours-cancelled"], "VAT on money kept after a cancellation", "Money kept is shown apart, at the program's rate.", "In many countries a charge for not coming is damages and carries no VAT.", "Shown apart, so that an adviser can decide."),
    point("vouchers-after", "tax", ["email:tours-called-off"], "VAT on a voucher after a call-off", "The voucher shows no VAT; the tour booked with it does.", "A voucher for one kind of service at one rate may be taxed when it is issued.", "Taxed with the tour."),
  ],
};
