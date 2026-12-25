/** What the made-up company says of itself. A small file of its own: a real company's pages ask whether this is still theirs. */
import type { Row } from "../rows.ts";

export const MADE_UP = {
  name: "Lotsenweg Touren", street: "Seegartenweg 4", city: "24103 Kiel", email: "hallo@lotsenweg.example.com", phone: "0431 5550 140", tax_id: "DE999999999",
  transfer_holder: "Lotsenweg Touren", transfer_iban: "DE00 0000 0000 0000 0000 00", transfer_bic: "SAMPLEDEXXX",
} as const;
const SAID = Object.entries(MADE_UP);

/** Nobody has typed their own company over it yet: the name, and an address or a mail that nobody has. */
export const isMadeUp = (company: Row): boolean => company["name"] === MADE_UP.name && (["street", "email"] as const).some((c) => company[c] === MADE_UP[c]);
/** What the made-up company says and nobody has typed over, emptied: an address, a tax number, an account. */
export const emptied = (company: Row): Row => (!isMadeUp(company) ? {} : Object.fromEntries(SAID.filter(([c, v]) => company[c] === v).map(([c]) => [c, null])));
