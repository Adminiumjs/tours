/**
 * What the made-up company wrote itself and somebody reads: the names of its tours, prices, meeting points and parts, what
 * its pages say, and the few lines its guests typed. In each of the app's languages, in the order of `ORDER`.
 */
import type { Language } from "../../i18n/languages.ts";

const ORDER = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"] as const satisfies readonly Language[];
/** One text in every language: a row in memory takes the reader's, a column that holds several takes them all. */
export class Said {
  readonly texts: Record<Language, string>;
  constructor(texts: Record<Language, string>) {
    this.texts = texts;
  }
  in(locale: string): string {
    return this.texts[locale as Language] ?? this.texts["en-US"];
  }
}
const say = (...texts: readonly [string, string, string, string, string, string, string, string]): Said => new Said(Object.fromEntries(ORDER.map((tag, i) => [tag, texts[i]!])) as Record<Language, string>);

export const TOURS = {
  harbour: {
    name: say("Harbour walk", "Hafenrundgang", "Promenade au port", "Havnetur til fods", "Procházka přístavem", "جولة سيرًا في الميناء", "港口漫步", "港口漫步"),
    short: say(
      "Two hours along the water, from the old locks to the fish market.",
      "Zwei Stunden am Wasser, von den alten Schleusen bis zum Fischmarkt.",
      "Deux heures au bord de l’eau, des anciennes écluses au marché aux poissons.",
      "To timer langs vandet, fra de gamle sluser til fiskemarkedet.",
      "Dvě hodiny podél vody, od starých zdymadel k rybímu trhu.",
      "ساعتان على ضفة الماء، من الأهوسة القديمة إلى سوق السمك.",
      "沿着水边走两个小时，从老船闸一直到鱼市。",
      "沿著水邊走兩個小時，從老船閘一直到魚市。",
    ),
    long: say(
      "We walk slowly and stop often: at the old locks, the shipyards and the fish market. Flat all the way, with a bench at every stop.",
      "Wir gehen langsam und halten oft: an den alten Schleusen, an den Werften und auf dem Fischmarkt. Der ganze Weg ist eben, und an jedem Halt steht eine Bank.",
      "Nous marchons lentement et nous arrêtons souvent : aux anciennes écluses, aux chantiers navals et au marché aux poissons. Tout est plat, avec un banc à chaque arrêt.",
      "Vi går langsomt og stopper tit: ved de gamle sluser, værfterne og fiskemarkedet. Der er fladt hele vejen og en bænk ved hvert stop.",
      "Jdeme pomalu a často se zastavujeme: u starých zdymadel, u loděnic a na rybím trhu. Celá cesta vede po rovině a u každé zastávky je lavička.",
      "نسير ببطء ونتوقف كثيرًا: عند الأهوسة القديمة وأحواض السفن وسوق السمك. الطريق كله مستوٍ، وعند كل محطة مقعد.",
      "我们走得很慢，常常停下来：老船闸、造船厂和鱼市。一路平坦，每一站都有长椅。",
      "我們走得很慢，常常停下來：老船閘、造船廠和魚市。一路平坦，每一站都有長椅。",
    ),
  },
  fjord: {
    name: say("Fjord trip with fish rolls", "Fördefahrt mit Fischbrötchen", "Le fjord en bateau, petit pain au poisson", "Fjordtur med fisk i brød", "Plavba fjordem s rybí houskou", "رحلة بحرية في الفيورد مع شطائر السمك", "峡湾游船配鱼肉小面包", "峽灣遊船配魚肉小麵包"),
    short: say(
      "Three hours out to the lighthouse and back, with a fish roll on deck.",
      "Drei Stunden zum Leuchtturm und zurück, mit Fischbrötchen an Deck.",
      "Trois heures jusqu’au phare et retour, avec un petit pain au poisson sur le pont.",
      "Tre timer ud til fyrtårnet og tilbage, med fisk i brød på dækket.",
      "Tři hodiny k majáku a zpět, s rybí houskou na palubě.",
      "ثلاث ساعات إلى المنارة والعودة، مع شطيرة سمك على سطح المركب.",
      "三个小时，到灯塔再返回，甲板上有鱼肉小面包。",
      "三個小時，到燈塔再返回，甲板上有魚肉小麵包。",
    ),
    long: say(
      "The boat takes us past the submarine memorial to the lighthouse. On the way back there is a fish roll for everybody, or cheese for those who ask.",
      "Das Schiff bringt uns am U-Boot-Ehrenmal vorbei zum Leuchtturm. Auf dem Rückweg gibt es für alle ein Fischbrötchen, oder Käse für die, die es vorher sagen.",
      "Le bateau passe devant le mémorial des sous-marins et va jusqu’au phare. Au retour, un petit pain au poisson pour chacun, ou au fromage sur demande.",
      "Skibet sejler os forbi mindesmærket for ubådene og ud til fyrtårnet. På vej tilbage er der fisk i brød til alle, eller ost til dem, der siger til.",
      "Loď nás proveze kolem památníku ponorek až k majáku. Cestou zpět dostane každý rybí housku, kdo si řekne, tomu dáme sýr.",
      "يمر بنا المركب بنصب الغواصات التذكاري حتى المنارة. وفي طريق العودة شطيرة سمك للجميع، أو جبن لمن يطلب ذلك.",
      "船会经过潜艇纪念碑，一直开到灯塔。回程时每人一份鱼肉小面包，提前说一声也可以换成奶酪。",
      "船會經過潛艇紀念碑，一直開到燈塔。回程時每人一份魚肉小麵包，事先說一聲也可以換成起司。",
    ),
  },
  cheese: {
    name: say("Cheese and cider evening", "Käse und Cidre am Abend", "Soirée fromages et cidres", "Aften med ost og cider", "Večer se sýry a cidrem", "أمسية الجبن والسيدر", "奶酪与苹果酒之夜", "起司與蘋果酒之夜"),
    short: say(
      "Six cheeses from the coast and four ciders, in a cellar by the harbour.",
      "Sechs Käse von der Küste und vier Cidres, in einem Keller am Hafen.",
      "Six fromages de la côte et quatre cidres, dans une cave près du port.",
      "Seks oste fra kysten og fire slags cider, i en kælder ved havnen.",
      "Šest sýrů z pobřeží a čtyři cidry, ve sklepě u přístavu.",
      "ستة أنواع من جبن الساحل وأربعة من السيدر، في قبو قرب الميناء.",
      "六种海岸奶酪配四款苹果酒，就在港口旁的酒窖里。",
      "六種海岸起司配四款蘋果酒，就在港口旁的酒窖裡。",
    ),
    long: say(
      "We taste our way along the coast. Tell us when you book what you do not eat.",
      "Wir kosten uns die Küste entlang. Sagen Sie uns beim Buchen, was Sie nicht essen.",
      "Nous dégustons le long de la côte. Dites-nous à la réservation ce que vous ne mangez pas.",
      "Vi smager os vej langs kysten. Sig til, når du booker, hvis der er noget, du ikke spiser.",
      "Ochutnáme celé pobřeží. Při rezervaci nám řekněte, co nejíte.",
      "نتذوق ما ينتجه الساحل نوعًا بعد نوع. يُرجى إخبارنا عند الحجز بما لا يُؤكل.",
      "我们沿着海岸一路品尝。预订时请告诉我们您不吃什么。",
      "我們沿著海岸一路品嚐。預訂時請告訴我們您不吃什麼。",
    ),
  },
} as const;

