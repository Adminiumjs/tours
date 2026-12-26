/** Everything booked with one address, for whoever proved it by mail, and what they may do with what is kept about them. */
import { useState } from "react";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Sheet } from "../../components/Sheet.tsx";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { StateChip } from "../../components/tour.tsx";
import { Btn, Icon, Pieces, Say, TextField } from "../../components/ui.tsx";
import { asksForCode, isRefusal, isSignedOut, type PublicPort } from "../../data/public/port.ts";
import { mailShown } from "../../data/hints.ts";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { save } from "./ownBooking.tsx";
import { Page, To, useNow } from "./parts.tsx";
import { SignIn } from "./SignIn.tsx";
import { goOwn, pick } from "./trip.ts";

export default function Mine({ port }: GuestProps) {
  const [, again] = useState(0);
  if (!port.holds("customer")) return <SignIn port={port} over={port.lapsed()} onDone={() => again((n) => n + 1)} />;
  return <Signed port={port} />;
}
/** How a booking stands for whoever made it: one that is over is done, whatever its row still says. */
export const shownState = (row: Row, now: number): { of: "departures" | "bookings"; state: string } =>
  row["state"] === "booked" && row["departure_state"] === "called_off" ? { of: "departures", state: "called_off" } : row["state"] === "booked" && Date.parse(String(row["ends_at"])) < now ? { of: "departures", state: "done" } : { of: "bookings", state: String(row["state"]) };

