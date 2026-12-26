/** Cancelling: what comes back, in large, from the step that is open now; and the button that does it, as near as booking was. */
import { useRef, useState } from "react";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, classes, Say, TextArea } from "../../components/ui.tsx";
import { calledOff, cancel, plainWhy, stateOf, stepNow, stepsOf, type Step } from "../../data/public/booking.ts";
import { isRefusal, type PublicPort } from "../../data/public/port.ts";
import { num, str, yes } from "../../data/rows.ts";
import { Run, Stop, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { OwnBooking, OwnSky, paidOf, type Own } from "./ownBooking.tsx";
import { Ask, Page, useNow } from "./parts.tsx";
import { goOwn } from "./trip.ts";

export default function Cancel({ port }: GuestProps) {
  const { t } = useI18n();
  return <OwnBooking port={port} title={t("guest.cancel")}>{(own) => <Sure key={own.b.id} port={port} own={own} />}</OwnBooking>;
}
function Sure({ port, own }: { port: PublicPort; own: Own }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const now = useNow(port, 1_000);
  const saving = useSaving();
  const [done, setDone] = useState(false);
  const [why, setWhy] = useState("");
  const { b } = own;
  const step = stepNow(b, now, f.digits);
  /** The step the page was opened on: when another one is open by now, the sum has changed under somebody's eyes. */
  const first = useRef<Step | null>(step?.move ?? null);
  const seen = useRef(step?.until ?? null);
  const turned = step !== null && first.current !== null && first.current !== step.move;
  const back = { label: t("g.back.booking"), go: () => goOwn("booking") };
  const state = stateOf(b);
  if (done || state.startsWith("cancelled")) {
    // Its own page says what comes back and when.
    if (state.startsWith("cancelled")) return <Gone go={() => goOwn("booking")} own={own} />;
  }
  if (calledOff(b.row) || state !== "booked" || step === null)
    return (
      <Page back={back} head={<OwnSky own={own} level={2} />}>
        <h1 className="gp-mid">{t("g.cancel.title")}</h1>
        {state === "booked" && !calledOff(b.row) ? <Ask port={port} icon="clock" title={t("g.cancel.started")}>{t("g.cancel.startedSub")}</Ask> : <Ask port={port} title={t("g.cancel.not")} />}
        <Btn wide onClick={() => goOwn("booking")}>{t("g.move.see")}</Btn>
      </Page>
    );
  const paid = paidOf(b);
  const plain = plainWhy(why);
  const go = () => void saving.run(async () => {
    await cancel(port, b, step.move, why).catch((error: unknown) => {
      own.reload();
      throw error;
    });
    setDone(true);
    own.reload();
  });
  const steps = stepsOf(b, f.digits);
  const keeps = (kept: number, share: number) => (kept === 0 ? t("g.cancel.allBack") : kept >= paid ? t("g.cancel.allKept") : share === 50 ? t("g.cancel.halfKept") : t("g.cancel.keptShare", { n: share }));
  const share = (move: Step) => (move === "cancelled" ? 0 : (num(b.row[move === "cancelled_part" ? "part_keep" : "late_keep"]) ?? 100));
  const mail = str(port.company()["email"]);
  return (
    <Page back={back} head={<OwnSky own={own} level={2} />} className="gp-cancel">
      <h1 className="gp-mid">{t("g.cancel.title")}</h1>
      {turned && seen.current !== null ? <Say tone="warn" icon="clock" title={rich("g.cancel.turned", { t: <bdi dir="ltr" className="t">{f.time(new Date(seen.current).toISOString())}</bdi> })}>{t("g.cancel.turnedSub")}</Say> : null}
      <section role="status">
        <p className="gp-huge">{t("g.cancel.back", { m: f.money(step.back) })}</p>
        <p className="gp-strong">{step.kept === 0 ? t("g.cancel.keptNone") : t("g.cancel.kept", { m: f.money(step.kept) })}</p>
      </section>
      {step.back === 0 ? null : <p>{t(byHand(b) ? "g.cancel.howOffice" : "g.cancel.how")}</p>}
      <ul className="rule rows gp-steps">
        {steps.map((s) => (
          <li key={s.move} aria-current={s.move === step.move ? "step" : undefined} className={classes(s.move === step.move && "now", s.until !== null && s.until <= now && "past")}>
            <span>{s.until === null ? t("g.after") : rich("g.cancel.until", { a: <span className="d">{f.when(new Date(s.until).toISOString())}</span> })}</span>
            <span><Run>{s.move === step.move ? t("g.cancel.now") : null}{keeps(s.kept, share(s.move))}</Run></span>
          </li>
        ))}
      </ul>
      {step.kept === 0 ? null : <p><Run>{t("g.cancel.lower")}{mail === null ? t("g.cancel.tellUs") : <Stop><a href={`mailto:${mail}?subject=${encodeURIComponent(str(b.row["ref"]) ?? "")}`}>{t("g.cancel.write")}</a></Stop>}</Run></p>}
      <TextArea label={t("g.cancel.why")} rows={2} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} error={plain ? undefined : t("g.cancel.plain")} />
      <Failed saving={saving} onRetry={go}>{isRefusal(saving.error) && saving.error.status !== 401 ? t("g.cancel.refused") : undefined}</Failed>
      <div className="col gp-gap">
        <Btn kind="main" size="big" wide busy={saving.busy} disabled={!plain} onClick={go}>{t("g.cancel.do")}</Btn>
        <Btn wide onClick={() => goOwn("booking")}>{t("g.cancel.keep")}</Btn>
      </div>
    </Page>
  );
}
/** What was not paid online somebody has to send. */
const byHand = (b: Own["b"]): boolean => b.payments.some((p) => !yes(p["voided"]) && p["method"] !== "online");
/** Done: said here, in the place of the question, with the way to the booking. */
function Gone({ own, go }: { own: Own; go: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const { row } = own.b;
  const kept = num(row["kept_total"]) ?? 0;
  const refunded = num(row["refunded"]) ?? 0;
  const back = (num(row["give_back"]) ?? 0) + refunded;
  const stuck = own.b.refunds.some((r) => r["refund_state"] === "not-sent");
  return (
    <Page head={<OwnSky own={own} level={2} />} back={{ label: t("g.back.booking"), go }}>
      <h1 className="gp-mid">{t("g.cancel.done")}</h1>
      {stuck ? <Say tone="warn" icon="landmark" title={t("g.end.stuck")}>{t("g.end.stuckSub")}</Say> : null}
      <p className="gp-strong">{back === 0 ? t("g.cancel.nothingBack") : t("g.cancel.back", { m: f.money(back) })}{kept > 0 ? <><br />{t("g.cancel.kept", { m: f.money(kept) })}</> : null}</p>
      {back === 0 ? null : <p>{t(byHand(own.b) ? "g.cancel.howOffice" : "g.cancel.how")}</p>}
      <p>{t("g.cancel.mail")}</p>
      <Btn wide onClick={go}>{t("g.move.see")}</Btn>
    </Page>
  );
}
