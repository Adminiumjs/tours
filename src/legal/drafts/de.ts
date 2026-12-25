import type { Draft } from "../drafts.ts";

const SAMPLE = `[MUSTER. Niemand hat diesen Text geprüft, auch kein Anwalt. Passen Sie ihn an Ihre Firma an, lassen Sie ihn prüfen und löschen Sie diese Zeile.]`;

const NOTICE = `
${SAMPLE}

## Anbieter
{company}
{address}

## Kontakt
Telefon: {phone}
E-Mail: {email}

## Vertreten durch
[Bei einer Gesellschaft: Rechtsform und Name der Geschäftsführung]

## Register und Steuer
[Registergericht und Registernummer, falls vorhanden]
[Umsatzsteuer-Identifikationsnummer oder Wirtschafts-Identifikationsnummer, falls vorhanden. Nie die Steuernummer]

## Erlaubnis und Aufsicht
[Nur wenn Ihre Touren eine Erlaubnis brauchen, zum Beispiel für die Beförderung von Personen: welche, und welche Behörde sie erteilt hat]

## Streitbeilegung
[Zum Beispiel: „Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.“]
`;

const PRIVACY = `
${SAMPLE}

## Verantwortlich
{company}, {address}, {email}, {phone}

## Wenn Sie eine Tour buchen
Wir speichern Ihren Namen, Ihre E-Mail-Adresse, Ihre Telefonnummer, wenn Sie eine angeben, Ihre Sprache, die Tour, die Zahl der Plätze und was Sie uns dazu schreiben. Das brauchen wir, um Ihre Buchung zu erfüllen und Sie zu erreichen, wenn sich etwas ändert (Art. 6 Abs. 1 lit. b DSGVO).

Bei manchen Touren fragen wir nach den Namen aller, die mitkommen. Diese Namen löschen wir 30 Tage nach der Tour.

## Wer Ihre Angaben bei uns sieht
Unser Büro und unser Schalter. Der Guide Ihrer Tour sieht die Gästeliste. Dienstleister, zum Beispiel ein Restaurant, erfahren nur, wie viele Personen kommen [und was Sie uns für sie mitgeben, etwa eine Allergie].

Haben Sie bei einem Partner gebucht, zum Beispiel in einem Hotel oder über ein Buchungsportal, bekommen wir Ihre Angaben von dort.

## Bezahlen
Wir speichern, was Sie bezahlt haben und auf welchem Weg. Kartendaten sehen wir nie: Die Zahlung übernimmt [Zahlungsdienst]. Buchungen und Zahlungen bewahren wir neun Jahre auf, weil das Steuerrecht es verlangt (Art. 6 Abs. 1 lit. c DSGVO).

## Anfragen und Warteliste
Fragen Sie nach einer Privattour oder setzen Sie sich auf eine Warteliste, löschen wir Ihre Angaben nach sechs Monaten, wenn keine Buchung daraus wird.

## Nachrichten
Zu Ihrer Buchung schreiben wir Ihnen per E-Mail und, wenn es eilt, per SMS. Verschickte Nachrichten löschen wir nach zwölf Monaten. Neuigkeiten über neue Touren bekommen Sie nur, wenn Sie zustimmen (Art. 6 Abs. 1 lit. a DSGVO). In jeder dieser E-Mails steht ein Link zum Abbestellen.

## Empfänger
[Hosting-Anbieter, E-Mail-Dienst, SMS-Dienst und Zahlungsdienst, jeweils mit Sitz. Sitzt einer außerhalb der EU: auf welcher Grundlage die Daten dorthin dürfen]

## Ihre Rechte
Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Eine Einwilligung können Sie jederzeit widerrufen. Schreiben Sie dafür an {email}. Sie können sich auch bei einer Datenschutzbehörde beschweren: [zuständige Behörde].
`;

