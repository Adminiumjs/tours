/** What a tour left over, and the company's first steps. */
import { num, str, type Row } from "../../data/rows.ts";
import type { StaffPort } from "../port.ts";

export interface LeftOver {
  sales: number;
  commissions: number;
  parts: number;
  pay: number;
  profit: number;
}
/** As Adminium works it out on the tour itself; a screen adds nothing up. */
export const leftOver = (tour: Row): LeftOver => ({
  sales: num(tour["sales"]) ?? 0,
  commissions: num(tour["commissions"]) ?? 0,
  parts: num(tour["parts_cost"]) ?? 0,
  pay: (num(tour["pay"]) ?? 0) + (num(tour["helpers_pay"]) ?? 0),
  profit: num(tour["profit"]) ?? 0,
});

/** The company's one row of settings, or null on the first day. */
export const readSettings = async (port: StaffPort): Promise<Row | null> => (await port.rows("settings", { limit: 1 }))[0] ?? null;
export async function saveSettings(port: StaffPort, patch: Row): Promise<Row> {
  const now = await readSettings(port);
  return now === null ? port.save("settings", patch) : port.update("settings", String(now["id"]), patch);
}

/** The first steps, in the order they are done; each says whether it is. */
export const STEPS = ["company", "meeting-point", "program", "on-sale", "guide", "departure"] as const;
export type Step = (typeof STEPS)[number];
export async function stepsDone(port: StaffPort): Promise<Record<Step, boolean>> {
  const one = async (table: string, where: Parameters<StaffPort["rows"]>[1] = {}) => (await port.rows(table, { ...where, limit: 1 })).length > 0;
  const [settings, point, program, sale, guide, departure] = await Promise.all([
    readSettings(port), one("meeting_points"), one("programs"), one("programs", { where: [{ column: "state", op: "eq", value: "on_sale" }] }), one("guides", { where: [{ column: "user_id", op: "not_null" }] }), one("departures"),
  ]);
  return { company: str(settings?.["name"]) !== null && str(settings?.["street"]) !== null, "meeting-point": point, program, "on-sale": sale, guide, departure };
}
