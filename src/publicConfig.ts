/**
 * Where a live customers' page finds its Adminium: the address and key it was built with; else, served by Adminium, the
 * config document at its own mount; else nowhere. The reading is the public client's.
 */
import { resolveCustomerConfig, type CustomerConfig } from "@adminiumjs/public-client/config";
import { readFrame } from "@adminiumjs/public-client/frame";

import { HOSTED, SURFACE_SIDE } from "./surface.ts";

/** The websites the company listed: said only to a page in a frame, which asks for them. */
let origins: readonly string[] = [];
export const listedSites = (): readonly string[] => origins;

/** The config, `"closed"` while the company has switched its pages off, or null when there is none to find. */
export function customerConfig(): Promise<CustomerConfig | "closed" | null> {
  return resolveCustomerConfig({
    baked: { baseUrl: import.meta.env.VITE_ADMINIUM_API_BASE_URL, publishableKey: import.meta.env.VITE_ADMINIUM_PUBLISHABLE_KEY },
    hosted: HOSTED && SURFACE_SIDE === "customer",
    base: import.meta.env.BASE_URL,
    pathname: location.pathname,
    ...(readFrame() === null ? {} : { query: "frame=1" }),
    onDocument: (doc) => {
      const listed = doc["frameOrigins"];
      origins = Array.isArray(listed) ? listed.filter((x): x is string => typeof x === "string") : [];
    },
  });
}
