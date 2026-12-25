/** Money in the company's own currency with the decimals it has: €19.00, ¥1,900. An amount that does have a fraction of a yen shows it, or its lines would not come to the sum. */
import { useMemo } from "react";

import { moneyText } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { StaffPort } from "../../staff/port.ts";

export const digitsOf = (currency: string): number => {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
};
const tagOf = (locale: string): string => (locale.toLowerCase().startsWith("en") ? "en-GB" : locale.toLowerCase().startsWith("ar") ? `${locale}-u-nu-latn` : locale);
export interface Coins {
  digits: number;
  /** "€19.00", and "−€41.65" for less than nothing. */
  text: (amount: number) => string;
  /** The sign or the letters alone: "€". */
  sign: string;
  /** As somebody types it into a field. */
  typed: (amount: number) => string;
  /** What was typed, or null when it is no amount; nothing at all is an amount too. */
  read: (text: string) => number | null;
}
export function coinsOf(currency: string, locale: string): Coins {
  const digits = digitsOf(currency);
  const tag = tagOf(locale);
  const format = (amount: number, more: Intl.NumberFormatOptions): string => {
    const places = Number.isInteger(amount) || digits > 0 ? digits : 2;
    return new Intl.NumberFormat(tag, { ...more, minimumFractionDigits: places, maximumFractionDigits: places }).format(amount);
  };
  return {
    digits,
    text: (amount) => (digits === 2 ? moneyText(locale, currency, amount) : format(amount, { style: "currency", currency }).replace("-", "−")),
    sign: digits === 2 ? moneyText(locale, currency, 0).replace(/[\d.,\s]/g, "") : format(0, { style: "currency", currency }).replace(/[\d.,\s]/g, ""),
    typed: (amount) => format(amount, { useGrouping: false }),
    read: (text) => {
      const plain = text.trim().replace(/[\s'’]/g, "").replace(digits === 0 ? /[.,](?=\d{3}(\D|$))/g : /,(?=\d{1,3}$)/, digits === 0 ? "" : ".");
      return (digits === 0 ? /^\d{1,7}$/ : new RegExp(`^\\d{1,7}(\\.\\d{1,${String(digits)}})?$`)).test(plain) ? Number(plain) : null;
    },
  };
}
export function useCoins(port: StaffPort): Coins {
  const { locale } = useI18n();
  const currency = port.currency();
  return useMemo(() => coinsOf(currency, locale), [currency, locale]);
}
