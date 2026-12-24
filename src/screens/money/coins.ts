/** Money in the company's own currency, with as many decimals as that has: €19.00, ¥1,900. Typed with a point or a comma. */
import { useMemo } from "react";

import { moneyText } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { digitsOf } from "../../staff/ports/money.ts";

export interface Coins {
  /** "€19.00", and "−€41.65" for less than nothing. */
  text: (amount: number) => string;
  /** As somebody types it into a field. */
  typed: (amount: number) => string;
  /** What was typed, or null when it is no amount above nothing. */
  read: (text: string) => number | null;
}
export function coinsOf(currency: string, locale: string): Coins {
  const digits = digitsOf(currency);
  const tag = locale.toLowerCase().startsWith("en") ? "en-GB" : locale.toLowerCase().startsWith("ar") ? `${locale}-u-nu-latn` : locale;
  const range = { minimumFractionDigits: digits, maximumFractionDigits: digits };
  return {
    text: (amount) => (digits === 2 ? moneyText(locale, currency, amount) : new Intl.NumberFormat(tag, { style: "currency", currency, ...range }).format(amount).replace("-", "−")),
    typed: (amount) => new Intl.NumberFormat(tag, { ...range, useGrouping: false }).format(amount),
    read: (text) => {
      const plain = text.trim().replace(/[\s'’]/g, "").replace(digits === 0 ? /[.,](?=\d{3}(\D|$))/g : /,(?=\d{1,3}$)/, digits === 0 ? "" : ".");
      const fits = digits === 0 ? /^\d{1,7}$/ : new RegExp(`^\\d{1,7}(\\.\\d{1,${String(digits)}})?$`);
      return fits.test(plain) && Number(plain) > 0 ? Number(plain) : null;
    },
  };
}
export function useCoins(port: StaffPort): Coins {
  const { locale } = useI18n();
  const currency = port.currency();
  return useMemo(() => coinsOf(currency, locale), [currency, locale]);
}
