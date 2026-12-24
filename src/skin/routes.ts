/** The names a skin links by, and the page each opens: a skin never holds an address, so it links only where the page lets it. */
import { guestHref } from "../app/address.ts";
import { goCustomer } from "../state/customer.ts";
import type { CustomerView } from "../surface-nav.ts";

const ROUTES: Readonly<Record<string, readonly [CustomerView, string | null]>> = {
  tours: ["tours", null],
  "my-bookings": ["mine", null],
  "own-tour": ["request", null],
  "legal-notice": ["legal", "legal_notice"],
  privacy: ["legal", "privacy"],
  terms: ["legal", "terms"],
  accessibility: ["legal", "accessibility"],
};
export const ROUTE_IDS = Object.keys(ROUTES);
/** The address of a route, or null for one the page doesn't know: its words are then drawn with no link. */
export const hrefOfRoute = (route: string): string | null => (Object.hasOwn(ROUTES, route) ? guestHref(...ROUTES[route]!) : null);
export const followRoute = (route: string): void => {
  if (Object.hasOwn(ROUTES, route)) goCustomer(...ROUTES[route]!);
};
