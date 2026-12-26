/** Legal texts of the made-up company: plainly a sample, and nobody's to copy. */
import type { Legal } from "../public/port.ts";

const text = (body: string) => ({ body: `${body}\n\nThis company is made up, and so is this text. Your own texts are written in Adminium, under Legal texts.`, language: "en-US" });
export const LEGAL: Legal = {
  version: 3,
  publishedAt: "2027-03-01T09:00:00.000Z",
  texts: {
    legal_notice: text("# Lotsenweg Touren\n\nSeegartenweg 4, 24103 Kiel\n\nPhone +49 431 0000 140 · hallo@lotsenweg.example.com"),
    privacy: text("# Your details\n\nWe keep your name, address and phone for the tour you booked, and what you paid for as long as tax law asks."),
    terms: text("# Booking with us\n\nUntil 24 hours before the tour you get all your money back.\n\n- Later, half of it until six hours before.\n- If we call the tour off, you choose: another day, a voucher, or your money back."),
    accessibility: text("# Accessibility\n\nThe page works with a keyboard and a screen reader. Tell us where it does not."),
  },
};
