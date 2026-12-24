/** One message to every party of a tour: a field for each language they booked in, all of them in the one mail. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, TextArea, Tick } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { nameOfTour, writeToAll } from "../../staff/ports/office.ts";
import { changed, tell, useStaff } from "../../staff/state.ts";
import { useLang } from "./parts.tsx";

export function WriteToAll({ port, tour, bookings, onClose }: { port: StaffPort; tour: Row; bookings: readonly Row[]; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const saving = useSaving();
  const main = String(tour["language"]).split("-")[0]!;
  const languages = [...new Set(bookings.map((b) => (str(b["language"]) ?? String(tour["language"])).split("-")[0]!))].sort((a, b) => Number(b === main) - Number(a === main) || a.localeCompare(b));
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [phone, setPhone] = useState(false);
  const [tried, setTried] = useState(false);
  const missing = languages.filter((l) => (texts[l] ?? "").trim() === "");
  const byText = useStaff((s) => s.texts);
  const send = () => {
    setTried(true);
    if (missing.length > 0) return;
    // The mail has one text for all, so each language stands under the one before it.
    const body = languages.map((l) => texts[l]!.trim()).join("\n\n");
    void saving.run(async () => {
      await writeToAll(port, tour, `${nameOfTour(tour)}, ${f.day(String(tour["starts_at"]))}`, body, phone);
      tell(t("write.sent", { n: bookings.length }));
      changed();
      onClose();
    });
  };
  return (
    <Sheet title={t("tour.writeToAll")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" size="big" icon="send" busy={saving.busy} onClick={send}>{t("write.send", { n: bookings.length })}</Btn><Btn size="big" onClick={onClose}>{t("write.notNow")}</Btn></div>}>
      <p>{t(languages.length > 1 ? "write.toMany" : "write.to", { n: bookings.length })}</p>
      <Failed saving={saving} />
      {languages.map((l) => <TextArea key={l} label={languages.length > 1 ? lang(l) : t("write.text")} rows={3} maxLength={1200} value={texts[l] ?? ""} error={tried && missing.includes(l) ? t("write.empty") : undefined} onChange={(e) => setTexts({ ...texts, [l]: e.target.value })} />)}
      {byText ? <Tick on={phone} onChange={setPhone} label={t("write.byText")} sub={t("write.byTextSub")} /> : null}
    </Sheet>
  );
}
