/** My pay. Each tour with how its sum is made, so that nobody has to ask. The sums are the ones Earnings holds. */
import { Fragment } from "react";

import { Loading, NotRead } from "../../components/States.tsx";
import { useEvery, useKept } from "../../components/saving.tsx";
import { Amount, Day } from "../../components/tour.tsx";
import { Icon } from "../../components/ui.tsx";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { num, str } from "../../data/rows.ts";
import { addDays } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { myPay, type Paid, type Pay } from "../../staff/ports/guide.ts";
import { useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { GuidePage, Mark } from "./Shell.tsx";

const cents = (n: number): number => Math.round(n * 100);
/** What a sum is made of, by the rates of today: said only where it comes to the very sum that was counted. */
export function madeOf(line: Paid, self: Pay["self"]): { tour: number; hours: number; perHours: number; guests: number; perGuests: number } | null {
  if (line.tour === null || self === null) return null;
  const hours = (Date.parse(String(line.tour["ends_at"])) - Date.parse(String(line.tour["starts_at"]))) / 3_600_000;
  const guests = num(line.tour["came"]) ?? 0;
  const [tour, perHours, perGuests] = [num(self["pay_tour"]) ?? 0, (num(self["pay_hour"]) ?? 0) * hours, (num(self["pay_guest"]) ?? 0) * guests];
  return cents(tour + perHours + perGuests) === cents(line.amount) ? { tour, hours, perHours, guests, perGuests } : null;
}

export default function MyPay({ port }: ScreenProps) {
  const { t, rich, list: join, locale } = useI18n();
  const f = useFormat();
  const guide = useStaff((s) => s.guide);
  const company = useStaff((s) => s.company);
  const today = f.dayOf(new Date(port.now()).toISOString());
  // Three months back is as far as a tour is named here; the sums go back as far as Earnings does.
  const since = `${addDays(`${today.slice(0, 7)}-01`, -62)}T00:00:00.000Z`;
  const read = useKept(useAsync(() => (guide === null ? Promise.resolve(null) : myPay(port, guide, since)), [port, guide, today]));
  useEvery(300_000, read.reload);
  const page = (body: React.ReactNode) => <GuidePage head={<Mark />}><div className="g-msg g-pay"><h1>{t("nav.mypay")}</h1>{body}</div></GuidePage>;
  if (read.status === "loading") return page(<Loading />);
  if (read.status === "error") return page(<NotRead error={read.error} onRetry={read.reload} />);
  const pay = read.value;
  if (pay === null) return page(<><p><b>{t("phone.payOff")}</b></p><p>{t("phone.payOffSub")}</p></>);

  const month = today.slice(0, 7);
  // What was paid out is no pay: it only says where the money went.
  const earned = pay.lines.filter((l) => l.kind !== "payout");
  const now = earned.filter((l) => l.on.startsWith(month));
  const tours = now.filter((l) => l.kind === "share").length;
  const sum = (lines: readonly Paid[]) => lines.reduce((n, l) => n + cents(l.amount), 0) / 100;
  const months = [...new Set(earned.map((l) => l.on.slice(0, 7)))].filter((m) => m < month).sort().reverse();
  const settle = (num(company["settle_hours"]) ?? 24) * 3_600_000;
  const name = (m: string) => new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));
  const row = (l: Paid) => {
    const made = l.kind === "share" ? madeOf(l, pay.self) : null;
    const parts = made === null ? [] : [
      ...(made.tour > 0 ? [t("phone.forTour", { amount: f.money(made.tour) })] : []),
      ...(made.perHours > 0 ? [t("phone.forHours", { amount: f.money(made.perHours), n: made.hours })] : []),
      ...(made.perGuests > 0 ? [t("phone.forGuests", { amount: f.money(made.perGuests), n: made.guests })] : []),
    ];
    return (
      <li key={l.id}>
        <b>{l.kind === "correction" ? <span className="g-open"><Icon name="pencil" size={20} />{t("phone.corrected")}</span> : <bdi>{l.label}</bdi>}</b>
        <b><Amount>{f.money(l.amount)}</Amount></b>
        <span><Day>{l.tour === null ? f.day(l.on) : f.when(String(l.tour["starts_at"]))}</Day></span>
        {parts.length === 0 ? null : <span className="mut">{join(parts)}</span>}
        {l.why === null ? null : <span><bdi>{l.why}</bdi></span>}
      </li>
    );
  };
  return page(
    <>
      <section>
        <p><b>{t("phone.soFar", { month: name(month) })}</b></p>
        <p className="g-sum"><Amount>{f.money(sum(now))}</Amount></p>
        <p>{tours === 0 ? t("phone.noPay") : t("phone.tours", { n: tours })}</p>
      </section>
      {now.length === 0 ? null : <section className="g-part"><h2>{t("phone.counted")}</h2><ul className="g-paid">{now.map(row)}</ul></section>}
      {pay.open.length === 0 ? null : (
        <section className="g-part">
          <h2>{t("phone.open")}</h2>
          <ul className="g-paid">
            {pay.open.map((d) => {
              const due = Date.parse(String(d["ends_at"])) + settle;
              // An hour is plenty for Adminium to close a tour: after that something is missing, and only the office can see what.
              const late = due + 3_600_000 < port.now();
              return <li key={String(d["id"])}><b><bdi>{str(d["title"])}</bdi></b><span><Day>{f.when(String(d["starts_at"]))}</Day></span><span className={late ? "wrn" : "mut"}>{late ? t("phone.openLate") : rich("phone.openOn", { when: <Day>{f.when(new Date(due).toISOString())}</Day> })}</span></li>;
            })}
          </ul>
        </section>
      )}
      {months.length === 0 ? null : (
        <section className="g-part">
          <h2>{t("phone.months")}</h2>
          {months.map((m) => (
            <Fragment key={m}>
              <details className="g-month">
                <summary><b className="grow">{f.month(`${m}-15`)}</b><b><Amount>{f.money(sum(earned.filter((l) => l.on.startsWith(m))))}</Amount></b><Icon name="chevron-down" size={23} /></summary>
                <ul className="g-paid">{earned.filter((l) => l.on.startsWith(m)).map(row)}</ul>
              </details>
            </Fragment>
          ))}
        </section>
      )}
    </>,
  );
}
