/** The staff side's state: the port, the screen on show, the company and its guides, whether Adminium frames the page, a toast. */
import type { ReactNode } from "react";

import type { Row } from "../data/rows.ts";
import { createStore, useStore } from "../state/store.ts";
import type { StaffView } from "../surface-nav.ts";
import type { StaffPort } from "./port.ts";

export interface StaffState {
  port: StaffPort | null;
  view: StaffView;
  /** The screen's own part of the address (a tour's id, a week), or null. */
  rest: string | null;
  /** What was looked for on the page before, for the next one to begin with. Never in the address: it may be a name. */
  word: string;
  /** The company's settings row; empty until somebody set it up. */
  company: Row;
  /** The guides who work here, and which of them is signed in, if any. */
  guides: readonly Row[];
  guide: string | null;
  /** A text can go out: only then is one offered. */
  texts: boolean;
  /** Adminium's sidebar holds the menu, so the app draws none. */
  embedded: boolean;
  theme: "light" | "dark";
  toast: ReactNode | null;
  menuOpen: boolean;
  /** Moves on after each write, so every read on the page is asked again. */
  version: number;
}
export const staff = createStore<StaffState>({ port: null, view: "today", rest: null, word: "", company: {}, guides: [], guide: null, texts: false, embedded: false, theme: "light", toast: null, menuOpen: false, version: 0 });
export const useStaff = <T,>(pick: (s: StaffState) => T): T => useStore(staff, pick);

export const goStaff = (view: StaffView, rest: string | null = null): void => {
  staff.set({ view, rest, word: "", menuOpen: false });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
export const tell = (toast: ReactNode): void => staff.set({ toast });
/** Something was written: every read on the page is asked again. */
export const changed = (): void => staff.set((s) => ({ version: s.version + 1 }));
