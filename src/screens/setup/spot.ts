/** A spot on the map as somebody pastes it from their map app: a link or two numbers. Adminium reads either, and says what it cannot read. */
import { num } from "../../data/rows.ts";

const parsed = (v: unknown): { lat?: unknown; lng?: unknown; by?: unknown } => {
  if (typeof v !== "string") return (v ?? {}) as { lat?: unknown };
  try {
    return (JSON.parse(v) ?? {}) as { lat?: unknown };
  } catch {
    return {};
  }
};
/** "54.3277, 10.1489" of an exact spot; nothing for a town's middle, which Adminium found by itself. */
export function spotOf(place: unknown): string {
  const { lat, lng, by } = parsed(place);
  const [y, x] = [num(lat), num(lng)];
  return by !== "exact" || y === null || x === null ? "" : `${String(y)}, ${String(x)}`;
}