export const PRICES = {
  adult: say("Adult", "Erwachsene", "Adulte", "Voksen", "Dospělý", "بالغ", "成人", "成人"),
  child: say("Child 6 to 14", "Kind 6 bis 14", "Enfant de 6 à 14 ans", "Barn 6 til 14", "Dítě 6 až 14 let", "طفل من 6 إلى 14", "儿童（6至14岁）", "兒童（6至14歲）"),
  small: say("Under 6, on the arm", "Unter 6, auf dem Arm", "Moins de 6 ans, dans les bras", "Under 6, på armen", "Do 6 let, v náručí", "أقل من 6 سنوات، على الذراع", "6岁以下，抱着", "6歲以下，抱著"),
} as const;
export const PARTS = {
  boat: say("Boat with skipper", "Schiff mit Schiffsführer", "Bateau avec capitaine", "Skib med skipper", "Loď s kapitánem", "مركب مع ربّان", "游船（含船长）", "遊船（含船長）"),
  rolls: say("Fish rolls", "Fischbrötchen", "Petits pains au poisson", "Fisk i brød", "Rybí housky", "شطائر السمك", "鱼肉小面包", "魚肉小麵包"),
  cheese: say("Cheese and cider", "Käse und Cidre", "Fromages et cidres", "Ost og cider", "Sýry a cidr", "جبن وسيدر", "奶酪与苹果酒", "起司與蘋果酒"),
} as const;
export const PLACES = {
  clock: {
    name: say("Seegarten, at the clock", "Seegarten, an der Uhr", "Seegarten, à l’horloge", "Seegarten, ved uret", "Seegarten, u hodin", "Seegarten، عند الساعة", "Seegarten 大钟旁", "Seegarten 大鐘旁"),
    how: say(
      "Right beside the tall clock, on the water side.",
      "Direkt neben der hohen Uhr, auf der Wasserseite.",
      "Juste à côté de la grande horloge, côté eau.",
      "Lige ved siden af det høje ur, på vandsiden.",
      "Hned vedle vysokých hodin, na straně u vody.",
      "بجوار الساعة العالية مباشرة، من جهة الماء.",
      "就在高高的大钟旁边，靠水的一侧。",
      "就在高高的大鐘旁邊，靠水的一側。",
    ),
  },
  pier: {
    name: say("Seegarten pier 2", "Seegarten, Brücke 2", "Seegarten, ponton 2", "Seegarten, bro 2", "Seegarten, molo 2", "Seegarten، الرصيف 2", "Seegarten 2号码头", "Seegarten 2號碼頭"),
    how: say(
      "The second pier. Look for the blue flag.",
      "Die zweite Brücke. Achten Sie auf die blaue Fahne.",
      "Le deuxième ponton. Repérez le drapeau bleu.",
      "Den anden bro. Kig efter det blå flag.",
      "Druhé molo. Hledejte modrou vlajku.",
      "الرصيف الثاني، حيث العلم الأزرق.",
      "第二个码头，看到蓝色旗子就是。",
      "第二個碼頭，看到藍色旗子就是。",
    ),
  },
  cellar: {
    name: say("The cheese cellar", "Der Käsekeller", "La cave aux fromages", "Ostekælderen", "Sýrový sklep", "قبو الجبن", "奶酪酒窖", "起司酒窖"),
    how: say(
      "Down the steps, the green door.",
      "Die Stufen hinunter, die grüne Tür.",
      "En bas des marches, la porte verte.",
      "Ned ad trappen, den grønne dør.",
      "Dolů po schodech, zelené dveře.",
      "أسفل الدرج، الباب الأخضر.",
      "走下台阶，绿色的门。",
      "走下台階，綠色的門。",
    ),
  },
} as const;

