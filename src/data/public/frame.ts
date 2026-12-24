/**
 * THE PAGE INSIDE THE COMPANY'S OWN WEBSITE. That site holds it in a frame as tall as its content; Adminium only lets the
 * sites the company listed do that. The tours and a booking show there; a private link opens in a tab of its own.
 *
 * What can cancel or move a booking is never drawn in a frame: a page of somebody else's could lay itself over the button.
 */
import { readFrame, startFrame, type FrameLink } from "@adminiumjs/public-client/frame";

import { pathForParam, pathForView } from "@adminiumjs/app-kit/url";

import { CUSTOMER_NAV, CUSTOMER_PARAMS } from "../../app/address.ts";
import { customer } from "../../state/customer.ts";
import type { CustomerView } from "../../surface-nav.ts";
import { baseOf } from "./base.ts";

/** What a frame shows, by name. */
export const FRAMED_SCREENS = ["tours", "tour", "book", "request"] as const;
export const framed = (): boolean => readFrame() !== null;

/** One's own booking opens by a mail in a tab of its own: the key it was made with stays in the frame. */
const OWN: readonly CustomerView[] = ["booking", "move", "cancel", "choose", "offer"];
const outsideOf = (view: CustomerView, rest: string | null): string => {
  const to = OWN.includes(view) ? "mine" : view;
  const path = (rest === null || to !== view ? null : pathForParam(CUSTOMER_PARAMS, view, rest)) ?? pathForView(CUSTOMER_NAV, to) ?? "";
  return `/${path}`;
};
let joined: FrameLink | null = null;
export const frameLink = (): FrameLink | null => joined;
/** The real link to a page of one's own, for a frame: a new tab, on the app's own address. */
export const outside = (view: CustomerView) => joined?.linkProps(outsideOf(view, null));

/** Keeps the frame to its screens: any other one opens in a tab of its own, and the frame stays where it was. */
export function keepTo(link: FrameLink): () => void {
  const at = customer.get();
  let shown: { view: CustomerView; rest: string | null } = link.allows(at.view) ? { view: at.view, rest: at.rest } : { view: "tours", rest: null };
  return customer.subscribe(() => {
    const { view, rest } = customer.get();
    if (view === shown.view && rest === shown.rest) return;
    if (link.allows(view)) {
      shown = { view, rest };
      return link.scrollIntoView();
    }
    customer.set(shown);
    link.go(view, outsideOf(view, rest));
  });
}

/** Joined to the site this page stands in, or null on an address of its own. `origins`: the sites the company listed. */
export function joinSite(origins: readonly string[]): FrameLink | null {
  if (typeof window === "undefined" || readFrame() === null) return null;
  const root = document.getElementById("root") ?? undefined;
  joined = startFrame({ origins, screens: FRAMED_SCREENS, base: baseOf(location.pathname), ...(root === undefined ? {} : { root }) });
  if (joined !== null) keepTo(joined);
  return joined;
}
