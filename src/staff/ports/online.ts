/** Whether a guest could pay online today: a link to pay leads nowhere before that. */
import type { StaffPort } from "../port.ts";

interface PageDocument { payments?: { on?: boolean; online?: boolean; test?: boolean } | null }
/** Where the staff page's own document is, on this address. */
const documentAt = (pathname: string): string => /^(\/apps\/.*?\/staff)(\/|$)/.exec(pathname)?.[1] ?? "";
export const pageDocument = (port: StaffPort, pathname = window.location.pathname): Promise<PageDocument | null> =>
  port.call<PageDocument>("GET", `${documentAt(pathname)}/surface-config.json`).catch(() => null);
/** Null while nobody says: then nothing is taken away. */
export async function paysOnline(port: StaffPort): Promise<boolean | null> {
  if (port.source === "sample") return true;
  const doc = await pageDocument(port);
  // While paying is tried out, the links are tried out with it.
  return doc === null ? null : doc.payments?.online === true || doc.payments?.test === true;
}
