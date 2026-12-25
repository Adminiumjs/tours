/** Why somebody is still owed money, in a few words. */
import { num, str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { Owed } from "../../staff/ports/money.ts";

export function useWhy(): (o: Owed) => string {
  const { t } = useI18n();
  return ({ booking: b, refunds }) => {
    const failed = [...refunds].sort((x, y) => Number(y["id"]) - Number(x["id"]))[0];
    if (failed?.["refund_state"] === "not-sent") return str(failed["reason"]) === null ? t("pays.why.failed") : t("pays.why.failedWith", { why: str(failed["reason"])! });
    const state = String(b["state"]);
    const kept = num(b["keep_percent"]) ?? 0;
    if (b["called_off_at"] !== null && b["called_off_at"] !== undefined && ["money_back", "booked"].includes(state)) return t("pays.why.off");
    if (state === "money_back") return t("pays.why.off");
    if (state === "cancelled_by_us") return kept > 0 ? t("pays.why.byUsKept", { n: kept }) : t("pays.why.byUs");
    if (state.startsWith("cancelled")) return kept > 0 ? t("pays.why.cancelledKept", { n: kept }) : t("pays.why.cancelled");
    if (state === "lapsed") return t("pays.why.late");
    return t("pays.why.more");
  };
}
