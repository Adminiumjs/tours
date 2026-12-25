/** Money given back, and a payment that was written down wrongly: each in a sheet of its own. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Amount } from "../../components/tour.tsx";
import { Btn, Choose, Say, TextArea, TextField } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { Colon, useI18n } from "../../i18n/index.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { giveBack, splitBack, voidPayment, type Owed } from "../../staff/ports/money.ts";
import { changed, tell, useStaff } from "../../staff/state.ts";
import { useCoins } from "../../i18n/coins.ts";
import { useWhy } from "./why.ts";

/**
 * What a guest is owed goes back: on the service they paid with, by Adminium, or by a transfer somebody makes and writes down
 * here. Never more than they are owed: a booking that stands would say that it has to be paid again.
 */
export function GiveBack({ port, owed, onClose }: { port: StaffPort; owed: Owed; onClose: () => void }) {
  const { t } = useI18n();
  const coins = useCoins(port);
  const why = useWhy();
  const limit = num(useStaff((s) => s.company)["refund_limit"]);
  const saving = useSaving();
  const { booking: b, payments, refunds } = owed;
  const [text, setText] = useState(() => coins.typed(owed.owed));
  const failed = refunds.some((r) => r["refund_state"] === "not-sent");
  const online = payments.some((p) => p["method"] === "online" && p["voided"] !== true);
  // The bank said no once: then by transfer, unless somebody says otherwise.
  const [way, setWay] = useState<"online" | "bank">(online && !failed ? "online" : "bank");
  const [reason, setReason] = useState("");
  // What of it has gone out already, should one of several steps break.
  const [mine] = useState(() => new Set<string>());
  const amount = coins.above(text);
  const steps = amount === null ? [] : splitBack(amount, payments, refunds);
  const byHand = steps.filter((s) => way === "bank" || s.payment["method"] !== "online");
  const roles = port.me().roles;
  const alone = roles.some((r) => r === "owner" || r === "money");
  const tooMuch = amount !== null && amount > owed.owed;
  const asks = !alone && limit !== null && amount !== null && amount > limit;
  const code = refusalOf(saving.error)?.code;
  const save = () => void saving.run(async () => {
    try {
      await giveBack(port, String(b["id"]), amount!, way === "online", reason.trim() === "" ? why({ ...owed, refunds: [] }) : reason.trim(), refunds, mine);
    } catch (error) {
      changed();
      throw error;
    }
    tell(t(byHand.length === 0 ? "pays.goesOut" : "pays.noted"));
    changed();
    onClose();
  });
  return (
    <Sheet title={t("pays.giveTo", { name: str(b["buyer_name"]) ?? str(b["ref"]) ?? "" })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} disabled={amount === null || tooMuch || asks} onClick={save}>{amount === null ? t("pays.give") : t(way === "online" && byHand.length === 0 ? "pays.sendBack" : "pays.noteSent", { m: coins.text(amount) })}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      <Failed saving={saving}>{code === "ROW_CHANGED" ? t("pays.quicker") : undefined}</Failed>
      <p>{why(owed)}</p>
      {!online ? null : <Choose label={t("pays.whichWay")} stack value={way} onPick={setWay} list={[{ value: "online", label: t("pays.wayOnline"), sub: t("pays.wayOnlineSub") }, { value: "bank", label: t("pays.wayBank"), sub: t("pays.wayBankSub") }]} />}
      <TextField label={t("pays.howMuch")} mono inputMode="decimal" value={text} hint={t("pays.owedSum", { m: coins.text(owed.owed) })} error={amount === null ? t("req.badAmount") : tooMuch ? t("pays.tooMuch", { m: coins.text(owed.owed) }) : undefined} onChange={(e) => setText(e.target.value)} />
      {asks ? <Say tone="warn" icon="lock" title={t("pays.limit", { m: coins.text(limit) })}>{t("pays.limitSub")}</Say> : null}
      {byHand.length === 0 || amount === null ? null : <Say tone="info" icon="landmark" title={t("pays.firstSend", { m: coins.text(byHand.reduce((s, x) => s + x.amount, 0)) })}>{t("pays.firstSendSub")}</Say>}
      {steps.length < 2 ? null : <ul className="m-steps">{steps.map((s) => <li key={String(s.payment["id"])}>{t(`pays.by.${String(s.payment["method"]) as "till"}`)}<Colon /><Amount>{coins.text(s.amount)}</Amount></li>)}</ul>}
      <TextField label={t("pays.reason")} hint={t("pays.reasonHint")} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      <p className="mut">{t("pays.theyGetMail")}</p>
    </Sheet>
  );
}

export function VoidIt({ port, payment, onClose }: { port: StaffPort; payment: Row; onClose: () => void }) {
  const { t } = useI18n();
  const coins = useCoins(port);
  const saving = useSaving();
  const [reason, setReason] = useState("");
  const code = refusalOf(saving.error)?.code;
  const save = () => void saving.run(async () => {
    try {
      await voidPayment(port, String(payment["id"]), reason.trim());
    } catch (error) {
      changed();
      throw error;
    }
    tell(t("pays.voided"));
    changed();
    onClose();
  });
  return (
    <Sheet title={t("pays.voidTitle")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} disabled={reason.trim() === ""} onClick={save}>{t("pays.voidIt")}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      <Failed saving={saving}>{code === "ROW_CHANGED" ? t("pays.quicker") : undefined}</Failed>
      <p>{t("pays.voidSub", { m: coins.text(num(payment["amount"]) ?? 0) })}</p>
      <TextArea label={t("pays.voidWhy")} rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
    </Sheet>
  );
}
