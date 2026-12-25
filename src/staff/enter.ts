/** Somebody comes in on the staff side: the company's settings and its guides, for the frame around the screens. */
import { idOf, yes } from "../data/rows.ts";
import type { StaffPort } from "./port.ts";
import { handOver } from "./ports/paper.ts";
import { changed, staff } from "./state.ts";

/** Without them the frame stands and says less. */
export async function enter(port: StaffPort): Promise<void> {
  const [settings, guides, texts] = await Promise.all([port.rows("settings").catch(() => []), port.me().can("guides", "read") ? port.rows("guides", { order: "name.asc" }).catch(() => []) : [], port.texts()]);
  // What prints the company's name in an add-on is told of it whenever its owner comes in and it differs.
  const company = settings[0] === undefined ? {} : await handOver(port, settings[0]).catch(() => settings[0]!);
  const active = guides.filter((g) => yes(g["active"]));
  staff.set({ texts, company, guides: active, guide: idOf(active.find((g) => idOf(g["user_id"]) === port.me().id)?.["id"]) });
}
/** What stands in the frame was changed: read again. What was saved is saved, whether or not the frame can be read now. */
export async function refresh(port: StaffPort): Promise<void> {
  await enter(port).catch(() => undefined);
  changed();
}