function Signed({ port }: { port: PublicPort }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const now = useNow(port, 30_000);
  const [mine, setMine] = useState(false);
  const read = useKept(useAsync(async () => {
    const [[me = {}], list] = await Promise.all([port.rows("me"), port.rows("my_bookings")]);
    return { me, list };
  }, [port]));
  useEvery(60_000, read.reload);
  if (read.status === "loading") return <Page><h1>{t("g.mine.title")}</h1><Loading /></Page>;
  if (read.status === "error") return isSignedOut(read.error) ? <SignIn port={port} over onDone={read.reload} /> : <Page><h1>{t("g.mine.title")}</h1><NotRead error={read.error} onRetry={read.reload} /></Page>;
  const { me, list } = read.value;
  // What is still to come first, the nearest on top; then what was, the last one on top. A try that lapsed is no booking.
  const real = list.filter((r) => str(r["starts_at"]) !== null && !["lapsed", "let_go"].includes(String(r["state"])));
  const start = (r: Row) => Date.parse(String(r["starts_at"]));
  const ends = (r: Row) => Date.parse(String(r["ends_at"]));
  const sorted = [...real.filter((r) => ends(r) >= now).sort((a, b) => start(a) - start(b)), ...real.filter((r) => ends(r) < now).sort((a, b) => start(b) - start(a))];
  const open = (r: Row) => {
    pick(String(r["id"]));
    goOwn("booking");
  };
  return (
    <Page className="gp-slim">
      <h1 className="gp-mid">{t("g.mine.title")}</h1>
      {sorted.length === 0 ? (
        <div className="empty"><p>{t("g.mine.none")}</p><To view="tours" className="btn p">{t("g.back.seeAll")}</To></div>
      ) : (
        <ul className="rule rows gp-mine">
          {sorted.map((r) => {
            const chip = shownState(r, now);
            return (
              <li key={String(r["id"])}>
                <button type="button" className="bare" onClick={() => open(r)}>
                  <span><b><bdi>{str(r["tour"])}</bdi></b><br />{f.when(String(r["starts_at"]))}<br /><span className="sm">{t("g.people", { n: num(r["seats"]) ?? 0 })}{comma}<bdi dir="ltr" className="t">{str(r["ref"])}</bdi></span></span>
                  <StateChip of={chip.of} state={chip.state} />
                  <Icon name="chevron-right" size={20} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p>{t("g.mine.all", { a: mailShown(str(me["email"])) ?? "" })}</p>
      <div className="col gp-gap">
        <Btn wide icon="user-round" onClick={() => setMine(true)}>{t("g.mine.data")}</Btn>
        <Btn wide icon="log-out" onClick={() => void port.signOut().catch(() => undefined).then(() => { pick(null); goCustomer("tours"); })}>{t("staff.signOut")}</Btn>
      </div>
      {mine ? <MyData port={port} me={me} ahead={sorted.filter((r) => ends(r) >= now && OPEN.includes(String(r["state"])))} onClose={() => { setMine(false); read.reload(); }} /> : null}
    </Page>
  );
}
/** Still to come, or still to be decided: whoever is forgotten now loses the way to it. */
const OPEN = ["booked", "moving", "resold", "to_choose", "voucher_wanted", "held", "offered", "awaiting_transfer"];
function MyData({ port, me, ahead, onClose }: { port: PublicPort; me: Row; ahead: readonly Row[]; onClose: () => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const [gone, setGone] = useState(false);
  /** What waits for the six figures of a new mail. */
  const [waits, setWaits] = useState<{ work: () => Promise<void> } | null>(null);
  const saving = useSaving();
  /** A name and a phone are changed only where the page is told which row is theirs. */
  const id = idOf(me["id"]);
  const [name, setName] = useState(str(me["name"]) ?? "");
  const [phone, setPhone] = useState(str(me["phone"]) ?? "");
  const [sure, setSure] = useState(false);
  const [bad, setBad] = useState(false);
  const store = () => {
    if (/\d/.test(name)) return setBad(true);
    void saving.run(async () => {
      await port.change("me", id!, { name: name.trim() === "" ? null : name.trim(), phone: phone.trim() === "" ? null : phone.trim() });
      onClose();
    });
  };
  const mail = str(me["email"]) ?? "";
  /** Adminium hands out and deletes only for whoever proved their address just now: after that it asks for a new mail. */
  const proved = (work: () => Promise<void>) => void saving.run(async () => {
    try {
      await work();
    } catch (error) {
      if (!asksForCode(error)) throw error;
      await port.sendLink(mail, locale);
      setWaits({ work });
    }
  });
  const forget = () => proved(async () => {
    await port.forgetMe();
    pick(null);
    setGone(true);
  });
  const file = () => proved(async () => save("my-data.json", await port.myData(), "application/json"));
  const leave = () => goCustomer("tours");
  if (gone) return <Sheet title={t("g.data.gone")} onClose={leave} foot={<Btn kind="main" onClick={leave}>{t("common.close")}</Btn>}><p>{t("g.data.goneSub")}</p></Sheet>;
  if (waits !== null) return <Prove port={port} mail={mail} onClose={() => setWaits(null)} onProved={async () => { await waits.work(); setWaits(null); }} />;
  const next = ahead[0];
  if (sure)
    return (
      <Sheet title={t("g.data.sure")} onClose={() => setSure(false)} foot={next === undefined ? <><Btn onClick={() => setSure(false)}>{t("g.data.keep")}</Btn><Btn kind="main" busy={saving.busy} onClick={forget}>{t("g.data.forget")}</Btn></> : <><Btn kind="main" onClick={onClose}>{t("g.data.after")}</Btn><Btn busy={saving.busy} onClick={forget}>{t("g.data.anyway")}</Btn></>}>
        {next === undefined ? null : <Say tone="warn" icon="triangle-alert" title={t("g.data.ahead", { tour: str(next["tour"]) ?? "", when: f.when(String(next["starts_at"])) })}>{t("g.data.lose")}</Say>}
        <p>{t("g.data.sureSub")}</p>
        <Failed saving={saving} onRetry={forget}>{noMail(saving.error, t) ?? t("g.data.notNow")}</Failed>
      </Sheet>
    );
  return (
    <Sheet title={t("g.mine.data")} onClose={onClose} foot={id === null ? <Btn onClick={onClose}>{t("common.close")}</Btn> : <Btn kind="main" busy={saving.busy} onClick={store}>{t("common.save")}</Btn>}>
      <p className="mut"><Pieces rows={[str(me["email"])]} /></p>
      {id === null ? null : <><TextField label={t("g.who.name")} autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); setBad(false); }} error={bad ? t("g.who.noDigits") : undefined} />
      <TextField label={t("g.who.phone")} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></>}
      <Failed saving={saving} onRetry={store}>{noMail(saving.error, t)}</Failed>
      <Btn wide icon="download" onClick={file}>{t("g.data.file")}</Btn>
      <Btn wide icon="trash-2" onClick={() => setSure(true)}>{t("g.data.forget")}</Btn>
    </Sheet>
  );
}
/** Why no mail with figures went out; nothing where it is about something else. */
const noMail = (error: unknown, t: ReturnType<typeof useI18n>["t"]): string | undefined => (!isRefusal(error) ? undefined : error.status === 429 ? t("g.sign.often") : error.status === 503 ? t("g.sign.away") : undefined);
/** The six figures of a new mail, for whoever signed in a while ago; then what they wanted goes on by itself. */
function Prove({ port, mail, onClose, onProved }: { port: PublicPort; mail: string; onClose: () => void; onProved: () => Promise<void> }) {
  const { t, rich, locale } = useI18n();
  const saving = useSaving();
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  const typed = code.replace(/\s/g, "");
  const enter = () => {
    if (!/^\d{6}$/.test(typed)) return setWrong(true);
    setWrong(false);
    void saving.run(async () => {
      const ok = await port.enterCode(mail, typed).catch((error: unknown) => {
        if (isRefusal(error) && error.status < 500 && error.status !== 429) return false;
        throw error;
      });
      if (!ok) return setWrong(true);
      await onProved();
    });
  };
  const again = () => void saving.run(async () => {
    await port.sendLink(mail, locale);
    setCode("");
    setWrong(false);
  });
  return (
    <Sheet title={t("g.data.prove")} onClose={onClose} foot={<><Btn onClick={onClose}>{t("common.cancel")}</Btn><Btn kind="main" busy={saving.busy} onClick={enter}>{t("common.next")}</Btn></>}>
      <p>{rich("g.data.proveSub", { a: <b><bdi dir="ltr">{mail}</bdi></b> })}</p>
      <form className="col gp-gap" noValidate onSubmit={(e) => { e.preventDefault(); enter(); }}>
        <TextField label={t("g.sign.code")} mono inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} error={wrong ? t("g.sign.codeWrong") : undefined} />
        <Failed saving={saving} onRetry={enter}>{noMail(saving.error, t)}</Failed>
        <Btn wide icon="mail" busy={saving.busy} onClick={again}>{t("g.data.proveAgain")}</Btn>
      </form>
      <p className="sm mut">{t("g.sign.none")}</p>
    </Sheet>
  );
}
