/** The page's own drawing of each slot: what every company without a skin package of its own shows, whatever its look. */
import type { ComponentType } from "react";

import { guestHref } from "../app/address.ts";
import { Go } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import { LANGUAGES, NATIVE, setLanguage, type Language } from "../i18n/locale.ts";
import { goCustomer } from "../state/customer.ts";
import type { SlotId, SlotProps } from "./props.ts";

export function LanguagePicker() {
  const { t, locale } = useI18n();
  return (
    <select className="g-lang" aria-label={t("common.language")} value={locale} onChange={(e) => void setLanguage(e.target.value as Language, true)}>
      {LANGUAGES.map((l) => (
        <option key={l} value={l} lang={l}>{NATIVE[l]}</option>
      ))}
    </select>
  );
}
function Header({ brand, t }: SlotProps["header"]) {
  return (
    <div className="g-bar">
      <Go href={guestHref("tours")} onGo={() => goCustomer("tours")} className="g-brand grow">
        <bdi>{brand.name === "" ? t.home : brand.name}</bdi>
      </Go>
      <LanguagePicker />
    </div>
  );
}
function Footer({ brand, address, phone, phoneText }: SlotProps["footer"]) {
  if (address === "" && phone === null) return null;
  return (
    <div className="g-legal">
      <p>
        <bdi>{brand.name}</bdi>
        {address === "" ? null : <><br /><bdi>{address}</bdi></>}
      </p>
      {phone === null ? null : <a href={phone}><bdi dir="ltr">{phoneText}</bdi></a>}
    </div>
  );
}
export const OWN: { [K in SlotId]: ComponentType<SlotProps[K]> } = { header: Header, footer: Footer };
