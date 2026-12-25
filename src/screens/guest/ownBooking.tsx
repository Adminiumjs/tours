/** The booking somebody opened, with the tour it is for: read once for its page, another day, a cancel and an offer. */
import qrcode from "qrcode-generator";
import { type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { useEvery, useKept } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Say } from "../../components/ui.tsx";
import { readBooking, type Booking } from "../../data/public/booking.ts";
import { isSignedOut, type PublicPort } from "../../data/public/port.ts";
import { labelIn, readShelf, type Place, type Tour } from "../../data/public/tours.ts";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { marksFor } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer, useCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Page, Sky } from "./parts.tsx";
import { SignIn } from "./SignIn.tsx";
import { goOwn, pick, picked } from "./trip.ts";

export interface Own {
  b: Booking;
  /** Null once the tour is off the shelf: then only what the booking itself says is shown. */
  tour: Tour | null;
  point: Place | null;
  title: string;
  starts: string;
  ends: string;
  reload: () => void;
}
/** An address of a booking that is not theirs: their own list says what is. */
function Elsewhere() {
  useEffect(() => {
    pick(null);
    goCustomer("mine");
  }, []);
  return null;
}
/** Reads it, and shows what there is to show until it is there. `every`: how often it is looked at again. */
export function OwnBooking({ port, title, back = true, every = 30_000, children }: { port: PublicPort; title: string; back?: boolean; every?: number; children: (own: Own) => ReactNode }) {
  const { t, locale } = useI18n();
  useCustomer((s) => s.rest);
  const on = picked();
  const read = useKept(
    useAsync(async () => {
      const b = await readBooking(port, on);
      if (b === null) return null;
      const shelf = await readShelf(port, locale);
      const place = shelf.places.get(idOf(b.row["meeting_point_id"]) ?? "") ?? null;
      const tour = shelf.tours.find((x) => x.id === idOf(b.row["program_id"])) ?? null;
      return { b, tour, point: place ?? tour?.point ?? null, title: tour?.name ?? str(b.row["tour"]) ?? "" };
    }, [port, locale, on]),
  );
  useEvery(every, read.reload);
  const home = back ? { label: t("g.back.booking"), go: () => goOwn("booking") } : undefined;
  if (read.status === "loading") return <Page back={home}><h1>{title}</h1><Loading /></Page>;
  if (read.status === "error") {
    if (isSignedOut(read.error)) return <SignIn port={port} over onDone={read.reload} />;
    return <Page back={home}><h1>{title}</h1><NotRead error={read.error} onRetry={read.reload} /></Page>;
  }
  if (read.value === null && on !== null && port.holds("customer")) return <Elsewhere />;
  if (read.value === null) return <SignIn port={port} ended onDone={() => (on === null ? goCustomer("mine") : read.reload())} />;
  const { b } = read.value;
  return children({ ...read.value, starts: str(b.row["starts_at"]) ?? "", ends: str(b.row["ends_at"]) ?? "", reload: read.reload });
}

const watch = (go: () => void) => {
  window.addEventListener("online", go);
  window.addEventListener("offline", go);
  return () => {
    window.removeEventListener("online", go);
    window.removeEventListener("offline", go);
  };
};
export const useOnline = (): boolean => useSyncExternalStore(watch, () => navigator.onLine, () => true);

/** "2 × Adult, 1 × Child". */
export function useParty(): (b: Booking) => string {
  const { t, list, locale } = useI18n();
  return (b) => (b.lines.length === 0 ? t("g.people", { n: num(b.row["seats"]) ?? 0 }) : list(b.lines.map((l) => `${String(num(l["qty"]) ?? 0)} × ${str(l["label"]) === null ? t("g.group") : marksFor(locale).own(labelIn(l, locale))}`)));
}
export const seatsOf = (b: Booking): number => num(b.row["seats"]) ?? 0;
export const paidOf = (b: Booking): number => (num(b.row["paid"]) ?? 0) - (num(b.row["refunded"]) ?? 0);

