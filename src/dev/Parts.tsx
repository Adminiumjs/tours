/** Every shared part on one page (`?parts`, with `&theme=dark` and `&lang=ar`), for looking at them and for the sweep in a real browser. */
import { useState, type ReactNode } from "react";

import { Photos } from "../components/Photos.tsx";
import { Offline, Refused } from "../components/States.tsx";
import { Amount, Day, Days, DepRow, GuestRow, Know, Line, PartRow, PartyCount, Past, SkyHead, STATE_CHIPS, StateChip, Sum, Time, Times, Upright, Ways, widthOf, type DayFree, type StateOf } from "../components/tour.tsx";
import { Btn, Empty, Say, SelectField, TextField, Tick } from "../components/ui.tsx";
import { addDays } from "../i18n/format.ts";
import { useI18n } from "../i18n/index.tsx";
import { FormatProvider, useFormat } from "../i18n/useFormat.tsx";

const at = (day: string, time: string) => `2027-06-${day}T${time}:00+02:00`;
const DAYS: DayFree[] = Array.from({ length: 14 }, (_, i) => {
  const [state, left] = ([["none", null], ["free", null], ["free", null], ["none", null], ["none", null], ["none", null], ["free", 2], ["none", null], ["free", null], ["full", null], ["none", null], ["none", null], ["none", null], ["free", null]] as const)[i]!;
  return { day: addDays("2027-06-11", i), state, left };
});
const Part = ({ letter, title, wide = false, children }: { letter: string; title: string; wide?: boolean; children: ReactNode }) => (
  <section className="sect" style={wide ? { gridColumn: "1 / -1" } : undefined}>
    <h2><span aria-hidden="true">{letter}&ensp;</span>{title}</h2>
    <div className="rule col">{children}</div>
  </section>
);
function All() {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [day, setDay] = useState<string | null>("2027-06-19");
  const [time, setTime] = useState<string | null>("a");
  const [party, setParty] = useState([2, 1, 0]);
  const [way, setWay] = useState<string | null>(null);
  const [rossi, setRossi] = useState(3);
  const [photos, setPhotos] = useState<File[]>([]);
  const [ok, setOk] = useState(false);
  const money = f.money(127);
  return (
    <main id="main" className="g-main">
      <h1>{t("parts.title")}</h1>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "34px 34px", alignItems: "start", marginTop: 20 }}>
        <Part letter="A" title={t("parts.line")}>
          <Line from={at("19", "11:00")} to={at("19", "14:00")} where="Seegarten pier 2" />
          <Line from={at("19", "10:00")} to={at("19", "12:00")} where="Seegarten pier 2" width={widthOf(2, 3)} />
          <Line from={at("19", "11:00")} to={at("19", "14:00")} where={t("departures.called_off")} off />
        </Part>
        <Part letter="A" title={t("parts.upright")}><Upright from={at("19", "11:00")} to={at("19", "14:00")} start="Seegarten pier 2" end={t("tour.backThere")} /></Part>
        <Part letter="D" title={t("parts.sky")}><SkyHead title="Fjord trip with fish rolls" day="2027-06-19"><Line from={at("19", "11:00")} to={at("19", "14:00")} where="Seegarten pier 2" /></SkyHead></Part>
        <Part letter="B" title={t("parts.chips")} wide>
          {(Object.keys(STATE_CHIPS) as StateOf[]).map((of) => <div key={of} className="row wrap">{Object.keys(STATE_CHIPS[of]).map((state) => <StateChip key={state} of={of} state={state} />)}</div>)}
        </Part>
        <Part letter="F" title={t("parts.party")}>
          <div>{[["Adult", 49], ["Child 6 to 14", 29], ["Under 6, on the arm", 0]].map(([label, price], i) => <PartyCount key={String(label)} label={String(label)} price={Number(price)} value={party[i]!} onChange={(n) => setParty(party.map((p, x) => (x === i ? n : p)))} />)}</div>
        </Part>
        <Part letter="E" title={t("parts.days")}>
          <div>
            <Days days={DAYS} picked={day} onPick={setDay} />
            <Times picked={time} onPick={setTime} times={[{ id: "a", starts: at("19", "11:00"), language: "de-DE", state: "free", left: 5 }, { id: "b", starts: at("19", "15:00"), language: "en-US", state: "free", left: null }, { id: "c", starts: at("19", "18:00"), language: "en-US", state: "full", left: null }]} />
          </div>
        </Part>
        <Part letter="G" title={t("parts.sum")}><Sum rows={[{ label: "2 × Adult", amount: 98 }, { label: "1 × Child 6 to 14", amount: 29 }]} total={127} note={t("party.taxIn")} /></Part>
        <Part letter="K" title={t("parts.say")}>
          <Say tone="danger" icon="circle-alert" title={rich("days.justFull", { day: <Day>{f.day("2027-06-19")}</Day> })}>{t("days.othersOpen")}</Say>
          <Say tone="pos" icon="circle-check" title={t("bookings.money_back")} />
          <Offline onRetry={() => undefined} />
          <Refused error={{ status: 409, code: "CAPACITY_FULL" }} />
        </Part>
        <Part letter="H" title={t("know.title")}>
          <Know label={t("know.title")} rows={[{ title: t("know.cancel"), children: rich("know.freeUntil", { when: <b><Day>{f.when(at("18", "11:00"))}</Day></b> }) }, { title: t("know.few"), children: rich("know.needs", { n: 8, when: <b><Day>{f.when(at("17", "11:00"))}</Day></b> }) }, { title: t("know.onTheDay"), children: t("know.nothingToPay") }]} />
        </Part>
        <Part letter="C" title={t("parts.rows")}>
          <div>
            <DepRow now starts={at("11", "10:00")} title="Harbour walk" chip={<StateChip of="departures" state="going" />}><bdi>Jule</bdi>, 14/20</DepRow>
            <DepRow starts={at("11", "14:00")} title="Harbour walk" chip={<StateChip of="departures" state="going" />}><bdi>Tarek</bdi>, 9/20</DepRow>
            <DepRow starts={at("11", "11:00")} title="Fjord trip with fish rolls" chip={<StateChip of="departures" state="to_decide" />}><bdi>Birte</bdi>, 6/45</DepRow>
          </div>
        </Part>
        <Part letter="J" title={t("parts.guests")}>
          <ul>
            <GuestRow name="Brandt" seats={2} here={0} onOpen={() => undefined} onHere={() => undefined} />
            <GuestRow name="Rossi" seats={4} here={rossi} onOpen={() => undefined} onHere={() => setRossi(rossi === 4 ? 3 : 4)} />
            <GuestRow name="Al-Khatib" seats={3} here={3} onOpen={() => undefined} onHere={() => undefined} />
          </ul>
        </Part>
        <Part letter="I" title={t("parts.ways")}>
          <Ways open={way} onOpen={setWay} ways={[
            { id: "day", icon: "calendar-days", title: t("ways.day"), sub: t("ways.daySub"), more: <Btn kind="main" wide>{t("ways.day")}</Btn> },
            { id: "voucher", icon: "tag", title: rich("ways.voucher", { sum: <Amount>{money}</Amount> }), sub: t("ways.voucherSub"), more: <Btn kind="main" wide>{t("common.yes")}</Btn> },
            { id: "money", icon: "undo-2", title: rich("ways.money", { sum: <Amount>{money}</Amount> }), sub: t("ways.moneySub"), more: <Btn kind="main" wide>{t("common.yes")}</Btn> },
          ]} />
        </Part>
        <Part letter="L" title={t("parts.parts")}>
          <div>
            <PartRow title="Boat with skipper" whose="Fördeschiff Janssen" chip={<StateChip of="parts" state="confirmed" />} cost={450} />
            <PartRow title="Fish rolls" whose="Räucherei Holm" chip={<StateChip of="parts" state="declined" />} cost={234} />
          </div>
        </Part>
        <Part letter="M" title={t("parts.past")}><Past events={[{ what: t("departures.called_off"), at: at("10", "07:40"), who: "Ole" }, { what: t("bookings.voucher"), at: at("10", "08:20"), who: "Kahl" }]} /></Part>
        <Part letter="N" title={t("parts.noSignal")}><Say tone="warn" icon="wifi-off" title={t("state.noSignal")}>{rich("state.listFrom", { time: <Time>09:31</Time> })} {t("state.ticksWait", { n: 3 })}</Say></Part>
        <Part letter="O" title={t("parts.empty")}><Empty act={<Btn kind="main">{t("parts.first")}</Btn>}><b>{t("parts.none")}</b> {t("parts.noneSub")}</Empty></Part>
        <Part letter="P" title={t("parts.form")}>
          <TextField label={t("parts.name")} defaultValue="Lena Krause" autoComplete="name" />
          <TextField label={t("parts.mail")} error={t("refused.required")} type="email" autoComplete="email" />
          <SelectField label={t("common.language")} options={[{ value: "en", label: "English" }, { value: "de", label: "Deutsch" }]} />
          <Tick on={ok} onChange={setOk} label={t("parts.tick")} />
          <Photos files={photos} onChange={setPhotos} />
          <Btn kind="main" size="big" wide>{t("parts.pay", { sum: money })}</Btn>
        </Part>
      </div>
    </main>
  );
}
export function Parts({ theme }: { theme: "light" | "dark" }) {
  const { locale, dir } = useI18n();
  return (
    <FormatProvider zone="Europe/Berlin" currency="EUR">
      <div className="ln customer" data-theme={theme} dir={dir} lang={locale}><All /></div>
    </FormatProvider>
  );
}
