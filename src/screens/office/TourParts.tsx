/** What a tour is made of: who brings it, what it costs, what they answered; and what is done when they do not. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { StateChip } from "../../components/tour.tsx";
import { Btn, Chip, IconBtn, Say, SelectField } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { Colon, Comma, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { anotherSupplier, answerFor, askAgain, RUNNING, type TourPage } from "../../staff/ports/office.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { isSilent } from "./plan.ts";
import { Day, Sect } from "./parts.tsx";

const phoneOf = (page: TourPage, part: Row): string | null => str(page.suppliers.find((s) => idOf(s["id"]) === idOf(part["supplier_id"]))?.["phone"]);
export const callTo = (phone: string): void => location.assign(`tel:${phone.replace(/[^\d+]/g, "")}`);

function PartLine({ port, page, part, onOpen }: { port: StaffPort; page: TourPage; part: Row; onOpen: () => void }) {
  const { t, rich, told } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const { tour } = page;
  const state = String(part["state"]);
  const booked = num(tour["booked"]) ?? 0;
  // The number they were asked for; and what the part is counted with, today's guests until somebody is asked.
  const knew = num(part["people"]);
  const people = num(part["heads"]) ?? 0;
  const running = RUNNING.includes(String(tour["state"]));
  const mayAsk = running && port.me().can("departure_parts", "update");
  const supplier = str(part["supplier_name"]) ?? str(page.suppliers.find((s) => idOf(s["id"]) === idOf(part["supplier_id"]))?.["name"]);
  const phone = phoneOf(page, part);
  const [cost, now] = [num(part["cost"]), num(part["cost_now"])];
  const byHead = part["confirmed_cost"] === null || part["confirmed_cost"] === undefined ? part["cost_basis"] !== "tour" : part["confirmed_basis"] === "person";
  const price = now === undefined || (cost === null && now === null) ? null : byHead && people === 0 ? (cost === null ? null : t(part["cost_basis"] === "group" ? "dep.aGroup" : "dep.aPerson", { m: f.money(cost) })) : byHead ? t("dep.forPeople", { a: f.money(now ?? 0), n: people }) : f.money(now ?? 0);
  const silent = isSilent(part, port.now());
  // The number only counts where somebody plans by it.
  const other = mayAsk && ["asked", "confirmed"].includes(state) && part["source"] === "supplier" && knew !== null && knew !== booked;
  const send = () => void saving.run(async () => { await askAgain(port, part, booked); tell(t("office.asked", { who: supplier ?? "" })); changed(); });
  const refused = refusalOf(saving.error);
  return (
    <li className="o-part">
      <span className="o-what"><b><bdi>{str(part["title"])}</bdi></b><br /><bdi>{part["source"] === "supplier" ? supplier : t("dep.ourOwn")}</bdi>{price === null ? null : <><Comma />{price}</>}{str(part["reference"]) === null ? null : <><br />{t("dep.reference", { ref: str(part["reference"])! })}</>}{str(part["supplier_note"]) === null ? null : <><br /><bdi>{str(part["supplier_note"])}</bdi></>}</span>
      <span>{silent && mayAsk ? <Chip tone="warn" icon="hourglass">{t("dep.silent")}</Chip> : state === "not_needed" ? <Chip>{t("parts.not_needed")}</Chip> : <StateChip of="parts" state={state} />}</span>
      {mayAsk && part["source"] === "supplier" ? <IconBtn icon="ellipsis" quiet label={told(t("dep.more"), str(part["title"]) ?? "")} onClick={onOpen} /> : null}
      <Failed saving={saving}>{refused?.code === "ROW_CHANGED" ? t("dep.answeredNow") : undefined}</Failed>
      {other ? (
        <Say tone="danger" icon="users" title={t("dep.theyKnow", { was: knew, now: booked })} act={<Btn kind="main" icon="send" busy={saving.busy} onClick={send}>{t("dep.sendNumber")}</Btn>} />
      ) : silent && mayAsk ? (
        <span className="o-do"><span className="grow">{rich("dep.askedOn", { day: <Day>{f.day(String(part["asked_at"]))}</Day> })}</span><Btn className="pill" busy={saving.busy} onClick={send}>{t("office.askAgain")}</Btn>{phone === null ? null : <Btn className="pill" onClick={() => callTo(phone)}>{t("office.call")}</Btn>}</span>
      ) : null}
      {!mayAsk || part["source"] !== "supplier" ? null : state === "to_ask" ? (
        <span className="o-do"><span className="grow">{str(part["ask_at"]) === null ? t("dep.notAsked") : Date.parse(String(part["ask_at"])) > port.now() ? rich("dep.askedFrom", { day: <Day>{f.day(String(part["ask_at"]))}</Day> }) : t("dep.askedSoon")}</span><Btn className="pill" icon="send" busy={saving.busy} onClick={send}>{t("dep.askNow")}</Btn></span>
      ) : state === "declined" ? (
        <span className="o-do"><Btn kind="main" onClick={onOpen}>{t("dep.another")}</Btn></span>
      ) : null}
    </li>
  );
}

/** What somebody said on the phone, somebody else to ask, or nobody at all. */
function OnePart({ port, page, part, onClose }: { port: StaffPort; page: TourPage; part: Row; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [to, setTo] = useState("");
  const state = String(part["state"]);
  const others = page.suppliers.filter((s) => yes(s["active"]) && idOf(s["id"]) !== idOf(part["supplier_id"]));
  const who = str(part["supplier_name"]) ?? "";
  const phone = phoneOf(page, part);
  const run = (work: () => Promise<unknown>, said: string) => void saving.run(async () => { await work(); tell(said); changed(); onClose(); });
  const refused = refusalOf(saving.error);
  return (
    <Sheet title={str(part["title"]) ?? ""} onClose={onClose}>
      <Failed saving={saving}>{refused?.code === "ROW_CHANGED" ? t("dep.answeredNow") : undefined}</Failed>
      {["asked", "confirmed"].includes(state) ? (
        <section className="col">
          <h3>{t("dep.onPhone", { who })}</h3>
          <div className="row wrap">
            {state === "asked" ? <Btn icon="check" busy={saving.busy} onClick={() => run(() => answerFor(port, part, "confirmed"), t("dep.saidYes", { who }))}>{t("dep.theySaidYes")}</Btn> : null}
            {state === "asked" ? <Btn icon="x" busy={saving.busy} onClick={() => run(() => answerFor(port, part, "declined"), t("dep.saidNo", { who }))}>{t("dep.theySaidNo")}</Btn> : null}
            {phone === null ? null : <Btn icon="phone" onClick={() => callTo(phone)}>{t("office.call")}<Colon /><bdi dir="ltr">{phone}</bdi></Btn>}
          </div>
        </section>
      ) : null}
      <section className="col">
        <h3>{t("dep.another")}</h3>
        {others.length === 0 ? (
          <><p>{t("dep.noOther")}</p><div><Btn icon="plus" onClick={() => goStaff("suppliers", "new")}>{t("suppliers.new")}</Btn></div></>
        ) : (
          <>
            <SelectField label={t("suppliers.one")} value={to} onChange={(e) => setTo(e.target.value)} options={[{ value: "", label: t("lead.pick") }, ...others.map((s) => ({ value: String(s["id"]), label: str(s["name"]) ?? "" }))]} />
            {["asked", "confirmed"].includes(state) ? <p className="mut">{t("dep.oldIsTold", { who })}</p> : null}
            <div><Btn kind="main" icon="send" disabled={to === ""} busy={saving.busy} onClick={() => { const name = str(others.find((s) => s["id"] === to)?.["name"]) ?? ""; run(() => anotherSupplier(port, part, to, num(page.tour["booked"]) ?? 0), t("office.asked1", { who: name })); }}>{t("dep.askThem")}</Btn></div>
          </>
        )}
      </section>
      {state === "to_ask" || state === "declined" ? (
        <section className="col">
          <h3>{t("dep.without")}</h3>
          <p>{t("dep.withoutSub")}</p>
          <div><Btn icon="ban" busy={saving.busy} onClick={() => run(async () => { if (state === "declined") await port.update("departure_parts", String(part["id"]), { state: "to_ask" }, undefined, { state }); await port.update("departure_parts", String(part["id"]), { state: "not_needed" }); }, t("dep.notNeeded"))}>{t("dep.askNobody")}</Btn></div>
        </section>
      ) : null}
    </Sheet>
  );
}

export function TourParts({ port, page }: { port: StaffPort; page: TourPage }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<string | null>(null);
  const part = page.parts.find((p) => p["id"] === open);
  const mayMake = port.me().can("program_parts", "create");
  return (
    <Sect title={t("dep.parts")}>
      {page.parts.length === 0 ? (
        <div className="o-none"><p>{t(mayMake ? "dep.noParts" : "dep.noPartsSeen")}</p>{mayMake ? <Btn onClick={() => goStaff("costs", String(page.tour["program_id"]))}>{t("dep.makeParts")}</Btn> : null}</div>
      ) : (
        <ul className="o-parts">{page.parts.map((p) => <PartLine key={String(p["id"])} port={port} page={page} part={p} onOpen={() => setOpen(String(p["id"]))} />)}</ul>
      )}
      {part === undefined ? null : <OnePart port={port} page={page} part={part} onClose={() => setOpen(null)} />}
    </Sect>
  );
}
export const costOf = (parts: readonly Row[]): { title: string; amount: number }[] => parts.flatMap((p) => ((num(p["cost_now"]) ?? 0) === 0 || p["state"] === "cancelled" ? [] : [{ title: str(p["title"]) ?? "", amount: num(p["cost_now"])! }]));
