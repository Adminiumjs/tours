/** The honest states, drawn once: on its way, no connection, refused, could not be read. */
import type { ReactNode } from "react";

import { useI18n, type T } from "../i18n/index.tsx";
import { refusalOf, saidIn, type Refusal, type Said } from "../staff/port.ts";
import { Btn, Icon, Say } from "./ui.tsx";

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="row" role="status" style={{ justifyContent: "center", padding: 40, color: "var(--fg-muted)" }}>
      <Icon name="loader-circle" size={22} className="spin" />
      <span>{t("common.loading")}</span>
    </div>
  );
}
export function Offline({ onRetry }: { onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <Say tone="warn" icon="wifi-off" title={t("state.offline")} act={onRetry === undefined ? undefined : <Btn icon="refresh-cw" onClick={onRetry}>{t("common.tryAgain")}</Btn>}>
      {t("state.offlineSub")}
    </Say>
  );
}
/** Why Adminium refused, in the app's words: a screen says what it knows better by the refusal's column or reason. */
export function wordsFor(t: T, r: Refusal): string {
  if (r.status === 401) return t("refused.signedOut");
  if (r.status === 404) return t("refused.gone");
  if (r.code === "RECORD_LOCKED") return t("refused.locked");
  if (r.code.startsWith("CAPACITY")) return t("refused.full");
  if (r.code.startsWith("STATE_") && r.status !== 403) return t("refused.state");
  if (r.status === 403) return t("refused.role");
  if (r.reason === "required") return t("refused.required");
  if (r.reason === "taken" || r.code === "UNIQUE_VIOLATION" || r.code === "CONFLICT") return t("refused.taken");
  return t(r.column !== null ? "refused.value" : "refused.other");
}
/** What the add-on Invoices says of an e-invoice, in the reader's language. */
export function SaidList({ said }: { said: readonly Said[] }) {
  const { locale } = useI18n();
  return <ul className="said-list">{said.map((one, i) => <li key={`${one.code}${String(i)}`}>{saidIn(one, locale)}</li>)}</ul>;
}
/** A save that did not go through: refused by Adminium, or never answered. */
export function Refused({ error, children, onRetry }: { error: unknown; children?: ReactNode; onRetry?: () => void }) {
  const { t } = useI18n();
  const r = refusalOf(error);
  if (r === null) return <Offline onRetry={onRetry} />;
  // Issued and not drawn, or not issued at all: what it lacks is said either way.
  if (r.held.length > 0) return <Say tone="danger" icon="circle-x" title={t(r.code === "DOCUMENT_HELD_BACK" ? "refused.heldBack" : "refused.notDrawn")}><SaidList said={r.held} />{r.held.some((one) => one.about === "settings") ? t("refused.heldSettings") : null}</Say>;
  return <Say tone="danger" icon="circle-x" title={children ?? wordsFor(t, r)} />;
}
export function NotRead({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useI18n();
  return refusalOf(error) === null ? <Offline onRetry={onRetry} /> : <Say tone="danger" icon="circle-x" title={t("state.failed")} act={<Btn icon="refresh-cw" onClick={onRetry}>{t("common.tryAgain")}</Btn>}>{wordsFor(t, refusalOf(error)!)}</Say>;
}
