/**
 * Coming back without the link at hand: a mail with a link and six digits, to the address somebody booked with. The page
 * never says whether it knows an address. After half an hour it asks again, and remembers the address until the tab closes.
 */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, Say, TextField } from "../../components/ui.tsx";
import { isMail } from "../../data/public/booking.ts";
import { isRefusal, type PublicPort } from "../../data/public/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { carry } from "../../lib/pieces.tsx";
import { goCustomer } from "../../state/customer.ts";
import { createStore, useStore } from "../../state/store.ts";
import { CallUs, Page } from "./parts.tsx";

const asked = createStore<{ email: string; sent: boolean }>({ email: "", sent: false });
carry<{ email: string; sent: boolean }>("guest-sign-in", () => (asked.get().email === "" ? undefined : asked.get()), (kept) => asked.set(kept));

/** The button of a sign-in mail that was pressed twice, or a day late. */
export const stale = createStore<{ link: boolean }>({ link: false });
/** `ended`: a private link that opens nothing any more. `over`: somebody was signed in for half an hour. */
export function SignIn({ port, ended = false, over = false, onDone }: { port: PublicPort; ended?: boolean; over?: boolean; onDone: () => void }) {
  const { t, locale, rich } = useI18n();
  const { email, sent } = useStore(asked, (s) => s);
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState<"mail" | "code" | null>(null);
  const old = useStore(stale, (s) => s.link);
  const saving = useSaving();
  const send = () => {
    if (!isMail(email)) return setWrong("mail");
    setWrong(null);
    void saving.run(async () => {
      await port.sendLink(email.trim(), locale);
      asked.set({ sent: true });
      stale.set({ link: false });
      setCode("");
    });
  };
  const enter = () => {
    if (!/^\d{6}$/.test(code.replace(/\s/g, ""))) return setWrong("code");
    setWrong(null);
    void saving.run(async () => {
      const ok = await port.enterCode(email.trim(), code.replace(/\s/g, "")).catch((error: unknown) => {
        if (isRefusal(error) && error.status < 500 && error.status !== 429) return false;
        throw error;
      });
      if (!ok) return setWrong("code");
      asked.set({ sent: false });
      onDone();
    });
  };
  const often = isRefusal(saving.error) && saving.error.status === 429;
  const away = isRefusal(saving.error) && saving.error.status === 503;
  const said = often ? t("g.sign.often") : away ? t("g.sign.away") : undefined;
  return (
    <Page className="gp-slim" back={{ label: t("g.back.tours"), go: () => goCustomer("tours") }}>
      <h1 className="gp-mid">{t(sent ? "g.sign.look" : ended || old ? "g.sign.ended" : "g.sign.title")}</h1>
      {sent ? (
        <>
          <p>{rich("g.sign.sent", { a: <b><bdi dir="ltr">{email.trim()}</bdi></b> })}</p>
          <form className="col gp-gap" noValidate onSubmit={(e) => { e.preventDefault(); enter(); }}>
            <TextField label={t("g.sign.code")} mono inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} error={wrong === "code" ? t("g.sign.codeWrong") : undefined} />
            <Failed saving={saving} onRetry={enter}>{said}</Failed>
            <Btn kind="main" size="big" wide type="submit" busy={saving.busy}>{t("g.sign.enter")}</Btn>
            <Btn wide onClick={() => { asked.set({ sent: false }); setWrong(null); saving.clear(); }}>{t("g.sign.again")}</Btn>
          </form>
          <p className="sm mut">{t("g.sign.none")}</p>
        </>
      ) : (
        <form className="col gp-gap" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
          {over ? <Say tone="info" icon="clock" title={t("g.sign.over")}>{t("g.sign.overSub")}</Say> : null}
          <p>{t(ended ? "g.sign.endedSub" : old ? "g.sign.usedSub" : "g.sign.sub")}</p>
          <TextField label={t("g.who.mail")} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => asked.set({ email: e.target.value })} error={wrong === "mail" ? t("g.who.mailMissing") : undefined} />
          <Failed saving={saving} onRetry={send}>{said}</Failed>
          <Btn kind="main" size="big" wide type="submit" icon="mail" busy={saving.busy}>{t(ended ? "g.sign.newLink" : "g.sign.send")}</Btn>
          {away ? <CallUs port={port} /> : null}
        </form>
      )}
    </Page>
  );
}
