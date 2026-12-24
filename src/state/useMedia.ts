/** Whether the window is as wide, or as narrow, as asked; it follows a turned tablet. Nothing where there is no window. */
import { useCallback, useSyncExternalStore } from "react";

const media = (query: string): MediaQueryList | null => (typeof matchMedia === "function" ? matchMedia(query) : null);
export function useMedia(query: string): boolean {
  const watch = useCallback((tell: () => void) => {
    const m = media(query);
    m?.addEventListener("change", tell);
    return () => m?.removeEventListener("change", tell);
  }, [query]);
  return useSyncExternalStore(watch, () => media(query)?.matches ?? false, () => false);
}
