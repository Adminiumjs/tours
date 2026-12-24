/**
 * The demo's own words, from `translations/demo/<language>.json`. No other build carries them. A word a language has not got
 * yet is the English one, in the page and on the website's card.
 */
import ar from "../../translations/demo/ar-EG.json" with { type: "json" };
import cs from "../../translations/demo/cs-CZ.json" with { type: "json" };
import da from "../../translations/demo/da-DK.json" with { type: "json" };
import de from "../../translations/demo/de-DE.json" with { type: "json" };
import en from "../../translations/demo/en-US.json" with { type: "json" };
import fr from "../../translations/demo/fr-FR.json" with { type: "json" };
import zhCn from "../../translations/demo/zh-CN.json" with { type: "json" };
import zhTw from "../../translations/demo/zh-TW.json" with { type: "json" };

export type DemoWord = keyof typeof en;
type Words = Record<DemoWord, string>;
export const DEMO_WORDS: Record<string, Words> = Object.fromEntries(Object.entries({ "en-US": en, "de-DE": de, "fr-FR": fr, "da-DK": da, "cs-CZ": cs, "ar-EG": ar, "zh-CN": zhCn, "zh-TW": zhTw } as Record<string, Partial<Words>>).map(([tag, words]) => [tag, { ...en, ...words }]));
export const demoWord = (locale: string, key: DemoWord, values: Record<string, string> = {}): string => (DEMO_WORDS[locale] ?? en)[key].replace(/\{(\w+)\}/g, (mark, name: string) => values[name] ?? mark);