/** What the tours' own pages say beyond a name and a price. A list has one thing a line. */
export const PAGES = {
  acknowledge: say(
    "the deck and the old quays can be wet, and some steps are steep. Children stay with their adults.",
    "Deck und alte Kais können nass sein, und manche Stufen sind steil. Kinder bleiben bei ihren Erwachsenen.",
    "le pont et les vieux quais peuvent être mouillés, et certaines marches sont raides. Les enfants restent avec leurs adultes.",
    "dækket og de gamle kajer kan være våde, og nogle trin er stejle. Børn bliver hos deres voksne.",
    "paluba a stará nábřeží mohou být mokré a některé schody jsou příkré. Děti zůstávají se svými dospělými.",
    "قد يكون سطح المركب والأرصفة القديمة مبللة، وبعض الدرجات شديدة الانحدار. يبقى الأطفال مع ذويهم.",
    "甲板和老码头可能湿滑，有些台阶较陡。儿童须由同行成人陪同。",
    "甲板和老碼頭可能濕滑，有些台階較陡。兒童須由同行成人陪同。",
  ),
  weather: say(
    "We go in rain too. When the wind is too strong we call the tour off, and you choose: another day, a voucher or your money.",
    "Wir fahren auch bei Regen. Ist der Wind zu stark, sagen wir ab, und Sie wählen: anderer Tag, Gutschein oder Ihr Geld.",
    "Nous partons aussi sous la pluie. Si le vent est trop fort, nous annulons la sortie et vous choisissez : un autre jour, un bon ou le remboursement.",
    "Vi tager af sted, også når det regner. Blæser det for meget, aflyser vi turen, og du vælger: en anden dag, en voucher eller pengene.",
    "Vyrážíme i za deště. Když je vítr příliš silný, výlet zrušíme a vy si vyberete: jiný den, poukaz, nebo peníze.",
    "ننطلق في المطر أيضًا. وإذا اشتدت الريح نلغي الجولة، ويكون الاختيار لكم: يوم آخر أو قسيمة أو رد المبلغ.",
    "下雨也照常出发。风太大时我们会取消场次，由您选择：改日、代金券或退款。",
    "下雨也照常出發。風太大時我們會取消場次，由您選擇：改日、兌換券或退款。",
  ),
  fjordIn: say(
    "The boat and its skipper\nA guide on board\nOne fish roll for each guest",
    "Schiff und Schiffsführer\nFührung an Bord\nEin Fischbrötchen je Gast",
    "Le bateau et son capitaine\nUn guide à bord\nUn petit pain au poisson par personne",
    "Skibet og dets skipper\nEn guide om bord\nFisk i brød til hver gæst",
    "Loď a její kapitán\nPrůvodce na palubě\nJedna rybí houska pro každého",
    "المركب وربّانه\nمرشد على متن المركب\nشطيرة سمك لكل ضيف",
    "游船和船长\n船上有导游\n每人一份鱼肉小面包",
    "遊船和船長\n船上有導遊\n每人一份魚肉小麵包",
  ),
  fjordOut: say("drinks\nthe way to the pier", "Getränke\nder Weg zur Brücke", "les boissons\nle trajet jusqu’au ponton", "drikkevarer\nturen til broen", "nápoje\ncesta k molu", "المشروبات\nالوصول إلى الرصيف", "饮料\n前往码头的交通", "飲料\n前往碼頭的交通"),
  fjordBring: say("A warm jacket and shoes with a grip.", "Eine warme Jacke und feste Schuhe.", "Une veste chaude et des chaussures qui ne glissent pas.", "En varm jakke og sko, der står fast.", "Teplou bundu a boty, které nekloužou.", "سترة دافئة وحذاء لا ينزلق.", "一件暖和的外套和防滑的鞋子。", "一件保暖的外套和防滑的鞋子。"),
  fjordServed: say(
    "Rolls come with fish. Please ask us before you book.",
    "Die Brötchen sind mit Fisch. Bitte fragen Sie uns vor dem Buchen.",
    "Les petits pains contiennent du poisson. Posez-nous vos questions avant de réserver.",
    "Der er fisk i brødet. Spørg os, før du booker.",
    "Housky jsou s rybou. Zeptejte se nás, prosím, před rezervací.",
    "الشطائر تحتوي على السمك. يُرجى سؤالنا قبل الحجز.",
    "小面包里有鱼。预订前请先向我们询问。",
    "小麵包裡有魚。預訂前請先向我們詢問。",
  ),
  harbourIn: say(
    "A guide for the whole way\nA map of the harbour to take home",
    "Führung auf dem ganzen Weg\nEin Hafenplan zum Mitnehmen",
    "Un guide pendant tout le parcours\nUn plan du port à emporter",
    "En guide hele vejen\nEt kort over havnen, du kan tage med hjem",
    "Průvodce po celou cestu\nPlán přístavu, který si odnesete",
    "مرشد طوال الطريق\nخريطة للميناء تأخذونها معكم",
    "全程导游\n一张可以带走的港口地图",
    "全程導遊\n一張可以帶走的港口地圖",
  ),
  harbourOut: say("food and drinks", "Essen und Getränke", "la nourriture et les boissons", "mad og drikkevarer", "jídlo a pití", "الطعام والمشروبات", "餐饮", "餐飲"),
  harbourBring: say(
    "Good shoes. We walk two hours, also over cobbles.",
    "Gute Schuhe. Wir gehen zwei Stunden, auch über Pflaster.",
    "De bonnes chaussures. Nous marchons deux heures, aussi sur des pavés.",
    "Gode sko. Vi går i to timer, også på brosten.",
    "Dobré boty. Jdeme dvě hodiny, i po dlažbě.",
    "حذاء مريح. نسير ساعتين، بعضها على طريق مرصوف بالحجارة.",
    "一双好走的鞋。我们要走两个小时，有些路是石板路。",
    "一雙好走的鞋。我們要走兩個小時，有些路是石板路。",
  ),
  cheeseIn: say(
    "Six cheeses with bread\nFour ciders, or apple juice",
    "Sechs Käse mit Brot\nVier Cidres oder Apfelsaft",
    "Six fromages avec du pain\nQuatre cidres, ou du jus de pomme",
    "Seks oste med brød\nFire slags cider eller æblejuice",
    "Šest sýrů s chlebem\nČtyři cidry, nebo jablečný džus",
    "ستة أنواع من الجبن مع الخبز\nأربعة أنواع من السيدر أو عصير التفاح",
    "六种奶酪配面包\n四款苹果酒，或苹果汁",
    "六種起司配麵包\n四款蘋果酒，或蘋果汁",
  ),
  cheeseServed: say(
    "Everything is made with milk, and some of it with nuts.",
    "Alles enthält Milch, manches auch Nüsse.",
    "Tout contient du lait, et certains fromages des noix.",
    "Der er mælk i det hele og nødder i noget af det.",
    "Všechno obsahuje mléko a něco i ořechy.",
    "كل الأصناف تحتوي على الحليب، وبعضها على المكسرات.",
    "所有食物都含奶，部分含坚果。",
    "所有食物都含奶，部分含堅果。",
  ),
} as const;

