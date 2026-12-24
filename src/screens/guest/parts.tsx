/** What the guests' screens are laid out with: the page itself, the head of a tour, a section, a row that leads on, and the small helpers they share. */
import "./pages.css";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { guestHref } from "../../app/address.ts";
import type { IconName } from "../../components/icons.ts";
import { Day, Line } from "../../components/tour.tsx";
import { Btn, classes, Go, Icon, Say } from "../../components/ui.tsx";
import { str } from "../../data/rows.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useBack, type Back } from "../../skin/bar.ts";
import { goCustomer, useCustomer } from "../../state/customer.ts";
import type { CustomerView } from "../../surface-nav.ts";

let landed: string | null = null;
/** Somebody has just gone somewhere: its heading is still to be read out, also when what was loading is drawn anew. */
let calls = false;
export interface PageProps {
  /** The sky of the tour this is about: over everything on a phone, beside it on a desk. */
  head?: ReactNode;
  /** A line over the head: how long the places are held. */
  top?: ReactNode;
  children: ReactNode;
  /** On a desk below the head; on a phone after the rest. */
  side?: ReactNode;
  /** What stays at the foot of a phone while the page moves under it. */
  foot?: ReactNode;
  back?: Back;
  className?: string;
}
/** One page: its heading takes the focus when somebody has gone there, so a reader hears where they are. */
export function Page({ head, top, children, side, foot, back, className }: PageProps) {
  const at = useCustomer((s) => `${s.view}/${s.rest ?? ""}`);
  const main = useRef<HTMLElement>(null);
  const inPage = useBack(back?.label ?? null, () => back?.go());
  // After every drawing: while a page is read its heading is another one than when it is there.
  useEffect(() => {
    const h1 = main.current?.querySelector<HTMLElement>("h1");
    if (h1 == null) return;
    h1.tabIndex = -1;
    if (landed !== null && landed !== at) calls = true;
    landed = at;
    const active = document.activeElement;
    if (calls && (active === null || active === document.body || !main.current!.contains(active))) h1.focus({ preventScroll: true });
  }, [at, head, children]);
  // Whoever has begun to do something is not called back to the heading.
  useEffect(() => {
    const done = () => void (calls = false);
    document.addEventListener("keydown", done);
    document.addEventListener("pointerdown", done);
    return () => {
      document.removeEventListener("keydown", done);
      document.removeEventListener("pointerdown", done);
    };
  }, []);
  const two = head !== undefined || side !== undefined;
  return (
    <main ref={main} id="main" tabIndex={-1} className={classes("g-main gp", two && "gp-cols", foot !== undefined && "gp-foot", className)}>
      {back !== undefined && inPage ? <p className="gp-back"><Btn kind="quiet" icon="arrow-left" onClick={back.go}>{back.label}</Btn></p> : null}
      {top === undefined ? null : <div className="gp-top">{top}</div>}
      {head === undefined ? null : <div className="gp-head">{head}</div>}
      <div className="gp-body">{children}</div>
      {side === undefined ? null : <div className="gp-side">{side}</div>}
      {foot === undefined ? null : <div className="gp-bar">{foot}</div>}
    </main>
  );
}
/** The sky: what tour it is, on which day, from when to when, and where it starts. */
export function Sky({ title, sub, day, chip, from, to, where, off = false, children, level = 1 }: { title: ReactNode; sub?: ReactNode; day: string; chip?: ReactNode; from: string; to: string; where?: ReactNode; off?: boolean; children?: ReactNode; level?: 1 | 2 }) {
  const f = useFormat();
  const H = level === 1 ? "h1" : "h2";
  return (
    <section className="sky gp-sky">
      {chip === undefined ? null : <div className="gp-chip">{chip}</div>}
      <H>{title}</H>
      <p className="on">{sub ?? <Day>{f.day(day)}</Day>}</p>
      <Line from={from} to={to} where={where} off={off} />
      {children === undefined ? null : <div className="gp-more">{children}</div>}
    </section>
  );
}
export const Sect = ({ title, extra, children, className }: { title: ReactNode; extra?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={classes("gp-sect", className)}>
    <div className="gp-h2"><h2>{title}</h2>{extra}</div>
    <div className="rule">{children}</div>
  </section>
);
export const Facts = ({ rows }: { rows: readonly (readonly [ReactNode, ReactNode] | null)[] }) => (
  <dl className="gp-facts">{rows.filter((r) => r !== null).map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
);
export const Bullets = ({ rows }: { rows: readonly { icon: IconName; words: ReactNode }[] }) => (
  <ul className="gp-bullets">{rows.map((r, i) => <li key={i}><Icon name={r.icon} size={21} /><span>{r.words}</span></li>)}</ul>
);
/** A row that leads somewhere, with its price or its last moment in it. */
export const Act = ({ icon, title, children, onGo, dead = false }: { icon: IconName; title: ReactNode; children: ReactNode; onGo: () => void; dead?: boolean }) => (
  <li>
    <button type="button" className="bare gp-act" aria-disabled={dead || undefined} onClick={() => (dead ? undefined : onGo())}>
      <Icon name={icon} size={24} />
      <span><b>{title}</b><br />{children}</span>
      {dead ? null : <Icon name="chevron-right" size={20} />}
    </button>
  </li>
);
export const To = ({ view, rest = null, children, className }: { view: CustomerView; rest?: string | null; children: ReactNode; className?: string }) => <Go href={guestHref(view, rest)} onGo={() => goCustomer(view, rest)} className={className}>{children}</Go>;
/** A real link that looks like a button: an address, a phone, a map. */
export const LinkBtn = ({ href, icon, children, wide = false, main = false, out = false, onClick }: { href: string; icon?: IconName; children: ReactNode; wide?: boolean; main?: boolean; out?: boolean; onClick?: () => void }) => (
  <a className={classes("btn", main && "p", wide && "w")} href={href} onClick={onClick} {...(out ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
    {icon === undefined ? null : <Icon name={icon} />}
    <span>{children}</span>
  </a>
);
export const phoneOf = (port: PublicPort): { words: string; href: string } | null => {
  const words = str(port.company()["phone"]);
  return words === null ? null : { words, href: `tel:${words.replace(/[^\d+]/g, "")}` };
};
/** "Call us: 0431 …", or their mail where they gave no phone, or nothing. */
export function CallUs({ port, wide = false }: { port: PublicPort; wide?: boolean }) {
  const { rich } = useI18n();
  const phone = phoneOf(port);
  const mail = str(port.company()["email"]);
  if (phone !== null) return <LinkBtn href={phone.href} icon="phone" wide={wide}>{rich("g.call", { n: <bdi dir="ltr" className="d">{phone.words}</bdi> })}</LinkBtn>;
  return mail === null ? null : <LinkBtn href={`mailto:${mail}`} icon="mail" wide={wide}>{rich("g.write", { a: <bdi dir="ltr">{mail}</bdi> })}</LinkBtn>;
}
/** Asked for another way than online, where nothing can be paid or the page can't help. */
export const Ask = ({ port, title, children, tone = "warn", icon = "info" }: { port: PublicPort; title: ReactNode; children?: ReactNode; tone?: "warn" | "info" | "danger" | "n"; icon?: IconName }) => <Say tone={tone} icon={icon} title={title} act={<CallUs port={port} />}>{children}</Say>;

export const companyName = (port: PublicPort): string => str(port.company()["name"]) ?? "";
/** The company's clock, looked at again every few seconds: what is over is over on this page too. */
export function useNow(port: PublicPort, every = 5_000): number {
  const [now, set] = useState(() => port.now());
  useEffect(() => {
    const id = setInterval(() => set(port.now()), every);
    return () => clearInterval(id);
  }, [port, every]);
  return now;
}
/** Whether two columns stand side by side: a page whose columns are each longer or shorter than the other is laid out as two. */
const DESK = "(min-width: 1000px)";
const onDesk = (go: () => void) => {
  const m = window.matchMedia(DESK);
  m.addEventListener("change", go);
  return () => m.removeEventListener("change", go);
};
export const useDesk = (): boolean => useSyncExternalStore(onDesk, () => window.matchMedia(DESK).matches, () => false);
/** "3 hours", "2½ hours", "45 minutes". */
export function useHours(): (minutes: number) => string {
  const { t } = useI18n();
  return (minutes) => (minutes >= 60 && minutes % 30 === 0 ? t("g.hours", { n: minutes / 60 }).replace(/(\d)[.,]5/, "$1½") : minutes < 60 ? t("g.minutes", { n: minutes }) : t("g.hoursMinutes", { h: Math.floor(minutes / 60), m: minutes % 60 }));
}
/** "German", in the reader's own language. */
export function useLanguageName(): (tag: string) => string {
  const { locale } = useI18n();
  return (tag) => (tag === "" ? "" : (new Intl.DisplayNames([locale], { type: "language", languageDisplay: "standard" }).of(tag.split("-")[0]!) ?? tag));
}
const KINDS: Record<string, IconName> = { walk: "footprints", boat: "ship", bus: "bus", tasting: "utensils", workshop: "hand", other: "ticket" };
/** The tour's own picture. A company that has none yet shows the kind of tour, on the sky. */
export const Picture = ({ src, kind = "other", className }: { src: string | null; kind?: string; className?: string }) =>
  src === null ? <span className={classes("gp-pic none sky", className)} aria-hidden="true"><Icon name={KINDS[kind] ?? "ticket"} size={44} /></span> : <img className={classes("gp-pic", className)} src={src} alt="" loading="lazy" decoding="async" />;
/** "l…@example.com": enough to know one's own address by, on a page a link opens. */
export const masked = (mail: string): string => `${mail.trim().slice(0, 1)}…${mail.trim().slice(mail.trim().lastIndexOf("@"))}`;
