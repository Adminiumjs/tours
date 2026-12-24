/**
 * What the guide's four pages share: a page with a head of its own and one bar under the thumb, the line that says how the
 * signal stands, and the field of buttons a party is counted with. Read at arm's length in the sun, and pressed with one hand.
 */
import { Flashlight, FlashlightOff, History, Keyboard, List, LogIn, ScanLine, UserMinus, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import "./guide.css";

import { Time } from "../../components/tour.tsx";
import { classes, Icon, Say, type IconName } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { staff, useStaff } from "../../staff/state.ts";
import { dismiss, usePhone, useSignal } from "./phone.ts";

const MORE = { flashlight: Flashlight, "flashlight-off": FlashlightOff, history: History, keyboard: Keyboard, list: List, "log-in": LogIn, "scan-line": ScanLine, "user-minus": UserMinus } satisfies Record<string, LucideIcon>;
export type GuideIcon = IconName | keyof typeof MORE;
export function Sign({ name, size = 24 }: { name: GuideIcon; size?: number }) {
  if (!(name in MORE)) return <Icon name={name as IconName} size={size} />;
  const Glyph = MORE[name as keyof typeof MORE];
  return <Glyph size={size} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0, display: "block" }} />;
}
/** A button for a thumb: 62 px. */
export const Big = ({ icon, main = false, on, className, children, onPress, disabled }: { icon?: GuideIcon; main?: boolean; on?: boolean; className?: string; children: ReactNode; onPress: () => void; disabled?: boolean }) => (
  <button type="button" className={classes("btn big g-big", (main || on === true) && "p", className)} aria-pressed={on} disabled={disabled} onClick={onPress}>
    {icon === undefined ? null : <Sign name={icon} size={25} />}
    <span>{children}</span>
  </button>
);
export function CallDesk({ main = false }: { main?: boolean }) {
  const { t } = useI18n();
  const phone = str(useStaff((s) => s.company)["phone"]);
  if (phone === null) return null;
  return (
    <a className={classes("btn big g-big", main && "p")} href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
      <Icon name="phone" size={25} />
      <span>{t("phone.callDesk")}</span>
    </a>
  );
}
export const DeskNumber = () => {
  const phone = str(useStaff((s) => s.company)["phone"]);
  return phone === null ? null : <p className="g-number"><Time>{phone}</Time></p>;
};

let landed = false;
/** `head` holds the page's `h1`. Whoever comes from another page of the app hears it; the page somebody opens takes no focus. */
export function GuidePage({ head, foot, className, children }: { head: ReactNode; foot?: ReactNode; className?: string; children: ReactNode }) {
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    if (landed && document.activeElement === document.body) page.current?.focus({ preventScroll: true });
    landed = true;
  }, []);
  return (
    <main id="main" ref={page} className={classes("page g", className)} tabIndex={-1}>
      {head}
      <div className="g-body">{children}</div>
      {foot === undefined ? null : <footer className="p-foot g-foot">{foot}</footer>}
    </main>
  );
}
/** The company's name and the menu, on a page of the menu. */
export function Mark() {
  const { t } = useI18n();
  const company = useStaff((s) => s.company);
  return (
    <header className="g-mark">
      <bdi className="brand grow">{str(company["name"]) ?? t("app.name")}</bdi>
      <button type="button" className="bare g-sq" aria-label={t("common.menu")} onClick={() => staff.set({ menuOpen: true })}>
        <Icon name="menu" size={27} />
      </button>
    </header>
  );
}
export const BackArrow = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <button type="button" className="bare g-sq" aria-label={label} onClick={onPress}>
    <Icon name="arrow-left" size={27} />
  </button>
);
export function SignIn() {
  const { t } = useI18n();
  return (
    <button type="button" className="btn big g-big p" onClick={() => window.location.reload()}>
      <Sign name="log-in" />
      <span>{t("phone.signIn")}</span>
    </button>
  );
}

