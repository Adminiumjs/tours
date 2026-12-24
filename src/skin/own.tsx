/** The page's own drawing of each slot: what every company without a skin package of its own shows, whatever its look. */
import { useEffect, type ComponentType } from "react";

import { guestHref } from "../app/address.ts";
import { Go, Icon, IconBtn } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import { LANGUAGES, NATIVE, setLanguage, type Language } from "../i18n/locale.ts";
import { goCustomer, useCustomer } from "../state/customer.ts";
import type { CustomerView } from "../surface-nav.ts";
import { bar, useBar } from "./bar.ts";
import type { SlotId, SlotProps } from "./props.ts";

/** The language as the bar has room for it: a globe and two letters, over the browser's own list. */
export function LanguagePicker() {
  const { t, locale } = useI18n();
  return (
    <span className="g-tongue">
      <Icon name="globe" size={19} />
      <span aria-hidden="true">{locale.split("-")[0]!.toUpperCase()}</span>
      <select className="g-lang" aria-label={t("common.language")} value={locale} onChange={(e) => void setLanguage(e.target.value as Language, true)}>
        {LANGUAGES.map((l) => (
          <option key={l} value={l} lang={l}>{NATIVE[l]}</option>
        ))}
      </select>
    </span>
  );
}
/** The company's name; from its second word on in the page's colour. */
function Brand({ name }: { name: string }) {
  const [first, ...more] = name.split(" ");
  return <bdi>{first}{more.length === 0 ? null : <> <span>{more.join(" ")}</span></>}</bdi>;
}
function Header({ brand, t }: SlotProps["header"]) {
  const { t: say } = useI18n();
  const back = useBar((s) => s.back);
  const view = useCustomer((s) => s.view);
  // In a frame on a website this bar is not shown, so the way back stands on the screen itself.
  useEffect(() => {
    bar.set({ drawn: document.documentElement.dataset["adminiumFrame"] === undefined });
    return () => bar.set({ drawn: false });
  }, []);
  const to = (at: CustomerView, words: string) => <Go href={guestHref(at)} onGo={() => goCustomer(at)} aria-current={view === at ? "page" : undefined}>{words}</Go>;
  return (
    <div className="g-bar">
      {back === null ? null : <IconBtn icon="arrow-left" quiet label={back.label} title={back.label} onClick={back.go} />}
      <Go href={guestHref("tours")} onGo={() => goCustomer("tours")} className="g-brand grow">
        <Brand name={brand.name === "" ? t.home : brand.name} />
      </Go>
      <nav className="g-links" aria-label={say("g.bar.pages")}>
        {to("tours", say("g.bar.all"))}
        {to("mine", say("g.bar.mine"))}
      </nav>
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
