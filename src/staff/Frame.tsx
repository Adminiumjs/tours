/**
 * The staff side's frame, and `Page`: each screen's title, a line under it, what is done from it, and its main act at the
 * bottom. On a phone the bar on top is the page's own, and the menu is behind the face.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import "./staff.css";

import { Sheet } from "../components/Sheet.tsx";
import { Choose, classes, Go, Icon, IconBtn, Initials, SelectField } from "../components/ui.tsx";
import { str } from "../data/rows.ts";
import { useI18n } from "../i18n/index.tsx";
import { LANGUAGES, NATIVE, setLanguage, type Language } from "../i18n/locale.ts";
import { hrefOf } from "../app/address.ts";
import { menuOf, underOf, type StaffItem } from "./nav.ts";
import type { StaffMe } from "./port.ts";
import { asksSecondFactor } from "./roles.ts";
import { goStaff, staff, useStaff } from "./state.ts";

function Brand() {
  const { t } = useI18n();
  return <bdi className="brand">{str(useStaff((s) => s.company)["name"]) ?? t("app.name")}</bdi>;
}
const Entry = ({ item, here, icon = false }: { item: StaffItem; here: boolean; icon?: boolean }) => {
  const { t } = useI18n();
  return (
    <Go href={hrefOf(item.view)} onGo={() => goStaff(item.view)} aria-current={here ? "page" : undefined}>
      {icon ? <Icon name={item.icon} size={20} /> : null}
      {t(item.label)}
    </Go>
  );
};
/** Menu words behind a word of the bar. */
function More({ label, items, at }: { label: string; items: readonly StaffItem[]; at: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(ref.current?.contains(e.target as Node) ?? false)) setOpen(false);
    };
    document.addEventListener("keydown", away);
    document.addEventListener("mousedown", away);
    return () => {
      document.removeEventListener("keydown", away);
      document.removeEventListener("mousedown", away);
    };
  }, [open]);
  useEffect(() => setOpen(false), [at]);
  return (
    <div className="office" ref={ref}>
      <button type="button" aria-expanded={open} aria-current={items.some((i) => i.view === at) ? "true" : undefined} onClick={() => setOpen(!open)}>
        {label}
        <Icon name="chevron-down" />
      </button>
      {open ? (
        <div className="card menu">
          {items.map((i) => (
            <Entry key={i.view} item={i} here={i.view === at} icon />
          ))}
        </div>
      ) : null}
    </div>
  );
}
function Menu({ me, onClose }: { me: StaffMe; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { port, view, theme, embedded } = useStaff((s) => s);
  const menu = menuOf(embedded ? [] : me.roles);
  const at = underOf(me.roles, view);
  return (
    <Sheet title={me.name === "" ? t("common.menu") : me.name} onClose={onClose}>
      {me.roles.length > 0 ? <p className="mut">{me.roles.map((r) => t(`role.${r}`)).join(" · ")}</p> : null}
      <nav className="menu" aria-label={t("common.menu")}>
        {[...menu.bar, ...menu.money, ...menu.more].map((i) => (
          <Entry key={i.view} item={i} here={i.view === at} icon />
        ))}
      </nav>
      <SelectField label={t("staff.language")} value={locale} options={LANGUAGES.map((l) => ({ value: l, label: NATIVE[l] }))} onChange={(e) => void setLanguage(e.target.value as Language, true)} />
      <Choose label={t("staff.look")} value={theme} onPick={(next) => staff.set({ theme: next })} list={[{ value: "light", label: t("staff.light"), icon: "sun" }, { value: "dark", label: t("staff.dark"), icon: "moon" }]} />
      <div className="menu">
        <button type="button" onClick={() => void port?.signOut()}>
          <Icon name="log-out" size={20} />
          {t("staff.signOut")}
        </button>
      </div>
    </Sheet>
  );
}

export function Frame({ me, children }: { me: StaffMe; children: ReactNode }) {
  const { t, locale, dir } = useI18n();
  const { view, embedded, theme, menuOpen } = useStaff((s) => s);
  const menu = menuOf(me.roles);
  const at = underOf(me.roles, view);
  return (
    <div className="ln of staff" data-side="staff" data-role={me.roles[0]} data-theme={theme} data-embedded={embedded} dir={dir} lang={locale}>
      {embedded ? null : (
        <header className="top">
          <Brand />
          {menu.bar.length > 0 ? (
            <nav aria-label={t("common.menu")}>
              {menu.bar.map((i) => (
                <Entry key={i.view} item={i} here={i.view === at} />
              ))}
              {menu.money.length > 0 ? <More label={t("nav.money")} items={menu.money} at={at} /> : null}
              {menu.more.length > 0 ? <More label={t("nav.more")} items={menu.more} at={at} /> : null}
            </nav>
          ) : null}
          <span className="grow" />
          <button type="button" className="me" aria-label={`${t("common.menu")}: ${me.name}`} aria-expanded={menuOpen} onClick={() => staff.set({ menuOpen: true })}>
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
  const { t } = useI18n();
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
          {title}
        </h1>
        {sub !== undefined ? <span className="sub-line">{sub}</span> : null}
        <span className="grow" style={{ flexBasis: 0 }} />
        {actions}
        <button type="button" className="me narrow" aria-label={`${t("common.menu")}: ${name}`} onClick={() => staff.set({ menuOpen: true })}>
          <Initials name={name} size={34} />
        </button>
      </header>
      <div className="p-body">{children}</div>
      {act !== undefined ? <footer className="p-foot">{act}</footer> : null}
    </main>
  );
}
