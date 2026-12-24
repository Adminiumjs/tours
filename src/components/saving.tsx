/** What every screen that saves or watches shares: one press at a time, reading again, and what was read last. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { refusalOf } from "../staff/port.ts";
import type { Async } from "../state/useAsync.ts";
import { Refused } from "./States.tsx";

const AROUND = "li, section, main";
/**
 * Keeps the place of whoever works without a mouse: a button that is switched off or gone once it was pressed takes the
 * focus with it. Then the button gets it back, or what stood around it: never the next button, which a second Enter
 * would press.
 */
function useKeptFocus(busy: boolean): void {
  const last = useRef<{ el: HTMLElement; around: HTMLElement[] } | null>(null);
  useEffect(() => {
    const note = (e: FocusEvent) => {
      const el = e.target as HTMLElement;
      const around: HTMLElement[] = [];
      for (let up = el.closest<HTMLElement>(AROUND); up !== null; up = up.parentElement?.closest<HTMLElement>(AROUND) ?? null) around.push(up);
      last.current = around.length === 0 ? null : { el, around };
    };
    document.addEventListener("focusin", note);
    return () => document.removeEventListener("focusin", note);
  }, []);
  // After every drawing: only the page itself knows which of its buttons it took away.
  useEffect(() => {
    if (busy) return undefined;
    const wait = setTimeout(() => {
      const was = last.current;
      if (was === null || (document.activeElement !== null && document.activeElement !== document.body)) return;
      if (was.el.isConnected && !was.el.matches(":disabled")) return was.el.focus({ preventScroll: true });
      const place = was.around.find((el) => el.isConnected);
      if (place === undefined) return;
      if (!place.hasAttribute("tabindex")) place.tabIndex = -1;
      place.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(wait);
  });
}

/** The one press that saves: a second one while it is on its way does nothing, what went wrong stays to be read, and the focus stays. */
export function useSaving(): { busy: boolean; error: unknown; failed: boolean; run: (work: () => Promise<void>) => Promise<boolean>; clear: () => void } {
  const [state, setState] = useState<{ busy: boolean; error: unknown; failed: boolean }>({ busy: false, error: null, failed: false });
  useKeptFocus(state.busy);
  const on = useRef(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const run = useCallback(async (work: () => Promise<void>) => {
    if (on.current) return false;
    on.current = true;
    setState({ busy: true, error: null, failed: false });
    try {
      await work();
      if (here.current) setState({ busy: false, error: null, failed: false });
      return true;
    } catch (error) {
      if (import.meta.env.DEV) console.error(error);
      if (here.current) setState({ busy: false, error, failed: true });
      return false;
    } finally {
      on.current = false;
    }
  }, []);
  const clear = useCallback(() => setState({ busy: false, error: null, failed: false }), []);
  return { ...state, run, clear };
}
export const Failed = ({ saving, children, onRetry }: { saving: ReturnType<typeof useSaving>; children?: ReactNode; onRetry?: () => void }) => (saving.failed ? <Refused error={saving.error} onRetry={onRetry}>{children}</Refused> : null);

/** Read again every so often while somebody may look at it, and when they come back to it. */
export function useEvery(ms: number, again: () => void): void {
  const call = useRef(again);
  call.current = again;
  useEffect(() => {
    const go = () => document.visibilityState !== "hidden" && call.current();
    const id = setInterval(go, ms);
    window.addEventListener("online", go);
    document.addEventListener("visibilitychange", go);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", go);
      document.removeEventListener("visibilitychange", go);
    };
  }, [ms]);
}
/** The last thing that was read, so a page without a connection still shows it. */
export function useLast<V>(value: V | null): V | null {
  const last = useRef<V | null>(value);
  if (value !== null) last.current = value;
  return last.current;
}
/** Once something was read it stays on the page: a line that breaks never takes away a save that waits for its answer. */
export function useKept<V>(read: Async<V> & { reload: () => void }): Async<V> & { reload: () => void } {
  const last = useRef<{ value: V } | null>(null);
  if (read.status === "ready") last.current = { value: read.value };
  // Refused is not a broken line: what somebody may not see any more goes.
  if (read.status === "error" && refusalOf(read.error) !== null) last.current = null;
  return read.status !== "ready" && last.current !== null ? { status: "ready", value: last.current.value, reload: read.reload } : read;
}
