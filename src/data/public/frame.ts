/**
 * THE PAGE INSIDE THE COMPANY'S OWN WEBSITE. That site holds it in a frame as tall as its content; Adminium only lets the
 * sites the company listed do that. The tours and a booking show there; a private link opens in a tab of its own.
 */
import { readFrame, startFrame, type FrameLink } from "@adminiumjs/public-client/frame";

import { baseOf } from "./base.ts";

/** What a frame shows, by name. */
export const FRAMED_SCREENS = ["tours", "tour", "book", "request"] as const;

/** Joined to the site this page stands in, or null on an address of its own. `origins`: the sites the company listed. */
export function joinSite(origins: readonly string[]): FrameLink | null {
  if (typeof window === "undefined" || readFrame() === null) return null;
  const root = document.getElementById("root") ?? undefined;
  return startFrame({ origins, screens: FRAMED_SCREENS, base: baseOf(location.pathname), ...(root === undefined ? {} : { root }) });
}
