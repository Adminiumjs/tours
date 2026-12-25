import type { Draft } from "../drafts.ts";

const SAMPLE = `[SAMPLE. Nobody has checked this text, and no lawyer has read it. Change it to what your company does, have it checked, and delete this line.]`;

const NOTICE = `
${SAMPLE}

## Who we are
{company}
{address}

## Contact
Phone: {phone}
Email: {email}

## Represented by
[For a company: its legal form and the names of its directors]

## Register and tax
[The register and your number in it, if you have one]
[Your VAT number, if you have one]

## Licence and supervision
[Only if your tours need a licence, for example to carry passengers: which one, and who issued it]

## Complaints
[If the law in your country asks for it: the body that settles disputes with consumers, and whether you take part]
`;

const PRIVACY = `
${SAMPLE}

## Who is responsible
{company}, {address}, {email}, {phone}

## When you book a tour
We keep your name, your email address, your phone number if you give one, your language, the tour, the number of places and what you write to us about it. We need this to carry out your booking and to reach you when something changes [in the EU and the UK: Article 6(1)(b) GDPR].

For some tours we ask for the names of everybody who comes along. We delete these names 30 days after the tour.

## Who sees it here
Our office and our desk. The guide of your tour sees the guest list. Suppliers, for example a restaurant, only learn how many people come [and what you ask us to tell them, such as an allergy].

If you booked with a partner, for example a hotel or a booking site, we get your details from them.

## Paying
We keep what you paid and how. We never see card details: the payment is handled by [payment provider]. We keep bookings and payments for [nine years], because tax law asks for it.

## Requests and waiting lists
If you ask for a private tour or join a waiting list, we delete your details after six months unless a booking comes of it.

## Messages
We write to you about your booking by email and, when it is urgent, by text message. We delete sent messages after twelve months. You only get news about new tours if you agree to it. Each of those emails has a link to stop them.

## Who else gets it
[Your hosting, email, text message and payment providers, each with its country. If one of them is abroad: on what basis the data may go there]

## Your rights
You may ask what we keep about you, have it corrected or deleted, and object to how we use it. You may take back your consent at any time. Write to {email}. You may also complain to a data protection authority: [the one responsible for you].
`;

const TERMS = `
${SAMPLE}

## 1. Who your contract is with
Your contract is with {company}, {address}. It begins when we confirm your booking by email.

## 2. What the tour includes
What is included, what is not, what to bring and what you pay on the day stands on the page of the tour and in your confirmation.

## 3. Price and payment
All prices are total prices [and include VAT]. You pay when you book. If we agreed on a bank transfer, we hold your places until the day named in our email.

## 4. Right of withdrawal
[If the law in your country makes an exception for leisure services on a fixed date, as it does in the EU and the UK: There is no right of withdrawal for a tour on a fixed date. Otherwise delete that sentence and name the period the law gives.] You can cancel as described in section 5.

## 5. If you cancel
Each tour says until when you can cancel free of charge and what part we keep after that: before you pay, and in your confirmation. You can cancel with the link in your email or by writing to us.

If we keep a part, you may show that we had no loss or a smaller one. Then we only keep that amount.

If you do not come, or reach the meeting point too late, this counts as a cancellation on the day of the tour.

## 6. If too few guests book
Some tours only go ahead from a least number of guests. The number, and the time by which we decide, are given before you pay. If there are not enough guests, we may call the tour off until then.

## 7. Weather and other reasons
We call a tour off when the weather makes it unsafe [or when a guide or a vehicle drops out and we find no replacement]. We tell you at once.

## 8. What you get when we call a tour off
If we call a tour off, you choose: another day, [a voucher] or your money. You do not have to take another day or a voucher. If we do not hear from you within [72 hours], we pay everything back, the way you paid.

## 9. If something changes
If we have to change the time or the meeting point, we write to you. If the change is big, you can leave free of charge or choose another day for [72 hours].

## 10. On the way
Please follow what the guide says: it is there for your safety. Children only come with an adult. What a tour asks for, such as walking a long way or swimming, stands on its page.

## 11. Liability
We are liable as the law provides. Nothing here limits our liability where the law does not allow it, or takes away rights you have as a consumer.
`;

const ACCESS = `
${SAMPLE}

## Accessibility statement
{company} wants everybody to be able to use these pages. They are designed to meet the Web Content Accessibility Guidelines (WCAG) 2.2, level AA.

## What it covers
On these pages you can look at tours, book, pay, change to another day and cancel. All of this should also work with a keyboard and a screen reader, and the text can be made larger.

## What does not work yet
[What you know of, and by when you want to change it. For example: photos without a description, the page of the payment provider]

## Our tours
[Which tours suit wheelchairs, pushchairs or people with hearing aids, and whom to ask]

## Tell us
Are you stuck somewhere? Write to {email} or call {phone}.

## Supervision
[Only if accessibility law applies to you: the authority responsible, with its address]
`;

export const ENGLISH: readonly Draft[] = [
  { kind: "legal_notice", language: "en-US", body: NOTICE.trim() },
  { kind: "privacy", language: "en-US", body: PRIVACY.trim() },
  { kind: "terms", language: "en-US", body: TERMS.trim() },
  { kind: "accessibility", language: "en-US", body: ACCESS.trim() },
];