/** Money is here and something is missing: nothing lets these places go by itself. */
export const partPaid = (b: Booking): boolean => num(b.row["pay_step"]) === 2;
/** How many it needs and by when they hear, while nobody has decided yet. */
export const leastOf = (row: Row): { minimum: number | null; decideAt: string | null } => (["planned", "to_decide"].includes(String(row["departure_state"])) ? { minimum: num(row["least"]), decideAt: str(row["decide_at"]) } : { minimum: null, decideAt: null });
export function PartHere({ own }: { own: Own }) {
  const { t } = useI18n();
  const f = useFormat();
  return <Say tone="info" icon="wallet" title={t("g.part.title", { a: f.money(paidOf(own.b)), b: f.money(num(own.b.row["due"]) ?? 0) })}>{t("g.part.sub")}</Say>;
}
/** The sky of a booking: its tour and day, and under the line who comes and what was paid. */
export function OwnSky({ own, chip, title, off = false, bare = false, dayOnly = false, over = false, level = 1 }: { own: Own; chip?: ReactNode; title?: ReactNode; off?: boolean; bare?: boolean; /** The title says already which tour it is. */ dayOnly?: boolean; /** No booking any more: who came is said, not what was paid. */ over?: boolean; level?: 1 | 2 }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const party = useParty();
  const { b } = own;
  return (
    <Sky level={level} title={title ?? own.title} sub={title === undefined || dayOnly ? undefined : <><bdi>{own.title}</bdi>{comma}<span className="d">{f.day(own.starts)}</span></>} day={own.starts} chip={chip} from={own.starts} to={own.ends} where={own.point?.name} off={off}>
      {bare ? undefined : <p>{party(b)}{over ? null : <>{comma}{t("g.paid", { m: f.money(paidOf(b)) })}</>}</p>}
    </Sky>
  );
}
/** The ticket as the guide's phone reads it: dark on white, whatever the page looks like. */
export function Ticket({ code, size, label }: { code: string; size: number; label: string }) {
  const { path, n } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(code);
    qr.make();
    const count = qr.getModuleCount();
    let d = "";
    for (let y = 0; y < count; y += 1) for (let x = 0; x < count; x += 1) if (qr.isDark(y, x)) d += `M${String(x)} ${String(y)}h1v1h-1z`;
    return { path: d, n: count };
  }, [code]);
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`-2 -2 ${String(n + 4)} ${String(n + 4)}`} shapeRendering="crispEdges">
      <rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

/** The tour as an entry for the reader's own calendar, made here. */
export function icsOf({ id, title, starts, ends, where, about }: { id: string; title: string; starts: string; ends: string; where: string; about: string }, now: number): string {
  const stamp = (at: string | number) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const text = (v: string) => v.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
  // A line is at most 75 bytes long; a longer one goes on after a blank.
  const fold = (line: string) => {
    const out: string[] = [];
    let now = "";
    for (const c of line) {
      if (new TextEncoder().encode(now + c).length > 73) {
        out.push(now);
        now = " ";
      }
      now += c;
    }
    return [...out, now].join("\r\n");
  };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Adminium//Tours//EN", "BEGIN:VEVENT", `UID:${id}@tours`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(starts)}`, `DTEND:${stamp(ends)}`, `SUMMARY:${text(title)}`, `LOCATION:${text(where)}`, `DESCRIPTION:${text(about)}`, "END:VEVENT", "END:VCALENDAR", ""].map(fold).join("\r\n");
}
export function save(name: string, body: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export function IntoCalendar({ own, port }: { own: Own; port: PublicPort }) {
  const { t, said } = useI18n();
  const go = () => {
    const ref = str(own.b.row["ref"]) ?? own.b.id;
    const where = own.point === null ? "" : said(own.point.name, own.point.address);
    save(`${ref}.ics`, icsOf({ id: ref, title: own.title, starts: own.starts, ends: own.ends, where, about: [own.point?.how ?? "", ref].filter((x) => x !== "").join("\n") }, port.now()), "text/calendar;charset=utf-8");
  };
  return <Btn wide icon="calendar-plus" onClick={go}>{t("g.calendar")}</Btn>;
}
/** Where to send the money, and a press that copies it all. */
export function Transfer({ port, own }: { port: PublicPort; own: Own }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const bank = useAsync(() => (port.holds("link") ? port.rows("bank").then((r) => r[0] ?? null) : Promise.resolve(null)), [port]);
  const { row } = own.b;
  const due = num(row["due"]) ?? 0;
  const by = str(row["pay_by"]) ?? str(row["offer_until"]);
  const to = bank.status === "ready" ? bank.value : null;
  const facts: [string, string][] = [[t("g.bank.sum"), f.money(due)], [t("g.bank.to"), str(to?.["transfer_holder"]) ?? str(port.company()["name"]) ?? ""]];
  if (str(to?.["transfer_iban"]) !== null) facts.push([t("g.bank.account"), str(to?.["transfer_iban"])!]);
  if (str(to?.["transfer_bic"]) !== null) facts.push([t("g.bank.bic"), str(to?.["transfer_bic"])!]);
  facts.push([t("g.bank.reference"), str(row["ref"]) ?? ""]);
  if (by !== null) facts.push([t("g.bank.by"), f.day(by)]);
  const copy = useCopy(facts.map(([k, v]) => f.told(k, v)).join("\n"));
  if (bank.status === "error") return <NotRead error={bank.error} onRetry={bank.reload} />;
  return (
    <section className="gp-sect">
      <div className="gp-h2"><h2>{t("g.bank.title")}</h2></div>
      <dl className="gp-facts rule">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><bdi dir="ltr" className={k === t("g.bank.sum") || k === t("g.bank.by") ? "gp-strong2 d" : "t"}>{v}</bdi></dd></div>)}</dl>
      {bank.status === "ready" && str(to?.["transfer_iban"]) === null ? <Say tone="info" icon="mail">{rich("g.bank.inMail")}</Say> : null}
      <Btn wide icon={copy.done ? "check" : "copy"} onClick={copy.go}>{t(copy.done ? "g.bank.copied" : "g.bank.copy")}</Btn>
    </section>
  );
}
function useCopy(text: string): { done: boolean; go: () => void } {
  const [done, setDone] = useState<string | null>(null);
  return { done: done === text, go: () => void navigator.clipboard?.writeText(text).then(() => setDone(text), () => undefined) };
}
