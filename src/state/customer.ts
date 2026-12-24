/** The state of the guests' page: its port, the page on show, the look, and what the company says of itself. */
import type { PublicPort } from "../data/public/port.ts";
import type { CustomerView } from "../surface-nav.ts";
import { createStore, useStore } from "./store.ts";

export interface CustomerState {
  port: PublicPort | null;
  view: CustomerView;
  /** The screen's own part of the address (a tour's word, a departure's id, a legal page), or null. */
  rest: string | null;
  theme: "light" | "dark";
}
/** The pages of one booking. */
const OWN = ["booking", "move", "cancel", "choose", "offer"] as const satisfies readonly CustomerView[];
export type OwnView = (typeof OWN)[number];
export const isOwn = (view: CustomerView): view is OwnView => (OWN as readonly CustomerView[]).includes(view);
export const customer = createStore<CustomerState>({ port: null, view: "tours", rest: null, theme: "light" });
export const useCustomer = <T,>(pick: (s: CustomerState) => T): T => useStore(customer, pick);
export const goCustomer = (view: CustomerView, rest: string | null = null): void => {
  customer.set({ view, rest });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
