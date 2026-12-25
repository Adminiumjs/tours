/** One message to every party of a tour, from the page of that tour or from the messages. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { NotRead } from "../../components/States.tsx";
import { Btn, Say, SelectField, Tick } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { type StaffPort } from "../../staff/port.ts";
import { HEARD, tellAll, toursWithGuests } from "../../staff/ports/calloff.ts";
import { nameOfTour } from "../../staff/ports/office.ts";
import { changed, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { joined, lacking, languagesOf, PhoneList, Texts, useDraft } from "./parts.tsx";

/** One message to every party of a tour. Who it cannot reach is named before and after. */
export function WriteToAll({ port, tour: fixed, onClose }: { port: StaffPort; /** The tour whose page it is; without one it is picked. */ tour?: Row; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const texting = useStaff((s) => s.texts);
  const [draft, change, drop] = useDraft<{ tour: string; texts: Record<string, string>; byText: boolean }>(fixed === undefined ? "write" : `write.${String(fixed["id"])}`, { tour: "", texts: {}, byText: false });
  const [missed, setMissed] = useState<Row[] | null>(null);
  const [tried, setTried] = useState(false);
  const read = useAsync(() => (fixed === undefined ? toursWithGuests(port, f.dayOf(new Date(port.now()).toISOString())) : Promise.resolve([])), [port, fixed === undefined]);
  const tours = read.status === "ready" ? read.value : [];
  const tour = fixed ?? tours.find((x) => String(x["id"]) === draft.tour);
  const parties = useAsync(() => (tour === undefined ? Promise.resolve([]) : port.rows("bookings", { where: [{ column: "departure_id", op: "eq", value: tour["id"] }, { column: "state", op: "in", value: HEARD }] })), [port, tour?.["id"]]);
  const all = parties.status === "ready" ? parties.value : [];
  const heard = all.filter((b) => str(b["email"]) !== null || (draft.byText && str(b["phone"]) !== null));
  const deaf = all.filter((b) => !heard.includes(b));
  const person = (b: Row) => ({ key: String(b["id"]), name: str(b["buyer_name"]) ?? "", phone: str(b["phone"]) });
  const languages = languagesOf(heard, tour === undefined ? [] : [tour]);
  const empty = lacking(languages, draft.texts).length === languages.length;
  const send = () => {
    setTried(true);
    if (tour === undefined || empty || heard.length === 0) return;
    void saving.run(async () => {
      const told = await tellAll(port, String(tour["id"]), { kind: "message", subject: f.said(nameOfTour(tour), f.day(String(tour["starts_at"]))), body: joined(languages, draft.texts), byText: draft.byText });
      drop();
      tell(t("write.sent", { n: told.reached }));
      changed();
      if (told.missed.length === 0) onClose();
      else setMissed(told.missed);
    });
  };
  if (missed !== null)
    return (
      <Sheet title={t(fixed === undefined ? "sent.write" : "dep.writeToAll")} onClose={onClose} foot={<Btn size="big" onClick={onClose}>{t("common.close")}</Btn>}>
        <Say tone="danger" icon="phone" title={t("res.missed", { n: missed.length })}>{t("res.missedSub")}</Say>
        <PhoneList people={missed.map(person)} />
      </Sheet>
    );
  return (
    <Sheet title={t(fixed === undefined ? "sent.write" : "dep.writeToAll")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" size="big" icon="send" busy={saving.busy} disabled={parties.status === "loading"} onClick={send}>{t("write.send", { n: heard.length })}</Btn><Btn size="big" onClick={onClose}>{t("write.notNow")}</Btn></div>}>
      <Failed saving={saving} onRetry={send} />
      {fixed !== undefined ? null : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : (
        <SelectField label={t("wait.tour")} value={draft.tour} error={tried && tour === undefined ? t("lead.pick") : undefined} onChange={(e) => change({ tour: e.target.value })} options={[{ value: "", label: t("lead.pick") }, ...tours.map((x) => ({ value: String(x["id"]), label: f.told(f.said(f.when(String(x["starts_at"])), nameOfTour(x)), t("today.guests", { n: num(x["booked"]) ?? 0 })) }))]} />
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
