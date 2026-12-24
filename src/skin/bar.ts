/** The way back that a screen offers. The page's own header draws it; where a skin or a website draws the top, the screen does. */
import { useEffect, useRef } from "react";

import { createStore, useStore } from "../state/store.ts";

export interface Back { label: string; go: () => void }
export const bar = createStore<{ back: Back | null; drawn: boolean }>({ back: null, drawn: false });
export const useBar = <T,>(pick: (s: { back: Back | null; drawn: boolean }) => T): T => useStore(bar, pick);

/** Says where back leads while the screen is on show. True: nobody else draws it, so the screen has to. */
export function useBack(label: string | null, go: () => void): boolean {
  const now = useRef(go);
  now.current = go;
  useEffect(() => {
    if (label === null) return undefined;
    const back = { label, go: () => now.current() };
    bar.set({ back });
    return () => {
      if (bar.get().back === back) bar.set({ back: null });
    };
  }, [label]);
  return !useBar((s) => s.drawn);
}
