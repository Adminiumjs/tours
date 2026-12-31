/**
 * Adminium's own currency, which every screen and mail prints, is not the one of the company's settings, which online payments
 * are asked in. Nobody can say from here which one the prices were typed in, so the owner is asked; until then the guests' page
 * takes no payment (`data/public/live.ts`).
 */
import { Failed, useSaving } from "../components/saving.tsx";
import { Btn, Icon } from "../components/ui.tsx";
import { codeOf } from "../data/rows.ts";
import { useI18n } from "../i18n/index.tsx";
import { useAsync } from "../state/useAsync.ts";
import { refresh } from "./enter.ts";
import type { StaffPort } from "./port.ts";
import { saveSettings } from "./ports/figures.ts";
import { useStaff } from "./state.ts";

/** One currency from here on, in both places. Adminium's own first: the settings alone would leave the two apart. */
export async function chooseCurrency(port: StaffPort, code: string): Promise<void> {
  if (code !== port.currency()) await port.setCurrency(code);
  await saveSettings(port, { currency: code });
}

export function TwoCurrencies() {
  const { port, company } = useStaff((s) => s);
  const asked = codeOf(company["currency"]);
  return port === null || asked === null || asked === codeOf(port.currency()) ? null : <Choice key={asked} port={port} asked={asked} />;
}
function Choice({ port, asked }: { port: StaffPort; asked: string }) {
  const { t, inside, locale } = useI18n();
  const saving = useSaving();
  const money = useAsync(() => port.money(), [port]);
  // Where Adminium has none of its own, guests are shown the one they pay in.
  const shown = money.status === "ready" ? codeOf(money.value.currency) : null;
  if (money.status !== "ready" || shown === null || shown === asked) return null;
  const names = new Intl.DisplayNames([locale], { type: "currency" });
  // The settings take any three letters, and "£" too: what is no currency's code is said as it was typed, and can only be replaced.
  const isCode = (code: string) => /^[A-Z]{3}$/.test(code);
  const name = (code: string) => (isCode(code) ? `${names.of(code) ?? code}${inside(code)}` : code);
  const whole = money.value.mayChange && isCode(asked);
  const owner = port.me().can("settings", "update");
  const pick = (code: string) => void saving.run(() => chooseCurrency(port, code)).then((ok) => (ok ? refresh(port) : undefined));
  return (
    <div className="say warn" role="alert">
      <Icon name="triangle-alert" size={20} />
      <div className="col">
        <div><b>{t("cur.title")}</b><br />{t("cur.text", { a: name(shown), b: name(asked) })}</div>
        {owner ? (
          <>
            <div><b>{t("cur.ask")}</b> {t("cur.stays")}</div>
            <div className="row wrap">
              {[shown, ...(whole ? [asked] : [])].map((code) => <Btn key={code} busy={saving.busy} onClick={() => pick(code)}>{name(code)}</Btn>)}
            </div>
            {isCode(asked) ? <div>{t(whole ? "cur.whole" : "cur.admin", { b: name(asked) })}</div> : null}
            <Failed saving={saving} />
          </>
        ) : <div>{t("cur.owner")}</div>}
      </div>
    </div>
  );
}
