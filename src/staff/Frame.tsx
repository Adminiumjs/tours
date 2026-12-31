/**
 * The staff side's frame, and `Page`: each screen's title, a line under it, what is done from it, and its main act at the
 * bottom. On a phone the bar on top is the page's own, and the menu is behind the face.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import "./staff.css";

import { Brand } from "../components/Brand.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Choose, classes, Go, Btn, Icon, IconBtn, Initials, Say, SelectField, useInSight } from "../components/ui.tsx";
import { str } from "../data/rows.ts";
import { useI18n } from "../i18n/index.tsx";
import { LANGUAGES, NATIVE, setLanguage, type Language } from "../i18n/locale.ts";
import { hrefOf } from "../app/address.ts";
import { heldHere, type Held } from "./leaving.ts";
import { menuOf, underOf, type StaffItem } from "./nav.ts";
import type { StaffMe } from "./port.ts";
import { asksSecondFactor } from "./roles.ts";
import { goStaff, staff, useStaff } from "./state.ts";
import { TwoCurrencies } from "./TwoCurrencies.tsx";

const Entry = ({ item, here, icon = false }: { item: StaffItem; here: boolean; icon?: boolean }) => {
  const { t } = useI18n();
  return (
    <Go href={hrefOf(item.view)} onGo={() => goStaff(item.view)} aria-current={here ? "page" : undefined}>
      {icon ? <Icon name={item.icon} size={20} /> : null}
      {t(item.label)}
    </Go>
  );
};
/** One word of the bar for several pages: it opens the first of them, and each of them shows the others under its title. */
function Several({ label, items, at }: { label: string; items: readonly StaffItem[]; at: string }) {
  const first = items[0]?.view;
  return first === undefined ? null : <Go href={hrefOf(first)} onGo={() => goStaff(first)} aria-current={items.some((i) => i.view === at) ? "page" : undefined}>{label}</Go>;
}
/** The pages that share a word of the bar. Nothing on any other page, nor on one row's own page below them. */
function Beside() {
  const { t } = useI18n();
  const { port, view, rest, embedded } = useStaff((s) => s);
  const row = useInSight(view);
  if (port === null || embedded) return null;
  const menu = menuOf(port.me().roles);
  const [label, items] = menu.money.some((i) => i.view === view) ? (["nav.money", menu.money] as const) : (["nav.more", menu.more] as const);
  if (items.length < 2 || !items.some((i) => i.view === view) || (rest !== null && view !== "settings")) return null;
  return (
    <nav className="beside" aria-label={t(label)} ref={row}>
      {items.map((i) => <Go key={i.view} href={hrefOf(i.view)} onGo={() => goStaff(i.view)} aria-current={i.view === view ? "page" : undefined}>{t(i.label)}</Go>)}
    </nav>
  );
}
function Menu({ me, onClose }: { me: StaffMe; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { port, view, theme, embedded } = useStaff((s) => s);
  const menu = menuOf(embedded ? [] : me.roles);
  const at = underOf(me.roles, view);
  const [held, setHeld] = useState<Held[] | null>(null);
  const leave = async (all: readonly Held[]) => {
    for (const h of all) await h.clear().catch(() => undefined);
    await port?.signOut();
  };
  /** What was counted here and is not sent yet would be lost: that is said before, and once. */
  const signOut = async () => {
    const all = await heldHere();
    if (all.some((h) => h.waiting > 0)) setHeld(all);
    else await leave(all);
  };
  const waiting = (held ?? []).reduce((n, h) => n + h.waiting, 0);
  if (held !== null)
    return (
      <Sheet title={t("staff.signOut")} onClose={onClose} foot={<><Btn onClick={() => void leave(held)}>{t("staff.signOutLose")}</Btn><Btn kind="main" onClick={() => setHeld(null)}>{t("staff.signOutStay")}</Btn></>}>
        <Say tone="warn" icon="wifi-off" title={t("staff.notSent", { n: waiting })}>{t("staff.notSentSub")}</Say>
      </Sheet>
    );
  return (
    <Sheet title={me.name === "" ? t("common.menu") : me.name} onClose={onClose}>
      {me.roles.length > 0 ? <p className="mut">{me.roles.map((r) => t(`role.${r}`)).join(" · ")}</p> : null}
      <nav className="menu" aria-label={t("common.menu")}>
        {[...menu.bar, ...menu.within, ...menu.money, ...menu.more].map((i) => (
          <Entry key={i.view} item={i} here={i.view === at} icon />
        ))}
      </nav>
      <SelectField label={t("staff.language")} value={locale} options={LANGUAGES.map((l) => ({ value: l, label: NATIVE[l] }))} onChange={(e) => void setLanguage(e.target.value as Language, true)} />
      <Choose label={t("staff.look")} value={theme} onPick={(next) => staff.set({ theme: next })} list={[{ value: "light", label: t("staff.light"), icon: "sun" }, { value: "dark", label: t("staff.dark"), icon: "moon" }]} />
      <div className="menu">
        <button type="button" onClick={() => void signOut()}>
          <Icon name="log-out" size={20} />
          {t("staff.signOut")}
        </button>
      </div>
    </Sheet>
  );
}

export function Frame({ me, children }: { me: StaffMe; children: ReactNode }) {
  const { t, locale, dir, told } = useI18n();
  const { view, embedded, theme, menuOpen, company } = useStaff((s) => s);
  const menu = menuOf(me.roles);
  const at = underOf(me.roles, view);
  return (
    <div className="ln of staff" data-side="staff" data-role={me.roles[0]} data-theme={theme} data-embedded={embedded} dir={dir} lang={locale}>
      {embedded ? null : (
        <header className="top">
          <Brand className="brand" name={str(company["name"]) ?? t("app.name")} />
          {menu.bar.length > 0 ? (
            <nav aria-label={t("common.menu")}>
              {menu.bar.map((i) => (
                <Entry key={i.view} item={i} here={i.view === at} />
              ))}
              <Several label={t("nav.money")} items={menu.money} at={at} />
              <Several label={t(menu.more[0]?.view === "settings" ? "nav.settings" : "nav.more")} items={menu.more} at={at} />
            </nav>
          ) : null}
          <span className="grow" />
          <button type="button" className="me" aria-label={told(t("common.menu"), me.name)} aria-expanded={menuOpen} onClick={() => staff.set({ menuOpen: true })}>
            <Initials name={me.name} size={36} />
            <span>{me.name.split(" ")[0]}</span>
          </button>
        </header>
      )}
      {asksSecondFactor(me) ? (
        <div className="say warn" role="alert">
          <Icon name="shield-check" size={20} />
          <div>
            {t("staff.secondFactor")}{" "}
            <a href="/account/security" target="_top">
              {t("staff.secondFactorDo")}
            </a>
          </div>
        </div>
      ) : null}
      <TwoCurrencies />
      {children}
      {embedded || menu.bar.length === 0 ? null : (
        <nav className="tabs" aria-label={t("staff.often")}>
          {menu.bar.slice(0, 4).map((i) => (
            <Entry key={i.view} item={i} here={i.view === at} icon />
          ))}
        </nav>
      )}
      {menuOpen ? <Menu me={me} onClose={() => staff.set({ menuOpen: false })} /> : null}
    </div>
  );
}

/** The page somebody lands on takes no focus; the ones they go on to do, where the button they pressed is gone. */
let landed: string | null = null;
/** Where the heading was given the focus: a page that puts its loaded self in place of "Loading" gives it again. */
let placed: string | null = null;
export interface PageProps {
  title: ReactNode;
  sub?: ReactNode;
  /** What is done from the head of the page. */
  actions?: ReactNode;
  /** Where the arrow leads; on a page of the menu there is none. */
  onBack?: () => void;
  /** The main act, always at hand at the bottom. */
  act?: ReactNode;
  className?: string;
  children: ReactNode;
}
export function Page({ title, sub, actions, onBack, act, className, children }: PageProps) {
  const { t, told } = useI18n();
  const { port, view, rest } = useStaff((s) => s);
  const head = useRef<HTMLHeadingElement>(null);
  const name = port?.me().name ?? "";
  useEffect(() => {
    const here = `${view}/${rest ?? ""}`;
    if (landed !== null && (landed !== here || placed === here) && document.activeElement === document.body) {
      head.current?.focus();
      placed = here;
    }
    landed = here;
  }, [view, rest]);
  return (
    <main id="main" className={classes("page", className)} tabIndex={-1}>
      <header className="p-head">
        {onBack !== undefined ? <IconBtn icon="arrow-left" size={24} quiet label={t("common.back")} onClick={onBack} /> : null}
        <h1 ref={head} tabIndex={-1}>
          <bdi>{title}</bdi>
        </h1>
        {sub !== undefined ? <span className="sub-line">{sub}</span> : null}
        <span className="grow" style={{ flexBasis: 0 }} />
        {actions}
        <button type="button" className="me narrow" aria-label={told(t("common.menu"), name)} onClick={() => staff.set({ menuOpen: true })}>
          <Initials name={name} size={34} />
        </button>
      </header>
      <div className="p-body"><Beside />{children}</div>
      {act !== undefined ? <footer className="p-foot">{act}</footer> : null}
    </main>
  );
}
