/** A place on the waiting list, opened by the link in its mail: which tour it is for, and a way off the list. */
import type { GuestProps } from "../../app/guestScreens.ts";
import { Failed, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Say } from "../../components/ui.tsx";
import { num, str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useAsync } from "../../state/useAsync.ts";
import { CallUs, Facts, Page, To } from "./parts.tsx";

export default function Waiting({ port }: GuestProps) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const read = useKept(useAsync(async () => (port.holds("waiting") ? ((await port.rows("place_on_list"))[0] ?? null) : null), [port]));
  if (read.status === "loading") return <Page><h1>{t("guest.waiting")}</h1><Loading /></Page>;
  if (read.status === "error") return <Page><h1>{t("guest.waiting")}</h1><NotRead error={read.error} onRetry={read.reload} /></Page>;
  const row = read.value;
  const tours = <To view="tours" className="btn w">{t("g.back.seeAll")}</To>;
  if (row === null)
    return <Page className="gp-slim"><h1 className="gp-mid">{t("g.sign.ended")}</h1><p>{t("g.wait.ended")}</p><CallUs port={port} />{tours}</Page>;
  const state = str(row["state"]) ?? "";
  const leave = () => void saving.run(async () => {
    await port.change("place_on_list", String(row["id"]), { state: "left" });
    read.reload();
  });
  return (
    <Page className="gp-slim">
      <h1 className="gp-mid">{t(state === "left" ? "g.wait.left" : state === "offered" ? "g.wait.free" : state === "waiting" ? "g.wait.on" : "g.wait.over")}</h1>
      <Facts rows={[[t("guest.tour"), <b key="t"><bdi>{str(row["tour"])}</bdi></b>], str(row["starts_at"]) === null ? null : [t("g.day"), f.when(String(row["starts_at"]))], [t("g.tell.places"), num(row["seats"]) ?? 0]]} />
      {state === "waiting" || state === "offered" ? (
        <>
          <p>{t(state === "offered" ? "g.wait.freeSub" : "g.wait.onSub")}</p>
          <Failed saving={saving} onRetry={leave} />
          <Btn wide icon="bell-off" busy={saving.busy} onClick={leave}>{t("g.wait.leave")}</Btn>
        </>
      ) : state === "left" ? <Say tone="pos" icon="circle-check">{t("g.wait.leftSub")}</Say> : null}
      {tours}
    </Page>
  );
}