/** What was written to guests, and what they wrote. */
export const LINES = {
  wind: say("Too much wind for the boat.", "Zu viel Wind für das Schiff.", "Trop de vent pour le bateau.", "Der er for meget vind til skibet.", "Na loď je příliš silný vítr.", "الريح أشد مما يحتمله المركب.", "风太大，船不能开。", "風太大，船不能開。"),
  guideIll: say("The guide was ill.", "Der Guide war krank.", "Le guide était malade.", "Guiden var syg.", "Průvodce byl nemocný.", "كان المرشد مريضًا.", "导游生病了。", "導遊生病了。"),
  notThen: say(
    "That evening is full, and a second table does not fit into the cellar. Two weeks later there is room for all nine of you.",
    "Der Abend ist voll, und ein zweiter Tisch passt nicht in den Keller. Zwei Wochen später ist Platz für Sie alle neun.",
    "Cette soirée est complète, et une deuxième table ne tient pas dans la cave. Deux semaines plus tard, il y a de la place pour vous neuf.",
    "Den aften er fuld, og der er ikke plads til et bord mere i kælderen. To uger senere er der plads til jer alle ni.",
    "Ten večer je plný a druhý stůl se do sklepa nevejde. O dva týdny později je místo pro vás všech devět.",
    "تلك الأمسية مكتملة، ولا يتسع القبو لطاولة ثانية. بعد أسبوعين هناك أماكن لكم أنتم التسعة.",
    "那晚已经满了，酒窖里放不下第二张桌子。两周之后有位子，九位都坐得下。",
    "那晚已經滿了，酒窖裡放不下第二張桌子。兩週之後有位子，九位都坐得下。",
  ),
  stick: say("One of us walks with a stick.", "Eine von uns geht am Stock.", "L’une d’entre nous marche avec une canne.", "En af os går med stok.", "Jedna z nás chodí o holi.", "إحدانا تمشي بعكاز.", "我们当中有一位拄拐杖。", "我們當中有一位拄拐杖。"),
  pram: say("We come with a pram.", "Wir kommen mit einem Kinderwagen.", "Nous venons avec une poussette.", "Vi kommer med en barnevogn.", "Přijedeme s kočárkem.", "سنأتي ومعنا عربة أطفال.", "我们会推婴儿车来。", "我們會推嬰兒車來。"),
  noFish: say("One of us would like cheese instead of fish.", "Eine von uns hätte gern Käse statt Fisch.", "L’une d’entre nous préfère du fromage au poisson.", "En af os vil gerne have ost i stedet for fisk.", "Jedna z nás by chtěla sýr místo ryby.", "إحدانا تفضّل الجبن على السمك.", "我们当中有一位想把鱼换成奶酪。", "我們當中有一位想把魚換成起司。"),
  outing: say("A works outing, two of us eat no cheese.", "Ein Betriebsausflug, zwei von uns essen keinen Käse.", "Une sortie d’entreprise, deux d’entre nous ne mangent pas de fromage.", "En firmaudflugt, to af os spiser ikke ost.", "Firemní výlet, dva z nás nejedí sýr.", "رحلة لموظفي الشركة، واثنان منا لا يأكلان الجبن.", "公司出游，我们当中有两位不吃奶酪。", "公司出遊，我們當中有兩位不吃起司。"),
  school: say(
    "A class of ten-year-olds. Tuesday morning would be best.",
    "Eine Klasse mit Zehnjährigen. Dienstagvormittag wäre am besten.",
    "Une classe d’enfants de dix ans. Le mieux serait mardi matin.",
    "En klasse med tiårige. Tirsdag formiddag passer bedst.",
    "Třída desetiletých dětí. Nejlépe v úterý dopoledne.",
    "صف من أطفال في العاشرة. صباح الثلاثاء هو الأنسب.",
    "一个班的十岁孩子。最好是周二上午。",
    "一個班的十歲孩子。最好是週二上午。",
  ),
} as const;
