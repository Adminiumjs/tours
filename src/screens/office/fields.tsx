/** Small numbers typed into a sentence, and what a form says of one that cannot be. */
import { useState, type ReactNode } from "react";

import { Btn } from "../../components/ui.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { refusalOf } from "../../staff/port.ts";
import { useI18n } from "../../i18n/index.tsx";

export type Saving = ReturnType<typeof useSaving>;
/** What stands in a number's box, as a whole number between two; null when it is none. Empty is null too, where that is allowed. */
export const whole = (text: string, min: number, max: number): number | null => (/^\s*\d{1,5}\s*$/.test(text) && Number(text) >= min && Number(text) <= max ? Number(text) : null);
export const Num = ({ label, value, onChange, after, before, bad = false, wide = false }: { label: string; value: string; onChange: (v: string) => void; after?: ReactNode; before?: ReactNode; bad?: boolean; wide?: boolean }) => (
  <label className="o-num">
    {before === undefined ? null : <span>{before}</span>}
    <input aria-label={label} inputMode={wide ? "decimal" : "numeric"} autoComplete="off" className={wide ? "wide" : undefined} value={value} aria-invalid={bad || undefined} onChange={(e) => onChange(e.target.value)} />
    {after === undefined ? null : <span>{after}</span>}
  </label>
);
/** Save and close, under each open row; why it cannot be saved stands above them. */
export function SaveRow({ saving, onSave, onClose, can = true, why, label, extra }: { saving: Saving; onSave: () => void; onClose: () => void; can?: boolean; why?: ReactNode; label?: string; extra?: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      {can || why === undefined ? null : <p className="bad" role="alert">{why}</p>}
      <Failed saving={saving}>{refusalOf(saving.error)?.code === "ROW_CHANGED" ? t("programs.quicker") : undefined}</Failed>
      <div className="row wrap"><Btn kind="main" busy={saving.busy} disabled={!can} onClick={onSave}>{label ?? t("common.save")}</Btn>{extra}<Btn kind="quiet" onClick={onClose}>{t("common.close")}</Btn></div>
    </>
  );
}
export const useTyped = <T extends Record<string, unknown>>(first: T): [T, (patch: Partial<T>) => void] => {
  const [v, set] = useState(first);
  return [v, (patch) => set((x) => ({ ...x, ...patch }))];
};
