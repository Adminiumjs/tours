/**
 * The company's legal texts for a staff screen. They are public and are read where a guest reads them: with the key of the
 * company's own public pages, which stand beside the staff side (`/apps/tours/staff/` and `/apps/tours/customer/`).
 */
import { resolveCustomerConfig } from "@adminiumjs/public-client/config";

import { OWN_TEXTS, type CustomerPage, type PageState, type OwnText, type Terms } from "./port.ts";

const beside = (path: string): string => path.replace(/\/staff(\/|$)/, "/customer/");
/** The page's own way in; `closed` when Adminium says that it has none to give, and null when nothing was to be learnt. */
async function clientOf(base: string, pathname: string, fetchImpl: typeof fetch = (input, init) => globalThis.fetch(input, init)) {
  if (!base.endsWith("staff/")) return null;
  const config = await resolveCustomerConfig({ baked: { baseUrl: undefined, publishableKey: undefined }, hosted: true, base: beside(base), pathname: beside(pathname), fetch: fetchImpl }).catch(() => null);
  // No answer at all is no word from Adminium that it is closed.
  if (config === null || config === "closed") return config;
  const { createPublicClient } = await import("@adminiumjs/public-client");
  return createPublicClient({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, fetch: fetchImpl });
}
async function legalOf(...where: Parameters<typeof clientOf>) {
  const client = await clientOf(...where);
  return client === null || client === "closed" ? null : client.legal().catch(() => null);
}
/** What the page's first question to Adminium comes back with. */
export function pageStateOf(error: unknown): PageState {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  if (code === "PUBLIC_API_DISABLED") return "off";
  if (code === "PUBLIC_ORIGIN_REFUSED" || status === 404) return "unserved";
  return code === "PUBLIC_NETWORK_UNAVAILABLE" || code === "PUBLIC_RATE_LIMITED" || typeof status !== "number" ? "unknown" : "closed";
}
/** The first thing the page does when a guest opens it: only when that is answered does it start. */
export async function pageOf(base: string, pathname: string, origin: string, fetchImpl?: typeof fetch): Promise<CustomerPage> {
  // On an address of its own the staff side stands at the root, and where the guests' page is, is not said there.
  const url = beside(pathname).includes("/customer/") ? `${origin}${beside(pathname).replace(/\/customer\/.*$/, "/customer/")}` : null;
  const client = await clientOf(base, pathname, fetchImpl);
  if (client === null || url === null) return { state: "unknown", url };
  if (client === "closed") return { state: "closed", url };
  return client.config().then((): CustomerPage => ({ state: "on", url }), (error: unknown) => ({ state: pageStateOf(error), url }));
}
export async function termsOf(...where: Parameters<typeof legalOf>): Promise<Terms | null> {
  const legal = await legalOf(...where);
  const text = legal?.texts["terms"];
  return legal === null || legal.version === null || text === undefined ? null : { version: String(legal.version), body: text.body, language: text.language ?? "en-US" };
}
/** Which of the company's texts its guests can read today. */
export async function publishedOf(...where: Parameters<typeof legalOf>): Promise<OwnText[]> {
  const legal = await legalOf(...where);
  return legal === null || legal.version === null ? [] : OWN_TEXTS.filter((kind) => (legal.texts[kind]?.body.trim() ?? "") !== "");
}
