/**
 * One text, or one a form where a number changes the words: `{"one": "{n} guest", "other": "{n} guests"}`. `{n}` is what is
 * counted, and the language's own rule picks the form, so Czech has three and Arabic six. A language whose words never
 * change with a number (Chinese) has one text. Read by the build too, so nothing here may touch the page.
 */
export type Form = Intl.LDMLPluralRule;
export type Word = string | Partial<Record<Form, string>>;
export type Words = Record<string, Word>;

const rules = new Map<string, Intl.PluralRules>();
function ruleOf(locale: string): Intl.PluralRules {
  let rule = rules.get(locale);
  if (rule === undefined) rules.set(locale, (rule = new Intl.PluralRules(locale)));
  return rule;
}
/** The text for this many; without a number, as it is said of many. */
export function formOf(word: Word, locale: string, many: number | null): string {
  if (typeof word === "string") return word;
  return (many === null ? undefined : word[ruleOf(locale).select(many)]) ?? word.other ?? "";
}
/** The forms a language needs for whole numbers, each with the first numbers it is said of. */
export function formsOf(locale: string): Map<Form, number[]> {
  const out = new Map<Form, number[]>();
  for (let n = 0; n <= 200; n += 1) {
    const form = ruleOf(locale).select(n);
    out.set(form, [...(out.get(form) ?? []), n]);
  }
  return out;
}
