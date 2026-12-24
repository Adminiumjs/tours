/** Somebody comes in on the staff side: the company's settings and its guides, for the frame around the screens. */
import { idOf, yes } from "../data/rows.ts";
import type { StaffPort } from "./port.ts";
import { changed, staff } from "./state.ts";

/** Without them the frame stands and says less. */
export async function enter(port: StaffPort): Promise<void> {
  const [settings, guides, texts] = await Promise.all([port.rows("settings").catch(() => []), port.me().can("guides", "read") ? port.rows("guides", { order: "name.asc" }).catch(() => []) : [], port.texts()]);
  const active = guides.filter((g) => yes(g["active"]));
  staff.set({ texts, company: settings[0] ?? {}, guides: active, guide: idOf(active.find((g) => idOf(g["user_id"]) === port.me().id)?.["id"]) });
}
/** What stands in the frame was changed: read again. What was saved is saved, whether or not the frame can be read now. */
export async function refresh(port: StaffPort): Promise<void> {
  await enter(port).catch(() => undefined);
  changed();
}
