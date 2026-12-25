import type { Draft } from "../drafts.ts";

const SAMPLE = `[EKSEMPEL. Ingen har gennemgået denne tekst, heller ikke en advokat. Ret den, så den passer til jeres firma, få den gennemgået, og slet denne linje.]`;

const NOTICE = `
${SAMPLE}

## Hvem vi er
{company}
{address}

## Kontakt
Telefon: {phone}
Mail: {email}

## Virksomheden
[CVR-nummer]
[Selskabsform og direktør, hvis I er et selskab]

## Tilladelser
[Kun hvis jeres ture kræver en tilladelse, for eksempel til at køre med passagerer: hvilken, og hvilken myndighed der har givet den]

## Klager
Er du utilfreds, så skriv til os på {email}. Finder vi ikke en løsning sammen, kan du klage til [klageorgan med adresse og website].
`;

const PRIVACY = `
${SAMPLE}

## Dataansvarlig
{company}, {address}, {email}, {phone}

## Når du booker en tur
Vi gemmer dit navn, din mailadresse, dit telefonnummer, hvis du giver os det, dit sprog, turen, antallet af pladser og det, du skriver til os om den. Det har vi brug for, så vi kan gennemføre din booking og få fat i dig, hvis noget ændrer sig (databeskyttelsesforordningen, artikel 6, stk. 1, litra b).

På nogle ture beder vi om navnene på alle, der kommer med. De navne sletter vi 30 dage efter turen.

## Hvem der ser dine oplysninger hos os
Vores kontor og vores skranke. Guiden på din tur ser gæstelisten. Leverandører, for eksempel en restaurant, får kun at vide, hvor mange der kommer [og det, du beder os give videre, for eksempel en allergi].

Har du booket hos en partner, for eksempel et hotel eller en bookingportal, får vi dine oplysninger derfra.

## Betaling
Vi gemmer, hvad du har betalt og hvordan. Vi ser aldrig dine kortoplysninger: Betalingen klares af [betalingstjeneste]. Bookinger og betalinger gemmer vi i [ni år] af hensyn til bogførings- og skattereglerne (artikel 6, stk. 1, litra c).

## Forespørgsler og venteliste
Spørger du om en privat tur, eller skriver du dig på en venteliste, sletter vi dine oplysninger efter seks måneder, hvis det ikke bliver til en booking.

## Beskeder
Vi skriver til dig om din booking på mail og på sms, når det haster. Sendte beskeder sletter vi efter tolv måneder. Nyheder om nye ture får du kun, hvis du siger ja til det (artikel 6, stk. 1, litra a). Hver af de mails har et link til at stoppe dem.

## Hvem vi deler med
[Hosting, mailtjeneste, sms-tjeneste og betalingstjeneste, hver med land. Ligger en af dem uden for EU: på hvilket grundlag oplysningerne må sendes dertil]

## Dine rettigheder
Du har ret til at se dine oplysninger, få dem rettet eller slettet, få behandlingen begrænset, få dem udleveret og gøre indsigelse. Et samtykke kan du altid trække tilbage. Skriv til {email}. Du kan også klage til Datatilsynet, datatilsynet.dk.
`;

const TERMS = `
${SAMPLE}

## 1. Hvem du laver aftalen med
Du laver aftalen med {company}, {address}. Aftalen er indgået, når vi bekræfter din booking på mail.

## 2. Hvad der er med i turen
Hvad der er inkluderet, hvad der ikke er, hvad du skal tage med, og hvad du betaler på stedet, står på turens side og i din bekræftelse.

## 3. Pris og betaling
Alle priser er den fulde pris [inklusive moms]. Du betaler, når du booker. Har vi aftalt en overførsel, holder vi dine pladser til den dag, der står i vores mail.

## 4. Ingen fortrydelsesret
Der er ingen fortrydelsesret på en tur, der ligger på en bestemt dato. Men du kan afbestille, som det står i punkt 5.

## 5. Hvis du afbestiller
Hvor længe du kan afbestille gratis, og hvor meget vi beholder derefter, står ved hver tur, før du betaler, og i din bekræftelse. Du afbestiller med linket i din mail eller ved at skrive til os.

Beholder vi noget, må du gerne vise, at vores tab var mindre. Så beholder vi kun det.

Kommer du ikke, eller kommer du for sent til mødestedet, regnes det som en afbestilling på turens dag.

## 6. Hvis for få booker
Nogle ture gennemføres kun, når et minimumsantal af gæster har booket. Antallet og tidspunktet for, hvornår vi beslutter det, står ved turen, før du betaler. Er der ikke nok, kan vi aflyse turen indtil da.

## 7. Vejret og andre grunde
Vi aflyser en tur, når den ikke er sikker i det vejr [eller når en guide eller et køretøj falder ud, og vi ikke kan finde en afløser]. Vi giver dig besked med det samme.

## 8. Hvad du får, når vi aflyser
Aflyser vi, vælger du selv: en anden dag, [en voucher] eller dine penge. Du behøver ikke at tage en anden dag eller en voucher. Hører vi ikke fra dig inden for [72 timer], betaler vi det hele tilbage på samme måde, som du betalte.

## 9. Hvis noget ændrer sig
Må vi ændre tidspunktet eller mødestedet, skriver vi til dig. Er ændringen stor, kan du i [72 timer] træde ud gratis eller vælge en anden dag.

## 10. Undervejs
Følg guidens anvisninger undervejs, det er for din sikkerheds skyld. Børn kommer kun med sammen med en voksen. Hvad en tur kræver, for eksempel at man går godt eller kan svømme, står på dens side.

## 11. Ansvar
Vi er ansvarlige efter dansk rets almindelige regler. Intet i disse vilkår begrænser de rettigheder, du har som forbruger efter loven.

## 12. Klager
Skriv først til os på {email}. Finder vi ikke en løsning, kan du klage til [klageorgan med adresse og website].
`;

const ACCESS = `
${SAMPLE}

## Tilgængelighed
{company} vil gerne have, at alle kan bruge disse sider. De er lavet efter Web Content Accessibility Guidelines (WCAG) 2.2, niveau AA.

## Hvad det gælder
På siderne kan du se ture, booke, betale, flytte og afbestille. Alt det skal også kunne lade sig gøre med tastatur og med en skærmlæser, og teksten kan gøres større.

## Hvad der ikke er tilgængeligt endnu
[Det, I kender til, og hvornår I vil rette det. For eksempel: billeder uden beskrivelse, betalingstjenestens side]

## Vores ture
[Hvilke ture der passer til kørestol, barnevogn eller gæster med høreapparat, og hvem man spørger]

## Skriv til os
Er der noget, du ikke kan komme videre med? Skriv til {email}, eller ring på {phone}.

## Tilsyn
[Kun hvis reglerne om tilgængelighed gælder for jer: myndigheden, der fører tilsyn, med adresse]
`;

export const DANISH: readonly Draft[] = [
  { kind: "legal_notice", language: "da-DK", body: NOTICE.trim() },
  { kind: "privacy", language: "da-DK", body: PRIVACY.trim() },
  { kind: "terms", language: "da-DK", body: TERMS.trim() },
  { kind: "accessibility", language: "da-DK", body: ACCESS.trim() },
];
