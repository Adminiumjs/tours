/** The supplier's page, opened by the link in our mail: what we ask for, yes or no, and what they want to add. No password, and nothing of a guest. */
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, classes, Icon, Say, TextArea, TextField } from "../../components/ui.tsx";
import type { PublicPort } from "../../data/public/port.ts";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { typed } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useAsync } from "../../state/useAsync.ts";
import "./part.css";

/** What Adminium takes in these fields: words and some digits (`departure_parts`), no address of any kind. */
export const DIGITS = { reference: 12, note: 20 };
export function plainEnough(text: string, digits: number): boolean {
  return /^[\p{L}\p{M}\p{Nd} \n.,'’()&\-!?:;"¿¡«»„“”，。、！？：；「」『』・،؛؟]*$/u.test(text) && (text.match(/\p{Nd}/gu)?.length ?? 0) <= digits && !/www\./i.test(text);
}
export function priceTyped(text: string): string | null {
  const t = text.trim().replace(/\s/g, "").replace(/,(?=\d{1,2}$)/, ".");
  return /^\d{1,6}(\.\d{1,2})?$/.test(t) ? Number(t).toFixed(2) : null;
}
/** Asked, but something they said before is still there: the number or the hour has changed since. */
export const askedAgain = (part: Row): boolean => part["state"] === "asked" && ((num(part["people_before"]) ?? 0) > 0 || ["confirmed_cost", "reference", "supplier_note"].some((c) => part[c] !== null && part[c] !== undefined && part[c] !== ""));
/** The number they said yes to, where they are asked about another one now. */
export const otherNumber = (part: Row): { was: number; now: number } | null => {
  const [was, now] = [num(part["people_before"]) ?? 0, num(part["people"])];
  return part["state"] !== "asked" || was === 0 || now === null || now === was ? null : { was, now };
};

/** The one row their link opens, with the place it is brought to; or null when it opens none any more. */
async function readPart(port: PublicPort): Promise<Row | null> {
  if (!port.holds("supplier")) return null;
  try {
    const [part] = await port.rows("part");
    if (part === undefined) return null;
    const at = idOf(part["meeting_point_id"]);
    return { ...part, place: at === null ? null : str((await port.row("supplier_place", at).catch(() => null))?.["name"]) };
  } catch (error) {
    if ([401, 403, 404].includes((error as { status?: number }).status ?? 0)) return null;
    throw error;
  }
}

function Call({ port }: { port: PublicPort }) {
  const { rich } = useI18n();
  const [phone, mail] = [str(port.company()["phone"]), str(port.company()["email"])];
  if (phone !== null) return <p className="mut">{rich("part.call", { n: <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}><bdi dir="ltr">{phone}</bdi></a> })}</p>;
  return mail === null ? null : <p className="mut">{rich("part.write", { a: <a href={`mailto:${mail}`}><bdi>{mail}</bdi></a> })}</p>;
}
/** Everything the page says instead of the question, with its heading in focus when it came after a press. */
function Said({ title, icon, focus = false, children }: { title: string; icon?: "circle-check"; focus?: boolean; children: ReactNode }) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focus) head.current?.focus(); }, [focus]);
  return <div className="s-said">{icon === undefined ? null : <Icon name={icon} size={44} />}<h1 ref={head} tabIndex={-1}>{title}</h1>{children}</div>;
}
const useWhen = (): ((part: Row) => string) => {
  const f = useFormat();
  return (part) => {
    const [at, starts] = [str(part["starts_at"]), str(part["starts"])];
    return at === null ? (starts ?? "") : `${f.day(at)}, ${starts ?? f.time(at)}`;
  };
};

