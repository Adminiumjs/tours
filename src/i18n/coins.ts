/** Money of the staff's screens in the company's own currency, with as many places as that has: €19.00, ¥1,900. */
import { useMemo } from "react";

import type { StaffPort } from "../staff/port.ts";
import { digitsOf, moneyText, readAmount, rounded, typed } from "./format.ts";
import { useI18n } from "./index.tsx";

export interface Coins {
  digits: number;
  /** "€19.00", and "−€41.65" for less than nothing. */
  text: (amount: number) => string;
  /** The sign or the letters alone: "€". */
  sign: string;
  /** As somebody types it into a field. */
  typed: (amount: number) => string;
  /** What was typed, or null when it is no amount; nothing at all (0) is an amount too. */
  read: (text: string) => number | null;
  /** The same, where nothing is no answer. */
  above: (text: string) => number | null;
  /** A share of a sum, as Adminium rounds it. */
  round: (amount: number) => number;
}
export function coinsOf(currency: string, locale: string): Coins {
  const digits = digitsOf(currency);
  const read = (text: string) => readAmount(text, digits);
  return {
    digits, read,
    text: (amount) => moneyText(locale, currency, amount),
    sign: moneyText(locale, currency, 0).replace(/[\d.,\s]/g, ""),
    typed: (amount) => typed(amount, locale, digits),
    above: (text) => read(text) || null,
    round: (amount) => rounded(amount, digits),
  };
}
export function useCoins(port: StaffPort): Coins {
  const { locale } = useI18n();
  const currency = port.currency();
  return useMemo(() => coinsOf(currency, locale), [currency, locale]);
}