/** How the signal stands, what went out when it came back, and what could not be saved. */
export function SignalLine({ port, at, short = false }: { port: StaffPort; at: number | null; short?: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { off, waiting } = useSignal();
  const { back, lines, signedOut } = usePhone((s) => s);
  const time = (ms: number) => <Time>{f.time(new Date(ms).toISOString())}</Time>;
  const refused = lines.filter((l) => l.state === "refused");
  return (
    <>
      {refused.map((l) => (
        <Say key={l.id} tone="danger" icon="circle-x" title={l.kind === "note" ? t("phone.noteNo") : rich("phone.tickNo", { name: <bdi>{String(l.meta["name"] ?? "")}</bdi> })} act={<button type="button" className="bare g-sq" aria-label={t("common.close")} onClick={() => void dismiss(port, l.id)}><Icon name="x" size={24} /></button>}>
          {t(l.kind === "note" ? "phone.noteNoSub" : "phone.tickNoSub")}
        </Say>
      ))}
      {signedOut ? (
        <div className="g-out">
          <Say tone="warn" icon="lock" title={t("phone.signedOut")}>{t("phone.signedOutKept")}</Say>
          <SignIn />
        </div>
      ) : off ? (
        <Say tone="warn" icon="wifi-off" title={t("state.noSignal")}>
          {short ? t("phone.scanOff") : at === null ? null : rich("state.listFrom", { time: time(at) })} {waiting > 0 ? rich("state.ticksWait", { n: waiting }) : null}
        </Say>
      ) : back !== null && !short ? (
        <Say tone="pos" icon="circle-check" title={t("phone.backAgain")}>
          {back.ticks === 0 ? rich("phone.sentNote", { time: time(back.at) }) : rich(back.notes > 0 ? "phone.sentBoth" : "phone.sentTicks", { n: back.ticks, time: time(back.at) })}
        </Say>
      ) : null}
    </>
  );
}

const MANY = 12;
/** One press says how many are here; everybody is the largest. A coach is counted by steps. */
export function HowMany({ of, here, onPick }: { of: number; here: number; onPick: (n: number) => void }) {
  const { t } = useI18n();
  const [n, setN] = useState(here > 0 ? here : of);
  if (of > MANY)
    return (
      <div className="g-steps" role="group" aria-label={t("phone.howMany")}>
        <button type="button" className="btn" aria-label={t("phone.fewer")} disabled={n <= 1} onClick={() => setN(n - 1)}><Icon name="minus" size={30} /></button>
        <output className="t" aria-live="polite">{n}</output>
        <button type="button" className="btn" aria-label={t("phone.more")} disabled={n >= of} onClick={() => setN(n + 1)}><Icon name="plus" size={30} /></button>
        <button type="button" className="btn last" onClick={() => onPick(n)}><span>{t("phone.count", { n })}</span></button>
      </div>
    );
  return (
    <div className={classes("g-many", of > 4 && "rows")} role="group" aria-label={t("phone.howMany")}>
      {Array.from({ length: of }, (_, i) => i + 1).map((k) => (
        <button key={k} type="button" className={classes("btn", k === of && "last")} aria-pressed={k === here} onClick={() => onPick(k)}>
          <span className="t">{k}</span>
        </button>
      ))}
    </div>
  );
}
/** "Luca Marino": the last word is what a guide calls out, and what the list goes by. */
export const lastOf = (name: string): string => name.trim().split(/\s+/).at(-1) ?? "";
export function Name({ children }: { children: string }) {
  const last = lastOf(children);
  return <bdi><span className="first">{children.trim().slice(0, children.trim().length - last.length)}</span>{last}</bdi>;
}
/** "2 × Adult": a line of a booking. Its label is in the company's first language, and beside it stand the others. */
export function lineOf(line: Row, locale: string): string {
  let others: unknown = line["label_texts"];
  if (typeof others === "string") {
    try {
      others = JSON.parse(others);
    } catch {
      others = null;
    }
  }
  const mine = Object.entries((others ?? {}) as Record<string, string>).find(([tag]) => tag.split("-")[0] === locale.split("-")[0])?.[1];
  return `${String(num(line["qty"]) ?? 0)} × ${mine ?? str(line["label"]) ?? ""}`;
}