function Question({ part, who, off }: { part: Row; who: string; off: boolean }) {
  const { t } = useI18n();
  const when = useWhen();
  const n = num(part["people"]);
  return (
    <section className={classes("sky s-ask", off && "off")}>
      <p className="s-lead">{t(off ? "part.askedFor" : "part.asksFor", { who })}</p>
      <h1>{str(part["title"])}</h1>
      <p className="s-when">{n === null ? null : <>{t("part.forPeople", { n })}<br /></>}{when(part)}{str(part["place"]) === null ? null : <><br /><bdi>{str(part["place"])}</bdi></>}</p>
      <p className="s-lead"><bdi>{str(part["tour"])}</bdi></p>
      {str(part["note"]) === null || off ? null : <p className="s-note"><bdi>{str(part["note"])}</bdi></p>}
    </section>
  );
}
function Answer({ port, part, onDone }: { port: PublicPort; part: Row; onDone: (row: Row) => void }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const again = askedAgain(part);
  const other = otherNumber(part);
  const saidAt = str(part["yes_at"]);
  const [said, setSaid] = useState<"confirmed" | "declined" | null>(null);
  const [price, setPrice] = useState(() => (num(part["confirmed_cost"]) === null ? "" : typed(num(part["confirmed_cost"])!, locale)));
  const [basis, setBasis] = useState<"all" | "person">(part["confirmed_basis"] === "person" ? "person" : "all");
  const [ref, setRef] = useState(str(part["reference"]) ?? "");
  const [note, setNote] = useState("");
  const amount = priceTyped(price);
  const people = num(part["people"]);
  const yes = said === "confirmed";
  const bad = { price: yes && price.trim() !== "" && amount === null, ref: yes && !plainEnough(ref, DIGITS.reference), note: !plainEnough(note, DIGITS.note) };
  const can = said !== null && !bad.price && !bad.ref && !bad.note;
  const orNull = (x: string) => (x.trim() === "" ? null : x.trim());
  const send = () => saving.run(async () => {
    const more = yes ? { confirmed_cost: amount, confirmed_basis: amount === null ? null : basis, reference: orNull(ref) } : {};
    onDone(await port.change("part", String(part["id"]), { state: said, supplier_note: orNull(note), ...more }));
  });
  const currency = new Intl.DisplayNames([locale], { type: "currency" }).of(port.currency()) ?? port.currency();
  return (
    <>
      {other !== null ? (
        <><h2>{t("part.other", other)}</h2><p>{saidAt === null ? t("part.saidYesTo", { n: other.was }) : rich("part.saidYesToOn", { n: other.was, day: <b>{f.day(saidAt)}</b> })}</p></>
      ) : again ? <><h2>{t("part.again")}</h2><p>{t("part.againSub")}</p></> : null}
      <div className="s-two" role="group" aria-label={t("part.yourAnswer")}>
        <button type="button" aria-pressed={yes} onClick={() => setSaid("confirmed")}>{other !== null ? t("part.yesTo", { n: other.now }) : t(again ? "part.yesAgain" : "part.yes")}</button>
        <button type="button" aria-pressed={said === "declined"} onClick={() => setSaid("declined")}>{t(other !== null && other.now > other.was ? "part.noMany" : again ? "part.noAgain" : "part.no")}</button>
      </div>
      {said === null ? null : (
        <form className="s-more" onSubmit={(e) => { e.preventDefault(); if (can) void send(); }}>
          {yes ? (
            <>
              <h2>{t("part.ifYouLike")}</h2>
              <TextField label={t("part.price", { c: currency })} inputMode="decimal" autoComplete="off" value={price} error={bad.price ? t("part.priceBad") : undefined} onChange={(e) => setPrice(e.target.value)} />
              <fieldset className="s-pills"><legend className="vh">{t("part.priceIs")}</legend><div className="row">{(["all", "person"] as const).map((b) => <Btn key={b} className={classes("pill", basis === b && "on")} aria-pressed={basis === b} onClick={() => setBasis(b)}>{t(b === "all" ? "part.forAll" : "part.aPerson")}</Btn>)}</div></fieldset>
              {amount !== null && basis === "person" && people !== null ? <p aria-live="polite">{t("part.inAll", { a: f.money(Number(amount) * people), n: people })}</p> : null}
              <TextField label={t("part.number")} hint={t("part.numberHint")} maxLength={80} autoComplete="off" value={ref} error={bad.ref ? t("part.tooMuch", { n: DIGITS.reference }) : undefined} onChange={(e) => setRef(e.target.value)} />
            </>
          ) : null}
          <TextArea label={t(yes ? "part.note" : "part.why")} rows={2} maxLength={200} value={note} error={bad.note ? t("part.tooMuch", { n: DIGITS.note }) : undefined} onChange={(e) => setNote(e.target.value)} />
          <Failed saving={saving} />
          <Btn kind="main" size="big" wide type="submit" busy={saving.busy} disabled={!can}>{t("part.send")}</Btn>
        </form>
      )}
      <Call port={port} />
    </>
  );
}

