/**
 * What a part of the app still holds on this device when somebody signs out: said first, and gone afterwards. A part says so
 * for itself; the menu asks them all.
 */
export interface Held {
  /** So many ticks and notes that Adminium does not have yet. */
  waiting: number;
  /** Lets go of everything it keeps here, sent or not. */
  clear: () => Promise<void>;
}
type Ask = () => Promise<Held | null>;
const asks = new Set<Ask>();
export function beforeSignOut(ask: Ask): () => void {
  asks.add(ask);
  return () => void asks.delete(ask);
}
/** Whoever cannot say holds nothing: nobody is kept from signing out. */
export const heldHere = async (): Promise<Held[]> => (await Promise.all([...asks].map((ask) => ask().catch(() => null)))).filter((h) => h !== null);
