import type { Draft } from "../drafts.ts";

const SAMPLE = `[VZOR. Tento text nikdo nekontroloval, ani právník. Upravte ho podle své firmy, nechte ho zkontrolovat a tento řádek smažte.]`;

const NOTICE = `
${SAMPLE}

## Kdo jsme
{company}
{address}

## Kontakt
Telefon: {phone}
E-mail: {email}

## Údaje o firmě
[IČO a DIČ, pokud ho máte]
[Zápis v obchodním nebo živnostenském rejstříku: soud nebo úřad a spisová značka]

## Oprávnění
[Jen pokud vaše výlety potřebují oprávnění, například k přepravě osob: jaké a který úřad ho vydal]

## Řešení sporů
Nejste-li spokojeni, napište nám na {email}. Nedohodneme-li se, můžete se obrátit na [subjekt mimosoudního řešení sporů, adresa a web].
`;

const PRIVACY = `
${SAMPLE}

## Kdo údaje spravuje
{company}, {address}, {email}, {phone}

## Když si rezervujete výlet
Ukládáme vaše jméno, e-mailovou adresu, telefon, pokud ho uvedete, jazyk, výlet, počet míst a to, co nám k němu napíšete. Potřebujeme to, abychom vaši rezervaci splnili a zastihli vás, když se něco změní (čl. 6 odst. 1 písm. b) GDPR).

U některých výletů se ptáme na jména všech, kdo jdou s vámi. Tato jména mažeme 30 dní po výletu.

## Kdo u nás vaše údaje vidí
Naše kancelář a přepážka. Průvodce vašeho výletu vidí seznam hostů. Dodavatelé, například restaurace, se dozvědí jen to, kolik osob přijde [a to, co jim od vás máme vyřídit, třeba alergii].

Pokud jste rezervovali u partnera, například v hotelu nebo přes rezervační portál, dostáváme vaše údaje od něj.

## Placení
Ukládáme, kolik jste zaplatili a jak. Údaje o kartě nikdy nevidíme, platbu zajišťuje [platební služba]. Rezervace a platby uchováváme [devět let] kvůli účetním a daňovým předpisům (čl. 6 odst. 1 písm. c) GDPR).

## Poptávky a čekací listina
Když poptáte soukromý výlet nebo se zapíšete na čekací listinu a rezervace z toho nevznikne, smažeme vaše údaje po šesti měsících.

## Zprávy
K rezervaci vám píšeme e-mailem, a když to spěchá, i SMS. Odeslané zprávy mažeme po dvanácti měsících. Novinky o dalších výletech dostanete, jen když s tím souhlasíte (čl. 6 odst. 1 písm. a) GDPR). V každém takovém e-mailu je odkaz k odhlášení.

## Komu údaje předáváme
[Hosting, e-mailová služba, služba SMS a platební služba, u každé země. Je-li některá mimo EU: na jakém základě tam údaje smějí]

## Vaše práva
Máte právo na přístup k údajům, na jejich opravu, výmaz, omezení zpracování a přenositelnost a právo vznést námitku. Souhlas můžete kdykoli odvolat. Napište na {email}. Stížnost můžete podat také u Úřadu pro ochranu osobních údajů, uoou.gov.cz.
`;

const TERMS = `
${SAMPLE}

## 1. S kým smlouvu uzavíráte
Smlouvu uzavíráte s firmou {company}, {address}. Smlouva vzniká, když vaši rezervaci potvrdíme e-mailem.

## 2. Co k výletu patří
Co je v ceně, co není, co si vzít s sebou a co se platí na místě, najdete na stránce výletu a ve svém potvrzení.

## 3. Cena a placení
Všechny ceny jsou konečné [včetně DPH]. Platíte při rezervaci. Pokud jsme se domluvili na převodu, držíme vám místa do dne, který je v našem e-mailu.

## 4. Bez práva odstoupit do 14 dnů
U výletu s pevným termínem není právo na odstoupení od smlouvy do 14 dnů. Rezervaci ale můžete stornovat podle bodu 5.

## 5. Když stornujete vy
Do kdy je storno zdarma a jakou část si potom necháme, najdete u každého výletu před placením a ve svém potvrzení. Stornovat můžete přes odkaz v e-mailu, nebo nám napište.

Pokud si něco necháme, můžete doložit, že naše škoda byla menší. Pak si necháme jen ji.

Když nepřijdete nebo dorazíte na místo srazu pozdě, bereme to jako storno v den výletu.

## 6. Když se přihlásí málo hostů
Některé výlety se konají až od minimálního počtu hostů. Tento počet i to, dokdy rozhodneme, najdete u výletu dřív, než zaplatíte. Pokud se dost hostů nesejde, můžeme výlet do té doby zrušit.

## 7. Počasí a další důvody
Výlet zrušíme, když za daného počasí není bezpečný [nebo když vypadne průvodce či vozidlo a náhradu nenajdeme]. Dáme vám hned vědět.

## 8. Co dostanete, když výlet zrušíme
Když výlet zrušíme, vyberete si: jiný den, [poukaz], nebo peníze. Jiný den ani poukaz přijmout nemusíte. Pokud se do [72 hodin] neozvete, vrátíme vám všechno stejnou cestou, jakou jste platili.

## 9. Když se něco změní
Když musíme změnit čas nebo místo srazu, napíšeme vám. Je-li změna velká, můžete [72 hodin] zdarma odstoupit nebo si vybrat jiný den.

## 10. Na cestě
Řiďte se prosím pokyny průvodce, jde o vaši bezpečnost. Děti jezdí jen v doprovodu dospělého. Co výlet vyžaduje, například dobrou chůzi nebo umět plavat, najdete na jeho stránce.

## 11. Odpovědnost
Odpovídáme podle zákona. Nic v těchto podmínkách neomezuje práva, která vám jako spotřebiteli dává zákon.

## 12. Reklamace a spory
Napište nejdřív nám na {email}. Pokud se nedohodneme, můžete se obrátit na [subjekt mimosoudního řešení sporů, adresa a web].
`;

const ACCESS = `
${SAMPLE}

## Prohlášení o přístupnosti
{company} chce, aby tyto stránky mohl používat každý. Jsou navržené podle pravidel WCAG 2.2, úroveň AA.

## Čeho se to týká
Na těchto stránkách si můžete prohlížet výlety, rezervovat, platit, měnit den a stornovat. To všechno má jít i s klávesnicí a se čtečkou obrazovky a písmo si můžete zvětšit.

## Co ještě přístupné není
[Co víte a kdy to chcete opravit. Například: fotky bez popisu, stránka platební služby]

## Naše výlety
[Které výlety jsou vhodné pro vozíčkáře, kočárky nebo hosty s naslouchátkem a koho se zeptat]

## Napište nám
Někde se nemůžete dostat dál? Napište na {email} nebo zavolejte na {phone}.

## Dohled
[Jen pokud se na vás vztahují pravidla přístupnosti: příslušný úřad a jeho adresa]
`;

export const CZECH: readonly Draft[] = [
  { kind: "legal_notice", language: "cs-CZ", body: NOTICE.trim() },
  { kind: "privacy", language: "cs-CZ", body: PRIVACY.trim() },
  { kind: "terms", language: "cs-CZ", body: TERMS.trim() },
  { kind: "accessibility", language: "cs-CZ", body: ACCESS.trim() },
];
