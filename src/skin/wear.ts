/** The company's own skin on its page for guests, when it has one: loaded before the first screen, or not at all. */
import { readFrame } from "@adminiumjs/public-client/frame";
import type { CustomerConfig } from "@adminiumjs/public-client/config";

/** `again` reads the config once more: an open tab drops a skin that was taken away. */
export async function wearSkin(config: CustomerConfig, again: () => Promise<CustomerConfig | null>): Promise<void> {
  if (config.skin === undefined || readFrame() !== null) return;
  const { SKIN } = await import("./kit.tsx");
  await SKIN.boot(config.skin, async () => (await again())?.skin ?? null);
}