export default function Part({ port }: GuestProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const when = useWhen();
  const [sent, setSent] = useState<Row | null>(null);
  const read = useKept(useAsync(() => readPart(port), [port]));
  useEvery(60_000, read.reload);
  const page = (children: ReactNode) => <main id="main" className="g-main s-part" tabIndex={-1}>{children}</main>;
  if (read.status !== "ready") return page(read.status === "loading" ? <Loading /> : <><h1 className="vh">{t("guest.part")}</h1><NotRead error={read.error} onRetry={read.reload} /></>);
  const now = read.value;
  const state = String(now?.["state"] ?? "");
  // What was just sent stands, until the office calls the tour off or asks anew.
  if (sent !== null && !["cancelled", "not_needed"].includes(state)) {
    const yes = sent["state"] === "confirmed";
    const n = num(sent["people"]);
    return page(
      <Said title={t(yes ? "part.thanksYes" : "part.thanksNo")} icon="circle-check" focus>
        {yes ? <p>{str(sent["title"])}{n === null ? null : <>, {t("part.forPeople", { n })}</>}<br /><b>{when(sent)}</b>{str(sent["place"]) === null ? null : <><br /><bdi>{str(sent["place"])}</bdi></>}</p> : null}
        <p>{t(yes ? "part.changes" : "part.noFine")}</p>
        <Call port={port} />
      </Said>,
    );
  }
  const starts = str(now?.["starts_at"]);
  const off = state === "cancelled" || state === "not_needed" || str(now?.["called_off_at"]) !== null;
  const over = starts !== null && Date.parse(starts) + 86_400_000 < port.now();
  if (now === null || (over && !off)) return page(<Said title={t("part.ended")}><p>{t("part.endedSub")}</p><Call port={port} /></Said>);
  return page(
    <>
      <Question part={now} who={str(port.company()["name"]) ?? ""} off={off} />
      <div className="s-body">
        {off ? <><h2>{t("part.off")}</h2><p>{t("part.offSub")}</p><Call port={port} /></>
          : state === "asked" ? <Answer key={`${String(now["people"])}/${String(now["starts"])}`} port={port} part={now} onDone={(row) => { setSent({ ...now, ...row }); read.reload(); window.scrollTo?.(0, 0); }} />
          : state === "to_ask" ? <><p>{t("part.askedSoon")}</p><Call port={port} /></>
          : (
            <>
              <Say tone={state === "confirmed" ? "pos" : "info"} icon={state === "confirmed" ? "circle-check" : "circle-minus"} title={state === "confirmed" && str(now["yes_at"]) !== null ? rich("part.saidYesOn", { at: <>{f.day(String(now["yes_at"]))}, {f.time(String(now["yes_at"]))}</> }) : t(state === "confirmed" ? "part.saidYes" : "part.saidNo")}>{str(now["reference"]) === null || state !== "confirmed" ? undefined : t("part.yourNumber", { n: str(now["reference"])! })}</Say>
              <p>{t("part.noTurn")}</p>
              <Call port={port} />
            </>
          )}
      </div>
    </>,
  );
}
