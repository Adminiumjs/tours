/** What stands around paying, the same before a booking, on one that is held, and on an offer: the clock, the sum, what the law asks for, and the press itself. */
import { type ReactNode } from "react";

import { Know, Sum, Time, type SumRow } from "../../components/tour.tsx";
import { Btn, Icon, Say, Tick } from "../../components/ui.tsx";
import { givesVouchers, type Cuts } from "../../data/public/booking.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { num, str, wordsIn, yes } from "../../data/rows.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { noWithdrawal } from "../../legal/withdrawal.ts";
import { useAsync } from "../../state/useAsync.ts";
import { companyName, To } from "./parts.tsx";
import { ackText } from "./words.ts";

/** "We hold 3 places for you until 14:22." */
export function Held({ n, until }: { n: number; until: string }) {
  const { rich } = useI18n();
  const f = useFormat();
  return <Say tone="n" icon="clock" title={rich("g.hold.line", { n, t: <Time>{f.time(until)}</Time> })} />;
}
/** What a share is called: half, all, nothing, or so many percent. */
export function useKept(): (percent: number) => string {
  const { t } = useI18n();
  return (p) => (p >= 100 ? t("g.keep.all") : p === 50 ? t("g.keep.half") : p <= 0 ? t("g.keep.nothing") : t("g.keep.percent", { n: p }));
}
/** What a cancel costs, from now on: a step that is over is not said any more. */
export function CutText({ cuts, now }: { cuts: Cuts; now: number }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const kept = useKept();
  const when = (at: number) => <b className="d">{f.when(new Date(at).toISOString())}</b>;
  const { free, part, partKeep, lateKeep } = cuts;
  if (free !== null && now < free)
    return <Run>{rich("know.freeUntil", { when: when(free) })}{part === null ? t("g.cut.after", { x: kept(lateKeep) }) : <Run>{t("g.cut.then", { x: kept(partKeep) })}{rich("g.cut.from", { b: <span className="d">{f.when(new Date(part).toISOString())}</span>, x: <>{kept(lateKeep)}</> })}</Run>}</Run>;
  if (part !== null && now < part) return <Run>{t("g.cut.notFree")}{rich("g.cut.until", { b: when(part), x: <>{kept(partKeep)}</> })}{t("g.cut.after", { x: kept(lateKeep) })}</Run>;
  return <Run>{t("g.cut.notFree")}{t("g.cut.now", { x: kept(lateKeep) })}</Run>;
}
/** Open, right above the button, never behind a link: what a cancel costs, too few guests, no withdrawal, what is paid on the day. */
export function GoodToKnow({ port, cuts, now, minimum, decideAt, onSite, served = "" }: { port: PublicPort; cuts: Cuts; now: number; minimum: number | null; decideAt: string | null; onSite: string; served?: string }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const more = wordsIn(port.company()["minimum_text"], locale);
  const rows: { title: string; children: ReactNode }[] = [{ title: t("know.cancel"), children: <CutText cuts={cuts} now={now} /> }];
  if (minimum !== null && decideAt !== null && Date.parse(decideAt) > now) rows.push({ title: t("know.few"), children: <>{rich(givesVouchers(port) ? "know.needs" : "know.needsPlain", { n: minimum, when: <b className="d">{f.when(decideAt)}</b> })}{more === "" ? null : ` ${more}`}</> });
  if (noWithdrawal(str(port.company()["country"]))) rows.push({ title: t("g.know.withdrawal"), children: t("g.know.noWithdrawal") });
  rows.push({ title: t("know.onTheDay"), children: onSite === "" ? t("know.nothingToPay") : onSite });
  if (served !== "") rows.push({ title: t("g.know.served"), children: <b><bdi>{served}</bdi></b> });
  return (
    <section className="gp-know">
      <h2>{t("know.title")}</h2>
      <div className="rule"><Know label={t("know.title")} rows={rows} /></div>
    </section>
  );
}
export function Acknowledge({ port, on, onChange, wrong = false }: { port: PublicPort; on: boolean; onChange: (on: boolean) => void; wrong?: boolean }) {
  const { t, locale } = useI18n();
  const words = ackText(port, locale);
  if (words === "") return null;
  return (
    <div className={wrong ? "gp-tick bad-tick" : "gp-tick"}>
      <Tick on={on} onChange={onChange} label={t("g.ack", { text: words })} />
      {wrong ? <p className="bad" role="alert"><Icon name="circle-alert" size={18} />{t("g.ack.missing")}</p> : null}
    </div>
  );
}
/** The last thing on the page: the sum on the button, and who is paid under it. */
export function PayButton({ port, sum, busy, disabled = false, onPay, children }: { port: PublicPort; sum: number; busy: boolean; disabled?: boolean; onPay: () => void; children?: ReactNode }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const company = <bdi>{companyName(port)}</bdi>;
  // Terms are named where there are any to read.
  const legal = useAsync(() => port.legal().catch(() => null), [port]);
  const terms = legal.status === "ready" && legal.value?.texts.terms !== undefined;
  return (
    <div className="col gp-pay">
      <Btn kind="main" size="big" wide busy={busy} disabled={disabled} onClick={onPay}>{busy ? t(sum > 0 ? "g.pay.opening" : "g.pay.booking") : sum > 0 ? t("g.pay.go", { m: f.money(sum) }) : t("g.pay.free")}</Btn>
      {children}
      <p className="sm"><Run>{rich(sum > 0 ? "g.pay.who" : "g.pay.nothing", { company })}{terms ? rich("g.pay.terms", { terms: <To view="legal" rest="terms">{t("legal.terms")}</To> }) : null}</Run></p>
    </div>
  );
}
/** "Tax included" is said only where the company answered how much; nought is an answer. */
type Taxed = { readonly tax_way?: unknown; readonly tax_rate?: unknown };
export const taxSaid = (row: Taxed): boolean => row.tax_way === "margin" || num(row.tax_rate) !== null;
/** A sum as Adminium worked it out: its lines, what a code took off, and what is left to pay. */
export function Money({ lines, discount, total, of, note, label }: { lines: readonly SumRow[]; discount: number; total: number; /** Its program or its booking: whether the company ever said what tax is in it. */ of: Taxed; note?: ReactNode; label?: ReactNode }) {
  const { t } = useI18n();
  return <Sum rows={[...lines, ...(discount > 0 ? [{ label: t("g.sum.code"), amount: -discount }] : [])]} total={total} totalLabel={label ?? (discount > 0 ? t("g.sum.toPay") : t("party.total"))} note={note ?? t(taxSaid(of) ? "party.taxIn" : "party.noFee")} />;
}
export const vatFree = (port: PublicPort): boolean => yes(port.company()["small_trader"]);
export const amount = (v: unknown): number => num(v) ?? 0;
