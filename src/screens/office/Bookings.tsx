/** Bookings: found by a name, a code or a phone. On a wide screen the one open stands beside them. */
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import { mayOpen } from "../../staff/nav.ts";
import { goStaff } from "../../staff/state.ts";
import { useMedia } from "../../state/useMedia.ts";
import { BookingBody } from "./BookingBody.tsx";
import { BookingList, useListing } from "./bookingList.tsx";

export default function Bookings({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const wide = useMedia("(min-width: 900px)");
  const list = useListing(port, rest);
  const rows = list.found.status === "ready" ? list.found.value.rows : [];
  // One hit is the one that was looked for: it is open at once.
  const only = wide && list.word.trim() !== "" && list.off === null && rows.length === 1 ? String(rows[0]!["id"]) : null;
  return (
    <Page title={t("nav.bookings")} actions={mayOpen(port.me(), "desk") ? <Btn icon="plus" onClick={() => goStaff("desk")}>{t("nav.desk")}</Btn> : undefined} className="o-list">
      {wide ? <div className="o-two o-wider"><BookingList port={port} list={list} on={only} />{only === null ? <p className="mut">{rows.length === 0 ? null : t("found.pick")}</p> : <BookingBody key={only} port={port} id={only} heading />}</div> : <BookingList port={port} list={list} on={null} />}
    </Page>
  );
}
