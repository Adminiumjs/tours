/** The English words, and the type of every key: what a page falls back to when a language has no word. */
import calloff from "../../translations/calloff/en-US.json" with { type: "json" };
import figures from "../../translations/figures/en-US.json" with { type: "json" };
import guest from "../../translations/guest/en-US.json" with { type: "json" };
import guide from "../../translations/guide/en-US.json" with { type: "json" };
import money from "../../translations/money/en-US.json" with { type: "json" };
import office from "../../translations/office/en-US.json" with { type: "json" };
import shared from "../../translations/shared/en-US.json" with { type: "json" };

export const EN = { ...shared, ...guest, ...office, ...guide, ...calloff, ...money, ...figures } as const;
export type MessageKey = keyof typeof EN;
