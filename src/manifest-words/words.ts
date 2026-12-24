/** The words of the mails and texts, one file a language. */
import ar from "../../translations/mail/ar-EG.json" with { type: "json" };
import cs from "../../translations/mail/cs-CZ.json" with { type: "json" };
import da from "../../translations/mail/da-DK.json" with { type: "json" };
import de from "../../translations/mail/de-DE.json" with { type: "json" };
import en from "../../translations/mail/en-US.json" with { type: "json" };
import fr from "../../translations/mail/fr-FR.json" with { type: "json" };
import zhCn from "../../translations/mail/zh-CN.json" with { type: "json" };
import zhTw from "../../translations/mail/zh-TW.json" with { type: "json" };
import type { Tag } from "../manifest/labels.ts";

export const MAIL_WORDS: Readonly<Record<Tag, Readonly<Record<string, string | undefined>>>> = { "en-US": en, "de-DE": de, "fr-FR": fr, "da-DK": da, "cs-CZ": cs, "ar-EG": ar, "zh-CN": zhCn, "zh-TW": zhTw };
