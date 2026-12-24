/** The app's words for a screen that did not come, for whoever works here and for customers. */
import type { ReactNode } from "react";

import { Loading, Offline } from "../components/States.tsx";
import { Btn, Say } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import { Pieces, type Fault } from "../lib/pieces.tsx";

type Side = "staff" | "customer";

function Unloaded({ side, fault, again, busy }: { side: Side; fault: Fault; again: () => void; busy: boolean }) {
  const { t } = useI18n();
  if (fault === "offline" && side === "staff") return <Offline onRetry={again} />;
  return (
    <Say tone={fault === "offline" ? "warn" : "danger"} icon={fault === "offline" ? "wifi-off" : "circle-x"} title={t(fault === "offline" ? "state.offline" : `state.${fault}`)}
      act={<Btn icon="refresh-cw" busy={busy} onClick={again}>{t("state.loadAgain")}</Btn>}>
      {t(side === "staff" ? "state.unloadedSub" : "state.unloadedSubCustomer")}
    </Say>
  );
}
/** `at`: the screen on show. `page`: the page the words stand on. */
export const Caught = ({ side, at, page, children }: { side: Side; at: string; page: (said: ReactNode) => ReactNode; children: ReactNode }) => (
  <Pieces at={at} wait={<Loading />} say={(fault, again, busy) => page(<Unloaded side={side} fault={fault} again={again} busy={busy} />)}>{children}</Pieces>
);
