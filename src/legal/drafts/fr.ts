import type { Draft } from "../drafts.ts";

const SAMPLE = `[EXEMPLE. Personne n’a vérifié ce texte, pas même un avocat. Adaptez-le à votre entreprise, faites-le relire, puis supprimez cette ligne.]`;

const NOTICE = `
${SAMPLE}

## Éditeur
{company}
{address}

## Contact
Téléphone : {phone}
E-mail : {email}

## Entreprise
[Forme juridique et capital social, si vous êtes une société]
[Numéro SIREN et ville d’immatriculation]
[Numéro de TVA intracommunautaire, si vous en avez un]
[Nom du directeur ou de la directrice de la publication]

## Immatriculation et assurance
[Seulement si votre activité l’exige : numéro d’immatriculation, garantie financière, assurance de responsabilité civile professionnelle]

## Hébergeur
[Nom, adresse et téléphone de l’hébergeur]

## Médiation
[Nom, adresse et site web du médiateur de la consommation dont vous relevez]
`;

const PRIVACY = `
${SAMPLE}

## Responsable du traitement
{company}, {address}, {email}, {phone}

## Quand vous réservez une sortie
Nous enregistrons votre nom, votre adresse e-mail, votre numéro de téléphone si vous le donnez, votre langue, la sortie, le nombre de places et ce que vous nous écrivez à son sujet. Nous en avons besoin pour assurer votre réservation et vous joindre si quelque chose change (article 6, paragraphe 1, point b, du RGPD).

Pour certaines sorties, nous demandons le nom de toutes les personnes qui viennent. Nous effaçons ces noms 30 jours après la sortie.

## Qui voit vos données chez nous
Notre bureau et notre guichet. Le guide de votre sortie voit la liste des participants. Les prestataires, un restaurant par exemple, savent seulement combien de personnes viennent [et ce que vous nous demandez de leur dire, comme une allergie].

Si vous avez réservé chez un partenaire, un hôtel ou un site de réservation par exemple, c’est lui qui nous transmet vos données.

## Paiement
Nous enregistrons ce que vous avez payé et par quel moyen. Nous ne voyons jamais les données de votre carte : le paiement est assuré par [service de paiement]. Nous conservons les réservations et les paiements [neuf ans] pour respecter nos obligations comptables et fiscales (article 6, paragraphe 1, point c, du RGPD).

## Demandes et liste d’attente
Si vous demandez une sortie privée ou rejoignez une liste d’attente, nous effaçons vos données au bout de six mois lorsqu’aucune réservation ne suit.

## Messages
Nous vous écrivons au sujet de votre réservation par e-mail et, en cas d’urgence, par SMS. Nous effaçons les messages envoyés au bout de douze mois. Vous ne recevez des nouvelles de nos prochaines sorties que si vous l’acceptez (article 6, paragraphe 1, point a, du RGPD). Chacun de ces e-mails contient un lien pour ne plus en recevoir.

## Destinataires
[Hébergeur, service d’e-mail, service de SMS et service de paiement, avec leur pays. Si l’un d’eux est hors de l’UE : sur quelle base les données peuvent y être envoyées]

## Vos droits
Vous pouvez demander l’accès à vos données, leur rectification, leur effacement, la limitation du traitement et leur portabilité, et vous opposer au traitement. Vous pouvez retirer un consentement à tout moment. Écrivez à {email}. Vous pouvez aussi adresser une réclamation à la CNIL, cnil.fr.
`;

