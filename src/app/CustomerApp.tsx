/** The guests' side: the company's name and a language on top, the screen on show, the legal links under it. It carries no staff screen and no sample. */
import { Suspense } from "react";

import "../i18n/forGuests.ts";
import { Loading } from "../components/States.tsx";
import { Go } from "../components/ui.tsx";
import { LEGAL_KINDS } from "../data/public/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { FormatProvider } from "../i18n/useFormat.tsx";
import { CustomerSkin, Slot } from "../skin/kit.tsx";
import { footerOf, headerOf } from "../skin/props.ts";
import { goCustomer, useCustomer } from "../state/customer.ts";
import { guestHref } from "./address.ts";
import { Caught } from "./Caught.tsx";
import { GUEST_SCREENS } from "./guestScreens.ts";

export function CustomerApp() {
  const { t, locale, dir } = useI18n();
  const { port, view, rest, theme } = useCustomer((s) => s);
  if (port === null) return null;
  const Screen = GUEST_SCREENS[view];
  return (
    <FormatProvider zone={port.zone()} currency={port.currency()}>
      <div className="ln customer" data-side="customer" data-theme={theme} dir={dir} lang={locale}>
        <CustomerSkin view={view}>
          <header>
            <Slot id="header" props={headerOf(port.company())} />
          </header>
          <Caught side="customer" at={`${view}/${rest ?? ""}`} page={(said) => <main className="g-main">{said}</main>}>
            <Suspense fallback={<main className="g-main"><Loading /></main>}>
              <Screen key={`${view}/${rest ?? ""}`} port={port} rest={rest} />
            </Suspense>
          </Caught>
          <footer>
            <Slot id="footer" props={footerOf(port.company(), locale)} />
            {/* The company's legal pages stand under every screen, whatever dresses the rest. */}
            <nav className="g-legal" aria-label={t("guest.legal")}>
              {LEGAL_KINDS.map((kind) => (
                <Go key={kind} href={guestHref("legal", kind)} onGo={() => goCustomer("legal", kind)} aria-current={view === "legal" && rest === kind ? "page" : undefined}>
                  {t(`legal.${kind}`)}
                </Go>
              ))}
            </nav>
          </footer>
        </CustomerSkin>
      </div>
    </FormatProvider>
  );
}
