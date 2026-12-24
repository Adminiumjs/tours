/**
 * One read for a screen: loading, ready, or an error (refused, or no answer). A new read keeps
 * the old value on the page until it answers; an answer to a question no longer asked is dropped.
 */
import { useCallback, useEffect, useState } from "react";

export type Async<T> = { status: "loading" } | { status: "ready"; value: T } | { status: "error"; error: unknown };

export function useAsync<T>(read: () => Promise<T>, deps: readonly unknown[]): Async<T> & { reload: () => void } {
  const [state, setState] = useState<Async<T>>({ status: "loading" });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => (s.status === "ready" ? s : { status: "loading" }));
    read().then(
      (value) => live && setState({ status: "ready", value }),
      (error: unknown) => live && setState({ status: "error", error }),
    );
    return () => {
      live = false;
    };
    // The caller names what the read depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { ...state, reload };
}
