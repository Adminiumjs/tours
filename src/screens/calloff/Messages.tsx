/** What went out to guests, guides and suppliers: first what never arrived and who that was, then everything. And one message to everybody on a tour. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { hrefOf } from "../../app/address.ts";
import type { IconName } from "../../components/icons.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Chip, Go, Icon, type Tone } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { Comma, Inside, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { type StaffPort } from "../../staff/port.ts";
import { readSent, type Post } from "../../staff/ports/calloff.ts";
import { linkAgain } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Sect, Tabs } from "../office/parts.tsx";
import { callTo } from "../office/TourParts.tsx";
import { Day, TourName } from "./parts.tsx";
import { WriteToAll } from "./WriteToAll.tsx";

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
  const again = acts && id !== null && !isText(message) && str(booking?.["email"]) !== null && port.me().can("bookings", "create");
  return (
    <li>
      <div className="c-sent">
        <span className="mut"><Day>{f.when(String(message["sent_at"] ?? message["created_at"]))}</Day></span>
        <span>
          <b>{t(`sent.kind.${isText(message) ? kind.slice(0, -5) : kind}` as MessageKey)}</b>{isText(message) ? <Inside>{t("sent.asText")}</Inside> : null}{name === null || id === null ? null : <><Comma /><Go className="c-link" href={hrefOf("booking", id)} onGo={() => goStaff("booking", id)}><bdi>{name}</bdi></Go></>}
          {tour === null ? null : <><br /><TourName tour={tour} /></>}
          {message["state"] !== "failed" ? null : <><br /><span className="mut">{str(message["error"]) === null ? t("sent.noReason") : <bdi>{str(message["error"])}</bdi>}{str(booking?.["email"]) === null ? null : <><Comma /><bdi dir="ltr">{str(booking?.["email"])}</bdi></>}</span></>}
          <Failed saving={saving} />
        </span>
        {!acts ? <Chip tone={tone} icon={icon}>{t(`sent.is.${String(message["state"])}` as MessageKey)}</Chip> : (
          <span className="o-acts">
            {again ? <Btn className="pill" busy={saving.busy} onClick={() => void saving.run(async () => { await linkAgain(port, id!); tell(t("sent.linkSent", { who: name ?? "" })); changed(); })}>{t("sent.link")}</Btn> : null}
            {id === null ? null : <Btn className="pill" onClick={() => goStaff("booking", id)}>{t("sent.fixMail")}</Btn>}
            {theirs && tour !== null ? <Btn className="pill" onClick={() => goStaff("departure", String(tour["id"]))}>{t("sent.toTour")}</Btn> : null}
            {phone === null ? null : <Btn className="pill" aria-label={f.told(t("office.call"), f.said(name, phone))} onClick={() => callTo(phone)}>{t("office.call")}</Btn>}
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
      {write ? <WriteToAll port={port} onClose={() => setWrite(false)} /> : null}
    </Page>
  );
}
