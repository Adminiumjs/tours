/**
 * What the website's demo card offers for Tours, and its words. `vite.config.ts` writes `demo.json` from it in the demo
 * build. A shortcut is a story: it begins with the company as it was and with its first page.
 *
 * The config reads this file, so nothing here may touch the page.
 */
import { DEMO_WORDS } from "./words.ts";

export const DEMO_DIR = "tours";
export const CARD_MESSAGES: Record<string, Record<string, string>> = DEMO_WORDS;

export const PERSONAS = { guest: null, guide: "jule", office: "ole", money: "frauke" } as const;
export type Persona = keyof typeof PERSONAS;
const story = (id: string, icon: string) => ({ id, icon, labelKey: `demo.${id}.title` });
const screen = (persona: Persona, id: string, icon: string, shortcuts: ReturnType<typeof story>[] = []) => ({
  id, view: id, icon, persona, side: persona === "guest" ? ("customer" as const) : ("staff" as const), labelKey: `demo.screen.${id}`, ...(shortcuts.length === 0 ? {} : { shortcuts }),
});
const who = (id: Persona, icon: string) => ({ id, icon, labelKey: `demo.persona.${id}`, who: { labelKey: `demo.persona.${id}.who` } });
export const DEMO_CARD = {
  appKey: "tours",
  dir: DEMO_DIR,
  frames: ["phone", "tablet", "desktop"] as ("desktop" | "tablet" | "phone")[],
  note: { labelKey: "demo.note" },
  personas: [who("guest", "user-round"), who("guide", "flag"), who("office", "house"), who("money", "chart-column")],
  screens: [
    screen("guest", "tours", "ticket", [story("book", "ticket"), story("choose", "repeat")]),
    screen("guide", "mytours", "flag", [story("tick", "circle-check")]),
    screen("office", "today", "house", [story("storm", "wind"), story("desk", "store")]),
    screen("office", "decide", "circle-help", [story("few", "calendar-x")]),
    screen("office", "week", "calendar-days", [story("owner", "calendar-plus"), story("supplier", "truck")]),
    screen("money", "profit", "chart-column", [story("cheese", "chart-column"), story("money", "hand-coins")]),
  ],
  clock: { advance: [], reset: { labelKey: "demo.again" } },
};