const TERMS = `
${SAMPLE}

## 1. Mit wem Sie den Vertrag schließen
Ihr Vertragspartner ist {company}, {address}. Der Vertrag kommt zustande, wenn wir Ihre Buchung per E-Mail bestätigen.

## 2. Was zur Tour gehört
Was inbegriffen ist, was nicht, was Sie mitbringen und was Sie vor Ort bezahlen, steht auf der Seite der Tour und in Ihrer Bestätigung.

## 3. Preis und Zahlung
Alle Preise sind Gesamtpreise [und enthalten die Mehrwertsteuer]. Sie bezahlen bei der Buchung. Haben wir eine Überweisung vereinbart, halten wir Ihre Plätze bis zu dem Tag, der in unserer E-Mail steht.

## 4. Kein Widerrufsrecht
Für eine Tour mit festem Termin gibt es kein Widerrufsrecht (§ 312g Abs. 2 Nr. 9 BGB). Sie können aber stornieren, wie es unter 5 steht.

## 5. Wenn Sie stornieren
Bis wann Sie kostenlos stornieren und welchen Teil wir danach einbehalten, steht bei jeder Tour, vor dem Bezahlen und in Ihrer Bestätigung. Stornieren können Sie über den Link in Ihrer E-Mail oder indem Sie uns schreiben.

Behalten wir etwas ein, dürfen Sie nachweisen, dass uns kein Schaden oder ein geringerer entstanden ist. Dann behalten wir nur diesen.

Kommen Sie nicht oder zu spät zum Treffpunkt, gilt das wie eine Stornierung am Tag der Tour.

## 6. Wenn zu wenige Gäste buchen
Manche Touren finden erst ab einer Mindestzahl von Gästen statt. Die Zahl und der Zeitpunkt, bis zu dem wir entscheiden, stehen bei der Tour, bevor Sie bezahlen. Kommen nicht genug Gäste zusammen, können wir die Tour bis dahin absagen.

## 7. Wetter und andere Gründe
Wir sagen eine Tour ab, wenn sie bei dem Wetter nicht sicher ist [oder wenn ein Guide oder ein Fahrzeug ausfällt und wir keinen Ersatz finden]. Wir sagen Ihnen sofort Bescheid.

## 8. Was Sie nach einer Absage bekommen
Sagen wir ab, wählen Sie: einen anderen Tag, [einen Gutschein] oder Ihr Geld. Einen anderen Tag oder einen Gutschein müssen Sie nicht nehmen. Hören wir innerhalb von [72 Stunden] nichts von Ihnen, zahlen wir alles zurück, auf dem Weg, auf dem Sie bezahlt haben.

## 9. Wenn sich etwas ändert
Müssen wir die Zeit oder den Treffpunkt ändern, schreiben wir Ihnen. Ist die Änderung groß, können Sie [72 Stunden] lang kostenlos zurücktreten oder einen anderen Tag wählen.

## 10. Unterwegs
Folgen Sie unterwegs bitte den Anweisungen des Guides, sie dienen Ihrer Sicherheit. Kinder kommen nur in Begleitung eines Erwachsenen mit. Was eine Tour verlangt, zum Beispiel gutes Gehen oder Schwimmen, steht auf ihrer Seite.

## 11. Haftung
Wir haften nach den gesetzlichen Vorschriften. Unsere Haftung für Schäden an Leben, Körper und Gesundheit sowie für Vorsatz und grobe Fahrlässigkeit ist nicht beschränkt.
`;

const ACCESS = `
${SAMPLE}

## Erklärung zur Barrierefreiheit
{company} möchte, dass alle diese Seiten nutzen können. Sie sind nach den Web Content Accessibility Guidelines (WCAG) 2.2, Stufe AA, gestaltet.

## Worum es geht
Auf diesen Seiten können Sie Touren ansehen, buchen, bezahlen, umbuchen und stornieren. Das alles soll auch mit der Tastatur und mit einem Screenreader gehen, und die Schrift lässt sich vergrößern.

## Was noch nicht barrierefrei ist
[Was Sie kennen, und bis wann Sie es ändern wollen. Zum Beispiel: Fotos ohne Beschreibung, die Seite des Zahlungsdienstes]

## Unsere Touren
[Welche Touren für Rollstühle, Kinderwagen oder Menschen mit Hörhilfe geeignet sind, und wen man fragt]

## Rückmeldung
Sie kommen irgendwo nicht weiter? Schreiben Sie an {email} oder rufen Sie an: {phone}.

## Aufsicht
[Nur wenn das Barrierefreiheitsstärkungsgesetz für Sie gilt: die zuständige Marktüberwachungsstelle mit Anschrift]
`;

export const GERMAN: readonly Draft[] = [
  { kind: "legal_notice", language: "de-DE", body: NOTICE.trim() },
  { kind: "privacy", language: "de-DE", body: PRIVACY.trim() },
  { kind: "terms", language: "de-DE", body: TERMS.trim() },
  { kind: "accessibility", language: "de-DE", body: ACCESS.trim() },
];
