/** What the made-up company says of itself. A small file of its own: a real company's pages ask whether this is still theirs. */
import { num, yes, type Row } from "../rows.ts";

export const MADE_UP = {
  name: "Lotsenweg Touren", street: "Seegartenweg 4", city: "24103 Kiel", email: "hallo@lotsenweg.example.com", phone: "0431 0000 140", tax_id: "DE999999999",
  transfer_holder: "Lotsenweg Touren", transfer_iban: "DE00 0000 0000 0000 0000 00", transfer_bic: "SAMPLEDEXXX",
} as const;
const SAID = Object.entries(MADE_UP);
/** What it tells its guests, in each language of the app. */
export const MADE_UP_TEXTS = {
  ack_text: [
    "the deck and the old quays can be wet, and some steps are steep. Children stay with their adults.",
    "Deck und alte Kais können nass sein, und manche Stufen sind steil. Kinder bleiben bei ihren Erwachsenen.",
    "le pont et les vieux quais peuvent être mouillés, et certaines marches sont raides. Les enfants restent avec leurs adultes.",
    "dækket og de gamle kajer kan være våde, og nogle trin er stejle. Børn bliver hos deres voksne.",
    "paluba a stará nábřeží mohou být mokré a některé schody jsou příkré. Děti zůstávají se svými dospělými.",
    "قد يكون سطح المركب والأرصفة القديمة مبللة، وبعض الدرجات شديدة الانحدار. يبقى الأطفال مع ذويهم.",
    "甲板和老码头可能湿滑，有些台阶较陡。儿童须由同行成人陪同。",
    "甲板和老碼頭可能濕滑，有些台階較陡。兒童須由同行成人陪同。",
  ],
  weather_text: [
    "We go in rain too. When the wind is too strong we call the tour off, and you choose: another day, a voucher or your money.",
    "Wir fahren auch bei Regen. Ist der Wind zu stark, sagen wir ab, und Sie wählen: anderer Tag, Gutschein oder Ihr Geld.",
    "Nous partons aussi sous la pluie. Si le vent est trop fort, nous annulons la sortie et vous choisissez : un autre jour, un bon ou le remboursement.",
    "Vi tager af sted, også når det regner. Blæser det for meget, aflyser vi turen, og du vælger: en anden dag, en voucher eller pengene.",
    "Vyrážíme i za deště. Když je vítr příliš silný, výlet zrušíme a vy si vyberete: jiný den, poukaz, nebo peníze.",
    "ننطلق في المطر أيضًا. وإذا اشتدت الريح نلغي الجولة، ويكون الاختيار لكم: يوم آخر أو قسيمة أو رد المبلغ.",
    "下雨也照常出发。风太大时我们会取消场次，由您选择：改日、代金券或退款。",
    "下雨也照常出發。風太大時我們會取消場次，由您選擇：改日、兌換券或退款。",
  ],
} as const;
/** How it works, where that is not how every new company begins: its own value, and the one it goes back to. */
export const MADE_UP_WAYS = { weeks_ahead: 3, refund_limit: 100, review_ask_on: true } as const;
const BEGINS: Row = { weeks_ahead: 12, refund_limit: null, review_ask_on: false };

const sameTexts = (now: unknown, made: readonly string[]): boolean => {
  const said = typeof now === "string" ? (JSON.parse(now) as unknown) : now;
  const words = said !== null && typeof said === "object" ? Object.values(said) : [];
  return words.length === made.length && words.every((v) => made.includes(String(v)));
};
const sameWay = (now: unknown, made: number | boolean): boolean => (typeof made === "boolean" ? yes(now) === made : num(now) === made);

/** Nobody has typed their own company over it yet: the name, and an address or a mail that nobody has. */
export const isMadeUp = (company: Row): boolean => company["name"] === MADE_UP.name && (["street", "email"] as const).some((c) => company[c] === MADE_UP[c]);
/** What the made-up company says and nobody has typed over: an address, a tax number, an account and its texts emptied, its ways as at the start. */
export const emptied = (company: Row): Row =>
  !isMadeUp(company)
    ? {}
    : Object.fromEntries([
        ...SAID.filter(([c, v]) => company[c] === v).map(([c]) => [c, null]),
        ...Object.entries(MADE_UP_TEXTS).filter(([c, v]) => sameTexts(company[c], v)).map(([c]) => [c, null]),
        ...Object.entries(MADE_UP_WAYS).filter(([c, v]) => sameWay(company[c], v)).map(([c]) => [c, BEGINS[c]]),
      ]);