const TERMS = `
${SAMPLE}

## 1. Avec qui vous passez le contrat
Votre contrat est conclu avec {company}, {address}. Il est formé lorsque nous confirmons votre réservation par e-mail.

## 2. Ce que comprend la sortie
Ce qui est compris, ce qui ne l’est pas, ce qu’il faut apporter et ce qui se paie sur place figure sur la page de la sortie et dans votre confirmation.

## 3. Prix et paiement
Tous les prix sont des prix totaux [toutes taxes comprises]. Vous payez à la réservation. Si nous avons convenu d’un virement, nous gardons vos places jusqu’au jour indiqué dans notre e-mail.

## 4. Pas de droit de rétractation
Il n’y a pas de droit de rétractation pour une sortie à date fixe. Vous pouvez en revanche annuler comme indiqué au point 5.

## 5. Si vous annulez
Jusqu’à quand vous pouvez annuler sans frais, et quelle part nous gardons ensuite, est indiqué pour chaque sortie, avant le paiement et dans votre confirmation. Vous annulez avec le lien reçu par e-mail ou en nous écrivant.

Si nous gardons une part, vous pouvez prouver que notre perte était moindre. Nous ne gardons alors que celle-ci.

Si vous ne venez pas, ou si vous arrivez trop tard au point de rendez-vous, cela compte comme une annulation le jour de la sortie.

## 6. S’il y a trop peu de participants
Certaines sorties n’ont lieu qu’à partir d’un nombre minimum de participants. Ce nombre et le moment où nous décidons sont indiqués avant le paiement. S’il n’est pas atteint, nous pouvons annuler la sortie jusque-là.

## 7. Météo et autres motifs
Nous annulons une sortie quand la météo la rend dangereuse [ou quand un guide ou un véhicule fait défaut et que nous ne trouvons pas de remplacement]. Nous vous prévenons aussitôt.

## 8. Ce que vous recevez si nous annulons
Si nous annulons, vous choisissez : un autre jour, [un bon] ou votre argent. Vous n’êtes pas obligé d’accepter un autre jour ou un bon. Sans réponse de votre part dans les [72 heures], nous vous remboursons la totalité, par le moyen que vous avez utilisé pour payer.

## 9. Si quelque chose change
Si nous devons changer l’heure ou le point de rendez-vous, nous vous écrivons. Si le changement est important, vous pouvez pendant [72 heures] renoncer sans frais ou choisir un autre jour.

## 10. En route
Suivez les consignes du guide pendant la sortie : elles servent à votre sécurité. Les enfants viennent accompagnés d’un adulte. Ce qu’une sortie demande, bien marcher ou savoir nager par exemple, figure sur sa page.

## 11. Responsabilité
Notre responsabilité est celle que prévoit la loi. Rien dans ces conditions ne limite les droits que la loi vous donne en tant que consommateur.

## 12. Réclamations et médiation
Écrivez-nous d’abord à {email}. Si nous ne trouvons pas de solution, vous pouvez saisir gratuitement le médiateur de la consommation : [nom, adresse et site web].
`;

const ACCESS = `
${SAMPLE}

## Déclaration d’accessibilité
{company} souhaite que tout le monde puisse utiliser ces pages. Elles sont conçues selon les règles WCAG 2.2, niveau AA.

## Ce que cela couvre
Sur ces pages, vous pouvez consulter les sorties, réserver, payer, changer de jour et annuler. Tout cela doit aussi être possible au clavier et avec un lecteur d’écran, et le texte peut être agrandi.

## Ce qui n’est pas encore accessible
[Ce que vous connaissez, et quand vous comptez le corriger. Par exemple : des photos sans description, la page du service de paiement]

## Nos sorties
[Quelles sorties conviennent aux fauteuils roulants, aux poussettes ou aux personnes malentendantes, et à qui s’adresser]

## Nous écrire
Quelque chose vous bloque ? Écrivez à {email} ou appelez le {phone}.

## Contrôle
[Seulement si les règles d’accessibilité s’appliquent à vous : l’autorité compétente et son adresse]
`;

/** French wants a gap that never breaks before these marks. */
const spaced = (body: string) => body.trim().replace(/ ([:;?!»])/g, "\u00a0$1");

export const FRENCH: readonly Draft[] = [
  { kind: "legal_notice", language: "fr-FR", body: spaced(NOTICE) },
  { kind: "privacy", language: "fr-FR", body: spaced(PRIVACY) },
  { kind: "terms", language: "fr-FR", body: spaced(TERMS) },
  { kind: "accessibility", language: "fr-FR", body: spaced(ACCESS) },
];
