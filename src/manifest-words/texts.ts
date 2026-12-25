/** The company's texts to guests: short, and never with a link yet; the mail beside each carries it. Adminium adds how to stop. */
import { LOCALES, type Labels } from "../manifest/labels.ts";
import { TEXT_KINDS, templateKey } from "../manifest/message-kinds.ts";
import { fill, joined, LAYOUTS } from "./emails.ts";
import { MAIL_WORDS } from "./words.ts";

export const textTemplates = (l: (label: string) => Labels) =>
  TEXT_KINDS.map(({ kind, name }) => {
    const layout = LAYOUTS[kind.replace(/_text$/, "")]!;
    const marks = { ...layout.marks, ...(layout.body === undefined ? {} : { "{WORDS}": layout.body }) };
    return {
      key: templateKey(kind),
      name: l(name),
      locales: Object.fromEntries(LOCALES.flatMap((tag) => (MAIL_WORDS[tag][`${kind}.text`] === undefined ? [] : [[tag, joined(tag, { body: fill(MAIL_WORDS[tag][`${kind}.text`]!, marks, tag) })]]))),
    };
  });
