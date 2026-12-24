/** What went out to guests, guides and suppliers: first what never arrived and who that was, then everything. And one message to everybody on a tour. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { hrefOf } from "../../app/address.ts";
import type { IconName } from "../../components/icons.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Chip, Go, Icon, Say, SelectField, Tick, type Tone } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { type StaffPort } from "../../staff/port.ts";
import { HEARD, readSent, tellAll, toursWithGuests, type Post } from "../../staff/ports/calloff.ts";
import { linkAgain, nameOfTour } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Sect, Tabs } from "../office/parts.tsx";
import { callTo } from "../office/TourParts.tsx";
import { Day, joined, lacking, languagesOf, PhoneList, Texts, TourName, useDraft } from "./parts.tsx";

/** One message to every party of a tour. Who it cannot reach is named before and after. */
function Write({ port, onClose }: { port: StaffPort; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const texting = useStaff((s) => s.texts);
  const [draft, change, drop] = useDraft<{ tour: string; texts: Record<string, string>; byText: boolean }>("write", { tour: "", texts: {}, byText: false });
  const [missed, setMissed] = useState<Row[] | null>(null);
  const [tried, setTried] = useState(false);
  const read = useAsync(() => toursWithGuests(port, f.dayOf(new Date(port.now()).toISOString())), [port]);
  const tours = read.status === "ready" ? read.value : [];
  const tour = tours.find((x) => String(x["id"]) === draft.tour);
  const parties = useAsync(() => (tour === undefined ? Promise.resolve([]) : port.rows("bookings", { where: [{ column: "departure_id", op: "eq", value: tour["id"] }, { column: "state", op: "in", value: [...HEARD, "resold"] }] })), [port, tour?.["id"]]);
  const all = parties.status === "ready" ? parties.value : [];
  const heard = all.filter((b) => b["state"] !== "resold" && (str(b["email"]) !== null || (draft.byText && str(b["phone"]) !== null)));
  const deaf = all.filter((b) => !heard.includes(b));
  const person = (b: Row) => ({ key: String(b["id"]), name: str(b["buyer_name"]) ?? "", phone: str(b["phone"]) });
  const languages = languagesOf(heard, tour === undefined ? [] : [tour]);
  const empty = lacking(languages, draft.texts).length === languages.length;
  const send = () => {
    setTried(true);
    if (tour === undefined || empty || heard.length === 0) return;
    void saving.run(async () => {
      const told = await tellAll(port, String(tour["id"]), { kind: "message", subject: `${nameOfTour(tour)}, ${f.day(String(tour["starts_at"]))}`, body: joined(languages, draft.texts), byText: draft.byText });
      drop();
      tell(t("write.sent", { n: told.reached }));
      changed();
      if (told.missed.length === 0) onClose();
      else setMissed(told.missed);
    });
  };
  if (missed !== null)
    return (
      <Sheet title={t("sent.write")} onClose={onClose} foot={<Btn size="big" onClick={onClose}>{t("common.close")}</Btn>}>
        <Say tone="danger" icon="phone" title={t("res.missed", { n: missed.length })}>{t("res.missedSub")}</Say>
        <PhoneList people={missed.map(person)} />
      </Sheet>
    );
  return (
    <Sheet title={t("sent.write")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" size="big" icon="send" busy={saving.busy} disabled={parties.status === "loading"} onClick={send}>{t("write.send", { n: heard.length })}</Btn><Btn size="big" onClick={onClose}>{t("write.notNow")}</Btn></div>}>
      <Failed saving={saving} onRetry={send} />
      {read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : (
        <SelectField label={t("wait.tour")} value={draft.tour} error={tried && tour === undefined ? t("lead.pick") : undefined} onChange={(e) => change({ tour: e.target.value })} options={[{ value: "", label: t("lead.pick") }, ...tours.map((x) => ({ value: String(x["id"]), label: `${f.when(String(x["starts_at"]))}, ${nameOfTour(x)}: ${t("today.guests", { n: num(x["booked"]) ?? 0 })}` }))]} />
      )}
      {parties.status === "error" ? <NotRead error={parties.error} onRetry={parties.reload} /> : tour === undefined || parties.status === "loading" ? null : (
        <>
          <p>{t(languages.length > 1 ? "write.toMany" : "write.to", { n: heard.length })}</p>
          <Texts languages={languages} texts={draft.texts} label={t("write.text")} max={1200} rows={3} tried={tried} onChange={(texts) => change({ texts })} />
          {texting ? <Tick on={draft.byText} onChange={(byText) => change({ byText })} label={t("write.byText")} sub={t("write.byTextSub")} /> : null}
          {deaf.length === 0 ? null : <section className="col"><h3>{t("sent.deaf", { n: deaf.length })}</h3><PhoneList people={deaf.map(person)} /></section>}
        </>
      )}
    </Sheet>
  );
}

const STATES: Record<string, readonly [Tone, IconName]> = { queued: ["info", "clock"], held: ["warn", "hourglass"], sent: ["pos", "circle-check"], failed: ["danger", "circle-x"], skipped: ["n", "ban"] };
/** What was sent is a mail, and beside it perhaps a text with the same words. */
const isText = (m: Row): boolean => String(m["kind"]).endsWith("_text");

function PostRow({ port, post, acts }: { port: StaffPort; post: Post; acts: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const { message, booking, tour } = post;
  const kind = String(message["kind"]);
  const [tone, icon] = STATES[String(message["state"])] ?? ["n", "circle-help"];
  const id = booking === null ? null : String(booking["id"]);
  const name = str(booking?.["buyer_name"]);
  const phone = str(booking?.["phone"]);
  const [part, further] = [idOf(message["departure_part_id"]), idOf(message["departure_guide_id"])];
  const theirs = part !== null || further !== null || kind.startsWith("guide_") || kind.startsWith("part_");
  // The link opens everything the mail said. A text that failed says nothing about the mail.
  const again = acts && id !== null && !isText(message) && str(booking?.["email"]) !== null && port.me().can("bookings", "update");
  return (
    <li>
      <div className="c-sent">
        <span className="mut"><Day>{f.when(String(message["sent_at"] ?? message["created_at"]))}</Day></span>
        <span>
          <b>{t(`sent.kind.${isText(message) ? kind.slice(0, -5) : kind}` as MessageKey)}</b>{isText(message) ? <> ({t("sent.asText")})</> : null}{name === null || id === null ? null : <>, <Go className="c-link" href={hrefOf("booking", id)} onGo={() => goStaff("booking", id)}><bdi>{name}</bdi></Go></>}
          {tour === null ? null : <><br /><TourName tour={tour} /></>}
          {message["state"] !== "failed" ? null : <><br /><span className="mut">{str(message["error"]) === null ? t("sent.noReason") : <bdi>{str(message["error"])}</bdi>}{str(booking?.["email"]) === null ? null : <>, <bdi dir="ltr">{str(booking?.["email"])}</bdi></>}</span></>}
          <Failed saving={saving} />
        </span>
        {!acts ? <Chip tone={tone} icon={icon}>{t(`sent.is.${String(message["state"])}` as MessageKey)}</Chip> : (
          <span className="o-acts">
            {again ? <Btn className="pill" busy={saving.busy} onClick={() => void saving.run(async () => { await linkAgain(port, id!); tell(t("sent.linkSent", { who: name ?? "" })); changed(); })}>{t("sent.link")}</Btn> : null}
            {id === null ? null : <Btn className="pill" onClick={() => goStaff("booking", id)}>{t("sent.fixMail")}</Btn>}
            {theirs && tour !== null ? <Btn className="pill" onClick={() => goStaff("departure", String(tour["id"]))}>{t("sent.toTour")}</Btn> : null}
            {phone === null ? null : <Btn className="pill" aria-label={`${t("office.call")}: ${name ?? ""}, ${phone}`} onClick={() => callTo(phone)}>{t("office.call")}</Btn>}
          </span>
        )}
      </div>
    </li>
  );
}

export default function Messages({ port }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const [tab, setTab] = useState<"missed" | "all" | "tours">("missed");
  const [limit, setLimit] = useState(100);
  const [write, setWrite] = useState(false);
  const read = useKept(useAsync(() => readSent(port, { only: tab === "all" ? "all" : "missed", limit: tab === "all" ? limit : 200 }), [port, tab === "all", limit, version]));
  useEvery(30_000, read.reload);
  const mayWrite = port.me().can("broadcasts", "create");
  const ready = read.status === "ready" ? read.value : null;
  const tabs = [{ value: "missed" as const, label: t("sent.missed") }, { value: "all" as const, label: t("sent.all") }, ...(port.me().can("broadcasts", "read") ? [{ value: "tours" as const, label: t("sent.tours") }] : [])];
  return (
    <Page title={t("nav.messages")} className="c-off" actions={mayWrite ? <Btn kind="main" icon="mail" onClick={() => setWrite(true)}>{t("sent.write")}</Btn> : undefined}>
      <Tabs label={t("nav.messages")} list={tabs} value={tab} onPick={setTab} />
      {read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : ready === null ? <Loading /> : tab === "tours" ? (
        ready.broadcasts.length === 0 ? <div className="o-none"><p>{t("sent.noTours")}</p></div> : (
          <Sect title={t("sent.tours")}>
            <ul>{ready.broadcasts.map(({ row, tour }) => (
              <li key={String(row["id"])}>
                <div className="c-sent wide">
                  <span className="mut"><Day>{f.when(String(row["created_at"]))}</Day></span>
                  <span><b><bdi>{str(row["subject"])}</bdi></b><br /><span className="c-words" dir="auto">{str(row["body"])}</span>{tour === null ? null : <><br /><span className="mut"><TourName tour={tour} /></span></>}</span>
                  <span>{t("sent.to", { n: num(row["count"]) ?? 0 })}{yes(row["by_text"]) ? <><br /><span className="mut">{t("sent.alsoText")}</span></> : null}</span>
                  <span className="mut"><bdi>{str(row["made_by"])}</bdi></span>
                </div>
              </li>
            ))}</ul>
          </Sect>
        )
      ) : ready.posts.length === 0 ? (
        <div className="o-none c-stack"><p className="row">{tab === "missed" ? <Icon name="circle-check" size={24} /> : null}<b className="o-17">{t(tab === "missed" ? "sent.noneMissed" : "sent.none")}</b></p>{tab === "missed" ? <p>{t("sent.noneMissedSub")}</p> : null}</div>
      ) : (
        <Sect title={t(tab === "missed" ? "sent.missed" : "sent.all")} right={tab === "missed" ? <b className="t">{ready.posts.length}</b> : undefined}>
          {tab === "missed" ? <p className="c-in">{t("sent.missedSub")}</p> : null}
          <ul>{ready.posts.map((p) => <PostRow key={String(p.message["id"])} port={port} post={p} acts={tab === "missed"} />)}</ul>
          {tab === "all" && ready.posts.length >= limit ? <div className="c-in"><Btn onClick={() => setLimit(limit + 100)}>{t("sent.more")}</Btn></div> : null}
        </Sect>
      )}
      {write ? <Write port={port} onClose={() => setWrite(false)} /> : null}
    </Page>
  );
}
