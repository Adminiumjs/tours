/**
 * What the guest's own page says of the address and the phone behind a booking. Its link can be sent on, so the page never
 * reads either whole: whoever writes them writes this beside them.
 */
/** "m…@example.com"; null for nobody. */
export function mailShown(address: string | null | undefined): string | null {
  const [local = "", domain = ""] = (address ?? "").trim().toLowerCase().split("@");
  return local === "" || domain === "" ? null : `${[...local][0]!}…@${domain}`.slice(0, 100);
}
/** "+49 … 418": the land when it was typed apart, and the last three digits. */
export function phoneShown(phone: string | null | undefined): string | null {
  const typed = (phone ?? "").trim();
  const digits = typed.replace(/\D/g, "");
  if (digits.length < 5) return null;
  const land = /^(\+\d{1,3})[\s(/-]/.exec(typed)?.[1];
  return `${land === undefined ? "" : `${land} `}… ${digits.slice(-3)}`;
}
export interface Shown {
  mail_shown?: string | null;
  phone_shown?: string | null;
}
/** The two beside what is being saved, for as much of it as is. */
export const shownOf = (row: Readonly<Record<string, unknown>>): Shown => ({
  ...("email" in row ? { mail_shown: mailShown(row["email"] as string | null) } : {}),
  ...("phone" in row ? { phone_shown: phoneShown(row["phone"] as string | null) } : {}),
});
