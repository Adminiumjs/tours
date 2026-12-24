/** One booking, with the list it was found in beside it where there is room. */
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import { mayOpen } from "../../staff/nav.ts";
import type { StaffPort } from "../../staff/port.ts";
import { goStaff } from "../../staff/state.ts";
import { useMedia } from "../../state/useMedia.ts";
import { BookingBody } from "./BookingBody.tsx";
import { BookingList, useListing } from "./bookingList.tsx";

function Beside({ port, id }: { port: StaffPort; id: string }) {
  const { t } = useI18n();
  const list = useListing(port, undefined);
  return (
    <Page title={t("nav.bookings")} actions={mayOpen(port.me(), "desk") ? <Btn icon="plus" onClick={() => goStaff("desk")}>{t("nav.desk")}</Btn> : undefined} className="o-list">
      <div className="o-two o-wider"><BookingList port={port} list={list} on={id} /><BookingBody key={id} port={port} id={id} heading /></div>
    </Page>
  );
}
export default function Booking({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const wide = useMedia("(min-width: 900px)");
  const id = rest ?? "";
  return wide ? <Beside port={port} id={id} /> : <Page title={t("nav.booking")} onBack={() => history.length > 1 ? history.back() : goStaff("bookings")}><BookingBody key={id} port={port} id={id} heading /></Page>;
}
