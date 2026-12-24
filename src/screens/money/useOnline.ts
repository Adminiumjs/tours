/** Whether this device has a connection, as far as it knows. */
import { useSyncExternalStore } from "react";

const watch = (tell: () => void) => {
  for (const e of ["online", "offline"]) window.addEventListener(e, tell);
  return () => { for (const e of ["online", "offline"]) window.removeEventListener(e, tell); };
};
export const useOnline = (): boolean => useSyncExternalStore(watch, () => navigator.onLine !== false, () => true);
