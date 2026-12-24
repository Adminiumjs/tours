/**
 * To the payment service and back. The page there is another website: what was typed goes along in this tab, so a guest who
 * comes back without paying finds it again. Inside a frame it opens in a tab of its own, and this page watches.
 */
import { payLinkProps } from "@adminiumjs/public-client/frame";

import { framed } from "../../data/public/frame.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { payFor, type Doors } from "../../data/public/booking.ts";
import { pack } from "../../lib/pieces.tsx";
import { goCustomer } from "../../state/customer.ts";
import { createStore } from "../../state/store.ts";

/** `away`: nothing can be paid right now. `link`: where to pay, for a page that stands in a frame. `out`: this tab was at the payment page. */
export const checkout = createStore<{ away: boolean; link: { id: string; url: string } | null; out: boolean }>({ away: false, link: null, out: false });
export const linkProps = payLinkProps;
/** To the booking; in a frame it is drawn where it was made. */
const home = (): void => (framed() ? undefined : goCustomer("booking"));

/** Pays, or goes to where it is paid. The booking is on show either way: it says how things stand. */
export async function toPay(port: PublicPort, b: { id: string; doors: Doors }, due: number): Promise<void> {
  checkout.set({ away: false, link: null });
  let url: string;
  try {
    url = await payFor(port, b, due);
  } catch {
    // The places are held: only the paying has to be tried again, and that is done on the booking's own page.
    checkout.set({ away: true });
    return home();
  }
  if (url === "") return home();
  if (framed()) {
    checkout.set({ link: { id: b.id, url } });
    return home();
  }
  checkout.set({ out: true });
  pack();
  window.location.assign(url);
}
