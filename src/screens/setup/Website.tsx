/** Three ways to bring somebody from the company's own website to its tours, each to be copied as it stands. */
import { useState } from "react";

import { Loading } from "../../components/States.tsx";
import { Btn, Say } from "../../components/ui.tsx";
import { Run, useI18n } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { goStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { waysIn } from "./first.ts";
import { Out } from "./parts.tsx";

const WAYS = ["link", "button", "frame"] as const;
/** What the page's address is on the made-up company, which has none. */
const EXAMPLE = "https://tours.example.com/apps/tours/customer/";
export function Website({ port }: { port: StaffPort }) {
  const { t } = useI18n();
  const read = useAsync(() => port.customerPage(), [port]);
  const [copied, setCopied] = useState<string | null>(null);
  const url = read.status === "ready" ? (read.value.url ?? (port.source === "sample" ? EXAMPLE : null)) : null;
  const ways = url === null ? null : waysIn(url, t("set.ourTours"));
  const here = url !== null && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  const copy = (key: string, text: string) => void navigator.clipboard?.writeText(text).then(() => setCopied(key), () => setCopied(`-${key}`));
  return (
    <Page title={t("setup.website")} onBack={() => goStaff("settings", "page")}>
      {read.status === "loading" ? <Loading /> : ways === null ? <Say tone="warn" icon="globe" act={<Out href="/studio/apps/tours">{t("setup.toAdminium")}</Out>}>{t("set.noAddressHere")}</Say> : (
        <div className="col set-site">
          {here ? <Say tone="warn" icon="info">{t("set.onlyHere")}</Say> : null}
          {WAYS.map((w) => (
            <section key={w}>
              <h2>{t(`set.way.${w}`)}</h2>
              <p className="mut">{t(`set.waySub.${w}`)}</p>
              <div className="set-code"><code className="m" tabIndex={0}><bdi dir="ltr">{ways[w]}</bdi></code><Btn icon={copied === w ? "check" : "copy"} aria-label={t("set.copyOf", { what: t(`set.way.${w}`) })} onClick={() => copy(w, ways[w])}>{t(copied === w ? "set.copied" : "set.copy")}</Btn></div>
              {copied === `-${w}` ? <p className="wrn" role="alert">{t("set.copyNot")}</p> : null}
              {w === "frame" ? <p><Run>{t("set.frameList")}<a href="/studio/privacy?tab=websites" target="_blank" rel="noopener">{t("set.frameWhere")}</a></Run></p> : null}
            </section>
          ))}
          <p className="vh" role="status">{copied !== null && !copied.startsWith("-") ? t("set.copied") : ""}</p>
        </div>
      )}
    </Page>
  );
}
